from django.urls import path, re_path
from .views import (
    LoginView, ProfileView, UserContextView, LogoutView, ChangePasswordView,
    ForgotPasswordView, GoogleLoginView, MicrosoftLoginView,
)
from control_plane.license_views import ClientLicenseStatusView

urlpatterns = [
    re_path(r'^login/?$', LoginView.as_view(), name='auth-login'),
    re_path(r'^forgot-password/?$', ForgotPasswordView.as_view(), name='auth-forgot-password'),
    re_path(r'^google/?$', GoogleLoginView.as_view(), name='auth-google'),
    re_path(r'^microsoft/?$', MicrosoftLoginView.as_view(), name='auth-microsoft'),
    re_path(r'^logout/?$', LogoutView.as_view(), name='auth-logout'),
    re_path(r'^change-password/?$', ChangePasswordView.as_view(), name='auth-change-password'),
    re_path(r'^profile/?$', ProfileView.as_view(), name='auth-profile'),
    re_path(r'^me/?$', ProfileView.as_view(), name='auth-me'),
    re_path(r'^me/context/?$', UserContextView.as_view(), name='auth-me-context'),
    re_path(r'^license/status/?$', ClientLicenseStatusView.as_view(), name='auth-license-status'),
]
