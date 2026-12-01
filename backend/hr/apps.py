from django.apps import AppConfig


class HrConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'hr'

    def ready(self):
        try:
            import hr.services  # noqa: F401
        except ImportError:
            pass

