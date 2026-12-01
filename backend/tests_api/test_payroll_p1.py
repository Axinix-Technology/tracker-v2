import datetime
import threading
from decimal import Decimal
from django.db import close_old_connections
from django.test import TestCase, TransactionTestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from payroll.models import SalaryStructure, PayrollRun, Payroll
from control_plane.licensing import ensure_test_tenant_and_license
from populate_core.models import AccessPolicy
from users.models import Role

User = get_user_model()


class PayrollIntegrityP1TestCase(TestCase):
    """Reproduces and verifies F-PAY-003: status transition guards, frozen fields, and duplicate PayrollRun constraint."""

    def setUp(self):
        self.role_admin, _ = Role.objects.get_or_create(
            name="Admin", defaults={"is_superadmin": True, "status": 1}
        )
        self.admin = User.objects.create_user(
            username="pay_p1_admin", email="pay_p1_admin@acme.test", password="Pass@123", role=self.role_admin
        )
        self.emp = User.objects.create_user(
            username="pay_p1_emp", email="pay_p1_emp@acme.test", password="Pass@123", role=self.role_admin
        )
        ensure_test_tenant_and_license(
            tenant_id="acme-pay-p1",
            enabled_modules=["attendance", "payroll"],
            users=[self.admin, self.emp],
        )

    def _client(self):
        c = APIClient()
        c.force_authenticate(user=self.admin)
        self.admin.tenant_id = "acme-pay-p1"
        return c

    def test_payroll_cannot_move_backwards_or_edit_after_paid(self):
        pay = Payroll.objects.create(
            employee=self.emp,
            month=10,
            year=2026,
            payroll_status="Paid",
            gross_salary=Decimal("50000.00"),
            net_salary=Decimal("45000.00"),
        )
        client = self._client()

        # Attempt backwards transition Paid -> Draft
        res_back = client.put(
            f"/api/populate/update/payrolls/{pay.id}",
            {"payroll_status": "Draft"},
            format="json",
            HTTP_X_TENANT_ID="acme-pay-p1",
        )
        self.assertEqual(res_back.status_code, 400)
        pay.refresh_from_db()
        self.assertEqual(pay.payroll_status, "Paid")

        # Attempt any edit after Paid (even remarks)
        res_edit = client.put(
            f"/api/populate/update/payrolls/{pay.id}",
            {"remarks": "tampered"},
            format="json",
            HTTP_X_TENANT_ID="acme-pay-p1",
        )
        self.assertEqual(res_edit.status_code, 400)

    def test_frozen_fields_include_leave_overtime_and_employer_contributions(self):
        pay = Payroll.objects.create(
            employee=self.emp,
            month=11,
            year=2026,
            payroll_status="Approved",
            leave_days=1.0,
            overtime_hours=2.0,
            pf_employer_contribution=Decimal("1800.00"),
            esi_employer_contribution=Decimal("500.00"),
        )
        client = self._client()
        for field, val in [
            ("leave_days", 5.0),
            ("overtime_hours", 10.0),
            ("pf_employer_contribution", "9999.00"),
            ("esi_employer_contribution", "9999.00"),
        ]:
            res = client.put(
                f"/api/populate/update/payrolls/{pay.id}",
                {field: val},
                format="json",
                HTTP_X_TENANT_ID="acme-pay-p1",
            )
            self.assertEqual(res.status_code, 400, f"Expected 400 when mutating frozen field {field}")

    def test_duplicate_payroll_run_blocked_by_db_constraint(self):
        PayrollRun.objects.create(month=11, year=2026, run_status="Draft", status=1)
        from django.db import IntegrityError
        with self.assertRaises(IntegrityError):
            PayrollRun.objects.create(month=11, year=2026, run_status="Draft", status=1)

    def test_payroll_only_tenant_has_zero_403s_on_payroll_models_and_403_on_period_closures(self):
        from control_plane.licensing import LicenseEnforcement
        from control_plane.models import Tenant, UserLogin

        tenant, _ = Tenant.objects.update_or_create(
            tenant_id="payroll-only-co",
            defaults={
                "name": "Payroll Only Co",
                "subdomain": "payroll-only-co",
                "database_name": "tracker_payroll_only_co",
                "plan": "Standard",
                "status": "Active",
                "enabled_modules": ["payroll"],
            },
        )
        LicenseEnforcement.issue_license(
            tenant=tenant,
            plan="Standard",
            seat_limit=50,
            enabled_modules=["payroll"],
            actor="TestSetup",
        )
        UserLogin.objects.update_or_create(
            email=self.admin.email,
            defaults={"tenant": tenant, "user_id": self.admin.id, "is_superadmin": True},
        )
        c = APIClient()
        c.force_authenticate(user=self.admin)
        self.admin.tenant_id = "payroll-only-co"

        for model in ("salary_structures", "payroll_runs", "payrolls", "expenses"):
            res = c.post(f"/api/populate/read/{model}", {"limit": 10}, format="json", HTTP_X_TENANT_ID="payroll-only-co")
            self.assertEqual(res.status_code, 200, f"Expected 200 for {model} on payroll-only tenant")

        res_closure = c.post("/api/populate/read/period_closures", {"limit": 10}, format="json", HTTP_X_TENANT_ID="payroll-only-co")
        self.assertEqual(res_closure.status_code, 403)


class SalaryStructureConcurrencyP1TestCase(TransactionTestCase):
    """Real MySQL concurrency test: 3+ concurrent SalaryStructure creates produce unique sequential versions."""

    def setUp(self):
        self.role_admin, _ = Role.objects.get_or_create(
            name="Admin", defaults={"is_superadmin": True, "status": 1}
        )
        self.admin = User.objects.create_user(
            username="pay_conc_admin", email="pay_conc_admin@acme.test", password="Pass@123", role=self.role_admin
        )
        self.emp = User.objects.create_user(
            username="pay_conc_emp", email="pay_conc_emp@acme.test", password="Pass@123", role=self.role_admin
        )
        ensure_test_tenant_and_license(
            tenant_id="acme-pay-conc",
            enabled_modules=["attendance", "payroll"],
            users=[self.admin, self.emp],
        )

    def test_concurrent_salary_structure_creates_unique_sequential_versions(self):
        barrier = threading.Barrier(4)
        results = []
        errors = []
        lock = threading.Lock()

        def worker(idx):
            close_old_connections()
            try:
                client = APIClient()
                client.force_authenticate(user=self.admin)
                self.admin.tenant_id = "acme-pay-conc"
                barrier.wait(timeout=10)
                res = client.post(
                    "/api/populate/create/salary_structures",
                    {
                        "employee_id": self.emp.id,
                        "effective_from": f"2026-0{idx + 1}-01",
                        "ctc": str(500000 + idx * 10000),
                    },
                    format="json",
                    HTTP_X_TENANT_ID="acme-pay-conc",
                )
                with lock:
                    results.append((res.status_code, res.data))
            except Exception as exc:
                with lock:
                    errors.append(repr(exc))
            finally:
                close_old_connections()

        threads = [threading.Thread(target=worker, args=(i,)) for i in range(4)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=20)

        self.assertEqual(errors, [])
        self.assertTrue(all(code in (200, 201) for code, _ in results), f"Unexpected statuses: {results}")
        versions = sorted(
            SalaryStructure.objects.filter(employee=self.emp, status=1).values_list("version", flat=True)
        )
        self.assertEqual(versions, [1, 2, 3, 4])
