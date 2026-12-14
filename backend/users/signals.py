from django.core.cache import cache
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

CONTEXT_CACHE_TTL_SECONDS = 300


def get_context_version(tenant_id: str) -> int:
    ver_key = f"auth_ctx_ver:{tenant_id or 'global'}"
    ver = cache.get(ver_key)
    if ver is None:
        ver = 1
        cache.set(ver_key, ver, timeout=None)
    return int(ver)


def bump_context_version(tenant_id: str | None = None) -> int:
    ver_key = f"auth_ctx_ver:{tenant_id or 'global'}"
    current = cache.get(ver_key) or 1
    new_ver = int(current) + 1
    cache.set(ver_key, new_ver, timeout=None)
    return new_ver


@receiver([post_save, post_delete], sender="users.Role")
def _invalidate_on_role_change(sender, instance, **kwargs):
    bump_context_version(getattr(instance, "tenant_id", None) or "global")


@receiver([post_save, post_delete], sender="users.User")
def _invalidate_on_user_change(sender, instance, **kwargs):
    bump_context_version(getattr(instance, "tenant_id", None) or "global")


@receiver([post_save, post_delete], sender="system.Sidebar")
@receiver([post_save, post_delete], sender="system.Capability")
def _invalidate_on_system_nav_change(sender, instance, **kwargs):
    bump_context_version("global")


@receiver([post_save, post_delete], sender="control_plane.Tenant")
def _invalidate_on_tenant_change(sender, instance, **kwargs):
    bump_context_version(getattr(instance, "tenant_id", None) or "global")


@receiver([post_save, post_delete], sender="control_plane.License")
def _invalidate_on_license_change(sender, instance, **kwargs):
    tenant = getattr(instance, "tenant", None)
    bump_context_version(getattr(tenant, "tenant_id", None) or "global")
