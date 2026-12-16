from django.urls import path

from payroll.views import PayslipEmailView, PayslipPdfView, StatutoryExportView

urlpatterns = [
    path("payslips/<int:payroll_id>/pdf/", PayslipPdfView.as_view(), name="payroll-payslip-pdf"),
    path("payslips/<int:payroll_id>/email/", PayslipEmailView.as_view(), name="payroll-payslip-email"),
    path("statutory-export/", StatutoryExportView.as_view(), name="payroll-statutory-export"),
]
