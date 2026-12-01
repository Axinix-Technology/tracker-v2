"""
PolicyEngine Two-Plane, Licensing & Modular Entitlement Enforcement Patch
=========================================================================
1. Platform Plane:
   - Platform Root Admin (is_root_admin=True) has full bypass on platform models.
   - Platform Management Viewer has read-only access; mutations raise 403 READ_ONLY_ROLE.
   - Client users attempting to access platform models are rejected with 403 PLATFORM_ACCESS_FORBIDDEN.
2. Client Plane:
   - Strictly validates cross-tenant isolation (`CROSS_TENANT_ACCESS_DENIED`).
   - Strictly resolves the caller's bound Tenant (fails closed on unbound tenant).
   - Evaluates active License validity, expiry, read-only grace window, lock mode,
     seat-limit checks (on user creation/activation), and module entitlements.
"""

from typing import Any
from django.db.models import Q
from populate_core.policy.engine import PolicyEngine
from populate_core.response.exceptions import AuthorizationError
from populate_core.registry.model_registry import ModelRegistry
from control_plane.registry import (
    is_platform_model,
    is_core_model,
    get_module_for_model,
    is_model_entitled,
)
from control_plane.licensing import LicenseEnforcement

_original_authorize = PolicyEngine.authorize


def _resolve_bound_tenant(context: Any, user: Any):
    from control_plane.models import Tenant, UserLogin

    # Reject cross-tenant header spoofing immediately
    if getattr(user, "_cross_tenant_mismatch", False):
        raise AuthorizationError(
            "Cross-tenant access is forbidden.",
            code="CROSS_TENANT_ACCESS_DENIED",
            status_code=403,
        )

    tenant_id = getattr(user, "tenant_id", None)
    if tenant_id and tenant_id not in ("default", "admin"):
        tenant_obj = Tenant.objects.using("default").filter(tenant_id=tenant_id).first()
        if tenant_obj:
            return tenant_obj

    # Fallback lookup strictly by authenticated user's UserLogin email (never by another tenant's slug)
    email = getattr(user, "email", None)
    if email:
        login_rec = UserLogin.objects.using("default").filter(email__iexact=email, is_active=True).select_related("tenant").first()
        if login_rec and login_rec.tenant:
            return login_rec.tenant

    # Fail closed if no tenant is bound to this authenticated client user
    raise AuthorizationError(
        "Authenticated user is not bound to an active organization.",
        code="TENANT_UNBOUND",
        status_code=403,
    )


def _platform_role_allows_read(role: Any, canonical_model: str) -> bool:
    """Evaluates PlatformRole.permissions JSON cleanly without hardcoded role_id comparisons."""
    if not role:
        return False
    if getattr(role, "is_root_admin", False):
        return True
    perms = getattr(role, "permissions", None) or {}
    if not isinstance(perms, dict):
        return False
    wildcard_actions = perms.get("*") or []
    if "*" in wildcard_actions or "read" in wildcard_actions:
        return True
    candidates = {
        canonical_model,
        f"{canonical_model}s",
        canonical_model.rstrip("s"),
    }
    for key in candidates:
        actions = perms.get(key) or []
        if "*" in actions or "read" in actions:
            return True
    return False


@classmethod
def decoupled_authorize(cls, context: Any) -> Any:
    model_clean = (context.model_name or "").lower().strip()
    canonical_model = ModelRegistry._aliases.get(model_clean, model_clean)
    user = getattr(context, "user", None)
    is_root = getattr(context, "is_root_admin", False) or getattr(user, "is_root_admin", False)
    user_plane = getattr(user, "plane", "client")

    # =========================================================================
    # 1. PLATFORM CONTROL PLANE
    # =========================================================================
    if is_platform_model(canonical_model):
        if canonical_model in ("module", "modules") and context.action in ("read", "report", "statistics", "aggregate"):
            if is_root or getattr(getattr(user, "role", None), "is_root_admin", False):
                context.metadata["policy_q"] = Q()
                context.metadata["forbidden_fields"] = []
                context.metadata["allowed_fields"] = None
                context.metadata["authorized_by"] = "root_admin"
                return context
            return _original_authorize(context)

        if is_root or (user_plane == "platform" and getattr(getattr(user, "role", None), "is_root_admin", False)):
            context.metadata["policy_q"] = Q()
            context.metadata["forbidden_fields"] = []
            context.metadata["allowed_fields"] = None
            context.metadata["authorized_by"] = "root_admin"
            return context

        if user_plane == "platform":
            role_obj = getattr(user, "role", None)
            if context.action in ("read", "report", "statistics", "aggregate") and _platform_role_allows_read(role_obj, canonical_model):
                context.metadata["policy_q"] = Q()
                context.metadata["forbidden_fields"] = []
                context.metadata["allowed_fields"] = None
                context.metadata["authorized_by"] = "platform_role_read"
                return context
            raise AuthorizationError(
                "Platform operator role has read-only or insufficient access to this control plane resource.",
                code="READ_ONLY_ROLE",
                status_code=403,
            )

        raise AuthorizationError(
            "Access to Control Plane models is restricted to Platform Operators.",
            code="PLATFORM_ACCESS_FORBIDDEN",
            status_code=403,
        )

    # =========================================================================
    # 2. CLIENT PLANE (LICENSE + MULTI-TENANT + MODULE ENTITLEMENTS)
    # =========================================================================
    if user and getattr(user, "is_authenticated", False) and user_plane == "platform":
        raise AuthorizationError(
            "Platform operators cannot access tenant-scoped business models directly.",
            code="TENANT_CONTEXT_REQUIRED",
            status_code=403,
        )

    if user and getattr(user, "is_authenticated", False) and user_plane == "client":
        tenant_obj = _resolve_bound_tenant(context, user)

        # Determine if this request adds seat(s)
        seat_increment = 0
        if canonical_model in ("user", "employee") and context.action in ("create", "bulk-create"):
            seat_increment = len(context.body) if isinstance(context.body, list) else 1

        # Enforce License validity, expiry/grace read-only mode, revocation, and seats
        lic_state = LicenseEnforcement.validate_access(
            tenant=tenant_obj,
            action=context.action,
            model_name=canonical_model,
            seat_increment=seat_increment,
        )
        context.tenant_id = tenant_obj.tenant_id
        context.metadata["license_status"] = lic_state["effective_status"]
        context.metadata["license_read_only"] = lic_state["is_read_only"]

        # Mass-assignment protection for non-superadmin client mutations across all registered models
        if not context.is_superadmin and context.action in (
            "create", "update", "bulk-create", "bulk-update", "bulk-upsert", "bulk_create", "bulk_update", "bulk_upsert"
        ):
            privileged_keys = {
                "is_superadmin", "isSuperAdmin", "is_superuser", "is_staff",
                "is_root_admin", "is_admin", "isAdmin",
                "tenant_id", "tenantId", "tenant", "organization_id", "organization",
                "license_key", "signed_token", "token_version",
            }
            if canonical_model in ("user", "users", "platform_user", "platform_users"):
                privileged_keys.update({"role", "role_id", "roleId"})

            raw_items = context.body if isinstance(context.body, list) else ([context.body] if isinstance(context.body, dict) else [])
            for item in raw_items:
                if isinstance(item, dict):
                    attempted = privileged_keys.intersection(item.keys())
                    if attempted:
                        raise AuthorizationError(
                            f"Direct assignment of privileged field(s) {sorted(attempted)} is forbidden.",
                            code="MASS_ASSIGNMENT_FORBIDDEN",
                            status_code=403,
                            details={"fields": sorted(attempted)},
                        )

        enabled_modules = lic_state["enabled_modules"]

        # Core Models: Accessible once license + read-only/seat checks pass
        if is_core_model(canonical_model):
            if context.is_superadmin:
                context.metadata["policy_q"] = Q()
                context.metadata["forbidden_fields"] = []
                context.metadata["allowed_fields"] = None
                context.metadata["authorized_by"] = "client_superadmin_core"
                return context
            return _original_authorize(context)

        # Business Modules: Strict modular entitlement gate
        if not is_model_entitled(canonical_model, enabled_modules):
            module_name = get_module_for_model(canonical_model) or "unknown"
            raise AuthorizationError(
                f"Organization has not subscribed to module '{module_name}'.",
                code="MODULE_NOT_SUBSCRIBED",
                status_code=403,
                details={"model": canonical_model, "module": module_name},
            )

        if context.is_superadmin:
            context.metadata["policy_q"] = Q()
            context.metadata["forbidden_fields"] = []
            context.metadata["allowed_fields"] = None
            context.metadata["authorized_by"] = "client_superadmin_module"
            return context

    return _original_authorize(context)


def apply_policy_patch() -> None:
    """Hooks the decoupled Two-Plane, Licensing, and Modular Entitlements gate into PolicyEngine."""
    PolicyEngine.authorize = decoupled_authorize
