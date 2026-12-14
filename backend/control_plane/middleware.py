"""
Multi-Tenant Context & Isolation Middleware
=========================================
Ensures every request starts with clean ContextVars (`current_tenant_db_var`,
`current_tenant_id_var`) and resets them reliably on response so no tenant DB
binding ever leaks across pooled WSGI threads.

Also resolves tenant context for unauthenticated public requests coming from a
tenant's configured External Website via `X-Integration-Key`.
"""

from django.db import connections
from populate_core.pipeline.context import current_tenant_db_var, current_tenant_id_var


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
        if integration_key:
            try:
                from control_plane.models import ExternalIntegration
                integration = (
                    ExternalIntegration.objects.using("default")
                    .select_related("tenant")
                    .filter(api_key=integration_key.strip(), is_active=True, lifecycle_status=1)
                    .first()
                )
                if integration and integration.tenant and integration.tenant.status == "Active":
                    tenant_obj = integration.tenant
                    tenant_id = str(tenant_obj.tenant_id)
                    if tenant_obj.database_name and tenant_obj.database_name != "default":
                        if tenant_obj.database_name not in connections.databases:
                            from control_plane.provisioning import register_tenant_database
                            register_tenant_database(tenant_obj.database_name)
                        db_alias = tenant_obj.database_name
            except Exception:
                integration = None

        request.external_integration = integration
        db_token = current_tenant_db_var.set(db_alias)
        tid_token = current_tenant_id_var.set(tenant_id)
        try:
            return self.get_response(request)
        finally:
            current_tenant_db_var.reset(db_token)
            current_tenant_id_var.reset(tid_token)
