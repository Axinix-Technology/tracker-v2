import logging
import secrets
from django.contrib.auth.hashers import make_password
from django.db.models import Q
from populate_core.registry import BaseService, register_service
from populate_core.response.exceptions import AuthorizationError
from .geo_utils import resolve_geo_foreign_keys, lookup_and_sync_pincode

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
        if not is_super:
            raise AuthorizationError(
                "Modifying user records requires administrative privileges.",
                code="ADMIN_REQUIRED",
                status_code=403
            )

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

        # Handle password update (top-level or nested authInfo.password)
        auth_info = data.get("authInfo") if isinstance(data.get("authInfo"), dict) else {}
        if not data.get("email") and auth_info.get("workEmail"):
            data["email"] = str(auth_info["workEmail"]).strip().lower()

        new_pwd = data.pop("password", None) or auth_info.get("password")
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
