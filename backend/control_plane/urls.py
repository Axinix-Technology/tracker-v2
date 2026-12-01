from django.urls import path, re_path
from .auth_views import PlatformLoginView, PlatformContextView
from .license_views import (
    LicenseIssueView,
    LicenseActivateView,
    LicenseValidateHeartbeatView,
    LicenseRenewView,
    LicenseUpgradeView,
    LicenseSuspendView,
    LicenseRevokeView,
    LicenseDeactivateView,
    LicenseDetailView,
)

urlpatterns = [
    path('auth/login/', PlatformLoginView.as_view(), name='platform-auth-login'),
    path('auth/login', PlatformLoginView.as_view(), name='platform-auth-login-no-slash'),
    path('auth/me/context/', PlatformContextView.as_view(), name='platform-auth-context'),
    path('auth/me/context', PlatformContextView.as_view(), name='platform-auth-context-no-slash'),

    # License Lifecycle Endpoints
    re_path(r'^licenses/issue/?$', LicenseIssueView.as_view(), name='platform-license-issue'),
    re_path(r'^licenses/activate/?$', LicenseActivateView.as_view(), name='platform-license-activate'),
    re_path(r'^licenses/validate/?$', LicenseValidateHeartbeatView.as_view(), name='platform-license-validate'),
    re_path(r'^licenses/heartbeat/?$', LicenseValidateHeartbeatView.as_view(), name='platform-license-heartbeat'),
    re_path(r'^licenses/renew/?$', LicenseRenewView.as_view(), name='platform-license-renew'),
    re_path(r'^licenses/upgrade/?$', LicenseUpgradeView.as_view(), name='platform-license-upgrade'),
    re_path(r'^licenses/suspend/?$', LicenseSuspendView.as_view(), name='platform-license-suspend'),
    re_path(r'^licenses/revoke/?$', LicenseRevokeView.as_view(), name='platform-license-revoke'),
    re_path(r'^licenses/deactivate/?$', LicenseDeactivateView.as_view(), name='platform-license-deactivate'),
    re_path(r'^licenses/(?P<tenant_id>[^/]+)/?$', LicenseDetailView.as_view(), name='platform-license-detail'),
]
