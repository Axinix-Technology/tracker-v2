from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.urls import path, include
from system.export_views import ServerExcelExportView
from system.health_views import HealthView, VersionView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/health/', HealthView.as_view(), name='api-health'),
    path('api/version/', VersionView.as_view(), name='api-version'),
    path('api/auth/', include('users.urls')),
    path('auth/', include('users.urls')),
    path('api/platform/', include('control_plane.urls')),
    path('api/platform/billing/', include('saas_billing.urls')),
    path('api/admin/', include('control_plane.admin_urls')),
    path('api/export/excel/', ServerExcelExportView.as_view(), name='api-export-excel'),
    path('export/excel/', ServerExcelExportView.as_view(), name='export-excel'),
    path('api/contributions/', include('contributions.urls')),
    path('contributions/', include('contributions.urls')),
    path('api/attendance/', include('attendance.urls')),
    path('api/payroll/', include('payroll.urls')),
    path('api/populate/', include(('populate_core.urls', 'populate'), namespace='populate')),
    path('populate/', include(('populate_core.urls', 'populate-direct'), namespace='populate-direct')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
