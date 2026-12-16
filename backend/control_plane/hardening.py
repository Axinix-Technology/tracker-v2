import hashlib
import json
import os
import re
from typing import Any

from django.conf import settings
from django.core.cache import cache
from django.http import JsonResponse
from django.utils.deprecation import MiddlewareMixin

from populate_core.registry.model_registry import ModelRegistry

_POPULATE_READ_ONE_RE = re.compile(r"^/(?:api/)?populate/read/([^/]+)/([^/]+)/?$")
_POPULATE_UPDATE_ONE_RE = re.compile(r"^/(?:api/)?populate/update/([^/]+)/([^/]+)/?$")
_IDEMPOTENT_PATHS_RE = re.compile(r"^/(?:api/)?(?:populate/bulk[-_]create/[^/]+|platform/licenses/activate)/?$")

_DISALLOWED_UPLOAD_EXTENSIONS = frozenset({
    ".exe", ".dll", ".bat", ".cmd", ".sh", ".ps1", ".vbs", ".js", ".mjs",
    ".php", ".py", ".rb", ".pl", ".cgi", ".jar", ".msi", ".scr",
    ".html", ".htm", ".svg", ".xhtml", ".shtml",
})


def compute_etag_for_instance(model_name: str, instance: Any) -> str:
    updated = getattr(instance, "updated_at", None)
    if updated is not None:
        raw = f"{model_name}:{instance.pk}:{updated.isoformat().replace('Z', '+00:00')}"
    else:
        raw = f"{model_name}:{instance.pk}:{getattr(instance, 'status', '')}:{getattr(instance, 'lifecycle_status', '')}"
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:20]
    return f'W/"{digest}"'


def _compute_etag_from_payload(model_name: str, obj_id: str, item: dict[str, Any]) -> str:
    updated = item.get("updated_at") or item.get("updatedAt") or ""
    if updated:
        raw = f"{model_name}:{obj_id}:{str(updated).replace('Z', '+00:00')}"
    else:
        raw = f"{model_name}:{obj_id}:{item.get('status', '')}:{item.get('lifecycle_status', '')}"
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:20]
    return f'W/"{digest}"'


class ApiHardeningMiddleware(MiddlewareMixin):
    """
    Production API hardening middleware:
    1. Upload type/size guard on multipart uploads (rejects executable scripts/binaries).
    2. ETag emission on single-record Populate GETs and If-Match (412) / expected_version (409)
       optimistic concurrency enforcement on single-record Populate updates.
    3. Idempotency-Key caching for POST bulk-create and license activation endpoints.
    """

    def process_request(self, request):
        path = request.path or ""
        method = (request.method or "").upper()

        # 1. Multipart upload validation (extension + max size + tenant storage quota)
        if request.FILES:
            max_bytes = getattr(settings, "FILE_UPLOAD_MAX_MEMORY_SIZE", 10 * 1024 * 1024)
            total_upload_bytes = 0
            for _field, uploaded in request.FILES.items():
                ext = os.path.splitext((getattr(uploaded, "name", "") or "").strip())[1].lower()
                if ext in _DISALLOWED_UPLOAD_EXTENSIONS:
                    return JsonResponse(
                        {
                            "success": False,
                            "error": {
                                "code": "INVALID_UPLOAD_TYPE",
                                "message": f"File extension '{ext}' is not permitted.",
                            },
                        },
                        status=400,
                    )
                file_size = int(getattr(uploaded, "size", 0) or 0)
                if file_size > max_bytes:
                    return JsonResponse(
                        {
                            "success": False,
                            "error": {
                                "code": "UPLOAD_TOO_LARGE",
                                "message": "Uploaded file exceeds maximum allowed size.",
                            },
                        },
                        status=413,
                    )
                total_upload_bytes += file_size

            tenant = getattr(request, "tenant", None)
            if tenant is None:
                user_tenant_id = getattr(getattr(request, "user", None), "tenant_id", None)
                user_tenant_slug = None
                if not user_tenant_id:
                    auth_header = (request.META.get("HTTP_AUTHORIZATION") or "").strip()
                    if auth_header.lower().startswith("bearer "):
                        raw_jwt = auth_header[7:].strip()
                        try:
                            import jwt as pyjwt
                            claims = pyjwt.decode(raw_jwt, settings.SECRET_KEY, algorithms=["HS256"])
                            user_tenant_id = claims.get("tenantId") or claims.get("tenant_id")
                            user_tenant_slug = claims.get("tenantSlug")
                        except Exception:
                            user_tenant_id = None
                if not user_tenant_id:
                    from populate_core.pipeline.context import current_tenant_id_var
                    user_tenant_id = current_tenant_id_var.get("") or None
                if not user_tenant_id:
                    hdr_tid = (request.META.get("HTTP_X_TENANT_ID") or "").strip()
                    if hdr_tid and hdr_tid not in ("default", "admin"):
                        user_tenant_id = hdr_tid
                if not user_tenant_slug:
                    hdr_slug = (request.META.get("HTTP_X_TENANT_SLUG") or "").strip()
                    if hdr_slug and hdr_slug not in ("default", "admin"):
                        user_tenant_slug = hdr_slug
                if user_tenant_id and user_tenant_id not in ("default", "admin"):
                    from control_plane.models import Tenant
                    tenant = Tenant.objects.using("default").select_related("license").filter(tenant_id=user_tenant_id).first()
                elif user_tenant_slug:
                    from control_plane.models import Tenant
                    tenant = Tenant.objects.using("default").select_related("license").filter(subdomain=user_tenant_slug).first()
            if tenant is not None and total_upload_bytes > 0:
                from control_plane.storage import check_storage_quota
                from populate_core.response.exceptions import AuthorizationError
                try:
                    check_storage_quota(tenant, total_upload_bytes)
                    request._pending_storage_upload = (tenant, total_upload_bytes)
                except AuthorizationError as exc:
                    return JsonResponse(
                        {
                            "success": False,
                            "error": {
                                "code": exc.code,
                                "message": exc.message,
                                "details": exc.details,
                            },
                        },
                        status=403,
                    )

        # 2. Idempotency-Key replay check for bulk-create and license activation
        if method == "POST" and _IDEMPOTENT_PATHS_RE.match(path):
            idemp_key = (request.META.get("HTTP_IDEMPOTENCY_KEY") or "").strip()
            if idemp_key:
                auth_hint = hashlib.sha256((request.META.get("HTTP_AUTHORIZATION") or "anon").encode("utf-8")).hexdigest()[:16]
                cache_key = f"idemp:{auth_hint}:{path}:{idemp_key}"
                cached = cache.get(cache_key)
                if cached is not None:
                    resp = JsonResponse(cached["body"], status=cached["status"])
                    resp["X-Idempotent-Replayed"] = "true"
                    return resp
                request._idempotency_cache_key = cache_key

        # 3. Optimistic concurrency check (If-Match -> 412, expected_updated_at -> 409)
        if method in ("PATCH", "PUT", "POST"):
            m = _POPULATE_UPDATE_ONE_RE.match(path)
            if m:
                model_name, obj_id = m.group(1), m.group(2)
                if_match = (request.META.get("HTTP_IF_MATCH") or "").strip()
                expected_updated = None
                if not if_match and request.content_type and "json" in request.content_type:
                    try:
                        body_json = json.loads(request.body.decode("utf-8") or "{}")
                        if isinstance(body_json, dict):
                            expected_updated = body_json.get("expected_updated_at")
                    except Exception:
                        pass

                if (if_match and if_match != "*") or expected_updated:
                    meta = ModelRegistry.get(model_name)
                    model_cls = getattr(meta, "model_class", None) if meta else None
                    if model_cls is not None:
                        instance = model_cls.objects.filter(pk=obj_id).first()
                        if instance is not None:
                            current_etag = compute_etag_for_instance(model_name, instance)
                            if if_match and if_match != "*" and if_match != current_etag:
                                return JsonResponse(
                                    {
                                        "success": False,
                                        "error": {
                                            "code": "PRECONDITION_FAILED",
                                            "message": "Resource ETag mismatch (concurrent modification detected).",
                                            "current_etag": current_etag,
                                        },
                                    },
                                    status=412,
                                )
                            if expected_updated:
                                actual_updated = getattr(instance, "updated_at", None)
                                actual_iso = actual_updated.isoformat() if actual_updated else ""
                                if str(expected_updated) != actual_iso:
                                    return JsonResponse(
                                        {
                                            "success": False,
                                            "error": {
                                                "code": "CONFLICT",
                                                "message": "Resource version conflict (updated_at mismatch).",
                                                "current_updated_at": actual_iso,
                                            },
                                        },
                                        status=409,
                                    )
        return None

    def process_response(self, request, response):
        path = request.path or ""
        method = (request.method or "").upper()

        # Emit ETag on single-record Populate GET
        if method == "GET" and response.status_code == 200:
            m = _POPULATE_READ_ONE_RE.match(path)
            if m and hasattr(response, "content"):
                try:
                    payload = json.loads(response.content.decode("utf-8"))
                    data = payload.get("data")
                    if isinstance(data, dict) and data.get("id") is not None:
                        response["ETag"] = _compute_etag_from_payload(m.group(1), m.group(2), data)
                except Exception:
                    pass

        # Cache successful Idempotency-Key responses
        cache_key = getattr(request, "_idempotency_cache_key", None)
        if cache_key and 200 <= response.status_code < 300 and hasattr(response, "content"):
            try:
                body = json.loads(response.content.decode("utf-8"))
                cache.set(cache_key, {"status": response.status_code, "body": body}, timeout=86400)
                response["X-Idempotent-Replayed"] = "false"
            except Exception:
                pass

        # Record storage usage on successful multipart upload (skip ticket_attachment which meters in after_create)
        pending_upload = getattr(request, "_pending_storage_upload", None)
        if pending_upload and 200 <= response.status_code < 300 and "ticket_attachment" not in path:
            try:
                from control_plane.storage import record_storage_usage
                upload_tenant, upload_bytes = pending_upload
                record_storage_usage(upload_tenant, upload_bytes)
            except Exception:
                pass

        return response
