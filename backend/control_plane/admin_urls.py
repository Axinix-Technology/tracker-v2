from django.urls import re_path
from .admin_views import (
    AdminUsageMetricsView,
    AdminDbUtilizationView,
    AdminErrorLogsView,
    AdminModelsView,
    TenantProvisionStreamView,
)

urlpatterns = [
    re_path(r'^metrics/usage/?$', AdminUsageMetricsView.as_view(), name='admin-metrics-usage'),
    re_path(r'^metrics/db-utilization/?$', AdminDbUtilizationView.as_view(), name='admin-metrics-db-utilization'),
    re_path(r'^metrics/error-logs/?$', AdminErrorLogsView.as_view(), name='admin-metrics-error-logs'),
    re_path(r'^models/?$', AdminModelsView.as_view(), name='admin-models'),
    re_path(r'^tenants/provision-stream/?$', TenantProvisionStreamView.as_view(), name='admin-tenants-provision-stream'),
]
