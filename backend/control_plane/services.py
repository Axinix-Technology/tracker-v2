import logging
from django.db import models
from django.db.models import Q
from django.utils import timezone
from populate_core.registry import BaseService, register_service
from populate_core.response.exceptions import AuthorizationError, ValidationError, NotFoundError

logger = logging.getLogger("control_plane.services")


# ============================================================================
# 1. TENANT SERVICE
# ============================================================================

@register_service("tenant")
class TenantService(BaseService):
    def check_permission(self, context):
        is_root = getattr(context, "is_root_admin", False) or getattr(getattr(context, "user", None), "is_root_admin", False)
        if is_root:
            return True
        user = getattr(context, "user", None)
        user_plane = getattr(user, "plane", "client")
        if user_plane == "platform":
            role_id = getattr(getattr(user, "role", None), "role_id", "")
            if role_id in ("root_admin", "superadmin"):
                return True
            if role_id == "management_viewer":
                if context.action in ("read", "report", "statistics", "aggregate"):
                    return True
                raise AuthorizationError("Management Viewer has read-only access to tenants.", code="READ_ONLY_ROLE", status_code=403)
        if not user or not getattr(user, "is_authenticated", False):
            if context.action in ("read", "report", "statistics", "aggregate"):
                return True
            return False
        if context.action in ("read", "report", "statistics", "aggregate"):
            return True
        raise AuthorizationError("Only Platform Root Admin can provision or mutate tenants.", code="ROOT_ADMIN_REQUIRED", status_code=403)

    def get_policy_scope(self, context):
        is_root = getattr(context, "is_root_admin", False) or getattr(getattr(context, "user", None), "is_root_admin", False)
        if is_root:
            return Q()
        user = getattr(context, "user", None)
        if getattr(user, "plane", "client") == "platform":
            return Q()
        return Q(status="Active", lifecycle_status=1)

    def before_create(self, context, data):
        if not data.get("name"):
            raise ValueError("Tenant name is required.")
        if not data.get("subdomain"):
            raise ValueError("Tenant subdomain is required.")

        subdomain = str(data["subdomain"]).strip().lower().replace(" ", "-")
        data["subdomain"] = subdomain

        if not data.get("tenant_id"):
            data["tenant_id"] = subdomain

        if not data.get("database_name"):
            data["database_name"] = f"tracker_{subdomain.replace('-', '_')}"

        data["status"] = data.get("status", "Active")
        data["lifecycle_status"] = 1
        return data


# ============================================================================
# 2. USER LOGIN SERVICE (ROUTING DIRECTORY)
# ============================================================================

@register_service("user_login")
class UserLoginService(BaseService):
    def check_permission(self, context):
        is_root = getattr(context, "is_root_admin", False) or getattr(getattr(context, "user", None), "is_root_admin", False)
        if is_root:
            return True
        user = getattr(context, "user", None)
        if getattr(user, "plane", "client") == "platform":
            return True
        raise AuthorizationError("Access to user logins directory is restricted to Platform Operators.", code="PLATFORM_ACCESS_FORBIDDEN", status_code=403)

    def get_policy_scope(self, context):
        return Q(is_active=True, lifecycle_status=1)


# ============================================================================
# 3. MODULE SERVICE (GLOBAL ENTITLEMENTS)
# ============================================================================

@register_service("module")
class ModuleService(BaseService):
    def check_permission(self, context):
        if context.action in ("read", "report", "statistics", "aggregate"):
            return True

        is_root = getattr(context, "is_root_admin", False) or getattr(getattr(context, "user", None), "is_root_admin", False)
        if is_root:
            return True

        user = getattr(context, "user", None)
        user_plane = getattr(user, "plane", "client")
        if user_plane == "platform":
            role_id = getattr(getattr(user, "role", None), "role_id", "")
            if role_id in ("root_admin", "superadmin"):
                return True
            raise AuthorizationError("Only Platform Root Admin can mutate modules.", code="READ_ONLY_ROLE", status_code=403)

        raise AuthorizationError("Access to modify global module catalog is restricted to Platform Operators.", code="PLATFORM_ACCESS_FORBIDDEN", status_code=403)

    def get_policy_scope(self, context):
        return Q(is_active=True, lifecycle_status=1)

    def before_create(self, context, data):
        if not data.get("module_id"):
            raise ValueError("module_id is required.")
        if not data.get("name"):
            raise ValueError("name is required.")

        data["module_id"] = str(data["module_id"]).strip().lower()
        data["is_active"] = data.get("is_active", True)
        data["lifecycle_status"] = 1
        return data


# ============================================================================
# 4. PROVISIONING RUN SERVICE
# ============================================================================

@register_service("provisioning_run")
class ProvisioningRunService(BaseService):
    def check_permission(self, context):
        is_root = getattr(context, "is_root_admin", False) or getattr(getattr(context, "user", None), "is_root_admin", False)
        if is_root:
            return True
        user = getattr(context, "user", None)
        user_plane = getattr(user, "plane", "client")
        if user_plane == "platform":
            role_id = getattr(getattr(user, "role", None), "role_id", "")
            if role_id in ("root_admin", "superadmin"):
                return True
            if role_id == "management_viewer":
                if context.action in ("read", "report", "statistics", "aggregate"):
                    return True
                raise AuthorizationError("Management Viewer has read-only access to provisioning runs.", code="READ_ONLY_ROLE", status_code=403)
        raise AuthorizationError("Access to provisioning runs is restricted to Platform Operators.", code="PLATFORM_ACCESS_FORBIDDEN", status_code=403)

    def get_policy_scope(self, context):
        return Q(lifecycle_status=1)


# ============================================================================
# 5. PLATFORM ROLE SERVICE
# ============================================================================

@register_service("platform_role")
class PlatformRoleService(BaseService):
    def check_permission(self, context):
        is_root = getattr(context, "is_root_admin", False) or getattr(getattr(context, "user", None), "is_root_admin", False)
        if is_root:
            return True
        user = getattr(context, "user", None)
        if getattr(user, "plane", "client") == "platform":
            if context.action in ("read", "report", "statistics"):
                return True
        raise AuthorizationError("Platform Role management requires Root Admin privileges.", code="ROOT_ADMIN_REQUIRED", status_code=403)

    def get_policy_scope(self, context):
        return Q(lifecycle_status=1)


# ============================================================================
# 6. PLATFORM USER SERVICE
# ============================================================================

@register_service("platform_user")
class PlatformUserService(BaseService):
    def check_permission(self, context):
        is_root = getattr(context, "is_root_admin", False) or getattr(getattr(context, "user", None), "is_root_admin", False)
        if is_root:
            return True
        user = getattr(context, "user", None)
        if getattr(user, "plane", "client") == "platform":
            if context.action in ("read", "report", "statistics"):
                return True
        raise AuthorizationError("Platform User management requires Root Admin privileges.", code="ROOT_ADMIN_REQUIRED", status_code=403)

    def get_policy_scope(self, context):
        return Q(lifecycle_status=1)

    def get_forbidden_fields(self, context):
        return ["password"]

    def before_create(self, context, data):
        from django.contrib.auth.hashers import make_password
        if data.get("password"):
            data["password"] = make_password(data["password"])
        data["lifecycle_status"] = 1
        return data

    def before_update(self, context, instance, data):
        from django.contrib.auth.hashers import make_password
        if "password" in data and data["password"]:
            data["password"] = make_password(data["password"])
        return data


# ============================================================================
# 7. RETENTION POLICY SERVICE
# ============================================================================

@register_service("retention_policy")
class RetentionPolicyService(BaseService):
    def check_permission(self, context):
        is_root = getattr(context, "is_root_admin", False) or getattr(getattr(context, "user", None), "is_root_admin", False)
        if is_root:
            return True
        user = getattr(context, "user", None)
        if getattr(user, "plane", "client") == "platform":
            if context.action in ("read", "report", "statistics"):
                return True
            raise AuthorizationError("Management Viewer has read-only access to retention policies.", code="READ_ONLY_ROLE", status_code=403)
        raise AuthorizationError("Access to retention policies is restricted to Platform Operators.", code="PLATFORM_ACCESS_FORBIDDEN", status_code=403)

    def get_policy_scope(self, context):
        return Q(lifecycle_status=1)


# ============================================================================
# 8. RETENTION EVENT SERVICE
# ============================================================================

@register_service("retention_event")
class RetentionEventService(BaseService):
    def check_permission(self, context):
        is_root = getattr(context, "is_root_admin", False) or getattr(getattr(context, "user", None), "is_root_admin", False)
        if is_root:
            return True
        user = getattr(context, "user", None)
        if getattr(user, "plane", "client") == "platform":
            if context.action in ("read", "report", "statistics"):
                return True
            raise AuthorizationError("Management Viewer has read-only access to retention events.", code="READ_ONLY_ROLE", status_code=403)
        raise AuthorizationError("Access to retention events is restricted to Platform Operators.", code="PLATFORM_ACCESS_FORBIDDEN", status_code=403)

    def get_policy_scope(self, context):
        return Q(lifecycle_status=1)

    def before_update(self, context, instance, data):
        action_cmd = data.get("action_cmd") or data.get("action")
        if action_cmd == "PURGE_NOW":
            from .retention_worker import StorageRetentionWorker
            result = StorageRetentionWorker.execute_purge_event(instance)
            data["status"] = "Purged"
            data["purged_at"] = timezone.now()
            data["reclaimed_bytes"] = result.get("reclaimed_bytes", 0)
            data["reclaimed_files_count"] = result.get("reclaimed_files_count", 0)
            data["reclaimed_db_rows_count"] = result.get("reclaimed_db_rows_count", 0)
            data["initiated_by"] = "Root_Admin_Manual"

        elif action_cmd == "EXTEND_GRACE":
            import datetime
            days_to_add = int(data.get("extend_days", 30))
            data["purge_scheduled_at"] = instance.purge_scheduled_at + datetime.timedelta(days=days_to_add)

        elif action_cmd == "RESTORE":
            data["status"] = "Cancelled"

        return data


# ============================================================================
# 9. LICENSE SERVICE (PLATFORM ROOT ADMIN ONLY)
# ============================================================================

@register_service("license")
class LicenseService(BaseService):
    def check_permission(self, context):
        is_root = getattr(context, "is_root_admin", False) or getattr(getattr(context, "user", None), "is_root_admin", False)
        if is_root:
            return True
        user = getattr(context, "user", None)
        if getattr(user, "plane", "client") == "platform" and context.action in ("read", "report", "statistics"):
            return True
        raise AuthorizationError("Access to license records is restricted to Platform Root Admin.", code="ROOT_ADMIN_REQUIRED", status_code=403)

    def get_forbidden_fields(self, context):
        return ["signed_token"]

    def get_policy_scope(self, context):
        return Q(lifecycle_status=1)


# ============================================================================
# 10. EXTERNAL WEBSITE INTEGRATION SERVICE (PER-TENANT)
# ============================================================================

@register_service("external_integration")
class ExternalIntegrationService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_forbidden_fields(self, context):
        return ["api_key", "api_key_hash"]

    def get_policy_scope(self, context):
        tid = getattr(context, "tenant_id", None)
        if tid and tid not in ("default", "admin"):
            return Q(lifecycle_status=1) & (Q(tenant__tenant_id=tid) | Q(tenant__subdomain=tid))
        is_root = getattr(context, "is_root_admin", False) or getattr(
            getattr(context, "user", None), "is_root_admin", False
        )
        if is_root:
            return Q(lifecycle_status=1)
        # Fail closed when tenant context is missing or ambiguous.
        return Q(pk__in=[])

    @staticmethod
    def _normalize_origin(base_url, field_name="website_base_url"):
        from urllib.parse import urlparse
        raw = str(base_url or "").strip().rstrip("/")
        if not raw:
            return "", ""
        if "*" in raw:
            raise ValidationError(
                f"Wildcard origins are not allowed in {field_name}.",
                code="INVALID_ORIGIN",
                status_code=400,
            )
        parsed = urlparse(raw)
        if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
            raise ValidationError(
                f"{field_name} must be a valid http:// or https:// URL.",
                code="INVALID_ORIGIN",
                status_code=400,
            )
        return raw, f"{parsed.scheme.lower()}://{parsed.netloc.lower()}"

    @classmethod
    def _normalize_allowed_origins(cls, raw_origins, base_origin=""):
        if raw_origins is None:
            raw_list = []
        elif isinstance(raw_origins, list):
            raw_list = raw_origins
        else:
            raise ValidationError(
                "allowed_origins must be a list of http:// or https:// URLs.",
                code="INVALID_ORIGIN",
                status_code=400,
            )
        origins = []
        for entry in raw_list:
            cleaned = str(entry or "").strip()
            if not cleaned:
                continue
            _, norm_origin = cls._normalize_origin(cleaned, field_name="allowed_origins")
            if norm_origin and norm_origin not in origins:
                origins.append(norm_origin)
        if base_origin and base_origin not in origins:
            origins.append(base_origin)
        return origins

    @staticmethod
    def _generate_key_fields():
        import secrets
        from .models import ExternalIntegration
        raw_key = f"axn_ext_{secrets.token_hex(24)}"
        digest = ExternalIntegration.hash_api_key(raw_key)
        return raw_key, {
            "api_key": f"sha256:{digest[:32]}",
            "api_key_hash": digest,
            "api_key_prefix": ExternalIntegration.build_key_prefix(raw_key),
        }

    @staticmethod
    def _serialize_with_one_time_key(instance, raw_key):
        return {
            "id": instance.id,
            "tenant_id": instance.tenant_id,
            "website_name": instance.website_name,
            "website_base_url": instance.website_base_url,
            "allowed_origins": instance.allowed_origins,
            "api_key_prefix": instance.api_key_prefix,
            "api_key_last_used_at": instance.api_key_last_used_at.isoformat() if instance.api_key_last_used_at else None,
            "careers_enabled": instance.careers_enabled,
            "crm_inquiries_enabled": instance.crm_inquiries_enabled,
            "default_lead_source": instance.default_lead_source,
            "is_active": instance.is_active,
            "last_sync_at": instance.last_sync_at.isoformat() if instance.last_sync_at else None,
            "total_inquiries_received": instance.total_inquiries_received,
            "total_applications_received": instance.total_applications_received,
            "lifecycle_status": instance.lifecycle_status,
            "created_at": instance.created_at.isoformat() if instance.created_at else None,
            "updated_at": instance.updated_at.isoformat() if instance.updated_at else None,
            "one_time_api_key": raw_key,
        }

    def before_create(self, context, data):
        from .models import Tenant

        # Never accept caller-supplied credentials or hash fields.
        for blocked in ("api_key", "api_key_hash", "api_key_prefix", "api_key_last_used_at", "regenerate_key"):
            data.pop(blocked, None)

        raw_url, origin = self._normalize_origin(data.get("website_base_url"))
        if not raw_url:
            raise ValidationError("website_base_url is required.", code="MISSING_BASE_URL")
        data["website_base_url"] = raw_url

        data["allowed_origins"] = self._normalize_allowed_origins(data.get("allowed_origins"), base_origin=origin)

        raw_key, key_fields = self._generate_key_fields()
        data.update(key_fields)
        context.metadata["_one_time_api_key"] = raw_key

        is_root = getattr(context, "is_root_admin", False) or getattr(
            getattr(context, "user", None), "is_root_admin", False
        )
        if not is_root:
            data.pop("tenant", None)
            data.pop("tenant_id", None)

        if not data.get("tenant") and not data.get("tenant_id"):
            tid = getattr(context, "tenant_id", None)
            tenant_obj = None
            if tid and tid not in ("default", "admin"):
                tenant_obj = Tenant.objects.using("default").filter(
                    Q(tenant_id=tid) | Q(subdomain=tid)
                ).first()
            if not tenant_obj:
                raise ValidationError(
                    "A valid tenant context is required to create an integration.",
                    code="TENANT_REQUIRED",
                    status_code=400,
                )
            data["tenant_id"] = tenant_obj.id

        data["lifecycle_status"] = 1
        return data

    def after_create(self, context, instance):
        raw_key = context.metadata.pop("_one_time_api_key", None)
        if raw_key:
            return self._serialize_with_one_time_key(instance, raw_key)
        return instance

    def before_update(self, context, instance, data):
        # Never allow tenant reassignment or direct key/hash overwrite.
        for blocked in ("tenant", "tenant_id", "api_key", "api_key_hash", "api_key_prefix", "api_key_last_used_at"):
            data.pop(blocked, None)

        if data.pop("regenerate_key", False) is True:
            raw_key, key_fields = self._generate_key_fields()
            data.update(key_fields)
            context.metadata["_one_time_api_key"] = raw_key

        if "website_base_url" in data and data["website_base_url"]:
            raw_url, origin = self._normalize_origin(data["website_base_url"])
            data["website_base_url"] = raw_url
            raw_origins = data.get("allowed_origins") if "allowed_origins" in data else (instance.allowed_origins or [])
            data["allowed_origins"] = self._normalize_allowed_origins(raw_origins, base_origin=origin)
        elif "allowed_origins" in data:
            data["allowed_origins"] = self._normalize_allowed_origins(data["allowed_origins"])

        return data

    def after_read(self, context, record):
        if isinstance(record, dict):
            record.pop("api_key", None)
            record.pop("api_key_hash", None)
        return record

    def after_update(self, context, instance):
        raw_key = context.metadata.pop("_one_time_api_key", None)
        if raw_key:
            return self._serialize_with_one_time_key(instance, raw_key)
        return instance
