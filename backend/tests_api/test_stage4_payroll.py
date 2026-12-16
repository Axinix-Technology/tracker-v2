import datetime
from decimal import Decimal
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase
from populate_core.response.exceptions import AuthorizationError, ValidationError
from rest_framework.test import APIClient

from attendance.models import Attendance
from control_plane.licensing import LicenseEnforcement, require_feature
from control_plane.models import Tenant
from control_plane.tier_catalog import build_default_module_entitlements, calculate_module_quote
from payroll.engine import aggregate_attendance_for_payroll, compute_payroll_for_employee
from payroll.models import Payroll, SalaryStructure
from payroll.services import ExpenseService, PayrollRunService, PayrollService, SalaryStructureService
from users.models import Role


class Stage4PayrollTests(TestCase):
    """Stage 4: India-first calculation engine, attendance bridge, tier matrix, PDF/email & ABAC."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="pay-co",
            name="Pay Co",
            subdomain="payco",
            database_name="default",
            plan="Standard",
            status="Active",
            enabled_modules=[],
        )
        LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Standard",
            seat_limit=25,
            enabled_modules=[],
        )
        role = Role.objects.create(name="Employee", is_superadmin=False)
        User = get_user_model()
        self.emp = User.objects.create_user(username="pay_emp", email="payemp@example.com", password="p", role=role)
        self.other = User.objects.create_user(username="pay_other", email="payother@example.com", password="p", role=role)
        self.emp.tenant_id = self.tenant.tenant_id
        self.other.tenant_id = self.tenant.tenant_id
        self.ctx = SimpleNamespace(
            user=self.emp,
            tenant_id=self.tenant.tenant_id,
            is_superadmin=False,
            metadata={},
        )

    def _set_tier(self, tier: str | None, extra_modules: list[str] | None = None):
        if tier is None:
            LicenseEnforcement.upgrade_license(tenant=self.tenant, plan="Standard", enabled_modules=[], module_entitlements={})
            return
        mods = ["payroll", *(extra_modules or [])]
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant,
            plan=tier.title(),
            enabled_modules=mods,
            module_entitlements=build_default_module_entitlements(mods, tier),
        )

    def test_india_first_calculation_engine_and_attendance_bridge(self):
        self._set_tier("standard", extra_modules=[])
        SalaryStructure.objects.create(
            employee=self.emp,
            version=1,
            effective_from=datetime.date(2026, 1, 1),
            ctc=Decimal("240000.00"),  # 20,000 / month
            pf_employee_percent=12.0,
            pf_ceiling=15000.0,
            esi_applicable=True,
            overtime_rate=200.0,
            status=1,
        )
        # Standalone without attendance module -> bridge returns None, calculation still works
        self.assertIsNone(aggregate_attendance_for_payroll(self.emp.id, 11, 2026, context=self.ctx))
        calc = compute_payroll_for_employee(
            self.emp.id,
            11,
            2026,
            attendance_override={"working_days": 30, "lop_days": 3, "overtime_hours": 2},
            context=self.ctx,
        )
        # 20,000 * (27/30) = 18,000 + 400 OT = 18,400 gross
        self.assertEqual(calc["gross_salary"], Decimal("18400.00"))
        self.assertEqual(calc["overtime_pay"], Decimal("400.00"))
        # Basic = 9,000 -> PF = 1,080; ESI = 0.75% of 18,400 = 138; PT = 200; TDS = 0
        self.assertEqual(Decimal(calc["deduction_breakdown"]["PF"]), Decimal("1080.00"))
        self.assertEqual(Decimal(calc["deduction_breakdown"]["ESI"]), Decimal("138.00"))
        self.assertEqual(Decimal(calc["deduction_breakdown"]["PT"]), Decimal("200.00"))
        self.assertEqual(calc["net_salary"], Decimal("16982.00"))

        # With attendance module subscribed -> bridge aggregates Attendance rows
        self._set_tier("standard", extra_modules=["attendance"])
        Attendance.objects.create(employee=self.emp, date=datetime.date(2026, 11, 2), status="Present")
        Attendance.objects.create(employee=self.emp, date=datetime.date(2026, 11, 3), status="Absent")
        bridge = aggregate_attendance_for_payroll(self.emp.id, 11, 2026, context=self.ctx)
        self.assertIsNotNone(bridge)
        self.assertEqual(bridge["present_days"], Decimal("1.00"))
        self.assertEqual(bridge["lop_days"], Decimal("1.00"))

    def test_payroll_tier_matrix_and_security_guards(self):
        with self.assertRaises(AuthorizationError) as ctx_off:
            require_feature(self.ctx, "payroll", "digital_payslips")
        self.assertEqual(ctx_off.exception.code, "MODULE_NOT_SUBSCRIBED")

        # Standard -> payroll_run, expense_claims, salary_versioning (v2), statutory_exports blocked
        self._set_tier("standard")
        SalaryStructure.objects.create(
            employee=self.emp,
            version=1,
            effective_from=datetime.date(2026, 1, 1),
            ctc=Decimal("300000.00"),
            status=1,
        )
        with self.assertRaises(AuthorizationError) as ctx_run:
            PayrollRunService().before_create(self.ctx, {"month": 11, "year": 2026})
        self.assertEqual(ctx_run.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx_exp:
            ExpenseService().before_create(self.ctx, {"client": 1, "date": "2026-11-01"})
        self.assertEqual(ctx_exp.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx_ver:
            SalaryStructureService().before_create(
                self.ctx,
                {"employee": self.emp.id, "effective_from": "2026-06-01", "ctc": "400000"},
            )
        self.assertEqual(ctx_ver.exception.code, "FEATURE_NOT_ENTITLED")

        # PayrollRunService.get_policy_scope isolates non-privileged employee
        self.assertEqual(list(PayrollRunService().get_policy_scope(self.ctx).children), [("pk__in", [])])

        # Paid -> Draft transition blocked (F-PAY-003)
        paid_rec = Payroll.objects.create(
            employee=self.emp,
            month=10,
            year=2026,
            payroll_status="Paid",
            gross_salary=Decimal("25000.00"),
            net_salary=Decimal("22000.00"),
            status=1,
        )
        with self.assertRaises(ValidationError):
            PayrollService().before_update(self.ctx, paid_rec, {"payroll_status": "Draft"})

    def test_payslip_pdf_email_and_statutory_export_endpoints(self):
        self._set_tier("standard")
        p_own = Payroll.objects.create(
            employee=self.emp,
            month=11,
            year=2026,
            payroll_status="Computed",
            gross_salary=Decimal("25000.00"),
            net_salary=Decimal("23000.00"),
            deduction_breakdown={"PF": "1800.00", "PT": "200.00"},
            status=1,
        )
        p_other = Payroll.objects.create(
            employee=self.other,
            month=11,
            year=2026,
            payroll_status="Computed",
            gross_salary=Decimal("25000.00"),
            net_salary=Decimal("23000.00"),
            status=1,
        )

        client = APIClient()
        client.force_authenticate(user=self.emp)

        # Own PDF & email -> 200
        pdf_res = client.get(f"/api/payroll/payslips/{p_own.id}/pdf/")
        self.assertEqual(pdf_res.status_code, 200)
        self.assertTrue(pdf_res.content.startswith(b"%PDF-1.4"))

        email_res = client.post(f"/api/payroll/payslips/{p_own.id}/email/")
        self.assertEqual(email_res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)

        # Other employee's payslip -> 404
        self.assertEqual(client.get(f"/api/payroll/payslips/{p_other.id}/pdf/").status_code, 404)

        # Statutory export on Standard -> 403 FEATURE_NOT_ENTITLED; on Scale -> 200
        self.assertEqual(client.get("/api/payroll/statutory-export/").status_code, 403)
        self._set_tier("scale")
        stat_res = client.get("/api/payroll/statutory-export/?month=11&year=2026")
        self.assertEqual(stat_res.status_code, 200)
        self.assertEqual(stat_res.json()["count"], 1)

    def test_payroll_golden_pricing(self):
        q = calculate_module_quote("payroll", "standard", seats=25, billing_cycle_days=30, include_setup_fee=True)
        self.assertEqual(q["subtotal_inr"], Decimal("8498.00"))
        self.assertEqual(q["gst_inr"], Decimal("1529.64"))
        self.assertEqual(q["total_inr"], Decimal("10027.64"))
