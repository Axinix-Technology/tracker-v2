import datetime
import json
import urllib.request
# pyrefly: ignore[missing-import]
import jwt
# pyrefly: ignore[missing-import]
from django.conf import settings
# pyrefly: ignore[missing-import]
from django.contrib.auth import authenticate
from django.core.mail import send_mail
# pyrefly: ignore[missing-import]
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated


def _issue_auth_response(user, tenant_override=None):
    user_db = getattr(getattr(user, "_state", None), "db", None) or "default"
    drf_token, _ = Token.objects.db_manager(user_db).get_or_create(user=user)
    role_name = user.role.name if user.role else "Employee"
    is_super = bool(
        (user.role and getattr(user.role, "is_superadmin", False))
        or getattr(user, "is_superuser", False)
        or getattr(user, "is_superadmin", False)
    )
    user_full_name = f"{user.first_name} {user.last_name}".strip() or user.username

    from control_plane.models import UserLogin, Tenant
    from control_plane.licensing import LicenseEnforcement
    from populate_core.response.exceptions import PopulateEngineError

    tenant = tenant_override
    if not tenant:
        user_login = UserLogin.objects.using("default").filter(email__iexact=user.email, is_active=True).select_related("tenant").first()
        tenant = user_login.tenant if user_login and user_login.tenant else None
    if not tenant:
        populate_cfg = getattr(settings, "POPULATE_CONFIG", {}) or {}
        if populate_cfg.get("ENABLE_TENANT", False):
            return Response(
                {"success": False, "error": {"code": "TENANT_UNBOUND", "message": "User account is not bound to an active organization."}},
                status=status.HTTP_403_FORBIDDEN,
            )
        tenant = Tenant.objects.using("default").filter(tenant_id="axinix").first() or Tenant.objects.using("default").first()

    if tenant:
        try:
            LicenseEnforcement.evaluate_license_state(tenant)
        except PopulateEngineError as lic_err:
            if lic_err.code in ("LICENSE_REVOKED", "LICENSE_SUSPENDED", "LICENSE_DEACTIVATED"):
                return Response(
                    {"success": False, "error": {"code": lic_err.code, "message": lic_err.message}},
                    status=lic_err.status_code,
                )

    tenant_id = tenant.tenant_id if tenant else "axinix"
    tenant_slug = tenant.subdomain if tenant and tenant.subdomain else "axinix"
    license_summary = LicenseEnforcement.serialize_status(tenant) if tenant else {"hasLicense": False, "status": "Missing", "isReadOnly": True}

    jwt_payload = {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "name": user_full_name,
        "role": role_name,
        "roleId": user.role.id if user.role else None,
        "isSuperAdmin": is_super,
        "is_superadmin": is_super,
        "userType": "superadmin" if is_super else "employee",
        "firstName": user.first_name,
        "lastName": user.last_name,
        "mustChangePassword": bool(getattr(user, "must_change_password", False)),
        "tenantSlug": tenant_slug,
        "tenantId": tenant_id,
        "exp": datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=7),
        "iat": datetime.datetime.now(datetime.timezone.utc),
    }

    jwt_secret = getattr(settings, "SECRET_KEY", "axinix-secret-dev-key")
    access_token = jwt.encode(jwt_payload, jwt_secret, algorithm="HS256")
    refresh_token = jwt.encode(
        {"id": user.id, "exp": datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=30)},
        jwt_secret,
        algorithm="HS256",
    )

    role_data = {
        "id": user.role.id,
        "name": user.role.name,
        "is_superadmin": user.role.is_superadmin,
    } if user.role else None

    user_data = {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "name": user_full_name,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "firstName": user.first_name,
        "lastName": user.last_name,
        "role": role_data,
        "is_superadmin": is_super,
        "isSuperAdmin": is_super,
        "tenantId": tenant_id,
        "tenantSlug": tenant_slug,
        "license": license_summary,
    }

    return Response({
        "success": True,
        "message": "Login successful",
        "accessToken": access_token,
        "refreshToken": refresh_token,
        "token": drf_token.key,
        "license": license_summary,
        "data": {
            "token": drf_token.key,
            "accessToken": access_token,
            "refreshToken": refresh_token,
            "user": user_data,
            "license": license_summary,
        },
    })

class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth_login"

    def post(self, request):
        username = (
            request.data.get("username")
            or request.data.get("workEmail")
            or request.data.get("email")
        )
        password = request.data.get("password")

        if not username or not password:
            return Response(
                {"success": False, "error": "Username and password required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Allow login by email or username on default DB, then fallback to UserLogin tenant DB
        tenant_override = None
        user = authenticate(username=username, password=password)
        if not user:
            from .models import User
            matched_user = User.objects.filter(email__iexact=username).first()
            if matched_user and matched_user.check_password(password):
                user = matched_user

        if not user:
            from .models import User
            from control_plane.models import UserLogin
            from control_plane.provisioning import register_tenant_database
            ul = (
                UserLogin.objects.using("default")
                .select_related("tenant")
                .filter(email__iexact=username, is_active=True, lifecycle_status=1)
                .first()
            )
            if ul and ul.tenant and ul.tenant.database_name:
                db_alias = register_tenant_database(ul.tenant.database_name)
                matched_user = User.objects.using(db_alias).select_related("role").filter(
                    email__iexact=username, is_active=True
                ).first()
                if matched_user and matched_user.check_password(password):
                    user = matched_user
                    tenant_override = ul.tenant

        if not user:
            return Response(
                {"success": False, "error": "Invalid credentials."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        return _issue_auth_response(user, tenant_override=tenant_override)


class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = (request.data.get("email") or request.data.get("workEmail") or "").strip()
        if not email:
            return Response(
                {"success": False, "message": "Please enter your work email address."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        from .models import User
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user:
            try:
                send_mail(
                    subject="UNIO Password Reset",
                    message="A password reset was requested for your UNIO account. Contact your workspace administrator or follow your organization reset policy.",
                    from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@UNIO.local"),
                    recipient_list=[user.email],
                    fail_silently=True,
                )
            except Exception:
                pass
        return Response({
            "success": True,
            "message": "If an account exists for that email, password reset instructions have been sent.",
        })


class GoogleLoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        id_token = (request.data.get("idToken") or "").strip()
        if not id_token:
            return Response({"success": False, "message": "Google ID token is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            req = urllib.request.Request(f"https://oauth2.googleapis.com/tokeninfo?id_token={id_token}")
            with urllib.request.urlopen(req, timeout=5) as resp:
                info = json.loads(resp.read().decode("utf-8"))
            email = (info.get("email") or "").strip()
            if not email or str(info.get("email_verified")).lower() != "true":
                return Response({"success": False, "message": "Unverified Google account."}, status=status.HTTP_401_UNAUTHORIZED)
        except Exception:
            return Response({"success": False, "message": "Invalid or expired Google token."}, status=status.HTTP_401_UNAUTHORIZED)

        from .models import User
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if not user:
            return Response({"success": False, "message": "No active UNIO account matches this Google email."}, status=status.HTTP_403_FORBIDDEN)
        return _issue_auth_response(user)


class MicrosoftLoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        access_token = (request.data.get("accessToken") or request.data.get("idToken") or "").strip()
        if not access_token:
            return Response({"success": False, "message": "Microsoft token is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            req = urllib.request.Request(
                "https://graph.microsoft.com/v1.0/me",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            with urllib.request.urlopen(req, timeout=5) as resp:
                profile = json.loads(resp.read().decode("utf-8"))
            email = (profile.get("mail") or profile.get("userPrincipalName") or "").strip()
            if not email:
                return Response({"success": False, "message": "Microsoft account email unavailable."}, status=status.HTTP_401_UNAUTHORIZED)
        except Exception:
            return Response({"success": False, "message": "Invalid or expired Microsoft token."}, status=status.HTTP_401_UNAUTHORIZED)

        from .models import User
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if not user:
            return Response({"success": False, "message": "No active UNIO account matches this Microsoft email."}, status=status.HTTP_403_FORBIDDEN)
        return _issue_auth_response(user)


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        role_data = {
            "id": user.role.id,
            "name": user.role.name,
            "is_superadmin": user.role.is_superadmin
        } if user.role else None

        return Response({
            "success": True,
            "data": {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "role": role_data,
                "is_superadmin": user.is_superadmin,
            }
        })


class UserContextView(APIView):
    """
    GET /api/auth/me/context
    Returns user profile, role, permissions map, capabilities, and navigation.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if getattr(user, "plane", "client") == "platform":
            from control_plane.auth_views import PlatformContextView
            return PlatformContextView().get(request)

        role_obj = getattr(user, "role", None)
        role_name = role_obj.name if role_obj else "SuperAdmin"
        is_super = bool(
            getattr(user, "is_superadmin", False)
            or getattr(user, "is_superuser", False)
            or (role_obj and getattr(role_obj, "is_superadmin", False))
        )

        # Resolve tenant, enabled_modules & license summary
        from control_plane.models import UserLogin, Tenant
        from control_plane.licensing import LicenseEnforcement

        if getattr(user, "_cross_tenant_mismatch", False):
            return Response(
                {"success": False, "error": {"code": "CROSS_TENANT_ACCESS_DENIED", "message": "Cross-tenant access denied."}},
                status=status.HTTP_403_FORBIDDEN,
            )

        bound_tid = getattr(user, "tenant_id", None)
        tenant = Tenant.objects.using("default").filter(tenant_id=bound_tid).first() if bound_tid and bound_tid not in ("default", "admin") else None
        if not tenant:
            user_login = UserLogin.objects.using("default").filter(email__iexact=user.email, is_active=True).select_related("tenant").first()
            tenant = user_login.tenant if user_login and user_login.tenant else None

        if not tenant:
            return Response(
                {"success": False, "error": {"code": "TENANT_UNBOUND", "message": "User is not bound to an active organization."}},
                status=status.HTTP_403_FORBIDDEN,
            )

        license_summary = LicenseEnforcement.serialize_status(tenant)
        enabled_modules = license_summary.get("enabledModules") if license_summary.get("hasLicense") else (tenant.enabled_modules or [])
        tenant_id = tenant.tenant_id
        tenant_slug = tenant.subdomain or tenant.tenant_id

        from django.core.cache import cache
        from users.signals import CONTEXT_CACHE_TTL_SECONDS, get_context_version

        ctx_ver = max(get_context_version(tenant_id), get_context_version("global"))
        cache_key = f"auth_ctx:{tenant_id}:{user.id}:{ctx_ver}"
        cached_payload = cache.get(cache_key)
        if cached_payload is not None:
            return Response({"success": True, "data": cached_payload})

        from populate_core.registry.model_registry import ModelRegistry
        from populate_core.models import AccessPolicy
        from control_plane.registry import is_model_entitled, is_platform_model

        role_policy_map = {}
        if not is_super and role_obj is not None:
            for pol in AccessPolicy.objects.filter(role_id=role_obj.id, status=1):
                m_key = (pol.model_name or "").lower().strip()
                if not m_key:
                    continue
                raw_acts = pol.actions or {}
                if isinstance(raw_acts, dict):
                    acts = {
                        str(k).lower().strip().replace("_", "-")
                        for k, v in raw_acts.items()
                        if v
                    }
                else:
                    acts = {
                        str(a).lower().strip().replace("_", "-")
                        for a in raw_acts
                    }
                role_policy_map[m_key] = role_policy_map.get(m_key, set()) | acts
                canon = ModelRegistry._aliases.get(m_key)
                if canon:
                    role_policy_map[canon] = role_policy_map.get(canon, set()) | acts

        permissions = {}
        for m_name in ModelRegistry.get_all().keys():
            # Exclude private platform models from client user context
            if is_platform_model(m_name) and m_name not in ("module", "modules"):
                continue

            entitled = is_model_entitled(m_name, enabled_modules)
            if is_super:
                permissions[m_name] = {
                    "read": entitled,
                    "create": entitled,
                    "update": entitled,
                    "delete": entitled,
                    "approve": entitled,
                    "report": entitled,
                    "isEntitled": entitled,
                }
            else:
                m_low = m_name.lower()
                canon = ModelRegistry._aliases.get(m_low, m_low)
                acts = role_policy_map.get(m_low) or role_policy_map.get(canon) or set()
                permissions[m_name] = {
                    "read": entitled and ("read" in acts),
                    "create": entitled and ("create" in acts),
                    "update": entitled and ("update" in acts),
                    "delete": entitled and ("delete" in acts),
                    "approve": entitled and ("approve" in acts),
                    "report": entitled and ("report" in acts),
                    "isEntitled": entitled,
                }

        if not is_super:
            for pol_key, acts in role_policy_map.items():
                if pol_key not in permissions:
                    permissions[pol_key] = {
                        "read": "read" in acts or "view" in acts,
                        "create": "create" in acts,
                        "update": "update" in acts or "approve" in acts,
                        "delete": "delete" in acts,
                        "report": "report" in acts,
                        "approve": "approve" in acts,
                        "isEntitled": True,
                    }

        if not is_super:
            for virtual_key, acts in role_policy_map.items():
                if virtual_key not in permissions:
                    entitled = is_model_entitled(virtual_key, enabled_modules)
                    permissions[virtual_key] = {
                        "read": entitled and ("read" in acts),
                        "create": entitled and ("create" in acts),
                        "update": entitled and ("update" in acts),
                        "delete": entitled and ("delete" in acts),
                        "approve": entitled and ("approve" in acts),
                        "report": entitled and ("report" in acts),
                        "isEntitled": entitled,
                    }

        user_full_name = f"{user.first_name} {user.last_name}".strip() or user.username

        from users.navigation import get_user_navigation
        nav_tree = get_user_navigation(
            user,
            enabled_modules=enabled_modules,
            is_superadmin=is_super,
            role_policy_map=role_policy_map,
        )

        payload = {
            "user": {
                "id": user.id,
                "name": user_full_name,
                "email": user.email,
                "profileImage": getattr(user, "profile_image", None),
                "empId": getattr(user, "emp_id", None) or "EMP001",
                "department": user.department.name if getattr(user, "department", None) else None,
                "designation": user.designation.title if getattr(user, "designation", None) else None,
                "role": {
                    "id": role_obj.id if role_obj else 1,
                    "name": role_name,
                    "level": 1,
                    "isSuperAdmin": is_super,
                },
                "tenantId": tenant_id,
                "tenantSlug": tenant_slug,
            },
            "tenantId": tenant_id,
            "tenantSlug": tenant_slug,
            "enabled_modules": enabled_modules,
            "module_entitlements": license_summary.get("moduleEntitlements", {}),
            "license": license_summary,
            "capabilities": [],
            "permissions": permissions,
            "navigation": nav_tree,
            "_v": ctx_ver,
            "_ttlSeconds": CONTEXT_CACHE_TTL_SECONDS,
            "_cachedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
        cache.set(cache_key, payload, timeout=CONTEXT_CACHE_TTL_SECONDS)

        return Response({
            "success": True,
            "data": payload,
        })


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        return Response({
            "success": True,
            "message": "Logged out successfully"
        })


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "auth_password"

    def post(self, request):
        current_password = request.data.get("currentPassword") or request.data.get("oldPassword")
        new_password = request.data.get("newPassword")

        if not current_password or not new_password:
            return Response(
                {"success": False, "error": "Both current and new password are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not request.user.check_password(current_password):
            return Response(
                {"success": False, "error": "Current password does not match."},
                status=status.HTTP_400_BAD_REQUEST
            )

        request.user.set_password(new_password)
        request.user.must_change_password = False
        request.user.save(update_fields=["password", "must_change_password"])

        return Response({
            "success": True,
            "message": "Password changed successfully."
        })
