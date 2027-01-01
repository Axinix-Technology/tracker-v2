import datetime
import uuid
import re
from django.db import models, transaction
from django.db.models import Q
from django.utils import timezone
from populate_core.registry import BaseService, register_service
from populate_core.response.exceptions import AuthorizationError, ValidationError
from populate_core.policy.engine import PolicyEngine


def _standard_check_permission(context):
    user = getattr(context, "user", None)
    if getattr(context, "is_superadmin", False) or getattr(user, "is_superadmin", False):
        return True
    if not user or not getattr(user, "is_authenticated", False):
        return False
    return None


def _is_tickets_entitled(context) -> bool:
    """Optional bridge guard: only touch `tickets` module when tenant is subscribed to it."""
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
        return is_model_entitled("ticket", state.get("enabled_modules") or [])
    except Exception:
        return False


def _require_tasks_feature(context, feature_key: str) -> None:
    from control_plane.licensing import require_feature

    require_feature(context, "tasks", feature_key)


def _visible_task_ids_for_user(user):
    from .models import Task
    return list(
        Task.objects.filter(
            Q(lifecycle_status=1)
            & (
                Q(assigneeId=user)
                | Q(assignedTo=user)
                | Q(createdBy=user)
                | Q(followers=user)
                | Q(assigneeId__professionalInfo__reporting_manager=user)
                | Q(assigneeId__professionalInfo__team_lead=user)
                | Q(createdBy__professionalInfo__reporting_manager=user)
                | Q(createdBy__professionalInfo__team_lead=user)
            )
        )
        .values_list("id", flat=True)
        .distinct()
    )


def _can_user_see_task(user, task):
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if getattr(user, "is_superadmin", False):
        return True
    from populate_core.models import AccessPolicy
    role_id = getattr(user, "role_id", None)
    if role_id:
        for pol in AccessPolicy.objects.filter(role_id=role_id, model_name__in=["task", "tasks"], status=1):
            actions = pol.actions or []
            if "all" in actions or "*" in actions:
                return True
    from .models import Task
    return Task.objects.filter(
        Q(pk=task.pk, lifecycle_status=1)
        & (
            Q(assigneeId=user)
            | Q(assignedTo=user)
            | Q(createdBy=user)
            | Q(followers=user)
            | Q(assigneeId__professionalInfo__reporting_manager=user)
            | Q(assigneeId__professionalInfo__team_lead=user)
            | Q(createdBy__professionalInfo__reporting_manager=user)
            | Q(createdBy__professionalInfo__team_lead=user)
        )
    ).exists()


# ============================================================================
# 1. TASK TYPE SERVICE
# ============================================================================

@register_service("task_type")
class TaskTypeService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        return Q(status=1)

    def before_create(self, context, data):
        _require_tasks_feature(context, "sprints")
        if not data.get("name"):
            raise ValueError("TaskType name is required.")
        data["isActive"] = data.get("isActive", True)
        return data


# ============================================================================
# 2. SPRINT SERVICE
# ============================================================================

@register_service("sprint")
class SprintService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        return Q(status=1)

    def before_create(self, context, data):
        _require_tasks_feature(context, "sprints")
        if not data.get("name"):
            raise ValueError("Sprint name is required.")

        start_date = data.get("startDate")
        end_date = data.get("endDate")
        if start_date and end_date and str(start_date) > str(end_date):
            raise ValueError("Sprint startDate cannot be after endDate.")

        if hasattr(context, "user") and getattr(context.user, "is_authenticated", False):
            if not data.get("createdBy") and not data.get("createdBy_id"):
                data["createdBy_id"] = context.user.id

        data["state"] = data.get("state", "Upcoming")
        return data

    def before_update(self, context, instance, data):
        _require_tasks_feature(context, "sprints")
        start_date = data.get("startDate", instance.startDate)
        end_date = data.get("endDate", instance.endDate)
        if start_date and end_date and str(start_date) > str(end_date):
            raise ValueError("Sprint startDate cannot be after endDate.")

        new_state = data.get("state")
        if new_state == "Completed" and instance.state != "Completed":
            from .models import Task
            completed_points = Task.objects.filter(
                sprintId=instance,
                status__in=["Done", "Completed", "Closed"],
                lifecycle_status=1
            ).aggregate(total=models.Sum("storyPoints"))["total"] or 0.0
            data["velocity"] = float(completed_points)

        return data


# ============================================================================
# 3. MILESTONE SERVICE
# ============================================================================

@register_service("milestone")
class MilestoneService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        return Q(status_code=1)

    def before_create(self, context, data):
        _require_tasks_feature(context, "milestones")
        if not data.get("title"):
            raise ValueError("Milestone title is required.")
        if not data.get("clientId") and not data.get("clientId_id"):
            raise ValueError("Milestone requires a valid clientId.")
        if not data.get("projectTypeId") and not data.get("projectTypeId_id"):
            raise ValueError("Milestone requires a valid projectTypeId.")

        billing = data.get("billingPercentage")
        if billing is not None:
            billing_val = float(billing)
            if billing_val < 0 or billing_val > 100:
                raise ValueError("Milestone billingPercentage must be between 0 and 100.")

        data["status"] = data.get("status", "Pending")
        return data

    def before_update(self, context, instance, data):
        _require_tasks_feature(context, "milestones")
        return data


# ============================================================================
# 4. TASK SERVICE (CORE JIRA-RIVAL ENGINE)
def _parse_iso_date(val):
    if not val:
        return None
    if isinstance(val, datetime.datetime):
        return val.date()
    if isinstance(val, datetime.date):
        return val
    s = str(val).strip()[:10]
    try:
        return datetime.date.fromisoformat(s)
    except ValueError:
        return None


def _get_task_workflow_flags():
    """Read Status Master flags/stageRoles for 'tasks' without hardcoding display names."""
    terminal_keys = set()
    reported_done_keys = set()
    blocked_keys = set()
    on_hold_keys = set()
    try:
        from system.models import StatusConfig
        cfg = StatusConfig.objects.filter(model_name="tasks", status=1).first()
        for s in (cfg.workflow_statuses or []) if cfg else []:
            key = s.get("key")
            if not key:
                continue
            if s.get("isTerminal"):
                terminal_keys.add(key)
            role = s.get("stageRole") or ""
            if role == "reported_done":
                reported_done_keys.add(key)
            elif role == "blocked":
                blocked_keys.add(key)
            elif role == "on_hold":
                on_hold_keys.add(key)
    except Exception:
        pass
    return {
        "terminal_keys": terminal_keys,
        "reported_done_keys": reported_done_keys,
        "blocked_keys": blocked_keys,
        "on_hold_keys": on_hold_keys,
    }


def _is_send_back_via_mapping(from_status, to_status):
    """Return True if tasks -> tasks_create StatusMapping maps from Reported Done to Assigned."""
    if not from_status or not to_status or from_status == to_status:
        return False
    try:
        from system.models import StatusMapping
        mapping = StatusMapping.objects.filter(
            source_model="tasks",
            target_model="tasks_create",
            is_active=True,
        ).first()
        if not mapping or not isinstance(mapping.mappings, list):
            return False
        lookup = {
            r.get("sourceStatus"): r.get("targetStatus")
            for r in mapping.mappings
            if isinstance(r, dict) and r.get("sourceStatus") and r.get("targetStatus")
        }
        return lookup.get(from_status) == "Reported Done" and lookup.get(to_status) == "Assigned"
    except Exception:
        return False


def _actor_from_context(context):
    user = getattr(context, "user", None)
    if not user or not getattr(user, "is_authenticated", False):
        return {"id": None, "name": "System"}
    full_name = f"{getattr(user, 'first_name', '') or ''} {getattr(user, 'last_name', '') or ''}".strip()
    name = full_name or getattr(user, "username", None) or getattr(user, "email", None) or "User"
    return {"id": user.id, "name": name}


def _resolve_default_task_status(is_assigned=False):
    try:
        from system.models import StatusConfig
        cfg = StatusConfig.objects.filter(model_name="tasks", status=1).first()
        wf = (cfg.workflow_statuses or []) if cfg else []
        if wf:
            ordered = sorted(wf, key=lambda x: x.get("order", 0))
            if is_assigned:
                assigned_item = next(
                    (
                        s for s in ordered
                        if s.get("stageRole") == "assigned"
                    ),
                    None,
                ) or next(
                    (
                        s for s in ordered
                        if not s.get("isTerminal")
                        and s.get("metaStatus") == "active"
                        and s.get("stageRole") not in ("blocked", "on_hold")
                    ),
                    None,
                )
                if assigned_item and assigned_item.get("key"):
                    return assigned_item["key"]
            default_item = next((s for s in ordered if s.get("isDefault")), None) or ordered[0]
            if default_item and default_item.get("key"):
                return default_item["key"]
    except Exception:
        pass
    return "Backlog"


def _validate_task_payload(data, instance=None):
    from .models import Task, Sprint, Milestone

    valid_item_types = {"Epic", "Story", "Task", "Bug", "Subtask"}
    item_type = data.get("item_type") if "item_type" in data else (getattr(instance, "item_type", None) or "Task")
    if item_type not in valid_item_types:
        raise ValidationError(
            f"Invalid item_type '{item_type}'. Must be one of: {', '.join(sorted(valid_item_types))}."
        )
    if "item_type" in data or instance is None:
        data["item_type"] = item_type

    for num_field, label in (("storyPoints", "Story Points"), ("estimatedHours", "Estimated Hours")):
        if num_field in data and data[num_field] not in (None, ""):
            try:
                val = float(data[num_field])
            except (TypeError, ValueError):
                raise ValidationError(f"{label} must be a valid number.")
            if val < 0:
                raise ValidationError(f"{label} must be 0 or greater.")

    start_raw = data.get("startDate") if "startDate" in data else getattr(instance, "startDate", None)
    end_raw = data.get("endDate") if "endDate" in data else getattr(instance, "endDate", None)
    start_d = _parse_iso_date(start_raw)
    end_d = _parse_iso_date(end_raw)
    if start_d and end_d and end_d < start_d:
        raise ValidationError("End Date cannot be earlier than Start Date.")

    def _extract_pk(v):
        if v is None or v == "":
            return None
        return v.id if hasattr(v, "id") else int(v)

    client_pk = _extract_pk(data.get("clientId_id") or data.get("clientId")) if ("clientId" in data or "clientId_id" in data) else getattr(instance, "clientId_id", None)
    proj_pk = _extract_pk(data.get("projectTypeId_id") or data.get("projectTypeId")) if ("projectTypeId" in data or "projectTypeId_id" in data) else getattr(instance, "projectTypeId_id", None)
    parent_pk = _extract_pk(data.get("parentTask_id") or data.get("parentTask")) if ("parentTask" in data or "parentTask_id" in data) else getattr(instance, "parentTask_id", None)

    if item_type == "Subtask" and not parent_pk:
        raise ValidationError("Parent Task is required when creating a Subtask.")

    if parent_pk:
        parent_obj = Task.objects.filter(pk=parent_pk, lifecycle_status=1).first()
        if not parent_obj:
            raise ValidationError("Selected Parent Task does not exist.")
        if client_pk and parent_obj.clientId_id and parent_obj.clientId_id != client_pk:
            raise ValidationError("Parent Task must belong to the same Client.")
        if proj_pk and parent_obj.projectTypeId_id and parent_obj.projectTypeId_id != proj_pk:
            raise ValidationError("Parent Task must belong to the same Project / Product.")

    sprint_pk = _extract_pk(data.get("sprintId_id") or data.get("sprintId")) if ("sprintId" in data or "sprintId_id" in data) else getattr(instance, "sprintId_id", None)
    if sprint_pk:
        sprint_obj = Sprint.objects.filter(pk=sprint_pk, status=1).first()
        if not sprint_obj:
            raise ValidationError("Selected Sprint does not exist.")
        if client_pk and sprint_obj.clientId_id and sprint_obj.clientId_id != client_pk:
            raise ValidationError("Sprint does not belong to the selected Client.")
        if proj_pk and sprint_obj.projectTypeId_id and sprint_obj.projectTypeId_id != proj_pk:
            raise ValidationError("Sprint does not belong to the selected Project / Product.")

    milestone_pk = _extract_pk(data.get("milestoneId_id") or data.get("milestoneId")) if ("milestoneId" in data or "milestoneId_id" in data) else getattr(instance, "milestoneId_id", None)
    if milestone_pk:
        ms_obj = Milestone.objects.filter(pk=milestone_pk, status_code=1).first()
        if not ms_obj:
            raise ValidationError("Selected Milestone does not exist.")
        if client_pk and ms_obj.clientId_id and ms_obj.clientId_id != client_pk:
            raise ValidationError("Milestone does not belong to the selected Client.")
        if proj_pk and ms_obj.projectTypeId_id and ms_obj.projectTypeId_id != proj_pk:
            raise ValidationError("Milestone does not belong to the selected Project / Product.")


# ============================================================================

@register_service("task")
class TaskService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return Q(lifecycle_status=1)

        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "task.all"):
            return Q(lifecycle_status=1)

        return Q(lifecycle_status=1, id__in=_visible_task_ids_for_user(context.user))

    def before_create(self, context, data):
        if not data.get("title") and data.get("name"):
            data["title"] = data.pop("name")
        if not data.get("title"):
            raise ValueError("Task title is required.")

        if "priority" in data and "priorityLevel" not in data:
            data["priorityLevel"] = data.pop("priority")
        if "stage" in data and "status" not in data:
            data["status"] = data.pop("stage")
        if "estimated_hours" in data and "estimatedHours" not in data:
            data["estimatedHours"] = data.pop("estimated_hours")

        if "followers" in data and isinstance(data["followers"], list):
            context.metadata["pending_followers"] = [
                int(f.get("id") or f.get("_id") or f) if isinstance(f, dict) else int(f)
                for f in data.pop("followers")
                if f is not None and f != ""
            ]
        _validate_task_payload(data, instance=None)

        from .models import Task, TaskKeyCounter
        from control_plane.models import Tenant

        tenant_id = (
            data.get("tenant_id")
            or getattr(context, "tenant_id", None)
            or getattr(getattr(context, "user", None), "tenant_id", None)
            or "default"
        )
        data["tenant_id"] = tenant_id

        prefix = (
            Tenant.objects.filter(tenant_id=tenant_id)
            .values_list("task_key_prefix", flat=True)
            .first()
            or "AXN"
        )
        if not re.match(r"^[A-Z0-9]{2,10}$", prefix):
            raise ValidationError("Tenant task_key_prefix must be 2-10 uppercase letters or digits.")

        # Lock per-tenant counter row (never whole table). Handle cold-start safely without InnoDB gap-lock deadlocks.
        import threading
        import time
        from contextlib import nullcontext
        from django.db import IntegrityError, OperationalError, connection

        if not hasattr(TaskService, "_sqlite_key_locks"):
            TaskService._sqlite_key_locks = {}
            TaskService._sqlite_meta_lock = threading.Lock()
        with TaskService._sqlite_meta_lock:
            sqlite_lock_ctx = TaskService._sqlite_key_locks.setdefault(tenant_id, threading.Lock())

        with sqlite_lock_ctx:
            for attempt in range(8):
                try:
                    with transaction.atomic():
                        counter = TaskKeyCounter.objects.select_for_update().filter(tenant_id=tenant_id).first()
                        if counter is None:
                            max_num = 0
                            for existing_key in Task.objects.filter(tenant_id=tenant_id).exclude(task_key__isnull=True).values_list("task_key", flat=True):
                                m = re.search(r"-(\d+)$", str(existing_key))
                                if m:
                                    max_num = max(max_num, int(m.group(1)))
                            try:
                                with transaction.atomic():
                                    TaskKeyCounter.objects.create(tenant_id=tenant_id, last_number=max_num)
                            except IntegrityError:
                                pass
                            counter = TaskKeyCounter.objects.select_for_update().get(tenant_id=tenant_id)
                        for existing_key in Task.objects.filter(tenant_id=tenant_id).exclude(task_key__isnull=True).values_list("task_key", flat=True):
                            m = re.search(r"-(\d+)$", str(existing_key))
                            if m and int(m.group(1)) > counter.last_number:
                                counter.last_number = int(m.group(1))
                        counter.last_number += 1
                        counter.save(update_fields=["last_number", "updated_at"])
                    break
                except OperationalError:
                    if attempt == 7:
                        raise
                    time.sleep(0.02 * (attempt + 1))
        data["task_key"] = f"{prefix}-{counter.last_number}"

        # Prevent circular self-parenting on create
        if data.get("parentTask_id") and data.get("parentTask_id") == counter.last_number:
            pass  # id is not assigned yet; ancestor walk runs on update

        data.pop("stageHistory", None)
        data.pop("statusComment", None)
        now_iso = timezone.now().isoformat()
        is_assigned = bool(data.get("assigneeId") or data.get("assigneeId_id"))
        initial_stage = data.get("status") or _resolve_default_task_status(is_assigned=is_assigned)
        data["stageHistory"] = [{
            "stage": initial_stage,
            "fromStage": None,
            "enteredAt": now_iso,
            "duration": 0,
            "changedBy": _actor_from_context(context),
        }]

        user = getattr(context, "user", None)
        if user and not data.get("createdBy") and not data.get("createdBy_id"):
            data["createdBy_id"] = user.id

        if data.get("linkedTicketId") or data.get("linkedTicketId_id"):
            if not _is_tickets_entitled(context):
                raise AuthorizationError(
                    "Cannot link a ticket because the 'tickets' module is not subscribed.",
                    code="MODULE_NOT_SUBSCRIBED",
                    status_code=403,
                )
            data["isFromTicket"] = True
            tck_id = data.get("linkedTicketId_id") or data.get("linkedTicketId")
            if isinstance(tck_id, (int, str)):
                try:
                    from tickets.models import Ticket
                    tck = Ticket.objects.filter(id=int(tck_id)).first()
                    if tck:
                        data["ticket_snapshot"] = {
                            "ticket_id": tck.ticket_id,
                            "title": tck.title,
                            "priority": getattr(tck, "priority", "Medium"),
                            "ticket_status": getattr(tck, "ticket_status", "Open"),
                        }
                except Exception:
                    pass

        data["status"] = initial_stage
        data["metaStatus"] = data.get("metaStatus", "active")
        data["lifecycle_status"] = 1
        return data

    def before_update(self, context, instance, data):
        context.metadata["prev_task_status"] = instance.status
        if not data.get("title") and data.get("name"):
            data["title"] = data.pop("name")
        if "priority" in data and "priorityLevel" not in data:
            data["priorityLevel"] = data.pop("priority")
        if "stage" in data and "status" not in data:
            data["status"] = data.pop("stage")
        if "estimated_hours" in data and "estimatedHours" not in data:
            data["estimatedHours"] = data.pop("estimated_hours")
        if "followers" in data and isinstance(data["followers"], list):
            context.metadata["pending_followers"] = [
                int(f.get("id") or f.get("_id") or f) if isinstance(f, dict) else int(f)
                for f in data.pop("followers")
                if f is not None and f != ""
            ]
        _validate_task_payload(data, instance=instance)
        # Resolve parent task id from any field alias sent by the client
        parent_id = data.get("parentTask_id") or data.get("parentTask") or data.get("parent_id")
        if data.get("linkedTicketId") or data.get("linkedTicketId_id"):
            if not _is_tickets_entitled(context):
                raise AuthorizationError(
                    "Cannot link a ticket because the 'tickets' module is not subscribed.",
                    code="MODULE_NOT_SUBSCRIBED",
                    status_code=403,
                )
            data["isFromTicket"] = True
            tck_id = data.get("linkedTicketId_id") or data.get("linkedTicketId")
            if isinstance(tck_id, (int, str)):
                try:
                    from tickets.models import Ticket
                    tck = Ticket.objects.filter(id=int(tck_id)).first()
                    if tck:
                        data["ticket_snapshot"] = {
                            "ticket_id": tck.ticket_id,
                            "title": tck.title,
                            "priority": getattr(tck, "priority", "Medium"),
                            "ticket_status": getattr(tck, "ticket_status", "Open"),
                        }
                except Exception:
                    pass
        elif instance.linkedTicketId_id and not instance.ticket_snapshot and _is_tickets_entitled(context):
            # Ensure existing linked tickets are backfilled into snapshot
            try:
                tck = instance.linkedTicketId
                data["ticket_snapshot"] = {
                    "ticket_id": tck.ticket_id,
                    "title": tck.title,
                    "priority": getattr(tck, "priority", "Medium"),
                    "ticket_status": getattr(tck, "ticket_status", "Open"),
                }
            except Exception:
                pass
        if parent_id is not None:
            parent_pk = parent_id.id if hasattr(parent_id, "id") else int(parent_id)
            if parent_pk == instance.id:
                raise ValidationError("A task cannot be its own parent.")
            from .models import Task
            visited = {instance.id}
            curr = parent_pk
            depth = 0
            while curr is not None:
                if curr in visited:
                    raise ValidationError("Circular parentTask dependency detected.")
                visited.add(curr)
                depth += 1
                if depth > 20:
                    raise ValidationError("Maximum task hierarchy depth (20) exceeded.")
                curr = Task.objects.filter(pk=curr).values_list("parentTask_id", flat=True).first()

        user = getattr(context, "user", None)
        is_superadmin = bool(
            getattr(context, "is_superadmin", False)
            or (user and getattr(user, "is_superadmin", False))
        )
        is_creator = bool(user and instance.createdBy_id == user.id)
        has_task_all = PolicyEngine.has_capability(context, "task.all")

        def _norm_pk(val):
            if val is None or val == "":
                return None
            return val.id if hasattr(val, "id") else int(val)

        assignee_changed = (
            ("assigneeId" in data or "assigneeId_id" in data)
            and _norm_pk(data.get("assigneeId_id") if "assigneeId_id" in data else data.get("assigneeId")) != instance.assigneeId_id
        )
        priority_changed = (
            "priorityLevel" in data
            and data.get("priorityLevel") != instance.priorityLevel
        )
        end_date_changed = False
        if "endDate" in data:
            incoming_end = _parse_iso_date(data.get("endDate"))
            existing_end = instance.endDate.date() if hasattr(instance.endDate, "date") else instance.endDate
            end_date_changed = incoming_end != existing_end

        if (assignee_changed or priority_changed or end_date_changed) and not (
            is_creator or is_superadmin or has_task_all
        ):
            raise AuthorizationError(
                "Only the task creator or an admin can change assignee, priority, or due date."
            )

        data.pop("stageHistory", None)
        status_comment = str(data.pop("statusComment", None) or "").strip()
        new_status = data.get("status")
        if new_status and new_status != instance.status:
            is_assignee = bool(
                user and (
                    instance.assigneeId_id == user.id
                    or instance.assignedTo.filter(pk=user.id).exists()
                )
            )
            flags = _get_task_workflow_flags()
            is_from_terminal = instance.status in flags["terminal_keys"]
            is_target_terminal = new_status in flags["terminal_keys"]
            is_reopen = is_from_terminal and not is_target_terminal
            is_from_reported_done = instance.status in flags["reported_done_keys"]
            is_send_back = is_from_reported_done or _is_send_back_via_mapping(instance.status, new_status)

            if is_reopen:
                if not is_creator and not is_superadmin:
                    raise AuthorizationError(
                        "Only the task creator or a superadmin can reopen a completed task."
                    )
                if not status_comment:
                    raise ValidationError(
                        "A comment is required when reopening a completed task."
                    )
            elif is_target_terminal:
                if not is_creator and not is_superadmin:
                    raise AuthorizationError(
                        "Only the task creator or a superadmin can approve and mark a task Done."
                    )
                if (
                    flags["reported_done_keys"]
                    and not is_from_reported_done
                    and not is_from_terminal
                    and not is_assignee
                    and not is_superadmin
                ):
                    raise ValidationError(
                        "Task can only be approved after the assignee reports it done."
                    )
            elif is_send_back:
                if not is_creator and not is_superadmin:
                    raise AuthorizationError(
                        "Only the task creator or a superadmin can approve or send back a task after it is reported done."
                    )
                if not status_comment:
                    raise ValidationError(
                        "A comment is required when sending a task back."
                    )
            else:
                if not is_assignee and not is_superadmin:
                    raise AuthorizationError(
                        "Only the assigned user can update task progress."
                    )

            history = list(instance.stageHistory or [])
            now = timezone.now()
            now_iso = now.isoformat()

            if history:
                last_entry = history[-1]
                entered_at_str = last_entry.get("enteredAt")
                if entered_at_str:
                    try:
                        entered_at = datetime.datetime.fromisoformat(entered_at_str)
                        if timezone.is_naive(entered_at):
                            entered_at = timezone.make_aware(entered_at)
                        duration_sec = int((now - entered_at).total_seconds())
                        last_entry["duration"] = max(0, duration_sec)
                    except Exception:
                        pass

            entry = {
                "stage": new_status,
                "fromStage": instance.status,
                "enteredAt": now_iso,
                "duration": 0,
                "changedBy": _actor_from_context(context),
            }
            if status_comment:
                entry["comment"] = status_comment
                context.metadata["pending_status_comment"] = status_comment
            if is_reopen:
                entry["reopened"] = True

            history.append(entry)
            data["stageHistory"] = history

            if is_target_terminal or new_status in ["Done", "Completed", "Closed"]:
                data["progress"] = 100

        return data

    def after_create(self, context, instance):
        from .models import CommentsThread, EmployeeTaskQueue
        from notifications.models import Notification

        # 1. Initialize empty comments thread
        CommentsThread.objects.get_or_create(taskId=instance, defaults={"comments": []})

        # 1b. Sync single assigneeId into legacy assignedTo M2M & apply pending followers
        if instance.assigneeId_id:
            instance.assignedTo.add(instance.assigneeId_id)
        pending_followers = context.metadata.pop("pending_followers", None)
        if pending_followers is not None:
            instance.followers.set(pending_followers)

        # 2. Enqueue into assignee's personal queue if assignee is present
        if instance.assigneeId:
            queue_obj, _ = EmployeeTaskQueue.objects.get_or_create(employeeId=instance.assigneeId, defaults={"queue": []})
            current_queue = list(queue_obj.queue or [])
            if instance.id not in current_queue:
                current_queue.append(instance.id)
                queue_obj.queue = current_queue
                queue_obj.save()

        # 3. Non-blocking side effects on commit
        def on_commit_task_side_effects():
            try:
                # Notify assignee
                if instance.assigneeId and instance.assigneeId != getattr(context, "user", None):
                    Notification.objects.create(
                        recipient=instance.assigneeId,
                        sender=getattr(context, "user", None),
                        type="task_assignment",
                        title=f"Task Assigned: [{instance.task_key}] {instance.title}",
                        message=f"You have been assigned to task {instance.task_key}",
                        path=f"/tasks/{instance.id}"
                    )
                # Sync linked ticket status if applicable
                if instance.linkedTicketId_id and not getattr(instance, "_skip_linked_sync", False) and _is_tickets_entitled(context):
                    from tickets.models import Ticket, TicketStatusHistory, TicketActivityLog
                    from tickets.services import TASK_TO_TICKET_STATUS
                    ticket = Ticket.objects.filter(id=instance.linkedTicketId_id).first()
                    if ticket:
                        target_status = TASK_TO_TICKET_STATUS.get(instance.status, "In Progress")
                        if instance.status in ("Backlogs", "To Do") and ticket.ticket_status == "Open":
                            target_status = "In Progress"
                        old_status = ticket.ticket_status
                        update_fields = []
                        if not ticket.linked_task_id:
                            ticket.linked_task = instance
                            update_fields.append("linked_task")
                        if old_status != target_status:
                            ticket.ticket_status = target_status
                            update_fields.append("ticket_status")
                        if update_fields:
                            ticket.save(update_fields=update_fields)
                        if old_status != target_status:
                            TicketStatusHistory.objects.create(
                                ticket=ticket,
                                from_status=old_status,
                                to_status=target_status,
                                changed_by=getattr(context, "user", None),
                                duration_seconds=0,
                            )
                            TicketActivityLog.objects.create(
                                ticket=ticket,
                                action="status_changed",
                                performed_by=getattr(context, "user", None),
                                details={"from_status": old_status, "to_status": target_status, "source": "task_created", "task_id": instance.id},
                            )
            except Exception:
                pass

        transaction.on_commit(on_commit_task_side_effects)
        return instance

    def after_update(self, context, instance):
        from notifications.models import Notification

        if instance.assigneeId_id:
            instance.assignedTo.set([instance.assigneeId_id])
        pending_followers = context.metadata.pop("pending_followers", None)
        if pending_followers is not None:
            instance.followers.set(pending_followers)

        prev_status = context.metadata.get("prev_task_status")
        status_changed = bool(prev_status and prev_status != instance.status)
        pending_status_comment = context.metadata.pop("pending_status_comment", None)
        if status_changed and pending_status_comment:
            from .models import CommentsThread
            actor = getattr(context, "user", None)
            actor_id = actor.id if actor and getattr(actor, "is_authenticated", False) else None
            thread, _ = CommentsThread.objects.get_or_create(taskId=instance, defaults={"comments": []})
            comments_list = list(thread.comments or [])
            comments_list.append({
                "id": str(uuid.uuid4()),
                "commentedBy": actor_id,
                "text": pending_status_comment,
                "createdAt": timezone.now().isoformat(),
                "type": "status_feedback",
            })
            thread.comments = comments_list
            thread.save(update_fields=["comments"])

        def on_commit_task_update():
            try:
                if status_changed and instance.linkedTicketId_id and not getattr(instance, "_skip_linked_sync", False) and _is_tickets_entitled(context):
                    from tickets.models import Ticket, TicketStatusHistory, TicketActivityLog
                    from tickets.services import TASK_TO_TICKET_STATUS
                    ticket = Ticket.objects.filter(id=instance.linkedTicketId_id).first()
                    target_status = TASK_TO_TICKET_STATUS.get(instance.status)
                    if ticket and target_status and ticket.ticket_status != target_status:
                        old_status = ticket.ticket_status
                        last_history = TicketStatusHistory.objects.filter(ticket=ticket).order_by("-id").first()
                        elapsed_sec = 0
                        if last_history and last_history.created_at:
                            elapsed_sec = max(0, int((timezone.now() - last_history.created_at).total_seconds()))

                        ticket.ticket_status = target_status
                        update_fields = ["ticket_status"]
                        if target_status in ("Resolved", "Completed") and not ticket.resolved_at:
                            ticket.resolved_at = timezone.now()
                            update_fields.append("resolved_at")
                        elif target_status == "Closed" and not ticket.closed_at:
                            ticket.closed_at = timezone.now()
                            update_fields.append("closed_at")
                        ticket.save(update_fields=update_fields)

                        TicketStatusHistory.objects.create(
                            ticket=ticket,
                            from_status=old_status,
                            to_status=target_status,
                            changed_by=getattr(context, "user", None),
                            duration_seconds=elapsed_sec,
                        )
                        TicketActivityLog.objects.create(
                            ticket=ticket,
                            action="status_changed",
                            performed_by=getattr(context, "user", None),
                            details={"from_status": old_status, "to_status": target_status, "source": "task_sync", "task_id": instance.id},
                        )

                # Notify followers (only if they can see the task)
                followers = list(instance.followers.all())
                sender = getattr(context, "user", None)
                for f in followers:
                    if f != sender and _can_user_see_task(f, instance):
                        Notification.objects.create(
                            recipient=f,
                            sender=sender,
                            type="task_update",
                            title=f"Task Updated: [{instance.task_key}]",
                            message=f"Task status changed to {instance.status}",
                            path=f"/tasks/{instance.id}"
                        )
            except Exception:
                pass

        transaction.on_commit(on_commit_task_update)
        return instance


# ============================================================================
# 5. TIME TRACKER SESSION SERVICE
# ============================================================================

@register_service("time_tracker_session")
class TimeTrackerSessionService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return Q(lifecycle_status=1)
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "time_tracker_session.all"):
            return Q(lifecycle_status=1)
        return Q(userId=context.user, lifecycle_status=1)

    def get_forbidden_fields(self, context):
        if getattr(context, "is_superadmin", False):
            return []
        if getattr(context, "action", "") == "create":
            return []
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "time_tracker_session.all"):
            return []
        return ["employeeHourlyRate", "productionCost", "employee_hourly_rate", "production_cost"]

    def after_read(self, context, data):
        if getattr(context, "is_superadmin", False):
            return data
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "time_tracker_session.all"):
            return data
        hidden = ("employeeHourlyRate", "productionCost", "employee_hourly_rate", "production_cost")
        if isinstance(data, dict):
            for k in hidden:
                data.pop(k, None)
        elif isinstance(data, list):
            for row in data:
                if isinstance(row, dict):
                    for k in hidden:
                        row.pop(k, None)
        return data

    def _derive_hourly_rate(self, user_id):
        from decimal import Decimal, ROUND_HALF_UP
        try:
            from payroll.models import SalaryStructure
            ss = SalaryStructure.objects.filter(employee_id=user_id, status=1).order_by("-version").first()
            if ss and ss.ctc:
                return (Decimal(ss.ctc) / Decimal("1920")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        except Exception:
            pass
        return Decimal("0.00")

    def before_create(self, context, data):
        _require_tasks_feature(context, "time_tracker")
        task_ref = data.get("taskId") or data.get("taskId_id")
        if not task_ref:
            raise ValidationError("TimeTrackerSession requires a valid taskId.")
        task_id = task_ref.id if hasattr(task_ref, "id") else task_ref

        from .models import Task, TimeTrackerSession

        user = getattr(context, "user", None)
        user_id = getattr(user, "id", None) if user else None
        if not user_id:
            raise ValidationError("TimeTrackerSession requires an authenticated user.")
        data["userId_id"] = user_id

        task = Task.objects.filter(id=task_id).first()
        if task:
            if not data.get("projectId") and not data.get("projectId_id") and task.projectTypeId:
                data["projectId_id"] = task.projectTypeId_id
            if not data.get("clientId") and not data.get("clientId_id") and task.clientId:
                data["clientId_id"] = task.clientId_id
            if not data.get("deliveryStageAtStart"):
                data["deliveryStageAtStart"] = task.deliveryStage or task.status

        # Auto-pause/stop any currently active sessions for this user
        active_sessions = TimeTrackerSession.objects.filter(
            userId_id=user_id,
            status="active",
            lifecycle_status=1
        )
        now = timezone.now()
        for session in active_sessions:
            session.status = "paused"
            pauses = list(session.pauses or [])
            pauses.append({"pausedAt": now.isoformat(), "resumedAt": None, "duration": 0})
            session.pauses = pauses
            session.save()

        # Server is source of truth: ignore client-sent startTime, employeeHourlyRate, productionCost
        from decimal import Decimal
        data["startTime"] = now
        data["employeeHourlyRate"] = self._derive_hourly_rate(user_id)
        data["productionCost"] = Decimal("0.00")
        data["status"] = "active"
        data["lifecycle_status"] = 1
        return data

    def before_update(self, context, instance, data):
        _require_tasks_feature(context, "time_tracker")
        new_status = data.get("status")
        now = timezone.now()

        if new_status == "paused" and instance.status == "active":
            pauses = list(instance.pauses or [])
            pauses.append({"pausedAt": now.isoformat(), "resumedAt": None, "duration": 0})
            data["pauses"] = pauses

        elif new_status == "active" and instance.status == "paused":
            pauses = list(instance.pauses or [])
            if pauses and pauses[-1].get("resumedAt") is None:
                paused_at_str = pauses[-1].get("pausedAt")
                if paused_at_str:
                    try:
                        paused_at = datetime.datetime.fromisoformat(paused_at_str)
                        if timezone.is_naive(paused_at):
                            paused_at = timezone.make_aware(paused_at)
                        pause_sec = int((now - paused_at).total_seconds())
                        pauses[-1]["resumedAt"] = now.isoformat()
                        pauses[-1]["duration"] = max(0, pause_sec)
                    except Exception:
                        pass
            data["pauses"] = pauses

        elif new_status in ["completed", "stopped"] and instance.status != "completed":
            data["endTime"] = now
            start = instance.startTime
            gross_seconds = int((now - start).total_seconds()) if start else 0

            # Calculate total paused duration
            total_pause_sec = 0
            pauses = list(data.get("pauses", instance.pauses or []))
            for p in pauses:
                total_pause_sec += p.get("duration", 0)

            net_worked_seconds = max(0, gross_seconds - total_pause_sec)
            data["duration"] = net_worked_seconds

            data.pop("employeeHourlyRate", None)
            data.pop("employee_hourly_rate", None)
            data.pop("productionCost", None)
            data.pop("production_cost", None)
            from decimal import Decimal, ROUND_HALF_UP
            rate = Decimal(str(instance.employeeHourlyRate or "0.00"))
            if rate > Decimal("0.00"):
                data["productionCost"] = (
                    (Decimal(net_worked_seconds) / Decimal("3600")) * rate
                ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        return data

    def after_create(self, context, instance):
        from .models import Task
        Task.objects.filter(id=instance.taskId_id).update(
            activeJobSessionId=instance.id
        )
        task = Task.objects.filter(id=instance.taskId_id).first()
        if task and task.status in ["Backlogs", "To Do"]:
            task.status = "In Progress"
            task.save()
        return instance

    def after_update(self, context, instance):
        from .models import Task, TimeTrackerSession
        if instance.status in ["completed", "stopped"]:
            Task.objects.filter(id=instance.taskId_id, activeJobSessionId=instance.id).update(
                activeJobSessionId=None
            )
            # Recompute total actualHours on commit
            def on_commit_update_actual_hours():
                try:
                    total_sec = TimeTrackerSession.objects.filter(
                        taskId_id=instance.taskId_id,
                        status__in=["completed", "stopped"],
                        lifecycle_status=1
                    ).aggregate(total=models.Sum("duration"))["total"] or 0
                    Task.objects.filter(id=instance.taskId_id).update(
                        actualHours=round(total_sec / 3600.0, 2)
                    )
                except Exception:
                    pass

            transaction.on_commit(on_commit_update_actual_hours)
        return instance


# ============================================================================
# 6. EMPLOYEE TASK QUEUE SERVICE
# ============================================================================

@register_service("employee_task_queue")
class EmployeeTaskQueueService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return Q(status=1)
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "employee_task_queue.all"):
            return Q(status=1)
        user = context.user
        return Q(status=1) & (
            Q(employeeId=user)
            | Q(employeeId__professionalInfo__reporting_manager=user)
            | Q(employeeId__professionalInfo__team_lead=user)
        )

    def before_create(self, context, data):
        _require_tasks_feature(context, "task_queue")
        return data

    def before_update(self, context, instance, data):
        _require_tasks_feature(context, "task_queue")
        new_queue = data.get("queue")
        if new_queue is not None:
            # Deduplicate preserving order
            seen = set()
            deduped = []
            for item in new_queue:
                if item not in seen:
                    seen.add(item)
                    deduped.append(item)
            data["queue"] = deduped
        return data


# ============================================================================
# 7. EMPLOYEE TASK QUEUE REQUEST SERVICE
# ============================================================================

@register_service("employee_task_queue_request")
class EmployeeTaskQueueRequestService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return Q(lifecycle_status=1)
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "employee_task_queue_request.all"):
            return Q(lifecycle_status=1)
        user = context.user
        return Q(lifecycle_status=1) & (
            Q(employeeId=user)
            | Q(employeeId__professionalInfo__reporting_manager=user)
            | Q(employeeId__professionalInfo__team_lead=user)
        )

    def before_create(self, context, data):
        _require_tasks_feature(context, "task_queue")
        if not data.get("taskId") and not data.get("taskId_id"):
            raise ValueError("taskId is required for task queue request.")
        user = getattr(context, "user", None)
        if user and not data.get("employeeId") and not data.get("employeeId_id"):
            data["employeeId_id"] = user.id
        data["status"] = "Pending"
        return data


# ============================================================================
# 8. COMMENTS THREAD SERVICE
# ============================================================================

@register_service("comments_thread")
class CommentsThreadService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return Q(status=1)
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "comments_thread.all") or PolicyEngine.has_capability(context, "task.all"):
            return Q(status=1)
        return Q(status=1, taskId_id__in=_visible_task_ids_for_user(context.user))

    def before_create(self, context, data):
        _require_tasks_feature(context, "time_tracker")
        task_ref = data.get("taskId") or data.get("taskId_id")
        if task_ref:
            from .models import Task
            tid = task_ref.id if hasattr(task_ref, "id") else task_ref
            task = Task.objects.filter(pk=tid, lifecycle_status=1).first()
            if task and not _can_user_see_task(context.user, task) and not getattr(context, "is_superadmin", False):
                raise AuthorizationError("Not authorized to comment on this task.", code="FORBIDDEN", status_code=403)
        return data

    def before_update(self, context, instance, data):
        if not getattr(context, "is_superadmin", False) and not _can_user_see_task(context.user, instance.taskId):
            raise AuthorizationError("Not authorized to comment on this task.", code="FORBIDDEN", status_code=403)
        incoming_comments = data.get("comments")
        if incoming_comments is not None:
            now_iso = timezone.now().isoformat()
            user = getattr(context, "user", None)
            for c in incoming_comments:
                if not c.get("id"):
                    c["id"] = str(uuid.uuid4())
                if not c.get("createdAt"):
                    c["createdAt"] = now_iso
                if not c.get("userId") and user:
                    c["userId"] = user.id
            data["comments"] = incoming_comments
        return data

    def after_update(self, context, instance):
        from notifications.models import Notification
        from users.models import User

        def on_commit_notify_mentions():
            try:
                comments = instance.comments or []
                if not comments:
                    return
                latest_comment = comments[-1]
                text = latest_comment.get("text", "")
                mentioned_usernames = re.findall(r"@([a-zA-Z0-9_\.]+)", text)
                if mentioned_usernames:
                    users_to_notify = User.objects.filter(username__in=mentioned_usernames)
                    sender = getattr(context, "user", None)
                    for user in users_to_notify:
                        if user != sender and _can_user_see_task(user, instance.taskId):
                            Notification.objects.create(
                                recipient=user,
                                sender=sender,
                                type="comment_mention",
                                title=f"Mentioned in Task #{instance.taskId_id}",
                                message=f"{sender.username if sender else 'Someone'} mentioned you in a task comment.",
                                path=f"/tasks/{instance.taskId_id}"
                            )
            except Exception:
                pass

        transaction.on_commit(on_commit_notify_mentions)
        return instance


# ============================================================================
# 9. TODO SERVICE
# ============================================================================

@register_service("todo")
class TodoService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        # Todos are private to their owner for everyone, including admins
        return Q(employeeId=context.user, status=1)

    def after_read(self, context, data):
        uid = getattr(context.user, "id", None)
        if not uid:
            return [] if isinstance(data, list) else data
        def _is_owner(row):
            if not isinstance(row, dict):
                return True
            emp = row.get("employeeId_id") or row.get("employeeId")
            if isinstance(emp, dict):
                emp = emp.get("id")
            return emp == uid
        if isinstance(data, list):
            return [r for r in data if _is_owner(r)]
        if isinstance(data, dict) and not _is_owner(data):
            if getattr(context, "record_id", None) or getattr(context, "id", None):
                raise AuthorizationError("Todos are private to their owner.", code="FORBIDDEN", status_code=403)
        return data

    def before_create(self, context, data):
        if not data.get("text"):
            raise ValueError("Todo text is required.")
        user = getattr(context, "user", None)
        if user and getattr(user, "id", None):
            data["employeeId_id"] = user.id
        else:
            raise ValueError("employeeId is required.")
        return data

    def before_update(self, context, instance, data):
        if instance.employeeId_id != getattr(context.user, "id", None):
            raise AuthorizationError("Todos are private to their owner.", code="FORBIDDEN", status_code=403)
        return data

    def before_delete(self, context, instance):
        if instance.employeeId_id != getattr(context.user, "id", None):
            raise AuthorizationError("Todos are private to their owner.", code="FORBIDDEN", status_code=403)


# ============================================================================
# 10. DAILY ACTIVITY SERVICE
# ============================================================================

@register_service("daily_activity")
class DailyActivityService(BaseService):
    def check_permission(self, context):
        return _standard_check_permission(context)

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q(lifecycle_status=1)

        from populate_core.policy.engine import PolicyEngine
        # Only explicit .all capability grants org-wide access (never .read)
        if PolicyEngine.has_capability(context, "daily_activity.all"):
            return models.Q(lifecycle_status=1)

        user = context.user
        return models.Q(lifecycle_status=1) & (
            models.Q(user=user)
            | models.Q(assigned_to=user)
            | models.Q(user__professionalInfo__reporting_manager=user)
            | models.Q(user__professionalInfo__team_lead=user)
        )

    def before_create(self, context, data):
        _require_tasks_feature(context, "daily_activity")
        target_user = data.get("user") or data.get("user_id")

        from populate_core.policy.engine import PolicyEngine
        has_manage = context.is_superadmin or PolicyEngine.has_capability(context, "daily_activity.create")

        if not has_manage or not target_user:
            data["user_id"] = context.user.id
        else:
            data["user_id"] = target_user if not hasattr(target_user, "id") else target_user.id

        if not data.get("activity"):
            raise ValueError("activity description is required.")

        data["date"] = data.get("date") or timezone.now().date()
        data["status"] = data.get("status", "Pending")
        data["meta_status"] = data.get("meta_status", "active")
        data["lifecycle_status"] = 1
        return data

    def before_update(self, context, instance, data):
        _require_tasks_feature(context, "daily_activity")
        return data
