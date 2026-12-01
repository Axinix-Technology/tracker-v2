from django.apps import AppConfig


def _cors_allow_external_integrations(sender, request, **kwargs):
    """Allow CORS dynamically for any active tenant ExternalIntegration origin."""
    origin = request.headers.get("Origin") or request.META.get("HTTP_ORIGIN")
    if not origin:
        return False
    normalized = origin.strip().rstrip("/")
    try:
        from control_plane.models import ExternalIntegration
        for item in ExternalIntegration.objects.using("default").filter(
            is_active=True, lifecycle_status=1
        ).only("website_base_url", "allowed_origins"):
            origins = [str(o).strip().rstrip("/") for o in (item.allowed_origins or [])]
            if normalized in origins:
                return True
            if item.website_base_url and str(item.website_base_url).strip().rstrip("/").startswith(normalized):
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
