"""
Multi-Tenant Context & Isolation Middleware
=========================================
Ensures every request starts with clean ContextVars (`current_tenant_db_var`,
`current_tenant_id_var`) and resets them reliably on response so no tenant DB
binding ever leaks across pooled WSGI threads.

Also resolves tenant context for unauthenticated public requests coming from a
tenant's configured External Website via `X-Integration-Key`.
"""

import datetime
import hmac
import logging
from urllib.parse import urlparse

import jwt
from django.conf import settings
from django.db import connections
from django.http import JsonResponse
from django.utils import timezone
from populate_core.pipeline.context import current_tenant_db_var, current_tenant_id_var

logger = logging.getLogger("control_plane.middleware")

_MIN_KEY_LEN = 16
_MAX_KEY_LEN = 128
_LAST_USED_UPDATE_INTERVAL_SECS = 300


def _extract_exact_origin(url: str) -> str:
    raw = str(url or "").strip().rstrip("/")
    if not raw:
        return ""
    parsed = urlparse(raw)
    if parsed.scheme and parsed.netloc:
        return f"{parsed.scheme.lower()}://{parsed.netloc.lower()}"
    return raw.lower()


def _is_origin_allowed(integration, origin_header: str) -> bool:
    if not origin_header:
        return True
    normalized = _extract_exact_origin(origin_header)
    if not normalized:
        return False
    allowed = {
        _extract_exact_origin(o)
        for o in (getattr(integration, "allowed_origins", None) or [])
        if str(o).strip()
    }
    base_origin = _extract_exact_origin(getattr(integration, "website_base_url", ""))
    if base_origin:
        allowed.add(base_origin)
    return normalized in allowed


class TenantIsolationMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        db_alias = "default"
        tenant_id = ""
        integration = None

        integration_key = (
            request.headers.get("X-Integration-Key")
            or request.META.get("HTTP_X_INTEGRATION_KEY")
        )
        if integration_key is not None:
            cleaned_key = str(integration_key).strip()
            if len(cleaned_key) < _MIN_KEY_LEN or len(cleaned_key) > _MAX_KEY_LEN or any(c.isspace() for c in cleaned_key):
                return JsonResponse(
                    {"success": False, "error": "Invalid X-Integration-Key format."},
                    status=401,
                )

            try:
                from control_plane.models import ExternalIntegration
                key_hash = ExternalIntegration.hash_api_key(cleaned_key)
                matches = list(
                    ExternalIntegration.objects.using("default")
                    .select_related("tenant")
                    .filter(api_key_hash=key_hash, is_active=True, lifecycle_status=1)[:2]
                )
            except Exception:
                logger.warning("Integration key lookup failed", exc_info=True)
                return JsonResponse(
                    {"success": False, "error": "Integration authentication temporarily unavailable."},
                    status=503,
                )

            if len(matches) != 1 or not hmac.compare_digest(matches[0].api_key_hash, key_hash):
                return JsonResponse(
                    {"success": False, "error": "Invalid or inactive X-Integration-Key."},
                    status=401,
                )

            candidate = matches[0]
            origin_header = request.headers.get("Origin") or request.META.get("HTTP_ORIGIN") or ""
            if origin_header and not _is_origin_allowed(candidate, origin_header):
                return JsonResponse(
                    {"success": False, "error": "Request origin is not authorized for this integration key."},
                    status=403,
                )

            tenant_obj = candidate.tenant
            if not tenant_obj or tenant_obj.status != "Active":
                return JsonResponse(
                    {"success": False, "error": "Tenant subscription is not active."},
                    status=403,
                )

            try:
                if tenant_obj.database_name and tenant_obj.database_name != "default":
                    if tenant_obj.database_name not in connections.databases:
                        from control_plane.provisioning import register_tenant_database
                        register_tenant_database(tenant_obj.database_name)
                    db_alias = tenant_obj.database_name
            except Exception:
                logger.warning("Failed to bind tenant DB for integration #%s", candidate.id, exc_info=True)
                return JsonResponse(
                    {"success": False, "error": "Tenant database unavailable."},
                    status=503,
                )

            integration = candidate
            tenant_id = str(tenant_obj.tenant_id)

            # Best-effort throttled last-used tracking (never blocks or locks hot reads).
            now = timezone.now()
            last_used = candidate.api_key_last_used_at
            if not last_used or (now - last_used).total_seconds() >= _LAST_USED_UPDATE_INTERVAL_SECS:
                try:
                    ExternalIntegration.objects.using("default").filter(pk=candidate.pk).update(
                        api_key_last_used_at=now
                    )
                except Exception:
                    pass

        else:
            auth_header = (request.headers.get("Authorization") or request.META.get("HTTP_AUTHORIZATION") or "").strip()
            candidate_tid = (
                request.headers.get("X-Tenant-ID")
                or request.headers.get("X-Tenant-Slug")
                or request.META.get("HTTP_X_TENANT_ID")
                or request.META.get("HTTP_X_TENANT_SLUG")
                or ""
            ).strip()
            if auth_header.lower().startswith("bearer "):
                raw_jwt = auth_header[7:].strip()
                try:
                    payload = jwt.decode(
                        raw_jwt,
                        getattr(settings, "SECRET_KEY", "axinix-secret-dev-key"),
                        algorithms=["HS256"],
                    )
                    jwt_tid = str(payload.get("tenantId") or payload.get("tenantSlug") or "").strip()
                    if jwt_tid:
                        candidate_tid = jwt_tid
                except Exception:
                    pass

            if candidate_tid and candidate_tid not in ("platform", "control_plane"):
                try:
                    from control_plane.models import Tenant
                    from control_plane.provisioning import register_tenant_database
                    tenant_obj = (
                        Tenant.objects.using("default")
                        .filter(tenant_id=candidate_tid, lifecycle_status=1)
                        .first()
                        or Tenant.objects.using("default")
                        .filter(subdomain=candidate_tid, lifecycle_status=1)
                        .first()
                    )
                    if tenant_obj:
                        tenant_id = str(tenant_obj.tenant_id)
                        if tenant_obj.database_name and tenant_obj.database_name != "default":
                            db_alias = register_tenant_database(tenant_obj.database_name)
                except Exception:
                    logger.warning("Failed to resolve tenant DB for '%s'", candidate_tid, exc_info=True)

        request.external_integration = integration
        db_token = current_tenant_db_var.set(db_alias)
        tid_token = current_tenant_id_var.set(tenant_id)
        try:
            is_tenant_populate_write = (
                db_alias != "default"
                and request.method in ("POST", "PUT", "PATCH", "DELETE")
                and "/populate/" in request.path
                and "/populate/read/" not in request.path
            )
            if is_tenant_populate_write:
                from django.db import transaction
                with transaction.atomic(using=db_alias):
                    return self.get_response(request)
            return self.get_response(request)
        finally:
            current_tenant_db_var.reset(db_token)
            current_tenant_id_var.reset(tid_token)
