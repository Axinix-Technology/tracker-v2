import datetime
import json
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from attendance.models import Shift, ShiftAssignment
from attendance.services import _resolve_policy_and_shift
from control_plane.licensing import LicenseEnforcement
from control_plane.models import Tenant, UserLogin


User = get_user_model()


class StageBBulkShiftAssignmentTests(TestCase):
    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="stage_b_bulk_shift",
            name="Stage B Bulk Shift Org",
            subdomain="stage-b-bulk-shift",
            database_name="default",
            status="Active",
            enabled_modules=["attendance"],
        )
        LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Enterprise",
            seat_limit=200,
            enabled_modules=["attendance"],
        )

        self.admin = User.objects.create_user(
            username="admin_stageb",
            email="admin_stageb@example.com",
            password="StrongPassword!123",
            first_name="Admin",
            last_name="HR",
            is_superuser=True,
            is_staff=True,
        )
        UserLogin.objects.create(
            email=self.admin.email,
            tenant=self.tenant,
            user_id=self.admin.id,
            is_superadmin=True,
            is_active=True,
        )

        self.employee_user = User.objects.create_user(
            username="emp_regular_stageb",
            email="emp_regular_stageb@example.com",
            password="StrongPassword!123",
            first_name="Regular",
            last_name="Staff",
        )
        UserLogin.objects.create(
            email=self.employee_user.email,
            tenant=self.tenant,
            user_id=self.employee_user.id,
            is_superadmin=False,
            is_active=True,
        )

        self.shift_morning = Shift.objects.create(
            name="Morning 9-6",
            start_time=datetime.time(9, 0),
            end_time=datetime.time(18, 0),
            grace_period_mins=15,
            is_active=True,
            status=1,
        )
        self.shift_general = Shift.objects.create(
            name="General 10-7",
            start_time=datetime.time(10, 0),
            end_time=datetime.time(19, 0),
            grace_period_mins=15,
            is_active=True,
            status=1,
        )
        self.shift_inactive = Shift.objects.create(
            name="Retired Shift",
            start_time=datetime.time(6, 0),
            end_time=datetime.time(14, 0),
            grace_period_mins=10,
            is_active=False,
            status=0,
        )

        self.admin_client = self._auth_client(self.admin)
        self.emp_client = self._auth_client(self.employee_user)

    def _auth_client(self, user):
        client = APIClient()
        client.force_authenticate(user=user)
        return client

    def test_01_bulk_assign_105_employees_atomic_success(self):
        employees = User.objects.bulk_create([
            User(
                username=f"bulk_emp_{i}",
                email=f"bulk_emp_{i}@example.com",
                first_name="Worker",
                last_name=f"No{i}",
                is_active=True,
            )
            for i in range(105)
        ])
        payload = [
            {
                "employeeId": emp.id,
                "shiftId": self.shift_morning.id,
                "start_date": "2026-12-01",
                "end_date": None,
                "is_active": True,
                "status": 1,
            }
            for emp in employees
        ]
        res = self.admin_client.post(
            "/api/populate/bulk-create/shift_assignments",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(
            ShiftAssignment.objects.filter(shiftId=self.shift_morning, is_active=True, status=1).count(),
            105,
        )

    def test_02_auto_closes_prior_open_ended_and_preserves_history(self):
        ShiftAssignment.objects.create(
            employeeId=self.employee_user,
            shiftId=self.shift_morning,
            start_date=datetime.date(2026, 12, 1),
            end_date=None,
            is_active=True,
            status=1,
        )
        res = self.admin_client.post(
            "/api/populate/bulk-create/shift_assignments",
            data=json.dumps([
                {
                    "employeeId": self.employee_user.id,
                    "shiftId": self.shift_general.id,
                    "start_date": "2026-12-24",
                    "end_date": None,
                    "is_active": True,
                    "status": 1,
                }
            ]),
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 201, res.content)

        old_row = ShiftAssignment.objects.get(employeeId=self.employee_user, shiftId=self.shift_morning)
        new_row = ShiftAssignment.objects.get(employeeId=self.employee_user, shiftId=self.shift_general)
        self.assertEqual(old_row.end_date, datetime.date(2026, 12, 23))
        self.assertIsNone(new_row.end_date)

        _, resolved_before = _resolve_policy_and_shift(self.employee_user, datetime.date(2026, 12, 23))
        _, resolved_after = _resolve_policy_and_shift(self.employee_user, datetime.date(2026, 12, 24))
        self.assertEqual(resolved_before.id, self.shift_morning.id)
        self.assertEqual(resolved_after.id, self.shift_general.id)

    def test_03_atomic_rollback_on_overlap_conflict_names_employee(self):
        emps = [
            User.objects.create_user(
                username=f"rb_emp_{i}",
                email=f"rb_emp_{i}@example.com",
                password="StrongPassword!123",
                first_name=f"Emp{i}",
                last_name="Tester",
            )
            for i in range(4)
        ]
        # Employee index 2 already has a fixed-range assignment overlapping 2026-12-20..2026-12-25.
        ShiftAssignment.objects.create(
            employeeId=emps[2],
            shiftId=self.shift_morning,
            start_date=datetime.date(2026, 12, 18),
            end_date=datetime.date(2026, 12, 26),
            is_active=True,
            status=1,
        )
        payload = [
            {
                "employeeId": emp.id,
                "shiftId": self.shift_general.id,
                "start_date": "2026-12-20",
                "end_date": "2026-12-30",
                "is_active": True,
                "status": 1,
            }
            for emp in emps
        ]
        res = self.admin_client.post(
            "/api/populate/bulk-create/shift_assignments",
            data=json.dumps(payload),
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 400, res.content)
        body_text = res.content.decode("utf-8")
        self.assertIn("Emp2 Tester", body_text)
        # Verify zero partial writes occurred.
        self.assertEqual(ShiftAssignment.objects.filter(shiftId=self.shift_general).count(), 0)

    def test_04_rejects_duplicate_same_employee_in_single_batch(self):
        # Identical, forward-ordered, and reversed-ordered duplicate rows must ALL fail atomically.
        cases = [
            ("2026-12-24", "2026-12-24"),
            ("2026-12-01", "2026-12-15"),
            ("2026-12-15", "2026-12-01"),
        ]
        for first_date, second_date in cases:
            payload = [
                {
                    "employeeId": self.employee_user.id,
                    "shiftId": self.shift_morning.id,
                    "start_date": first_date,
                    "end_date": None,
                    "is_active": True,
                    "status": 1,
                },
                {
                    "employeeId": self.employee_user.id,
                    "shiftId": self.shift_general.id,
                    "start_date": second_date,
                    "end_date": None,
                    "is_active": True,
                    "status": 1,
                },
            ]
            res = self.admin_client.post(
                "/api/populate/bulk-create/shift_assignments",
                data=json.dumps(payload),
                content_type="application/json",
            )
            self.assertEqual(res.status_code, 400, f"Case {first_date}->{second_date}: {res.content}")
            self.assertEqual(ShiftAssignment.objects.filter(employeeId=self.employee_user).count(), 0)

    def test_04b_rollback_restores_auto_closed_prior_shift_on_later_failure(self):
        # Emp 0 has an ongoing shift that WOULD be auto-closed.
        # Emp 1 triggers a conflict -> Emp 0's prior shift MUST stay open-ended (end_date=None).
        emp0 = User.objects.create_user(
            username="p0_emp0", email="p0_emp0@example.com", password="StrongPassword!123", first_name="Zero"
        )
        emp1 = User.objects.create_user(
            username="p0_emp1", email="p0_emp1@example.com", password="StrongPassword!123", first_name="One"
        )
        prior_open = ShiftAssignment.objects.create(
            employeeId=emp0,
            shiftId=self.shift_morning,
            start_date=datetime.date(2026, 12, 1),
            end_date=None,
            is_active=True,
            status=1,
        )
        ShiftAssignment.objects.create(
            employeeId=emp1,
            shiftId=self.shift_morning,
            start_date=datetime.date(2026, 12, 20),
            end_date=datetime.date(2026, 12, 30),
            is_active=True,
            status=1,
        )
        res = self.admin_client.post(
            "/api/populate/bulk-create/shift_assignments",
            data=json.dumps([
                {"employeeId": emp0.id, "shiftId": self.shift_general.id, "start_date": "2026-12-24", "end_date": None},
                {"employeeId": emp1.id, "shiftId": self.shift_general.id, "start_date": "2026-12-24", "end_date": None},
            ]),
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 400, res.content)
        prior_open.refresh_from_db()
        self.assertIsNone(prior_open.end_date, "Prior open-ended row must remain open after batch rollback")
        self.assertEqual(ShiftAssignment.objects.filter(shiftId=self.shift_general).count(), 0)

    def test_05_rejects_invalid_inputs_and_unauthorized_user(self):
        from attendance.models import AttendancePolicy
        from attendance.services import PolicyAssignmentService
        from populate_core.response.exceptions import ValidationError as CoreValidationError
        from types import SimpleNamespace

        inactive_emp = User.objects.create_user(
            username="inactive_emp_stageb",
            email="inactive_emp_stageb@example.com",
            password="StrongPassword!123",
            is_active=False,
        )
        bad_payloads = [
            [{"employeeId": self.employee_user.id, "shiftId": self.shift_inactive.id, "start_date": "2026-12-24"}],
            [{"employeeId": inactive_emp.id, "shiftId": self.shift_morning.id, "start_date": "2026-12-24"}],
            [{"employeeId": self.employee_user.id, "shiftId": self.shift_morning.id, "start_date": "2026-12-25", "end_date": "2026-12-24"}],
            [{"employeeId": self.employee_user.id, "shiftId": self.shift_morning.id, "start_date": "2026-12-24garbage"}],
            [{"employeeId": self.employee_user.id, "shiftId": self.shift_morning.id, "start_date": "2026-12-24", "status": True}],
            [{"employeeId": self.employee_user.id, "shiftId": self.shift_morning.id, "start_date": "2026-12-24", "status": 2}],
            [{"employeeId": self.employee_user.id, "shiftId": self.shift_morning.id, "start_date": "2026-12-24", "is_active": "false"}],
        ]
        for payload in bad_payloads:
            res = self.admin_client.post(
                "/api/populate/bulk-create/shift_assignments",
                data=json.dumps(payload),
                content_type="application/json",
            )
            self.assertEqual(res.status_code, 400, f"Expected 400 for {payload}, got {res.status_code}: {res.content}")

        # Verify service-level strict parsers reject week/compact dates and float status directly
        # (populate_core's pre-validator converts valid Python 3.11 fromisoformat strings and int(1.9) upstream).
        from attendance.services import _parse_binary_status, _parse_iso_date
        with self.assertRaises(CoreValidationError):
            _parse_iso_date("2026-W52-4", "start_date")
        with self.assertRaises(CoreValidationError):
            _parse_iso_date("20261224", "start_date")
        with self.assertRaises(CoreValidationError):
            _parse_binary_status(1.9)
        with self.assertRaises(CoreValidationError):
            _parse_binary_status(0.5)

        # PolicyAssignmentService P1-2: rejects string "false" and float status on create/update.
        pol = AttendancePolicy.objects.create(name="P1-2 Check Policy")
        pas = PolicyAssignmentService()
        ctx = SimpleNamespace(is_superadmin=True)
        with self.assertRaises(CoreValidationError):
            pas.before_create(ctx, {"policy": pol, "scope_type": "company", "effective_from": "2026-12-01", "is_active": "false"})
        with self.assertRaises(CoreValidationError):
            pas.before_create(ctx, {"policy": pol, "scope_type": "company", "effective_from": "2026-12-01", "status": 1.9})

        # Non-admin employee without create permission must be denied.
        unauth_res = self.emp_client.post(
            "/api/populate/bulk-create/shift_assignments",
            data=json.dumps([
                {
                    "employeeId": self.employee_user.id,
                    "shiftId": self.shift_morning.id,
                    "start_date": "2026-12-24",
                }
            ]),
            content_type="application/json",
        )
        self.assertIn(unauth_res.status_code, (401, 403), unauth_res.content)
