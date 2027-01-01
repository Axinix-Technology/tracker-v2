import os
import uuid
import logging
import secrets
from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db.models import Q
from populate_core.registry import BaseService, register_service
from populate_core.response.exceptions import AuthorizationError
from .geo_utils import resolve_geo_foreign_keys, lookup_and_sync_pincode


def _save_uploaded_profile_image(data):
    if not isinstance(data, dict):
        return None
    uploaded = data.pop("file", None) or data.get("profile_image") or data.get("profileImage")
    if not uploaded or not hasattr(uploaded, "chunks"):
        return None
    ext = os.path.splitext(getattr(uploaded, "name", "") or "")[1].lower() or ".jpg"
    if ext not in {".png", ".jpg", ".jpeg", ".webp", ".gif"}:
        ext = ".jpg"
    rel_dir = "profiles"
    target_dir = os.path.join(settings.MEDIA_ROOT, rel_dir)
    os.makedirs(target_dir, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{ext}"
    target_path = os.path.join(target_dir, filename)
    with open(target_path, "wb+") as dest:
        for chunk in uploaded.chunks():
            dest.write(chunk)
    media_url = str(getattr(settings, "MEDIA_URL", "/media/") or "/media/").rstrip("/")
    return f"{media_url}/{rel_dir}/{filename}"

logger = logging.getLogger(__name__)


# ============================================================================
# 1. USER / EMPLOYEE SERVICE
# ============================================================================

@register_service("user")
class UserService(BaseService):
    def check_permission(self, context):
        is_super = getattr(context, "is_superadmin", False)
        if is_super:
            return True

        if not getattr(context.user, "is_authenticated", False):
            return None

        # Authenticated users can read the employee directory
        if context.action in ("read", "report", "statistics", "aggregate"):
            return True

        # Non-superadmin cannot create or delete users
        if context.action in ("create", "delete", "bulk-create", "bulk-delete"):
            raise AuthorizationError(
                "Only superadmin users can create or delete employee accounts.",
                code="ADMIN_REQUIRED",
                status_code=403
            )

        # Non-superadmin cannot modify user accounts
        if context.action in ("update", "bulk-update"):
            raise AuthorizationError(
                "Modifying user records requires administrative privileges.",
                code="ADMIN_REQUIRED",
                status_code=403
            )

        return None

    def get_policy_scope(self, context):
        is_super = getattr(context, "is_superadmin", False)
        if is_super:
            return Q()
        return Q(is_deleted=False)

    def get_forbidden_fields(self, context):
        # Never project or return passwords in responses
        forbidden = ["password"]
        is_super = getattr(context, "is_superadmin", False)
        if not is_super:
            # Prevent privilege escalation and tamper with system flags
            forbidden.extend([
                "is_superuser",
                "is_staff",
                "is_superadmin",
                "role",
                "role_id",
                "emp_id",
                "status",
                "is_deleted",
            ])
        return forbidden

    def before_create(self, context, data):
        is_super = getattr(context, "is_superadmin", False)
        if not is_super:
            raise AuthorizationError(
                "Only superadmin users can create employee accounts.",
                code="ADMIN_REQUIRED",
                status_code=403
            )

        # Enforce seat limit against active organization license
        tenant_id = getattr(context, "tenant_id", None) or getattr(context.user, "tenant_id", None)
        if tenant_id and tenant_id not in ("default", "admin"):
            from control_plane.models import Tenant
            from control_plane.licensing import LicenseEnforcement
            tenant_obj = Tenant.objects.using("default").filter(tenant_id=tenant_id).first()
            if tenant_obj:
                LicenseEnforcement.validate_access(
                    tenant=tenant_obj,
                    action=context.action,
                    model_name="user",
                    seat_increment=1,
                )

        # 1. Password Hashing (never use a hardcoded static default password)
        auth_info = data.get("authInfo") if isinstance(data.get("authInfo"), dict) else {}
        if not data.get("email") and auth_info.get("workEmail"):
            data["email"] = str(auth_info["workEmail"]).strip().lower()
        if not data.get("username") and data.get("email"):
            data["username"] = data["email"]

        raw_password = data.get("password") or auth_info.get("password")
        if raw_password and str(raw_password).strip():
            data["password"] = make_password(str(raw_password).strip())
        else:
            data["password"] = make_password(secrets.token_urlsafe(20))

        # 2. Defaults and Sanitization
        data["status"] = data.get("status", 1)
        data["is_deleted"] = data.get("is_deleted", False)

        # 3. Prevent non-superuser from creating superusers
        if not getattr(context.user, "is_superuser", False):
            data["is_superuser"] = False
            data["is_staff"] = False

        # 4. Resolve Country / State / City Foreign Keys (auto-importing via pincode or master lookup)
        data = resolve_geo_foreign_keys(data)

        return data

    def before_update(self, context, instance, data):
        is_super = getattr(context, "is_superadmin", False)
        is_self = str(instance.pk) == str(getattr(getattr(context, "user", None), "pk", ""))
        if not is_super and not is_self:
            raise AuthorizationError(
                "Modifying other user records requires administrative privileges.",
                code="ADMIN_REQUIRED",
                status_code=403
            )

        if not is_super:
            for priv_field in ("is_superuser", "is_staff", "role", "role_id", "is_active", "status", "is_deleted"):
                data.pop(priv_field, None)

        uploaded_url = _save_uploaded_profile_image(data)
        if uploaded_url:
            data["profile_image"] = uploaded_url

        # Enforce seat limit if re-activating an inactive/deleted user
        was_inactive = (not instance.is_active) or instance.is_deleted or instance.status != 1
        will_be_active = (
            data.get("is_active", instance.is_active)
            and not data.get("is_deleted", instance.is_deleted)
            and data.get("status", instance.status) == 1
        )
        if was_inactive and will_be_active:
            tenant_id = getattr(context, "tenant_id", None) or getattr(context.user, "tenant_id", None)
            if tenant_id and tenant_id not in ("default", "admin"):
                from control_plane.models import Tenant
                from control_plane.licensing import LicenseEnforcement
                tenant_obj = Tenant.objects.using("default").filter(tenant_id=tenant_id).first()
                if tenant_obj:
                    LicenseEnforcement.validate_access(
                        tenant=tenant_obj,
                        action=context.action,
                        model_name="user",
                        seat_increment=1,
                    )

        # Prevent self-reporting cycles (employee cannot be their own manager or team lead)
        for rel_field, label in (("reporting_manager", "Reporting Manager"), ("team_lead", "Team Lead")):
            rel_val = data.get(rel_field, data.get(f"{rel_field}_id"))
            if rel_val is not None:
                rel_pk = rel_val.pk if hasattr(rel_val, "pk") else rel_val
                if str(rel_pk) == str(instance.pk):
                    from populate_core.exceptions import ValidationError
                    raise ValidationError(f"An employee cannot be their own {label}.")

        # Handle password update
        if "password" in data:
            new_pwd = data.pop("password")
            if new_pwd and str(new_pwd).strip():
                data["password"] = make_password(str(new_pwd).strip())

        # 4. Resolve Country / State / City Foreign Keys (auto-importing via pincode or master lookup)
        data = resolve_geo_foreign_keys(data)

        return data

    def _sync_user_login(self, context, instance):
        email = (getattr(instance, "email", None) or "").strip().lower()
        if not email:
            return
        tenant_id = getattr(context, "tenant_id", None) or getattr(instance, "tenant_id", None)
        if not tenant_id or tenant_id in ("default", "admin"):
            return
        try:
            from control_plane.models import Tenant, UserLogin
            tenant_obj = Tenant.objects.using("default").filter(tenant_id=tenant_id).first()
            if not tenant_obj:
                return
            is_active = bool(instance.is_active and not instance.is_deleted and instance.status == 1)
            UserLogin.objects.using("default").update_or_create(
                email=email,
                tenant=tenant_obj,
                defaults={
                    "user_id": instance.pk,
                    "is_active": is_active,
                    "is_superadmin": bool(getattr(instance, "is_superadmin", False)),
                },
            )
        except Exception as exc:
            logger.warning("Failed to sync UserLogin for %s: %s", email, exc)

    def after_create(self, context, instance, data):
        self._sync_user_login(context, instance)
        return instance

    def after_update(self, context, instance, data):
        self._sync_user_login(context, instance)
        return instance


# ============================================================================
# 2. ROLE SERVICE
# ============================================================================

@register_service("role")
class RoleService(BaseService):
    def check_permission(self, context):
        is_super = getattr(context.user, "is_superadmin", False)
        if is_super:
            return True

        if context.action in ("read", "report", "statistics", "aggregate") and getattr(context.user, "is_authenticated", False):
            return True

        if not is_super:
            raise AuthorizationError(
                "Only superadmin users can manage roles.",
                code="ADMIN_REQUIRED",
                status_code=403
            )
        return None

    def get_policy_scope(self, context):
        is_super = getattr(context.user, "is_superadmin", False)
        if is_super:
            return Q()
        return Q(status=1)

    def before_create(self, context, data):
        is_super = getattr(context.user, "is_superadmin", False)
        if not is_super:
            raise AuthorizationError(
                "Only superadmin users can create roles.",
                code="ADMIN_REQUIRED",
                status_code=403
            )
        # 4. Resolve Country / State / City Foreign Keys (auto-importing via pincode or master lookup)
        data = resolve_geo_foreign_keys(data)

        return data

    def before_update(self, context, instance, data):
        is_super = getattr(context.user, "is_superadmin", False)
        if not is_super:
            raise AuthorizationError(
                "Only superadmin users can modify roles.",
                code="ADMIN_REQUIRED",
                status_code=403
            )
        # 4. Resolve Country / State / City Foreign Keys (auto-importing via pincode or master lookup)
        data = resolve_geo_foreign_keys(data)

        return data

    def before_delete(self, context, instance):
        is_super = getattr(context.user, "is_superadmin", False)
        if not is_super:
            raise AuthorizationError(
                "Only superadmin users can delete roles.",
                code="ADMIN_REQUIRED",
                status_code=403
            )
        return instance


# ============================================================================
# 3. MASTER DATA SERVICES
# ============================================================================

class MasterDataService(BaseService):
    """Base service for Master tables: open read for authenticated users, admin-only write."""
    def check_permission(self, context):
        is_super = getattr(context.user, "is_superadmin", False)
        if is_super:
            return True
        if context.action in ("read", "report", "statistics", "aggregate") and getattr(context.user, "is_authenticated", False):
            return True
        if not is_super:
            raise AuthorizationError(
                "Admin privileges required to modify master data records.",
                code="ADMIN_REQUIRED",
                status_code=403
            )
        return None

    def get_policy_scope(self, context):
        is_super = getattr(context.user, "is_superadmin", False)
        if is_super:
            return Q()
        return Q(status=1)

    def before_create(self, context, data):
        if not getattr(context.user, "is_superadmin", False):
            raise AuthorizationError(
                "Admin privileges required to create master data records.",
                code="ADMIN_REQUIRED",
                status_code=403
            )
        # 4. Resolve Country / State / City Foreign Keys (auto-importing via pincode or master lookup)
        data = resolve_geo_foreign_keys(data)

        return data

    def before_update(self, context, instance, data):
        if not getattr(context.user, "is_superadmin", False):
            raise AuthorizationError(
                "Admin privileges required to update master data records.",
                code="ADMIN_REQUIRED",
                status_code=403
            )
        # 4. Resolve Country / State / City Foreign Keys (auto-importing via pincode or master lookup)
        data = resolve_geo_foreign_keys(data)

        return data

    def before_delete(self, context, instance):
        if not getattr(context.user, "is_superadmin", False):
            raise AuthorizationError(
                "Admin privileges required to delete master data records.",
                code="ADMIN_REQUIRED",
                status_code=403
            )
        return instance


@register_service("department")
class DepartmentService(MasterDataService):
    pass


@register_service("designation")
class DesignationService(MasterDataService):
    pass


@register_service("company")
class CompanyService(MasterDataService):
    pass


@register_service("client")
class ClientService(MasterDataService):
    pass


@register_service("branch")
class BranchService(MasterDataService):
    pass


@register_service("project_type")
class ProjectTypeService(MasterDataService):
    pass


@register_service("country_master")
class CountryMasterService(MasterDataService):
    pass


@register_service("state_master")
class StateMasterService(MasterDataService):
    pass


@register_service("city_master")
class CityMasterService(MasterDataService):
    pass


@register_service("pincode_master")
class PincodeMasterService(MasterDataService):
    def before_read(self, context, query_params):
        flt = (query_params or {}).get("filter") or {}
        if isinstance(flt, dict) and flt.get("pincode"):
            lookup_and_sync_pincode(flt.get("pincode"))
        return query_params


@register_service("audit_log")
class AuditLogService(BaseService):
    """Immutable read-only access to tenant audit logs for authorized admins & platform operators."""

    def check_permission(self, context):
        user = getattr(context, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            return False
        action = getattr(context, "action", None)
        if action not in ("read", "report", "statistics", "aggregate"):
            raise AuthorizationError(
                "Audit logs are immutable and read-only.",
                code="AUDIT_LOG_IMMUTABLE",
                status_code=403,
            )
        if getattr(user, "plane", "client") == "platform" or getattr(context, "is_superadmin", False):
            return True
        return None

    def get_policy_scope(self, context):
        from django.db.models import Q
        return Q()


@register_service("financial_year")
class FinancialYearService(MasterDataService):
    """Enforces non-overlapping FY ranges, single Active FY, immutable dates once started, and delete guards."""

    @staticmethod
    def _parse_date(raw_val, field_name):
        import datetime
        if isinstance(raw_val, datetime.date) and not isinstance(raw_val, datetime.datetime):
            return raw_val
        if isinstance(raw_val, datetime.datetime):
            return raw_val.date()
        s = str(raw_val or "").strip()
        try:
            return datetime.date.fromisoformat(s[:10])
        except ValueError:
            raise ValidationError(f"{field_name} must be a valid YYYY-MM-DD date.")

    def _validate_and_prepare(self, context, data, instance=None):
        from django.db import transaction
        from .models import FinancialYear

        label = str(data.get("label", instance.label if instance else "") or "").strip()
        if not label:
            raise ValidationError("Financial Year label is required (e.g. FY 2026-27).")
        data["label"] = label

        raw_start = data.get("start_date", instance.start_date if instance else None)
        raw_end = data.get("end_date", instance.end_date if instance else None)
        if not raw_start or not raw_end:
            raise ValidationError("Both start_date and end_date are required.")
        start_d = self._parse_date(raw_start, "start_date")
        end_d = self._parse_date(raw_end, "end_date")
        if end_d <= start_d:
            raise ValidationError("end_date must be later than start_date.")

        if instance is not None and instance.fy_status != "Upcoming":
            if start_d != instance.start_date or end_d != instance.end_date:
                raise ValidationError(
                    f"Cannot change start/end dates on an {instance.fy_status} financial year."
                )

        data["start_date"] = start_d
        data["end_date"] = end_d

        qs = FinancialYear.objects.filter(status=1, start_date__lte=end_d, end_date__gte=start_d)
        if instance is not None:
            qs = qs.exclude(pk=instance.pk)
        overlap = qs.first()
        if overlap is not None:
            raise ValidationError(
                f"Date range overlaps with existing financial year '{overlap.label}' ({overlap.start_date} to {overlap.end_date})."
            )

        next_status = str(data.get("fy_status", instance.fy_status if instance else "Upcoming") or "Upcoming")
        if next_status not in ("Upcoming", "Active", "Locked", "Closed"):
            raise ValidationError("fy_status must be Upcoming, Active, Locked, or Closed.")

        if instance is not None and instance.fy_status in ("Locked", "Closed") and next_status == "Active":
            reason = str(data.get("reopen_reason") or "").strip()
            if not reason:
                raise ValidationError("A reopen_reason is required when reactivating a Locked or Closed financial year.")
            data["reopen_reason"] = reason

        if next_status == "Active":
            data["is_default_posting"] = True
            with transaction.atomic():
                other_active = FinancialYear.objects.select_for_update().filter(status=1, fy_status="Active")
                if instance is not None:
                    other_active = other_active.exclude(pk=instance.pk)
                other_active.update(fy_status="Locked", is_default_posting=False)
        else:
            data["is_default_posting"] = False

        data["fy_status"] = next_status
        data["status"] = 1
        return data

    def before_create(self, context, data):
        super().before_create(context, data)
        return self._validate_and_prepare(context, data, instance=None)

    def before_update(self, context, instance, data):
        super().before_update(context, instance, data)
        return self._validate_and_prepare(context, data, instance=instance)

    def before_delete(self, context, instance):
        super().before_delete(context, instance)
        if instance.fy_status != "Upcoming":
            raise ValidationError(
                f"Cannot delete '{instance.label}' because its status is {instance.fy_status}. Only Upcoming financial years can be deleted."
            )
        return instance
