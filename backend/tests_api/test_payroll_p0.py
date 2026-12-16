import datetime
from decimal import Decimal
from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from payroll.models import SalaryStructure, PayrollRun, Payroll, Expense
from control_plane.licensing import ensure_test_tenant_and_license, LicenseEnforcement
from control_plane.models import Tenant, UserLogin
from populate_core.models import AccessPolicy
from users.models import Role, ProfessionalInfo, Client

User = get_user_model()


class PayrollScopeP0TestCase(TestCase):
    """Reproduces and verifies F-PAY-001: tenant-wide salary/payslip/expense read & write scoping."""

    def setUp(self):
        self.role_emp, _ = Role.objects.get_or_create(
            name="Employee", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_mgr, _ = Role.objects.get_or_create(
            name="Manager", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_payroll_admin, _ = Role.objects.get_or_create(
            name="PayrollAdmin", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_admin, _ = Role.objects.get_or_create(
            name="Admin", defaults={"is_superadmin": True, "status": 1}
        )

        # Standard Employee: has read on salary_structure, payroll, expense
        for model_name in ("salary_structure", "payroll", "expense"):
            AccessPolicy.objects.update_or_create(
                role_id=self.role_emp.id,
                model_name=model_name,
                defaults={"actions": ["read", "create", "update", "delete"], "conditions": {}, "status": 1},
            )
            AccessPolicy.objects.update_or_create(
                role_id=self.role_mgr.id,
                model_name=model_name,
                defaults={"actions": ["read", "create", "update", "delete"], "conditions": {}, "status": 1},
            )
            AccessPolicy.objects.update_or_create(
                role_id=self.role_payroll_admin.id,
                model_name=model_name,
                defaults={"actions": ["read", "create", "update", "delete", "all"], "conditions": {}, "status": 1},
            )

        self.emp_a = User.objects.create_user(
            username="pay_emp_a", email="pay_emp_a@acme.test", password="Pass@123", role=self.role_emp
        )
        self.emp_b = User.objects.create_user(
            username="pay_emp_b", email="pay_emp_b@acme.test", password="Pass@123", role=self.role_emp
        )
        self.emp_c = User.objects.create_user(
            username="pay_emp_c", email="pay_emp_c@acme.test", password="Pass@123", role=self.role_emp
        )
        self.manager = User.objects.create_user(
            username="pay_mgr", email="pay_mgr@acme.test", password="Pass@123", role=self.role_mgr
        )
        self.payroll_admin = User.objects.create_user(
            username="pay_adm", email="pay_adm@acme.test", password="Pass@123", role=self.role_payroll_admin
        )
        self.admin = User.objects.create_user(
            username="pay_super", email="pay_super@acme.test", password="Pass@123", role=self.role_admin
        )

        # emp_b reports to manager; emp_c does not
        ProfessionalInfo.objects.update_or_create(
            user=self.emp_b, defaults={"reporting_manager": self.manager}
        )

        ensure_test_tenant_and_license(
            tenant_id="acme-pay",
            enabled_modules=["attendance", "payroll"],
            users=[self.emp_a, self.emp_b, self.emp_c, self.manager, self.payroll_admin, self.admin],
        )

        self.other_tenant_user = User.objects.create_user(
            username="beta_pay", email="beta_pay@beta.test", password="Pass@123", role=self.role_admin
        )
        self.beta_tenant, _ = Tenant.objects.update_or_create(
            tenant_id="beta-pay",
            defaults={
                "name": "Beta Payroll Corp",
                "subdomain": "beta-pay",
                "database_name": "tracker_beta_pay",
                "plan": "Standard",
                "status": "Active",
                "enabled_modules": ["attendance", "payroll"],
            },
        )
        LicenseEnforcement.issue_license(
            tenant=self.beta_tenant,
            plan="Standard",
            seat_limit=50,
            enabled_modules=["attendance", "payroll"],
            actor="TestSetup",
        )
        UserLogin.objects.update_or_create(
            email=self.other_tenant_user.email,
            defaults={"tenant": self.beta_tenant, "user_id": self.other_tenant_user.id, "is_superadmin": True},
        )

        self.client_org, _ = Client.objects.get_or_create(
            name="Acme Client", defaults={"status": 1}
        )
        eff = datetime.date(2026, 1, 1)
        self.ss_a = SalaryStructure.objects.create(employee=self.emp_a, ctc=Decimal("600000.00"), effective_from=eff)
        self.ss_b = SalaryStructure.objects.create(employee=self.emp_b, ctc=Decimal("900000.00"), effective_from=eff)
        self.ss_c = SalaryStructure.objects.create(employee=self.emp_c, ctc=Decimal("700000.00"), effective_from=eff)

        self.pay_a = Payroll.objects.create(employee=self.emp_a, month=11, year=2026, gross_salary=Decimal("50000.00"), net_salary=Decimal("45000.00"))
        self.pay_b = Payroll.objects.create(employee=self.emp_b, month=11, year=2026, gross_salary=Decimal("75000.00"), net_salary=Decimal("68000.00"))
        self.pay_c = Payroll.objects.create(employee=self.emp_c, month=11, year=2026, gross_salary=Decimal("58000.00"), net_salary=Decimal("52000.00"))
        self.pay_m = Payroll.objects.create(employee=self.manager, month=11, year=2026, gross_salary=Decimal("95000.00"), net_salary=Decimal("85000.00"))

        self.exp_a = Expense.objects.create(employee=self.emp_a, client=self.client_org, date=datetime.date(2026, 11, 5), expense_period="2026-11", day_total=Decimal("500.00"))
        self.exp_b = Expense.objects.create(employee=self.emp_b, client=self.client_org, date=datetime.date(2026, 11, 5), expense_period="2026-11", day_total=Decimal("800.00"))
        self.exp_c = Expense.objects.create(employee=self.emp_c, client=self.client_org, date=datetime.date(2026, 11, 5), expense_period="2026-11", day_total=Decimal("300.00"))
        self.exp_m = Expense.objects.create(employee=self.manager, client=self.client_org, date=datetime.date(2026, 11, 5), expense_period="2026-11", day_total=Decimal("400.00"))

    def _client_for(self, user, tenant_id="acme-pay"):
        client = APIClient()
        client.force_authenticate(user=user)
        user.tenant_id = tenant_id
        return client

    def test_employee_sees_only_own_salary_payslip_and_expense(self):
        client = self._client_for(self.emp_a)

        res_ss = client.post("/api/populate/read/salary_structures", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-pay")
        self.assertEqual(res_ss.status_code, 200)
        self.assertEqual({r["id"] for r in res_ss.data.get("data", [])}, {self.ss_a.id})

        res_pay = client.post("/api/populate/read/payrolls", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-pay")
        self.assertEqual(res_pay.status_code, 200)
        self.assertEqual({r["id"] for r in res_pay.data.get("data", [])}, {self.pay_a.id})

        res_exp = client.post("/api/populate/read/expenses", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-pay")
        self.assertEqual(res_exp.status_code, 200)
        self.assertEqual({r["id"] for r in res_exp.data.get("data", [])}, {self.exp_a.id})

    def test_employee_cannot_fetch_update_or_delete_other_payslip_by_id(self):
        client = self._client_for(self.emp_a)

        res_get = client.get(f"/api/populate/read/payrolls/{self.pay_b.id}", HTTP_X_TENANT_ID="acme-pay")
        self.assertIn(res_get.status_code, (403, 404))

        res_detail = client.post(
            "/api/populate/read/payrolls",
            {"filter": {"id": self.pay_b.id}},
            format="json",
            HTTP_X_TENANT_ID="acme-pay",
        )
        if res_detail.status_code == 200:
            self.assertIn(res_detail.data.get("data"), (None, [], {}))
        else:
            self.assertIn(res_detail.status_code, (403, 404))

        res_upd = client.put(
            f"/api/populate/update/payrolls/{self.pay_b.id}",
            {"net_salary": "1.00"},
            format="json",
            HTTP_X_TENANT_ID="acme-pay",
        )
        self.assertIn(res_upd.status_code, (403, 404))

        res_del = client.delete(
            f"/api/populate/delete/payrolls/{self.pay_b.id}",
            HTTP_X_TENANT_ID="acme-pay",
        )
        self.assertIn(res_del.status_code, (403, 404))
        self.assertTrue(Payroll.objects.filter(id=self.pay_b.id, status=1).exists())

    def test_manager_sees_team_expenses_only_never_team_salaries_or_payslips(self):
        client = self._client_for(self.manager)

        # Expenses: own + direct report emp_b (not emp_a or emp_c)
        res_exp = client.post("/api/populate/read/expenses", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-pay")
        self.assertEqual(res_exp.status_code, 200)
        self.assertEqual({r["id"] for r in res_exp.data.get("data", [])}, {self.exp_m.id, self.exp_b.id})

        # SalaryStructure: never team salaries unless salary_structure.all is granted
        res_ss = client.post("/api/populate/read/salary_structures", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-pay")
        self.assertEqual(res_ss.status_code, 200)
        self.assertEqual({r["id"] for r in res_ss.data.get("data", [])}, set())

        # Payroll: only own payslip (pay_m), never emp_b's payslip
        res_pay = client.post("/api/populate/read/payrolls", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-pay")
        self.assertEqual(res_pay.status_code, 200)
        self.assertEqual({r["id"] for r in res_pay.data.get("data", [])}, {self.pay_m.id})

    def test_payroll_admin_sees_all_in_tenant(self):
        client = self._client_for(self.payroll_admin)
        res_pay = client.post("/api/populate/read/payrolls", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-pay")
        self.assertEqual(res_pay.status_code, 200)
        self.assertEqual(
            {r["id"] for r in res_pay.data.get("data", [])},
            {self.pay_a.id, self.pay_b.id, self.pay_c.id, self.pay_m.id},
        )

    def test_cross_tenant_returns_nothing_or_403(self):
        client = self._client_for(self.other_tenant_user, tenant_id="beta-pay")
        self.other_tenant_user._cross_tenant_mismatch = True
        res = client.post("/api/populate/read/payrolls", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-pay")
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.data.get("data", []), [])

    def test_payroll_create_ignores_client_totals_and_status(self):
        client = self._client_for(self.payroll_admin)
        res = client.post(
            "/api/populate/create/payrolls",
            {
                "employee_id": self.emp_a.id,
                "month": 12,
                "year": 2026,
                "payroll_status": "Paid",
                "gross_salary": "999999.00",
                "net_salary": "888888.00",
                "overtime_pay": "5000.00",
                "earned_breakdown": {"BASIC": 999999},
                "deduction_breakdown": {"PF_EE": 0},
            },
            format="json",
            HTTP_X_TENANT_ID="acme-pay",
        )
        self.assertIn(res.status_code, (200, 201))
        created = Payroll.objects.get(employee=self.emp_a, month=12, year=2026)
        self.assertEqual(created.payroll_status, "Draft")
        self.assertEqual(created.gross_salary, Decimal("0.00"))
        self.assertEqual(created.net_salary, Decimal("0.00"))
        self.assertEqual(created.overtime_pay, Decimal("0.00"))
        self.assertEqual(created.earned_breakdown, {})
        self.assertEqual(created.deduction_breakdown, {})

    def test_seed_workhub_modules_preserves_custom_price_and_removes_unbuilt_payroll_claims(self):
        from django.core.management import call_command
        from control_plane.models import Module

        Module.objects.update_or_create(
            module_id="payroll",
            defaults={
                "name": "Old Payroll",
                "category": "Finance & HR",
                "price_per_user_monthly": Decimal("99.00"),
                "currency": "USD",
                "is_active": False,
                "lifecycle_status": 1,
            },
        )
        call_command("seed_workhub_modules")
        mod = Module.objects.get(module_id="payroll")
        self.assertEqual(mod.price_per_user_monthly, Decimal("99.00"))
        self.assertEqual(mod.currency, "USD")
        self.assertFalse(mod.is_active)
        joined = " ".join(mod.features).lower()
        for banned in ("pf, esi", "encrypted pdf", "bank disbursement"):
            self.assertNotIn(banned, joined)
