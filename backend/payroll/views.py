from types import SimpleNamespace

from django.conf import settings
from django.core.mail import EmailMessage
from django.http import HttpResponse
from populate_core.response.exceptions import PopulateEngineError
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from control_plane.licensing import LicenseEnforcement, require_feature
from control_plane.models import Tenant
from control_plane.registry import is_model_entitled
from payroll.engine import render_payslip_pdf_bytes
from payroll.models import Payroll
from payroll.services import PayrollService


def _get_scoped_payroll(request, payroll_id: int) -> tuple[Payroll | None, Response | None]:
    user = request.user
    tenant_id = getattr(user, "tenant_id", None)
    if tenant_id:
        tenant = Tenant.objects.using("default").filter(tenant_id=tenant_id).first()
        if tenant is None:
            return None, Response(
                {"success": False, "error": {"code": "TENANT_NOT_FOUND", "message": "Tenant not found."}},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            state = LicenseEnforcement.evaluate_license_state(tenant)
        except PopulateEngineError as exc:
            return None, Response(
                {"success": False, "error": {"code": exc.code, "message": exc.message}},
                status=exc.status_code,
            )
        if not is_model_entitled("payroll", state.get("enabled_modules") or []):
            return None, Response(
                {"success": False, "error": {"code": "MODULE_NOT_SUBSCRIBED", "message": "Organization has not subscribed to module 'payroll'."}},
                status=status.HTTP_403_FORBIDDEN,
            )

    ctx = SimpleNamespace(
        user=user,
        tenant_id=tenant_id,
        is_superadmin=bool(getattr(user, "is_superadmin", False)),
        action="read",
    )
    scope = PayrollService().get_policy_scope(ctx)
    payslip = Payroll.objects.select_related("employee").filter(scope, pk=payroll_id).first()
    if payslip is None:
        return None, Response(
            {"success": False, "error": {"code": "NOT_FOUND", "message": "Payslip not found or access denied."}},
            status=status.HTTP_404_NOT_FOUND,
        )
    return payslip, None


class PayslipPdfView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, payroll_id: int):
        payslip, err = _get_scoped_payroll(request, payroll_id)
        if err is not None:
            return err
        pdf_bytes = render_payslip_pdf_bytes(payslip)
        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        resp["Content-Disposition"] = f'attachment; filename="payslip_{payslip.year}_{payslip.month:02d}_{payslip.employee_id}.pdf"'
        return resp


class PayslipEmailView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, payroll_id: int):
        payslip, err = _get_scoped_payroll(request, payroll_id)
        if err is not None:
            return err
        recipient = getattr(payslip.employee, "email", None)
        if not recipient:
            return Response(
                {"success": False, "error": {"code": "EMAIL_MISSING", "message": "Employee email is not configured."}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        pdf_bytes = render_payslip_pdf_bytes(payslip)
        email = EmailMessage(
            subject=f"Payslip for {payslip.month:02d}/{payslip.year}",
            body=f"Please find attached your payslip for {payslip.month:02d}/{payslip.year}. Net Salary: INR {payslip.net_salary}",
            from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@workhub.local"),
            to=[recipient],
        )
        email.attach(f"payslip_{payslip.year}_{payslip.month:02d}.pdf", pdf_bytes, "application/pdf")
        email.send(fail_silently=False)
        return Response({"success": True, "recipient": recipient, "payroll_id": payslip.id})


class StatutoryExportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        ctx = SimpleNamespace(
            user=user,
            tenant_id=getattr(user, "tenant_id", None),
            is_superadmin=bool(getattr(user, "is_superadmin", False)),
            action="export",
        )
        try:
            require_feature(ctx, "payroll", "statutory_exports")
        except PopulateEngineError as exc:
            return Response(
                {"success": False, "error": {"code": exc.code, "message": exc.message}},
                status=exc.status_code,
            )

        month = int(request.query_params.get("month") or 0)
        year = int(request.query_params.get("year") or 0)
        scope = PayrollService().get_policy_scope(ctx)
        qs = Payroll.objects.select_related("employee").filter(scope)
        if month:
            qs = qs.filter(month=month)
        if year:
            qs = qs.filter(year=year)

        rows = []
        for p in qs[:500]:
            ded = p.deduction_breakdown or {}
            rows.append({
                "payroll_id": p.id,
                "employee_id": p.employee_id,
                "month": p.month,
                "year": p.year,
                "gross_salary": str(p.gross_salary),
                "net_salary": str(p.net_salary),
                "pf_employee": str(ded.get("PF", "0.00")),
                "pf_employer": str(p.pf_employer_contribution),
                "esi_employee": str(ded.get("ESI", "0.00")),
                "esi_employer": str(p.esi_employer_contribution),
                "pt": str(ded.get("PT", "0.00")),
                "tds": str(ded.get("TDS", "0.00")),
            })
        return Response({"success": True, "count": len(rows), "records": rows})
