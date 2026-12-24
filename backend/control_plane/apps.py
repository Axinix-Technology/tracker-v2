from django.apps import AppConfig


def _cors_allow_external_integrations(sender, request, **kwargs):
    """Allow CORS dynamically only for exact active tenant ExternalIntegration origins."""
    from urllib.parse import urlparse

    origin = request.headers.get("Origin") or request.META.get("HTTP_ORIGIN")
    if not origin:
        return False
    parsed_req = urlparse(origin.strip().rstrip("/"))
    if not parsed_req.scheme or not parsed_req.netloc:
        return False
    normalized = f"{parsed_req.scheme.lower()}://{parsed_req.netloc.lower()}"

    def _to_origin(value):
        p = urlparse(str(value or "").strip().rstrip("/"))
        return f"{p.scheme.lower()}://{p.netloc.lower()}" if p.scheme and p.netloc else ""

    try:
        from control_plane.models import ExternalIntegration
        for item in ExternalIntegration.objects.using("default").filter(
            is_active=True, lifecycle_status=1, tenant__status="Active"
        ).only("website_base_url", "allowed_origins"):
            origins = {_to_origin(o) for o in (item.allowed_origins or []) if o}
            base_origin = _to_origin(item.website_base_url)
            if base_origin:
                origins.add(base_origin)
            if normalized in origins:
                return True
    except Exception:
        return False
    return False


class ControlPlaneConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'control_plane'
    verbose_name = 'Multi-Tenant Control Plane'

    def ready(self):
        try:
            import control_plane.services  # noqa: F401
            from control_plane.policy_patch import apply_policy_patch
            apply_policy_patch()

            from corsheaders.signals import check_request_enabled
            check_request_enabled.connect(_cors_allow_external_integrations)
        except Exception:
            import traceback
            traceback.print_exc()
