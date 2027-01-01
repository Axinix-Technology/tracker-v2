from decimal import Decimal
import logging
import re
from django.db import models, transaction
from django.db.models import Q
from django.utils import timezone
from populate_core.registry import BaseService, register_service
from populate_core.response.exceptions import AuthorizationError, ValidationError, NotFoundError

logger = logging.getLogger("system.services")


# ============================================================================
# 1. STATUS CONFIG SERVICE
# ============================================================================

@register_service("status_config")
class StatusConfigService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        if context.action in ("read", "report", "statistics", "aggregate"):
            return True
        return None

    def get_policy_scope(self, context):
        return Q(status=1)

    @staticmethod
    def sync_tasks_create_mapping():
        """Auto-map matching 'tasks' statuses to 'tasks_create' statuses in active StatusMapping."""
        from .models import StatusConfig, StatusMapping

        tasks_cfg = StatusConfig.objects.filter(model_name="tasks", status=1).first()
        create_cfg = StatusConfig.objects.filter(model_name="tasks_create", status=1).first()
        mapping = StatusMapping.objects.filter(
            source_model="tasks", target_model="tasks_create", is_active=True
        ).first()
        if not tasks_cfg or not create_cfg or not mapping:
            return False

        def _norm(val):
            return re.sub(r"[\s_-]+", "", str(val or "").strip().lower())

        target_statuses = create_cfg.workflow_statuses or []
        valid_target_keys = {t.get("key") for t in target_statuses if isinstance(t, dict) and t.get("key")}
        norm_to_target = {}
        for t in target_statuses:
            if not isinstance(t, dict) or not t.get("key"):
                continue
            for candidate in (t.get("key"), t.get("label")):
                nk = _norm(candidate)
                if nk and nk not in norm_to_target:
                    norm_to_target[nk] = t["key"]

        existing_by_source = {
            r.get("sourceStatus"): r
            for r in (mapping.mappings or [])
            if isinstance(r, dict) and r.get("sourceStatus")
        }

        updated = []
        for s in (tasks_cfg.workflow_statuses or []):
            if not isinstance(s, dict) or not s.get("key"):
                continue
            src_key = s["key"]
            matched_tgt = norm_to_target.get(_norm(src_key)) or norm_to_target.get(_norm(s.get("label")))
            prev_rule = existing_by_source.get(src_key)
            if matched_tgt:
                rule = {"sourceStatus": src_key, "targetStatus": matched_tgt}
                if prev_rule and prev_rule.get("targetStatus") == matched_tgt and prev_rule.get("isDefaultTarget"):
                    rule["isDefaultTarget"] = True
                updated.append(rule)
            elif prev_rule and prev_rule.get("targetStatus") in valid_target_keys:
                updated.append(prev_rule)

        mapping.mappings = updated
        mapping.save(update_fields=["mappings", "updated_at"])
        return True

    def after_create(self, context, instance):
        if instance.model_name in ("tasks", "tasks_create"):
            self.sync_tasks_create_mapping()

    def after_update(self, context, instance):
        if instance.model_name in ("tasks", "tasks_create"):
            self.sync_tasks_create_mapping()


# ============================================================================
# 2. STATUS MAPPING SERVICE
# ============================================================================

@register_service("status_mapping")
class StatusMappingService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        if context.action in ("read", "report", "statistics", "aggregate"):
            return True
        return None

    def get_policy_scope(self, context):
        return Q(is_active=True)


# ============================================================================
# 3. EMAIL CONFIG SERVICE
# ============================================================================

@register_service("email_config")
class EmailConfigService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_forbidden_fields(self, context):
        # Never project outbound SMTP password in any API read response
        return ["password"]

    def before_create(self, context, data):
        if not data.get("host"):
            raise ValueError("host is required for email config.")
        if not data.get("from_email"):
            raise ValueError("from_email is required for email config.")

        if "password" in data:
            data["password"] = str(data["password"]).strip()
        data["status"] = 1
        return data

    def before_update(self, context, instance, data):
        if "password" in data:
            data["password"] = str(data["password"]).strip()
        return data


# ============================================================================
# 4. SERVICE PROVIDER SERVICE
# ============================================================================

@register_service("service_provider")
class ServiceProviderService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        if context.action in ("read", "report", "statistics", "aggregate"):
            return True
        return None

    def get_policy_scope(self, context):
        return Q(lifecycle_status=1, status="Active")

    def before_create(self, context, data):
        if not data.get("name"):
            raise ValueError("name is required for service provider.")
        data["status"] = data.get("status", "Active")
        data["lifecycle_status"] = 1
        return data


# ============================================================================
# 5. RELEASE NOTE SERVICE
# ============================================================================

@register_service("release_note")
class ReleaseNoteService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True

        # Public and internal users can view published release notes
        if context.action in ("read", "report", "statistics", "aggregate"):
            return True

        # Allow authenticated users to mark release note as seen
        if context.action == "update" and getattr(context.user, "is_authenticated", False):
            if "mark_seen" in getattr(context, "body", {}):
                return True

        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "release_note.manage") or PolicyEngine.has_capability(context, "release_note.all"):
            return Q(lifecycle_status=1)
        return Q(lifecycle_status=1, is_published=True)

    def before_create(self, context, data):
        from .models import ReleaseNote

        if not data.get("version"):
            raise ValueError("version is required for release note.")
        if not data.get("title"):
            raise ValueError("title is required for release note.")

        # If marked is_latest, clear is_latest from all previous notes
        if data.get("is_latest") is True:
            ReleaseNote.objects.filter(is_latest=True).update(is_latest=False)

        data["created_by_id"] = getattr(context.user, "id", None)
        data["meta_status"] = "active"
        data["lifecycle_status"] = 1
        return data

    def before_update(self, context, instance, data):
        from .models import ReleaseNote

        if data.get("is_latest") is True and not instance.is_latest:
            ReleaseNote.objects.filter(is_latest=True).exclude(id=instance.id).update(is_latest=False)

        # Mark release note seen by current user
        mark_seen = data.pop("mark_seen", None)
        if mark_seen and getattr(context.user, "is_authenticated", False):
            seen_entries = list(instance.seen_by or [])
            if not any(s.get("employeeId") == context.user.id for s in seen_entries):
                seen_entries.append({
                    "employeeId": context.user.id,
                    "viewedAt": timezone.now().isoformat()
                })
            data["seen_by"] = seen_entries

        return data


# ============================================================================
# 6. RESOURCE SERVICE (CANONICAL CATALOG)
# ============================================================================

@register_service("resource")
class ResourceService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        if context.action in ("read", "report", "statistics", "aggregate"):
            return True
        return None

    def get_policy_scope(self, context):
        return Q(is_active=True, lifecycle_status=1)

    def before_create(self, context, data):
        if not data.get("key"):
            raise ValueError("key is required for resource catalog.")
        if not data.get("display_name"):
            raise ValueError("display_name is required for resource catalog.")
        data["key"] = str(data["key"]).strip().lower()
        data["is_active"] = data.get("is_active", True)
        data["lifecycle_status"] = 1
        return data


# ============================================================================
# 7. WORKFLOW SERVICE (MULTI-STEP APPROVAL ENGINE)
# ============================================================================

@register_service("workflow")
class WorkflowService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_policy_scope(self, context):
        return Q(lifecycle_status=1)

    def before_create(self, context, data):
        if not data.get("name"):
            raise ValueError("name is required for workflow.")
        if not data.get("model_name"):
            raise ValueError("model_name is required for workflow.")
        if not data.get("trigger_type"):
            raise ValueError("trigger_type is required for workflow.")

        data["created_by_id"] = getattr(context.user, "id", None)
        data["is_active"] = data.get("is_active", True)
        data["lifecycle_status"] = 1
        return data


# ============================================================================
# 8. PRODUCT SERVICE (PRODUCT CATALOG)
# ============================================================================

@register_service("product")
class ProductService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        if context.action in ("read", "report", "statistics", "aggregate"):
            return True
        return None

    def get_policy_scope(self, context):
        return Q(is_active=True, lifecycle_status=1)

    def before_create(self, context, data):
        if not data.get("name"):
            raise ValueError("name is required for product.")
        if not data.get("code"):
            raise ValueError("code is required for product.")

        data["code"] = str(data["code"]).strip().upper()
        data["is_active"] = data.get("is_active", True)


@register_service("capability")
class CapabilityService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        if context.action in ("read", "report", "statistics", "aggregate"):
            return True
        return None

    def get_policy_scope(self, context):
        return Q(status=1)

    @staticmethod
    def sync_tasks_create_mapping():
        """Auto-map matching 'tasks' statuses to 'tasks_create' statuses in active StatusMapping."""
        from .models import StatusConfig, StatusMapping

        tasks_cfg = StatusConfig.objects.filter(model_name="tasks", status=1).first()
        create_cfg = StatusConfig.objects.filter(model_name="tasks_create", status=1).first()
        mapping = StatusMapping.objects.filter(
            source_model="tasks", target_model="tasks_create", is_active=True
        ).first()
        if not tasks_cfg or not create_cfg or not mapping:
            return False

        def _norm(val):
            return re.sub(r"[\s_-]+", "", str(val or "").strip().lower())

        target_statuses = create_cfg.workflow_statuses or []
        valid_target_keys = {t.get("key") for t in target_statuses if isinstance(t, dict) and t.get("key")}
        norm_to_target = {}
        for t in target_statuses:
            if not isinstance(t, dict) or not t.get("key"):
                continue
            for candidate in (t.get("key"), t.get("label")):
                nk = _norm(candidate)
                if nk and nk not in norm_to_target:
                    norm_to_target[nk] = t["key"]

        existing_by_source = {
            r.get("sourceStatus"): r
            for r in (mapping.mappings or [])
            if isinstance(r, dict) and r.get("sourceStatus")
        }

        updated = []
        for s in (tasks_cfg.workflow_statuses or []):
            if not isinstance(s, dict) or not s.get("key"):
                continue
            src_key = s["key"]
            matched_tgt = norm_to_target.get(_norm(src_key)) or norm_to_target.get(_norm(s.get("label")))
            prev_rule = existing_by_source.get(src_key)
            if matched_tgt:
                rule = {"sourceStatus": src_key, "targetStatus": matched_tgt}
                if prev_rule and prev_rule.get("targetStatus") == matched_tgt and prev_rule.get("isDefaultTarget"):
                    rule["isDefaultTarget"] = True
                updated.append(rule)
            elif prev_rule and prev_rule.get("targetStatus") in valid_target_keys:
                updated.append(prev_rule)

        mapping.mappings = updated
        mapping.save(update_fields=["mappings", "updated_at"])
        return True

    def after_create(self, context, instance):
        if instance.model_name in ("tasks", "tasks_create"):
            self.sync_tasks_create_mapping()

    def after_update(self, context, instance):
        if instance.model_name in ("tasks", "tasks_create"):
            self.sync_tasks_create_mapping()

    def before_create(self, context, data):
        data["status"] = data.get("status", 1)
        return data


@register_service("sidebar")
class SidebarService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        if context.action in ("read", "report", "statistics", "aggregate"):
            return True
        return None

    def get_policy_scope(self, context):
        return Q(status=1)

    @staticmethod
    def sync_tasks_create_mapping():
        """Auto-map matching 'tasks' statuses to 'tasks_create' statuses in active StatusMapping."""
        from .models import StatusConfig, StatusMapping

        tasks_cfg = StatusConfig.objects.filter(model_name="tasks", status=1).first()
        create_cfg = StatusConfig.objects.filter(model_name="tasks_create", status=1).first()
        mapping = StatusMapping.objects.filter(
            source_model="tasks", target_model="tasks_create", is_active=True
        ).first()
        if not tasks_cfg or not create_cfg or not mapping:
            return False

        def _norm(val):
            return re.sub(r"[\s_-]+", "", str(val or "").strip().lower())

        target_statuses = create_cfg.workflow_statuses or []
        valid_target_keys = {t.get("key") for t in target_statuses if isinstance(t, dict) and t.get("key")}
        norm_to_target = {}
        for t in target_statuses:
            if not isinstance(t, dict) or not t.get("key"):
                continue
            for candidate in (t.get("key"), t.get("label")):
                nk = _norm(candidate)
                if nk and nk not in norm_to_target:
                    norm_to_target[nk] = t["key"]

        existing_by_source = {
            r.get("sourceStatus"): r
            for r in (mapping.mappings or [])
            if isinstance(r, dict) and r.get("sourceStatus")
        }

        updated = []
        for s in (tasks_cfg.workflow_statuses or []):
            if not isinstance(s, dict) or not s.get("key"):
                continue
            src_key = s["key"]
            matched_tgt = norm_to_target.get(_norm(src_key)) or norm_to_target.get(_norm(s.get("label")))
            prev_rule = existing_by_source.get(src_key)
            if matched_tgt:
                rule = {"sourceStatus": src_key, "targetStatus": matched_tgt}
                if prev_rule and prev_rule.get("targetStatus") == matched_tgt and prev_rule.get("isDefaultTarget"):
                    rule["isDefaultTarget"] = True
                updated.append(rule)
            elif prev_rule and prev_rule.get("targetStatus") in valid_target_keys:
                updated.append(prev_rule)

        mapping.mappings = updated
        mapping.save(update_fields=["mappings", "updated_at"])
        return True

    def after_create(self, context, instance):
        if instance.model_name in ("tasks", "tasks_create"):
            self.sync_tasks_create_mapping()

    def after_update(self, context, instance):
        if instance.model_name in ("tasks", "tasks_create"):
            self.sync_tasks_create_mapping()

    def before_create(self, context, data):
        data["status"] = data.get("status", 1)
        return data
        data["lifecycle_status"] = 1
        return data


# ============================================================================
# 9. WEBSITE INQUIRY SERVICE (EXTERNAL WEBSITE -> CRM LEAD BRIDGE)
# ============================================================================

@register_service("website_inquiry")
class WebsiteInquiryService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True

        req = getattr(context, "request", None)
        integration = getattr(req, "external_integration", None) if req else None

        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            if context.action == "create":
                if integration and not integration.crm_inquiries_enabled:
                    return False
                return True
            return False

        return None

    def get_policy_scope(self, context):
        return Q()

    def before_create(self, context, data):
        from django.core.cache import cache
        from django.core.exceptions import ValidationError as DjangoValidationError
        from django.core.validators import validate_email

        full_name = str(data.get("full_name") or "").strip()
        email = str(data.get("email") or "").strip().lower()
        phone = str(data.get("phone") or "").strip()
        message = str(data.get("message") or "").strip()

        if not full_name:
            raise ValueError("full_name is required for website_inquiry.")
        if not email:
            raise ValueError("email is required for website_inquiry.")
        try:
            validate_email(email)
        except DjangoValidationError:
            raise ValueError("A valid email address is required for website_inquiry.")
        if not message and not phone:
            raise ValueError("message or phone is required for website_inquiry.")

        # Enforce length caps to prevent oversized payload abuse
        data["full_name"] = full_name[:128]
        data["email"] = email[:254]
        data["phone"] = phone[:32] if phone else None
        data["message"] = (message or "Demo request from website.")[:2000]
        if data.get("company"):
            data["company"] = str(data["company"]).strip()[:255]

        req = getattr(context, "request", None)
        is_authenticated = bool(getattr(context, "user", None) and getattr(context.user, "is_authenticated", False))

        # Server-side rate limiting for unauthenticated public submissions
        if not is_authenticated and req is not None:
            forwarded = req.META.get("HTTP_X_FORWARDED_FOR", "")
            client_ip = (forwarded.split(",")[0].strip() if forwarded else req.META.get("REMOTE_ADDR", "unknown"))
            ip_key = f"inquiry_rl_ip:{client_ip}"
            email_key = f"inquiry_rl_email:{email}"

            ip_count = cache.get(ip_key, 0)
            email_count = cache.get(email_key, 0)
            if ip_count >= 5 or email_count >= 3:
                raise ValueError("Too many inquiries submitted. Please wait before trying again.")
            cache.set(ip_key, ip_count + 1, timeout=900)       # 5 per IP / 15 min
            cache.set(email_key, email_count + 1, timeout=3600)  # 3 per email / 1 hour

        integration = getattr(req, "external_integration", None) if req else None
        if integration and not data.get("source_website"):
            data["source_website"] = integration.website_base_url

        # Never allow unauthenticated callers to spoof status or internal CRM fields
        if not is_authenticated:
            data["status"] = "New"
            data.pop("linked_contact_id", None)
            data.pop("notes", None)
        else:
            data["status"] = data.get("status", "New")

        return data

    def after_create(self, context, instance):
        req = getattr(context, "request", None)
        integration = getattr(req, "external_integration", None) if req else None

        # Only ingest into crm.Contact if tenant is subscribed to `crm` / `crm_billing`
        crm_entitled = False
        try:
            from control_plane.licensing import LicenseEnforcement
            from control_plane.models import Tenant
            from control_plane.registry import is_model_entitled

            tenant = getattr(integration, "tenant", None) if integration is not None else None
            if tenant is None:
                tid = getattr(context, "tenant_id", None)
                if tid:
                    tenant = Tenant.objects.using("default").filter(tenant_id=tid).first()
            if tenant is not None:
                state = LicenseEnforcement.evaluate_license_state(tenant)
                crm_entitled = is_model_entitled("contact", state.get("enabled_modules") or [])
        except Exception:
            crm_entitled = False

        if not crm_entitled:
            return instance

        try:
            from crm.models import Contact
            parts = str(instance.full_name or "").strip().split(None, 1)
            first_name = parts[0] if parts else "Lead"
            last_name = parts[1] if len(parts) > 1 else ""
            lead_source = (
                integration.default_lead_source
                if integration and integration.default_lead_source
                else "External Website"
            )
            note_lines = [
                f"Source: {instance.source_website or lead_source}",
                f"Industry: {instance.industry or 'N/A'}",
                f"Service: {instance.service_needed or 'N/A'}",
                f"Budget: {instance.budget or 'N/A'}",
                f"Requirements: {instance.message}",
            ]
            contact = Contact.objects.create(
                first_name=first_name,
                last_name=last_name,
                company_name=instance.company or "",
                email=instance.email,
                phone=instance.phone or "",
                source=lead_source,
                status="New",
                notes="\n".join(note_lines),
                meta_status="active",
                lifecycle_status=1,
            )
            instance.linked_contact_id = contact.id
            instance.save(update_fields=["linked_contact_id", "updated_at"])
        except Exception as exc:
            logger.warning("Could not auto-create CRM Contact for WebsiteInquiry #%s: %s", instance.id, exc)

        if integration:
            try:
                from control_plane.models import ExternalIntegration
                ExternalIntegration.objects.using("default").filter(pk=integration.pk).update(
                    total_inquiries_received=models.F("total_inquiries_received") + 1,
                    last_sync_at=timezone.now(),
                )
            except Exception as exc:
                logger.warning("Failed updating integration inquiry stats: %s", exc)


@register_service("access_policy")
class AccessPolicyService(BaseService):
    """Canonicalize model_name and invalidate PolicyEngine cache on AccessPolicy mutations."""

    @staticmethod
    def _canonicalize_model_name(data):
        if isinstance(data, dict) and data.get("model_name"):
            from populate_core.registry.model_registry import ModelRegistry
            raw_m = str(data["model_name"]).lower().strip()
            data["model_name"] = ModelRegistry._aliases.get(raw_m, raw_m)
        return data

    @staticmethod
    def _clear_policy_cache():
        from populate_core.policy.engine import PolicyEngine
        from users.signals import bump_context_version
        PolicyEngine.clear_cache()
        bump_context_version("global")

    def before_create(self, context, data):
        return self._canonicalize_model_name(data)

    def before_update(self, context, instance, data):
        return self._canonicalize_model_name(data)

    def after_create(self, context, instance):
        self._clear_policy_cache()
        return instance

    def after_update(self, context, instance):
        self._clear_policy_cache()
        return instance

    def after_delete(self, context, instance):
        self._clear_policy_cache()
        return instance



