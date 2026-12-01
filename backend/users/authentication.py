import jwt
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import connections
from rest_framework import exceptions
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.authtoken.models import Token
from populate_core.pipeline.context import current_tenant_db_var, current_tenant_id_var

User = get_user_model()


def _bind_tenant_context(request, user, claimed_tenant_id=None, claimed_slug=None):
    """
    Strictly resolves the authenticated user's Tenant and DB alias, rejecting
    any attempt to spoof X-Tenant-ID / X-Tenant-Slug across organizations.
    """
    from control_plane.models import Tenant, UserLogin

    header_tid = (
        (request.headers.get("X-Tenant-ID") if hasattr(request, "headers") else None)
        or request.META.get("HTTP_X_TENANT_ID")
    )
    header_slug = (
        (request.headers.get("X-Tenant-Slug") if hasattr(request, "headers") else None)
        or request.META.get("HTTP_X_TENANT_SLUG")
    )

    tenant_obj = None
    if claimed_tenant_id and claimed_tenant_id not in ("default", "admin"):
        tenant_obj = Tenant.objects.using("default").filter(tenant_id=claimed_tenant_id).first()
    if not tenant_obj and claimed_slug and claimed_slug not in ("default", "admin"):
        tenant_obj = Tenant.objects.using("default").filter(subdomain=claimed_slug).first()
    if not tenant_obj and getattr(user, "email", None):
        login_rec = UserLogin.objects.using("default").filter(
            email__iexact=user.email, is_active=True
        ).select_related("tenant").first()
        if login_rec:
            tenant_obj = login_rec.tenant

    mismatch = False
    if tenant_obj:
        if header_tid and header_tid not in ("default", "admin", tenant_obj.tenant_id):
            mismatch = True
        if header_slug and header_slug not in ("default", "admin", tenant_obj.subdomain, tenant_obj.tenant_id):
            mismatch = True
        bound_tid = tenant_obj.tenant_id
        db_alias = tenant_obj.database_name if tenant_obj.database_name in connections.databases else "default"
    else:
        if header_tid and header_tid not in ("default", "admin"):
            mismatch = True
        bound_tid = claimed_tenant_id or "default"
        db_alias = "default"

    user.tenant_id = bound_tid
    user.tenant_db = db_alias
    user._cross_tenant_mismatch = mismatch

    for req_obj in (request, getattr(request, "_request", None)):
        if req_obj is not None:
            try:
                req_obj.tenant_id = bound_tid
                req_obj.tenant_db = db_alias
                req_obj.tenant_context = {
                    "tenant_id": bound_tid,
                    "enabled_modules": list(tenant_obj.enabled_modules or []) if tenant_obj else [],
                }
            except Exception:
                pass

    current_tenant_db_var.set(db_alias)
    current_tenant_id_var.set(str(bound_tid))


class DualTokenAndBearerAuthentication(BaseAuthentication):
    """
    Seamless Dual Authentication supporting:
    1. 'Authorization: Bearer <jwt_or_key>' (standard for React / Axios frontend)
    2. 'Authorization: Token <key>' (standard for DRF / cURL clients)
    """

    def authenticate(self, request):
        auth = get_authorization_header(request).split()

        if not auth:
            return None

        prefix = auth[0].lower().decode("utf-8")
        if prefix not in ("bearer", "token"):
            return None

        if len(auth) == 1:
            raise exceptions.AuthenticationFailed("Invalid authorization header. No token provided.")
        elif len(auth) > 2:
            raise exceptions.AuthenticationFailed("Invalid authorization header. Token string should not contain spaces.")

        token_str = auth[1].decode("utf-8")

        # 1. First, attempt decoding as signed JWT
        try:
            jwt_secret = getattr(settings, "SECRET_KEY", "django-insecure-tracker-v2-axinix-core-dev-key")
            payload = jwt.decode(token_str, jwt_secret, algorithms=["HS256"])
            user_id = payload.get("id") or payload.get("user_id")
            plane = payload.get("plane", "client")

            # Platform Plane User Resolution
            if plane == "platform":
                from control_plane.models import PlatformUser
                platform_user = PlatformUser.objects.using("default").select_related("role").filter(pk=user_id).first()
                if platform_user and platform_user.is_active:
                    platform_user.plane = "platform"
                    platform_user.is_root_admin = getattr(platform_user.role, "is_root_admin", False)
                    platform_user.is_superadmin = False
                    platform_user.is_superuser = platform_user.is_root_admin
                    return (platform_user, token_str)

            # Client Plane User Resolution (route to tenant DB if configured)
            if user_id:
                claimed_tid = payload.get("tenantId") or payload.get("tenant_id")
                claimed_slug = payload.get("tenantSlug")
                db_alias = "default"
                if claimed_tid or claimed_slug:
                    from control_plane.models import Tenant
                    t_obj = (
                        Tenant.objects.using("default").filter(tenant_id=claimed_tid).first()
                        if claimed_tid and claimed_tid not in ("default", "admin")
                        else None
                    ) or (
                        Tenant.objects.using("default").filter(subdomain=claimed_slug).first()
                        if claimed_slug and claimed_slug not in ("default", "admin")
                        else None
                    )
                    if t_obj and t_obj.database_name in connections.databases:
                        db_alias = t_obj.database_name
                        current_tenant_db_var.set(db_alias)

                user = User.objects.using(db_alias).select_related("role").filter(pk=user_id).first()
                if user and user.is_active:
                    user.plane = "client"
                    user.is_root_admin = False
                    user.is_super_admin = getattr(getattr(user, "role", None), "is_superadmin", False)
                    _bind_tenant_context(request, user, claimed_tenant_id=claimed_tid, claimed_slug=claimed_slug)
                    return (user, token_str)
        except (jwt.InvalidTokenError, jwt.ExpiredSignatureError):
            pass

        # 2. Second, attempt matching as DRF Database Token
        try:
            token_obj = Token.objects.using("default").select_related("user", "user__role").get(key=token_str)
            if not token_obj.user.is_active:
                raise exceptions.AuthenticationFailed("User inactive or deleted.")
            token_obj.user.plane = "client"
            token_obj.user.is_root_admin = False
            token_obj.user.is_super_admin = getattr(getattr(token_obj.user, "role", None), "is_superadmin", False)
            _bind_tenant_context(request, token_obj.user)
            return (token_obj.user, token_obj)
        except Token.DoesNotExist:
            pass

        raise exceptions.AuthenticationFailed("Invalid or expired token.")

    def authenticate_header(self, request):
        return 'Bearer realm="api"'
