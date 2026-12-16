import datetime
import logging
import os
import uuid
from django.core.files.storage import default_storage
from django.db import models, transaction
from django.db.models import Q
from django.utils import timezone
from populate_core.registry import BaseService, register_service
from populate_core.response.exceptions import AuthorizationError

logger = logging.getLogger(__name__)

TICKET_TO_TASK_STATUS = {
    "Open": "To Do",
    "In Progress": "In Progress",
    "Waiting For Customer": "In Progress",
    "Review": "In Review",
    "Testing": "Testing",
    "Completed": "Done",
    "Resolved": "Done",
    "Closed": "Done",
}

TASK_TO_TICKET_STATUS = {
    "Backlogs": "Open",
    "To Do": "Open",
    "In Progress": "In Progress",
    "In Review": "Review",
    "Review": "Review",
    "Testing": "Testing",
    "Done": "Completed",
    "Completed": "Completed",
    "Closed": "Closed",
}


def _standard_check_permission(context):
    user = getattr(context, "user", None)
    if getattr(context, "is_superadmin", False) or getattr(user, "is_superadmin", False):
        return True
    if not user or not getattr(user, "is_authenticated", False):
        return False
    return None


def _is_tasks_entitled(context) -> bool:
    """Optional bridge guard: only touch `tasks` module when tenant is subscribed to it."""
    tenant_id = getattr(context, "tenant_id", None) or getattr(getattr(context, "user", None), "tenant_id", None)
    if not tenant_id:
        return False
    try:
        from control_plane.models import Tenant
        from control_plane.licensing import LicenseEnforcement
        from control_plane.registry import is_model_entitled

        tenant = Tenant.objects.using("default").filter(tenant_id=tenant_id).first()
        if not tenant:
            return False
        state = LicenseEnforcement.evaluate_license_state(tenant)
        return is_model_entitled("task", state.get("enabled_modules") or [])
    except Exception:
        return False


def _require_tickets_feature(context, feature_key: str) -> None:
    from control_plane.licensing import require_feature

    require_feature(context, "tickets", feature_key)


def _visible_ticket_ids_for_user(user):
    from .models import Ticket

    return list(
        Ticket.objects.filter(
            Q(meta_status="active", status=1)
            & (Q(created_by=user) | Q(assignee=user) | Q(participants__user=user))
        )
        .values_list("id", flat=True)
        .distinct()
    )


def _ticket_child_policy_scope(context):
    if getattr(context, "is_superadmin", False) or getattr(getattr(context, "user", None), "is_superadmin", False):
        return Q()
    from populate_core.policy.engine import PolicyEngine
    if PolicyEngine.has_capability(context, "ticket.all"):
        return Q()
    user = getattr(context, "user", None)
    if not user or not getattr(user, "is_authenticated", False):
        return Q(pk__in=[])
    return Q(ticket_id__in=_visible_ticket_ids_for_user(user))


def _can_approve_due_date(context):
    if getattr(context, "is_superadmin", False):
        return True
    user = getattr(context, "user", None)
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if getattr(user, "is_superadmin", False):
        return True
    from populate_core.policy.engine import PolicyEngine
    return (
        PolicyEngine.has_capability(context, "ticket.approve_due_date")
        or PolicyEngine.has_capability(context, "ticket.approve-due-date")
        or PolicyEngine.has_capability(context, "ticket.all")
    )


def _create_linked_task_for_ticket(context, ticket):
    from tasks.models import Task
    from tasks.services import TaskService

    user = getattr(context, "user", None)
    task_svc = TaskService()
    payload = {
        "title": ticket.title,
        "clientId": ticket.client_id,
        "projectTypeId": ticket.project_type_id,
        "assigneeId": ticket.assignee_id,
        "createdBy": getattr(user, "id", None) or ticket.created_by_id,
        "linkedTicketId": ticket.id,
        "isFromTicket": True,
        "userStory": ticket.user_story or "",
        "observation": ticket.description or "",
        "impacts": ticket.impact_analysis or "",
        "acceptanceCriteria": ticket.acceptance_criteria or "",
        "referenceUrl": ticket.url or "",
        "priorityLevel": ticket.priority or "Medium",
        "status": TICKET_TO_TASK_STATUS.get(ticket.ticket_status, "To Do"),
        "endDate": ticket.due_date,
    }
    prepared = task_svc.before_create(context, payload)
    # Normalize *_id keys for Task.objects.create
    create_kwargs = {}
    for k, v in prepared.items():
        if k in ("clientId", "projectTypeId", "assigneeId", "createdBy", "linkedTicketId"):
            if v is not None:
                create_kwargs[f"{k}_id"] = v.id if hasattr(v, "id") else v
        else:
            create_kwargs[k] = v

    task = Task.objects.create(**create_kwargs)
    task._skip_linked_sync = True
    task_svc.after_create(context, task)
    return task


# ============================================================================
# 1. TICKET SERVICE
# ============================================================================

@register_service("ticket")
class TicketService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False) or getattr(getattr(context, "user", None), "is_superadmin", False):
            return Q(meta_status="active", status=1)
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "ticket.all"):
            return Q(meta_status="active", status=1)
        user = getattr(context, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            return Q(pk__in=[])
        return Q(id__in=_visible_ticket_ids_for_user(user))

    def before_create(self, context, data):
        desk_type = (data.get("desk_type") or data.get("channel") or "").strip().lower()
        if desk_type in ("internal", "external"):
            _require_tickets_feature(context, f"{desk_type}_desk")
        if data.get("sla_due_at"):
            _require_tickets_feature(context, "sla_timers")

        if not data.get("title"):
            raise ValueError("Ticket title is required.")

        from .models import Ticket

        # 1. Sequential ticket_id generation (TCK-1, TCK-2, ...) with row/process lock
        if not data.get("ticket_id"):
            import threading
            from contextlib import nullcontext
            from django.db import connection

            lock_ctx = nullcontext()
            if connection.vendor == "sqlite":
                if not hasattr(TicketService, "_sqlite_ticket_id_lock"):
                    TicketService._sqlite_ticket_id_lock = threading.Lock()
                lock_ctx = TicketService._sqlite_ticket_id_lock

            with lock_ctx:
                with transaction.atomic():
                    last_ticket = Ticket.objects.select_for_update().order_by("-id").first()
                    next_num = (last_ticket.id + 1) if last_ticket else 1
                    generated_key = f"TCK-{next_num}"
                    while Ticket.objects.filter(ticket_id=generated_key).exists():
                        next_num += 1
                        generated_key = f"TCK-{next_num}"
                    data["ticket_id"] = generated_key

        # 2. Defaults
        data["ticket_status"] = data.get("ticket_status", "Open")
        data["priority"] = data.get("priority", "Medium")
        data["meta_status"] = data.get("meta_status", "active")
        data["status"] = data.get("status", 1)

        # 3. Creator: strictly derive from authenticated user to prevent identity spoofing
        if hasattr(context, "user") and getattr(context.user, "is_authenticated", False):
            if not getattr(context.user, "is_superadmin", False):
                data["created_by_id"] = context.user.id
            elif not data.get("created_by") and not data.get("created_by_id"):
                data["created_by_id"] = context.user.id

        return data

    def after_create(self, context, instance):
        from .models import TicketParticipant, TicketActivityLog, TicketStatusHistory

        # 1. Register creator participant
        if instance.created_by:
            TicketParticipant.objects.get_or_create(
                ticket=instance,
                user=instance.created_by,
                defaults={"role": "creator"}
            )

        # 2. Register assignee participant
        if instance.assignee and instance.assignee != instance.created_by:
            TicketParticipant.objects.get_or_create(
                ticket=instance,
                user=instance.assignee,
                defaults={"role": "assignee"}
            )

        # 3. Record initial activity log
        TicketActivityLog.objects.create(
            ticket=instance,
            action="created",
            performed_by=instance.created_by,
            details={"priority": instance.priority, "status": instance.ticket_status}
        )

        # 4. Record initial status history
        TicketStatusHistory.objects.create(
            ticket=instance,
            from_status=None,
            to_status=instance.ticket_status,
            changed_by=instance.created_by,
            duration_seconds=0
        )

        # 5. Side effects on_commit (notifications & task link back)
        def on_commit_ticket_create():
            try:
                from notifications.models import Notification
                # Notify assignee
                if instance.assignee and instance.assignee != instance.created_by:
                    Notification.objects.create(
                        recipient=instance.assignee,
                        sender=instance.created_by,
                        type="ticket_assignment",
                        title=f"New Ticket Assigned: {instance.ticket_id}",
                        message=f"You have been assigned to ticket '{instance.title}'",
                        path=f"/tickets/{instance.id}"
                    )

                # Link back to Task if linked_task was set and tasks module is subscribed
                if instance.linked_task_id and _is_tasks_entitled(context):
                    task = instance.linked_task
                    if not task.linkedTicketId:
                        task.linkedTicketId = instance
                        task.isFromTicket = True
                        task.save(update_fields=["linkedTicketId", "isFromTicket"])
            except Exception:
                logger.exception("Error in on_commit_ticket_create side effects")

        transaction.on_commit(on_commit_ticket_create)
        return instance

    def before_update(self, context, instance, data):
        # 1. Capture previous status for transition tracking
        instance._pre_update_status = instance.ticket_status
        context.metadata["prev_ticket_status"] = instance.ticket_status

        # 2. Push-to-task flag (Convert to Task)
        push_sync = data.pop("pushTaskSync", None)
        if push_sync in (True, "true", "True", 1, "1"):
            _require_tickets_feature(context, "ticket_to_task")
            if not _is_tasks_entitled(context):
                raise AuthorizationError(
                    "Cannot convert ticket to task because the 'tasks' module is not subscribed.",
                    code="MODULE_NOT_SUBSCRIBED",
                    status_code=403,
                )
            context.metadata["push_task_sync"] = True

        desk_type = (data.get("desk_type") or data.get("channel") or "").strip().lower()
        if desk_type in ("internal", "external"):
            _require_tickets_feature(context, f"{desk_type}_desk")
        if data.get("csat_rating") is not None or data.get("csat_score") is not None:
            _require_tickets_feature(context, "csat")
        if data.get("sla_due_at") is not None:
            _require_tickets_feature(context, "sla_timers")

        # 3. Task-based due date approval flow
        due_date_action = data.pop("due_date_action", None)
        rejection_reason = data.pop("due_date_rejection_reason", None)
        user = getattr(context, "user", None)
        user_id = getattr(user, "id", None)

        if due_date_action in ("approve", "reject"):
            if not _can_approve_due_date(context):
                raise AuthorizationError(
                    "You do not have role permission to approve or reject due date changes.",
                    code="FORBIDDEN",
                    status_code=403,
                )
            if instance.due_date_approval_status != "Pending" or not instance.proposed_due_date:
                raise ValueError("No pending due date change to review.")

            if due_date_action == "approve":
                context.metadata["approved_due_date"] = str(instance.proposed_due_date)
                data["due_date"] = instance.proposed_due_date
                data["proposed_due_date"] = None
                data["due_date_approval_status"] = "Approved"
                data["due_date_reviewed_by_id"] = user_id
                data["due_date_rejection_reason"] = ""
            else:
                context.metadata["rejected_due_date"] = str(instance.proposed_due_date)
                data["proposed_due_date"] = None
                data["due_date_approval_status"] = "Rejected"
                data["due_date_reviewed_by_id"] = user_id
                data["due_date_rejection_reason"] = rejection_reason or ""
            context.metadata["due_date_action"] = due_date_action
        elif "due_date" in data:
            raw_due = data.get("due_date")
            parsed_due = None
            if raw_due:
                if isinstance(raw_due, datetime.date):
                    parsed_due = raw_due
                elif isinstance(raw_due, str):
                    parsed_due = datetime.date.fromisoformat(raw_due.split("T")[0])
            if parsed_due != instance.due_date:
                requires_approval = bool(instance.linked_task_id) or not _can_approve_due_date(context)
                if requires_approval and parsed_due is not None:
                    data.pop("due_date", None)
                    data["proposed_due_date"] = parsed_due
                    data["due_date_approval_status"] = "Pending"
                    data["due_date_requested_by_id"] = user_id
                    data["due_date_reviewed_by_id"] = None
                    data["due_date_rejection_reason"] = ""
                    context.metadata["due_date_requested"] = str(parsed_due)

        # 4. Transition timestamping
        new_status = data.get("ticket_status")
        if new_status and new_status != instance.ticket_status:
            now = timezone.now()
            if new_status in ("Resolved", "Completed") and not instance.resolved_at:
                data["resolved_at"] = now
            elif new_status == "Closed" and not instance.closed_at:
                data["closed_at"] = now

        return data

    def after_update(self, context, instance):
        from .models import TicketParticipant, TicketActivityLog, TicketStatusHistory

        old_status = getattr(instance, "_pre_update_status", None) or context.metadata.get("prev_ticket_status")
        new_status = instance.ticket_status
        user = getattr(context, "user", None)
        status_changed = bool(old_status and old_status != new_status)

        # 0. Handle Convert to Task (pushTaskSync)
        if context.metadata.get("push_task_sync") and not instance.linked_task_id:
            task = _create_linked_task_for_ticket(context, instance)
            instance.linked_task = task
            instance.save(update_fields=["linked_task"])
            TicketActivityLog.objects.create(
                ticket=instance,
                action="converted_to_task",
                performed_by=user,
                details={"task_id": task.id, "task_key": task.task_key},
            )

        # 0b. Record due date approval activity
        due_date_action = context.metadata.get("due_date_action")
        if due_date_action == "approve":
            TicketActivityLog.objects.create(
                ticket=instance,
                action="due_date_approved",
                performed_by=user,
                details={"due_date": context.metadata.get("approved_due_date")},
            )
        elif due_date_action == "reject":
            TicketActivityLog.objects.create(
                ticket=instance,
                action="due_date_rejected",
                performed_by=user,
                details={
                    "proposed_due_date": context.metadata.get("rejected_due_date"),
                    "reason": instance.due_date_rejection_reason or "",
                },
            )
        elif context.metadata.get("due_date_requested"):
            TicketActivityLog.objects.create(
                ticket=instance,
                action="due_date_requested",
                performed_by=user,
                details={"proposed_due_date": context.metadata.get("due_date_requested")},
            )

        # 1. If status changed, record history & activity
        if status_changed:
            last_history = TicketStatusHistory.objects.filter(ticket=instance).order_by("-id").first()
            elapsed_sec = 0
            if last_history and last_history.created_at:
                elapsed_sec = int((timezone.now() - last_history.created_at).total_seconds())

            TicketStatusHistory.objects.create(
                ticket=instance,
                from_status=old_status,
                to_status=new_status,
                changed_by=user,
                duration_seconds=max(0, elapsed_sec)
            )

            TicketActivityLog.objects.create(
                ticket=instance,
                action="status_changed",
                performed_by=user,
                details={"from_status": old_status, "to_status": new_status, "duration_seconds": elapsed_sec}
            )

        # 2. If assignee changed
        if instance.assignee:
            TicketParticipant.objects.update_or_create(
                ticket=instance,
                user=instance.assignee,
                defaults={"role": "assignee"}
            )

        # 3. Side effects on_commit (bi-directional task sync & notifications)
        def on_commit_ticket_update():
            try:
                from notifications.models import Notification

                # Sync approved due date to linked task
                if due_date_action == "approve" and instance.linked_task_id and _is_tasks_entitled(context):
                    from tasks.models import Task
                    Task.objects.filter(id=instance.linked_task_id).update(endDate=instance.due_date)

                # Notify requester on due date approval/rejection
                if due_date_action in ("approve", "reject") and instance.due_date_requested_by and instance.due_date_requested_by != user:
                    Notification.objects.create(
                        recipient=instance.due_date_requested_by,
                        sender=user,
                        type="ticket_update",
                        title=f"Due Date {due_date_action.title()}d: {instance.ticket_id}",
                        message=f"Due date change on '{instance.title}' was {due_date_action}d.",
                        path=f"/Tickets/{instance.uuid}",
                    )
                elif context.metadata.get("due_date_requested") and instance.created_by and instance.created_by != user:
                    Notification.objects.create(
                        recipient=instance.created_by,
                        sender=user,
                        type="ticket_update",
                        title=f"Due Date Approval Needed: {instance.ticket_id}",
                        message=f"Proposed due date {context.metadata['due_date_requested']} on '{instance.title}'",
                        path=f"/Tickets/{instance.uuid}",
                    )

                # Full bi-directional status sync: Ticket -> Linked Task
                if status_changed and instance.linked_task_id and not context.metadata.get("_skip_linked_sync") and _is_tasks_entitled(context):
                    from tasks.models import Task
                    task = Task.objects.filter(id=instance.linked_task_id).first()
                    target_task_status = TICKET_TO_TASK_STATUS.get(instance.ticket_status)
                    if task and target_task_status and task.status != target_task_status:
                        now = timezone.now()
                        history = list(task.stageHistory or [])
                        if history:
                            last_entry = history[-1]
                            entered_at_str = last_entry.get("enteredAt")
                            if entered_at_str:
                                try:
                                    entered_at = datetime.datetime.fromisoformat(entered_at_str)
                                    if timezone.is_naive(entered_at):
                                        entered_at = timezone.make_aware(entered_at)
                                    last_entry["duration"] = max(0, int((now - entered_at).total_seconds()))
                                except Exception:
                                    pass
                        history.append({"stage": target_task_status, "enteredAt": now.isoformat(), "duration": 0})
                        task.status = target_task_status
                        task.stageHistory = history
                        update_fields = ["status", "stageHistory"]
                        if target_task_status == "Done":
                            task.progress = 100
                            update_fields.append("progress")
                        task.save(update_fields=update_fields)

                # Notify participants STRICTLY when status actually changes
                if status_changed:
                    participants = TicketParticipant.objects.filter(ticket=instance, status=1)
                    for p in participants:
                        if p.user != user:
                            Notification.objects.create(
                                recipient=p.user,
                                sender=user,
                                type="ticket_update",
                                title=f"Ticket Updated: {instance.ticket_id}",
                                message=f"Ticket '{instance.title}' status changed to {instance.ticket_status}",
                                path=f"/Tickets/{instance.uuid}"
                            )
            except Exception:
                logger.exception("Error in on_commit_ticket_update side effects")

        transaction.on_commit(on_commit_ticket_update)
        return instance


# ============================================================================
# 2. TICKET COMMENT SERVICE
# ============================================================================

@register_service("ticket_comment")
class TicketCommentService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        return _ticket_child_policy_scope(context)

    def before_create(self, context, data):
        if not data.get("content"):
            raise ValueError("Comment content cannot be empty.")
        if not data.get("ticket") and not data.get("ticket_id"):
            raise ValueError("ticket is required for TicketComment.")

        user = getattr(context, "user", None)
        if user and getattr(user, "is_authenticated", False):
            # Anti-spoofing: author strictly bound to authenticated user
            if not getattr(user, "is_superadmin", False):
                data["author_id"] = user.id
            elif not data.get("author") and not data.get("author_id"):
                data["author_id"] = user.id

        data["status"] = data.get("status", 1)
        return data

    def after_create(self, context, instance):
        from .models import TicketParticipant, TicketActivityLog

        user = instance.author
        ticket = instance.ticket

        # 1. Register commenter as watcher participant
        if user:
            TicketParticipant.objects.get_or_create(
                ticket=ticket,
                user=user,
                defaults={"role": "watcher"}
            )

        # 2. Record activity log
        TicketActivityLog.objects.create(
            ticket=ticket,
            action="comment_added",
            performed_by=user,
            details={"comment_id": instance.id, "is_internal": instance.is_internal}
        )

        # 3. Dynamic ticket status switching
        # If staff comments publicly on an "In Progress" or "Open" ticket, move to "Waiting For Customer"
        if not instance.is_internal and ticket.ticket_status in ["In Progress", "Open"]:
            ticket.ticket_status = "Waiting For Customer"
            ticket.save(update_fields=["ticket_status"])

        # 4. Side effects on_commit (notify ticket participants)
        def on_commit_comment_notify():
            try:
                from notifications.models import Notification
                participants = TicketParticipant.objects.filter(ticket=ticket, status=1)
                for p in participants:
                    if p.user != user:
                        # Skip if internal comment and participant is not staff/admin
                        if instance.is_internal and not getattr(p.user, "is_staff", False) and not getattr(p.user, "is_superadmin", False):
                            continue
                        Notification.objects.create(
                            recipient=p.user,
                            sender=user,
                            type="ticket_comment",
                            title=f"New Comment on {ticket.ticket_id}",
                            message=f"{user.username if user else 'Someone'} commented: {instance.content[:80]}...",
                            path=f"/tickets/{ticket.id}"
                        )
            except Exception:
                logger.exception("Error in on_commit_comment_notify side effects")

        transaction.on_commit(on_commit_comment_notify)
        return instance


# ============================================================================
# 3. TICKET ATTACHMENT SERVICE
# ============================================================================

@register_service("ticket_attachment")
class TicketAttachmentService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        return _ticket_child_policy_scope(context)

    def before_create(self, context, data):
        # Unwrap QueryDict single-value lists from multipart/form-data requests
        for key in ("ticket", "ticketId", "attachments", "file", "file_url", "file_name", "file_size"):
            if isinstance(data.get(key), list) and len(data[key]) == 1:
                data[key] = data[key][0]

        if "ticket" not in data and data.get("ticketId") is not None:
            data["ticket"] = data.pop("ticketId")
        else:
            data.pop("ticketId", None)

        if isinstance(data.get("ticket"), str) and data["ticket"].isdigit():
            data["ticket_id"] = int(data.pop("ticket"))

        uploaded = data.pop("attachments", None) or data.pop("file", None)
        if uploaded is not None and hasattr(uploaded, "read") and hasattr(uploaded, "name"):
            from control_plane.models import Tenant
            from control_plane.storage import (
                build_tenant_storage_key,
                check_storage_quota,
                sanitize_filename,
            )

            safe_name = sanitize_filename(uploaded.name or "attachment")
            ticket_folder = str(data.get("ticket_id") or data.get("ticket") or "general")
            file_size = int(getattr(uploaded, "size", 0) or 0)

            tenant = None
            req = getattr(context, "request", None)
            tenant_id = getattr(getattr(req, "tenant", None), "tenant_id", None) or getattr(
                getattr(context, "user", None), "tenant_id", None
            )
            if tenant_id:
                tenant = Tenant.objects.using("default").select_related("license").filter(tenant_id=tenant_id).first()

            if tenant is not None:
                check_storage_quota(tenant, file_size, module_name="tickets")
                rel_path = build_tenant_storage_key(
                    tenant_id=tenant.tenant_id,
                    module_name="tickets",
                    model_name="ticket_attachment",
                    filename=safe_name,
                    subdir=ticket_folder,
                )
            else:
                rel_path = f"tickets/{ticket_folder}/{uuid.uuid4().hex}_{safe_name}"

            saved_path = default_storage.save(rel_path, uploaded)
            if tenant is not None and file_size > 0:
                context.metadata["_uploaded_tenant_id"] = tenant.tenant_id
                context.metadata["_uploaded_file_size"] = file_size
            data["file_url"] = default_storage.url(saved_path)
            data["file_name"] = safe_name[:255]
            data["file_size"] = file_size

        if not data.get("file_url") or not data.get("file_name"):
            raise ValueError("file_url and file_name are required.")

        user = getattr(context, "user", None)
        if user and getattr(user, "is_authenticated", False):
            if not getattr(user, "is_superadmin", False):
                data["uploaded_by_id"] = user.id
            elif not data.get("uploaded_by") and not data.get("uploaded_by_id"):
                data["uploaded_by_id"] = user.id

        data["status"] = data.get("status", 1)
        return data

    def after_create(self, context, instance):
        from django.db import transaction
        from .models import TicketActivityLog

        uploaded_tid = context.metadata.get("_uploaded_tenant_id")
        uploaded_size = int(context.metadata.get("_uploaded_file_size") or 0)
        if uploaded_tid and uploaded_size > 0:
            def _commit_storage():
                from control_plane.models import Tenant
                from control_plane.storage import record_storage_usage
                t = Tenant.objects.using("default").filter(tenant_id=uploaded_tid).first()
                if t is not None:
                    record_storage_usage(t, uploaded_size)
            transaction.on_commit(_commit_storage)

        TicketActivityLog.objects.create(
            ticket=instance.ticket,
            action="attachment_uploaded",
            performed_by=instance.uploaded_by,
            details={"file_name": instance.file_name, "file_size": instance.file_size}
        )
        return instance

    def after_delete(self, context, instance):
        from django.db import transaction
        file_size = int(getattr(instance, "file_size", 0) or 0)
        tenant_id = getattr(getattr(context, "user", None), "tenant_id", None) or getattr(context, "tenant_id", None)
        if tenant_id and file_size > 0:
            def _reclaim_storage():
                from control_plane.models import Tenant
                from control_plane.storage import record_storage_usage
                t = Tenant.objects.using("default").filter(tenant_id=tenant_id).first()
                if t is not None:
                    record_storage_usage(t, -file_size)
            transaction.on_commit(_reclaim_storage)
        return instance


# ============================================================================
# 4. TICKET ACTIVITY LOG, PARTICIPANT & STATUS HISTORY SERVICES
# ============================================================================

@register_service("ticket_activity_log")
class TicketActivityLogService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        return _ticket_child_policy_scope(context)


@register_service("ticket_participant")
class TicketParticipantService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        return _ticket_child_policy_scope(context)


@register_service("ticket_status_history")
class TicketStatusHistoryService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        return _ticket_child_policy_scope(context)
