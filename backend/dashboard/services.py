from populate_core.registry import BaseService, register_service
from populate_core.response.exceptions import AuthorizationError, ValidationError
from users.models import Role


PROTECTED_ADMIN_ROLES = {"super admin", "superadmin", "root admin", "admin", "administrator"}


@register_service("dashboard_schema")
class DashboardSchemaService(BaseService):
    """Protects role dashboard layouts against non-admin privilege overwrites."""

    def check_permission(self, context):
        if getattr(context, "is_superadmin", False):
            return True
        user = getattr(context, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            return False
        if getattr(user, "plane", "client") == "platform":
            return True
        return None

    @staticmethod
    def _validate_schema_payload(context, data, instance=None):
        raw_role = data.get("role", instance.role if instance else "")
        norm_role = str(raw_role or "").strip().lower()
        if not norm_role:
            raise ValidationError("role is required for dashboard_schema.")

        is_protected_role = norm_role in PROTECTED_ADMIN_ROLES or Role.objects.filter(
            name__iexact=norm_role, is_superadmin=True
        ).exists()
        if is_protected_role and not getattr(context, "is_superadmin", False):
            raise AuthorizationError(
                "Only SuperAdmin can modify administrator dashboard layouts.",
                code="FORBIDDEN_ROLE_SCHEMA",
                status_code=403,
            )
        data["role"] = norm_role
        if "widgets" in data:
            if not isinstance(data["widgets"], list):
                raise ValidationError("widgets must be a list of widget descriptors.")
            for idx, w in enumerate(data["widgets"]):
                if not isinstance(w, dict) or not str(w.get("type") or "").strip():
                    raise ValidationError(f"Widget at index {idx} must be an object with a valid type.")
                cfg = w.get("config") or {}
                if isinstance(cfg, dict):
                    nav = str(cfg.get("navigationRoute") or "").strip()
                    if nav and (not nav.startswith("/") or nav.startswith("//")):
                        raise ValidationError(f"Widget at index {idx} has an invalid navigationRoute.")
        data["status"] = 1
        return data

    def before_create(self, context, data):
        return self._validate_schema_payload(context, data)

    def before_update(self, context, instance, data):
        return self._validate_schema_payload(context, data, instance=instance)
