import logging
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from populate_core.audit.helpers import record_audit_log
from populate_core.response.exceptions import AuthorizationError, PopulateEngineError, ValidationError

from control_plane.licensing import LicenseEnforcement
from control_plane.models import Tenant

logger = logging.getLogger("control_plane.license_views")


def _require_root_admin(request):
    user = getattr(request, "user", None)
    if not user or not getattr(user, "is_authenticated", False):
        raise AuthorizationError("Authentication required.", code="AUTH_REQUIRED", status_code=401)
    if getattr(user, "plane", "client") != "platform":
        raise AuthorizationError("Platform operator privileges required.", code="PLATFORM_ACCESS_FORBIDDEN", status_code=403)
    if not (getattr(user, "is_root_admin", False) or getattr(getattr(user, "role", None), "is_root_admin", False)):
        raise AuthorizationError("Platform Root Admin privileges required.", code="ROOT_ADMIN_REQUIRED", status_code=403)


def _resolve_tenant_from_request(request, require_explicit: bool = True):
    tenant_id = (
        request.data.get("tenant_id")
        or request.data.get("tenantId")
        or request.headers.get("X-Tenant-ID")
    )
    if not tenant_id and not require_explicit:
        tenant_id = getattr(request.user, "tenant_id", None)
    if not tenant_id:
        raise ValidationError("tenant_id is required.", code="TENANT_ID_REQUIRED", status_code=400)
    tenant = Tenant.objects.filter(tenant_id=tenant_id).first()
    if not tenant:
        raise ValidationError(f"Organization '{tenant_id}' not found.", code="TENANT_NOT_FOUND", status_code=404)
    return tenant


def _handle_engine_err(exc: PopulateEngineError) -> Response:
    return Response(
        {
            "success": False,
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details,
            },
        },
        status=exc.status_code,
    )


class LicenseIssueView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "license_ops"

    def post(self, request):
        try:
            _require_root_admin(request)
            tenant = _resolve_tenant_from_request(request)
            plan = str(request.data.get("plan") or tenant.plan or "Enterprise")
            seat_limit = max(1, int(request.data.get("seat_limit", 25)))
            valid_days = int(request.data.get("valid_days", 365))
            grace_days = int(request.data.get("grace_period_days", 7))
            is_trial = bool(request.data.get("is_trial", False))
            trial_days = int(request.data.get("trial_days", 14))
            enabled_modules = request.data.get("enabled_modules")
            if enabled_modules is None:
                enabled_modules = list(tenant.enabled_modules or [])
            tier = str(request.data.get("tier") or plan)
            module_entitlements = request.data.get("module_entitlements")
            if not module_entitlements:
                from control_plane.tier_catalog import build_default_module_entitlements
                module_entitlements = build_default_module_entitlements(enabled_modules, tier)
            actor = getattr(request.user, "username", "RootAdmin")

            lic = LicenseEnforcement.issue_license(
                tenant=tenant,
                plan=plan,
                seat_limit=seat_limit,
                enabled_modules=enabled_modules,
                module_entitlements=module_entitlements,
                valid_days=valid_days,
                grace_period_days=grace_days,
                is_trial=is_trial,
                trial_days=trial_days,
                actor=actor,
                request_id=getattr(request, "request_id", None),
            )
            return Response(
                {"success": True, "data": LicenseEnforcement.serialize_status(tenant, include_token=True)},
                status=status.HTTP_201_CREATED,
            )
        except PopulateEngineError as exc:
            return _handle_engine_err(exc)
        except (ValueError, TypeError) as exc:
            logger.warning("LicenseIssueView validation error: %s", exc)
            return Response({"success": False, "error": {"code": "VALIDATION_ERROR", "message": "Invalid license issue parameters provided."}}, status=400)


class LicenseActivateView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "license_ops"

    def post(self, request):
        try:
            user = request.user
            signed_token = request.data.get("signed_token") or request.data.get("license_token")
            if not signed_token:
                raise ValidationError("signed_token is required.", code="LICENSE_TOKEN_MISSING", status_code=400)

            tenant = None
            if getattr(user, "plane", "client") == "client":
                bound_tid = getattr(user, "tenant_id", None)
                if not bound_tid or bound_tid == "default":
                    raise AuthorizationError("Authenticated tenant context required.", code="TENANT_UNBOUND", status_code=403)
                if not getattr(getattr(user, "role", None), "is_superadmin", False):
                    raise AuthorizationError("Only organization SuperAdmin or Platform Root Admin may activate a license.", code="ADMIN_REQUIRED", status_code=403)
                tenant = Tenant.objects.filter(tenant_id=bound_tid).first()
            else:
                _require_root_admin(request)
                req_tid = request.data.get("tenant_id") or request.data.get("tenantId")
                if req_tid:
                    tenant = Tenant.objects.filter(tenant_id=req_tid).first()

            lic = LicenseEnforcement.activate_license(
                signed_token=signed_token,
                tenant=tenant,
                actor=getattr(user, "username", "System"),
                request_id=getattr(request, "request_id", None),
            )
            return Response({"success": True, "data": LicenseEnforcement.serialize_status(lic.tenant)}, status=status.HTTP_200_OK)
        except PopulateEngineError as exc:
            return _handle_engine_err(exc)


class LicenseValidateHeartbeatView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "license_ops"

    def post(self, request):
        try:
            user = request.user
            if getattr(user, "plane", "client") == "platform":
                tenant = _resolve_tenant_from_request(request)
            else:
                if getattr(user, "_cross_tenant_mismatch", False):
                    raise AuthorizationError("Cross-tenant access denied.", code="CROSS_TENANT_ACCESS_DENIED", status_code=403)
                tenant = Tenant.objects.filter(tenant_id=getattr(user, "tenant_id", None)).first()
                if not tenant:
                    raise AuthorizationError("Organization not bound.", code="TENANT_UNBOUND", status_code=403)

            signed_token = request.data.get("signed_token") or request.data.get("license_token")
            state = LicenseEnforcement.evaluate_license_state(tenant, signed_token=signed_token)
            lic = state["license"]
            lic.last_heartbeat_at = timezone.now()
            lic.save(update_fields=["last_heartbeat_at", "updated_at"])

            record_audit_log(
                request_id=getattr(request, "request_id", None),
                user=user if getattr(user, "plane", "client") == "client" else None,
                user_name=getattr(user, "username", "System"),
                action="LICENSE_HEARTBEAT",
                entity="license",
                entity_id=str(lic.id),
                module="control_plane",
                description=f"Heartbeat validated for {tenant.tenant_id} ({state['effective_status']})",
                changes={"tenant_id": tenant.tenant_id, "effective_status": state["effective_status"]},
                status_code=200,
            )
            return Response({"success": True, "data": LicenseEnforcement.serialize_status(tenant)}, status=status.HTTP_200_OK)
        except PopulateEngineError as exc:
            return _handle_engine_err(exc)


class LicenseRenewView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            _require_root_admin(request)
            tenant = _resolve_tenant_from_request(request)
            extend_days = int(request.data.get("extend_days", 365))
            LicenseEnforcement.renew_license(
                tenant=tenant,
                extend_days=extend_days,
                actor=getattr(request.user, "username", "RootAdmin"),
                request_id=getattr(request, "request_id", None),
            )
            return Response({"success": True, "data": LicenseEnforcement.serialize_status(tenant, include_token=True)}, status=status.HTTP_200_OK)
        except PopulateEngineError as exc:
            return _handle_engine_err(exc)
        except (ValueError, TypeError) as exc:
            logger.warning("LicenseIssueView validation error: %s", exc)
            return Response({"success": False, "error": {"code": "VALIDATION_ERROR", "message": "Invalid license issue parameters provided."}}, status=400)


class LicenseUpgradeView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            _require_root_admin(request)
            tenant = _resolve_tenant_from_request(request)
            plan = request.data.get("plan") or tenant.plan or "Standard"
            enabled_modules = request.data.get("enabled_modules")
            if enabled_modules is None:
                enabled_modules = list(tenant.enabled_modules or [])
            raw_seat = request.data.get("seat_limit")
            seat_limit = max(1, int(raw_seat)) if raw_seat is not None else None

            from control_plane.models import License
            from control_plane.tier_catalog import build_default_module_entitlements
            existing_lic = License.objects.using("default").filter(tenant=tenant).first()
            existing_ents = dict(getattr(existing_lic, "module_entitlements", None) or {})
            explicit_tier = request.data.get("tier")
            module_entitlements = request.data.get("module_entitlements")
            if not module_entitlements:
                if explicit_tier:
                    module_entitlements = build_default_module_entitlements(enabled_modules, str(explicit_tier))
                    for mod_k, old_v in existing_ents.items():
                        if mod_k in module_entitlements and isinstance(old_v, dict):
                            if old_v.get("expires_at"):
                                module_entitlements[mod_k]["expires_at"] = old_v["expires_at"]
                            if old_v.get("ai_enabled"):
                                module_entitlements[mod_k]["ai_enabled"] = old_v["ai_enabled"]
                else:
                    module_entitlements = {}
                    default_tier = str(plan)
                    for mod_k in enabled_modules:
                        if mod_k in existing_ents and isinstance(existing_ents[mod_k], dict):
                            module_entitlements[mod_k] = existing_ents[mod_k]
                        else:
                            module_entitlements[mod_k] = build_default_module_entitlements([mod_k], default_tier)[mod_k]

            LicenseEnforcement.upgrade_license(
                tenant=tenant,
                plan=plan,
                seat_limit=seat_limit,
                enabled_modules=enabled_modules,
                module_entitlements=module_entitlements,
                actor=getattr(request.user, "username", "RootAdmin"),
                request_id=getattr(request, "request_id", None),
            )
            return Response({"success": True, "data": LicenseEnforcement.serialize_status(tenant, include_token=True)}, status=status.HTTP_200_OK)
        except PopulateEngineError as exc:
            return _handle_engine_err(exc)
        except (ValueError, TypeError) as exc:
            logger.warning("LicenseIssueView validation error: %s", exc)
            return Response({"success": False, "error": {"code": "VALIDATION_ERROR", "message": "Invalid license issue parameters provided."}}, status=400)


class LicenseSuspendView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            _require_root_admin(request)
            tenant = _resolve_tenant_from_request(request)
            reason = str(request.data.get("reason", ""))
            LicenseEnforcement.suspend_license(
                tenant=tenant,
                reason=reason,
                actor=getattr(request.user, "username", "RootAdmin"),
                request_id=getattr(request, "request_id", None),
            )
            return Response({"success": True, "data": LicenseEnforcement.serialize_status(tenant)}, status=status.HTTP_200_OK)
        except PopulateEngineError as exc:
            return _handle_engine_err(exc)


class LicenseRevokeView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            _require_root_admin(request)
            tenant = _resolve_tenant_from_request(request)
            reason = str(request.data.get("reason", ""))
            LicenseEnforcement.revoke_license(
                tenant=tenant,
                reason=reason,
                actor=getattr(request.user, "username", "RootAdmin"),
                request_id=getattr(request, "request_id", None),
            )
            return Response({"success": True, "data": LicenseEnforcement.serialize_status(tenant)}, status=status.HTTP_200_OK)
        except PopulateEngineError as exc:
            return _handle_engine_err(exc)


class LicenseDeactivateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            _require_root_admin(request)
            tenant = _resolve_tenant_from_request(request)
            LicenseEnforcement.deactivate_license(
                tenant=tenant,
                actor=getattr(request.user, "username", "RootAdmin"),
                request_id=getattr(request, "request_id", None),
            )
            return Response({"success": True, "data": LicenseEnforcement.serialize_status(tenant)}, status=status.HTTP_200_OK)
        except PopulateEngineError as exc:
            return _handle_engine_err(exc)


class LicenseDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, tenant_id: str):
        try:
            user = request.user
            if getattr(user, "plane", "client") != "platform":
                raise AuthorizationError("Platform operator privileges required.", code="PLATFORM_ACCESS_FORBIDDEN", status_code=403)
            tenant = Tenant.objects.filter(tenant_id=tenant_id).first()
            if not tenant:
                return Response({"success": False, "error": {"code": "TENANT_NOT_FOUND", "message": "Tenant not found."}}, status=404)
            return Response({"success": True, "data": LicenseEnforcement.serialize_status(tenant)}, status=status.HTTP_200_OK)
        except PopulateEngineError as exc:
            return _handle_engine_err(exc)


class ClientLicenseStatusView(APIView):
    """GET /api/auth/license/status/ — authenticated tenant reads its own license summary."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if getattr(user, "_cross_tenant_mismatch", False):
            return Response({"success": False, "error": {"code": "CROSS_TENANT_ACCESS_DENIED", "message": "Cross-tenant access denied."}}, status=403)
        tenant = Tenant.objects.filter(tenant_id=getattr(user, "tenant_id", None)).first()
        if not tenant:
            return Response({"success": False, "error": {"code": "TENANT_UNBOUND", "message": "Organization context missing."}}, status=403)
        return Response({"success": True, "data": LicenseEnforcement.serialize_status(tenant)}, status=status.HTTP_200_OK)
