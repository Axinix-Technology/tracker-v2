from django.urls import path
from .views import BiometricPunchAPIView

urlpatterns = [
    path("biometric/punch/", BiometricPunchAPIView.as_view(), name="attendance-biometric-punch"),
]
