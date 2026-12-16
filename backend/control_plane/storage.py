"""
Multi-Tenant Storage Isolation & Quota Metering (S0-08)
=======================================================
- Enforces `tenants/<tenant_id>/<module>/<model>/...` key prefixing and rejects
  path traversal (`..`, backslashes, leading slashes, null bytes).
- Resolves per-tenant storage quota from `License.module_entitlements` /
  `MODULE_TIER_CATALOG` (15 / 25 / 50 / 100 GB) or `Tenant.settings`.
- Atomically meters `Tenant.storage_used_bytes` on upload and purge.
"""

import os
import re
import uuid
from typing import Any

from django.db.models import F, Value
from django.db.models.functions import Greatest
from populate_core.response.exceptions import AuthorizationError, ValidationError

from control_plane.tier_catalog import resolve_module_entitlement

_SAFE_SEGMENT_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$")
_SAFE_FILENAME_RE = re.compile(r"[^a-zA-Z0-9._-]")

DEFAULT_STORAGE_LIMIT_GB = 15
BYTES_PER_GB = 1024 * 1024 * 1024


def _validate_segment(value: str, label: str) -> str:
    raw = (value or "").strip()
    if not raw or ".." in raw or "/" in raw or "\\" in raw or "\x00" in raw:
        raise ValidationError(
            f"Invalid storage path segment for {label}.",
            code="INVALID_STORAGE_PATH",
        )
    if not _SAFE_SEGMENT_RE.match(raw):
        raise ValidationError(
            f"Storage path segment for {label} contains disallowed characters.",
            code="INVALID_STORAGE_PATH",
        )
    return raw


def sanitize_filename(filename: str) -> str:
    raw = (filename or "").replace("\\", "/").strip()
    if ".." in raw.split("/") or "\x00" in raw:
        raise ValidationError(
            "Filename contains disallowed path traversal characters.",
            code="INVALID_STORAGE_PATH",
        )
    base = os.path.basename(raw) or "file"
    cleaned = _SAFE_FILENAME_RE.sub("_", base).lstrip(".")
    if not cleaned:
        cleaned = "file"
    return cleaned[:120]


def build_tenant_storage_key(
    tenant_id: str,
    module_name: str,
    model_name: str,
    filename: str,
    subdir: str | None = None,
    unique_prefix: bool = True,
) -> str:
    """
    Build a strictly tenant-prefixed object storage key:
    `tenants/<tenant_id>/<module_name>/<model_name>/[subdir/]<uuid>_<safe_name>`
    """
    t_seg = _validate_segment(str(tenant_id), "tenant_id")
    m_seg = _validate_segment(str(module_name).lower(), "module_name")
    model_seg = _validate_segment(str(model_name).lower(), "model_name")
    safe_name = sanitize_filename(filename)
    leaf = f"{uuid.uuid4().hex}_{safe_name}" if unique_prefix else safe_name

    parts = ["tenants", t_seg, m_seg, model_seg]
    if subdir is not None and str(subdir).strip() != "":
        parts.append(_validate_segment(str(subdir), "subdir"))
    parts.append(leaf)
    return "/".join(parts)


def get_tenant_storage_limit_bytes(tenant: Any, module_name: str | None = None) -> int:
    """
    Resolve the tenant's storage quota in bytes:
    1. Explicit `Tenant.settings["storage_limit_bytes"]` (if positive int).
    2. `License.module_entitlements` (specific `module_name` if provided, else max across
       subscribed modules).
    3. Fallback to `DEFAULT_STORAGE_LIMIT_GB` (15 GB).
    """
    if tenant is None:
        return DEFAULT_STORAGE_LIMIT_GB * BYTES_PER_GB

    settings_map = getattr(tenant, "settings", None) or {}
    if isinstance(settings_map, dict) and settings_map.get("storage_limit_bytes") is not None:
        try:
            explicit = int(settings_map["storage_limit_bytes"])
            if explicit >= 0:
                return explicit
        except (TypeError, ValueError):
            pass

    license_obj = getattr(tenant, "license", None)
    if license_obj is not None:
        if module_name:
            ent = resolve_module_entitlement(license_obj, module_name)
            gb = (ent.get("limits") or {}).get("storage_limit_gb")
            if gb is not None:
                return int(gb) * BYTES_PER_GB

        max_gb = 0
        for mod_id in getattr(license_obj, "enabled_modules", None) or []:
            ent = resolve_module_entitlement(license_obj, mod_id)
            gb = (ent.get("limits") or {}).get("storage_limit_gb")
            if gb is not None:
                max_gb = max(max_gb, int(gb))
        if max_gb > 0:
            return max_gb * BYTES_PER_GB

    return DEFAULT_STORAGE_LIMIT_GB * BYTES_PER_GB


def check_storage_quota(tenant: Any, additional_bytes: int, module_name: str | None = None) -> int:
    """
    Verify that uploading `additional_bytes` will not exceed the tenant's storage quota.
    Returns remaining bytes after upload, or raises `AuthorizationError(403, STORAGE_QUOTA_EXCEEDED)`.
    """
    if tenant is None:
        return 0
    add_bytes = max(0, int(additional_bytes or 0))
    limit_bytes = get_tenant_storage_limit_bytes(tenant, module_name=module_name)
    used_bytes = max(0, int(getattr(tenant, "storage_used_bytes", 0) or 0))
    if used_bytes + add_bytes > limit_bytes:
        raise AuthorizationError(
            "Organization storage quota exceeded for the active plan.",
            code="STORAGE_QUOTA_EXCEEDED",
            status_code=403,
            details={
                "storage_used_bytes": used_bytes,
                "additional_bytes": add_bytes,
                "storage_limit_bytes": limit_bytes,
            },
        )
    return limit_bytes - (used_bytes + add_bytes)


def record_storage_usage(tenant: Any, delta_bytes: int) -> int:
    """
    Atomically increment or decrement `Tenant.storage_used_bytes` in the default DB.
    Never drops below 0. Returns the refreshed `storage_used_bytes`.
    """
    from control_plane.models import Tenant

    if tenant is None or not getattr(tenant, "pk", None):
        return 0
    delta = int(delta_bytes or 0)
    if delta == 0:
        return int(getattr(tenant, "storage_used_bytes", 0) or 0)

    qs = Tenant.objects.using("default").filter(pk=tenant.pk)
    if delta > 0:
        qs.update(storage_used_bytes=F("storage_used_bytes") + delta)
    else:
        qs.update(storage_used_bytes=Greatest(Value(0), F("storage_used_bytes") - abs(delta)))

    refreshed = Tenant.objects.using("default").filter(pk=tenant.pk).values_list("storage_used_bytes", flat=True).first()
    if refreshed is not None:
        tenant.storage_used_bytes = int(refreshed)
    return int(refreshed or 0)
