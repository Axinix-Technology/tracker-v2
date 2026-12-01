from django.apps import AppConfig

class NotificationsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'notifications'

    def ready(self):
        try:
            import notifications.services  # noqa: F401
        except ImportError:
            pass
        try:
            from notifications.fcm_v1 import apply_fcm_v1_patch
            apply_fcm_v1_patch()
        except Exception:
            pass
