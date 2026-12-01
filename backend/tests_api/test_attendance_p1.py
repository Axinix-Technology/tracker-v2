import pathlib
import threading
from django.test import TestCase, TransactionTestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from control_plane.licensing import ensure_test_tenant_and_license
from control_plane.registry import CLIENT_BUSINESS_MODULES
from populate_core.models import AccessPolicy
from users.models import Role

User = get_user_model()


class StandaloneAttendanceBoundaryP1TestCase(TestCase):
    """F-ATT-003: Standalone attendance tenant has zero 403s and no cross-module UI calls."""

    def setUp(self):
        self.role_admin, _ = Role.objects.get_or_create(
            name="Admin", defaults={"is_superadmin": True, "status": 1}
        )
        self.admin = User.objects.create_user(
            username="att_only_admin",
            email="att_only@acme.test",
            password="Pass@123",
            role=self.role_admin,
        )
        ensure_test_tenant_and_license(
            tenant_id="acme-standalone",
            enabled_modules=["attendance"],
            users=[self.admin],
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)
        self.admin.tenant_id = "acme-standalone"

    def test_standalone_attendance_models_return_200_no_403(self):
        for model_name in sorted(CLIENT_BUSINESS_MODULES["attendance"]):
            res = self.client.post(
                f"/api/populate/read/{model_name}",
                {"limit": 5},
                format="json",
                HTTP_X_TENANT_ID="acme-standalone",
            )
            self.assertEqual(
                res.status_code,
                200,
                msg=f"Standalone attendance model '{model_name}' returned {res.status_code}",
            )

    def test_frontend_attendance_pages_have_no_cross_module_or_orphan_models(self):
        repo_root = pathlib.Path(__file__).resolve().parents[2]
        att_pages_dir = repo_root / "Frontend" / "src" / "pages" / "attendance"
        forbidden_tokens = ("expenses", "daily_activities", "task_types", "operational_events")
        violations = []
        for jsx_file in att_pages_dir.rglob("*.jsx"):
            content = jsx_file.read_text(encoding="utf-8", errors="ignore")
            for tok in forbidden_tokens:
                if tok in content:
                    violations.append(f"{jsx_file.relative_to(att_pages_dir)}:{tok}")
        self.assertEqual(violations, [], msg=f"Cross-module/orphan calls in attendance pages: {violations}")


class AttendancePolicyAndLeaveP1TestCase(TestCase):
    """Reproduces and verifies F-ATT-004 (policy wiring, reversals) and F-ATT-006 (weekends/holidays, balance)."""

    def setUp(self):
        from attendance.models import AttendancePolicy, Holiday, LeaveType, Shift

        self.role_emp, _ = Role.objects.get_or_create(
            name="Employee", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_admin, _ = Role.objects.get_or_create(
            name="Admin", defaults={"is_superadmin": True, "status": 1}
        )
        for m in ("leave", "comp_off_request", "permission_transaction", "attendance", "attendance_policy"):
            AccessPolicy.objects.update_or_create(
                role_id=self.role_emp.id,
                model_name=m,
                defaults={"actions": ["read", "create", "update"], "conditions": {}, "status": 1},
            )

        self.emp = User.objects.create_user(
            username="pol_emp", email="pol_emp@acme.test", password="Pass@123", role=self.role_emp
        )
        self.admin = User.objects.create_user(
            username="pol_admin", email="pol_admin@acme.test", password="Pass@123", role=self.role_admin
        )
        ensure_test_tenant_and_license(
            tenant_id="acme-pol",
            enabled_modules=["attendance"],
            users=[self.emp, self.admin],
        )

        self.policy = AttendancePolicy.objects.create(
            name="Standard Policy",
            grace_period_mins=15,
            half_day_threshold_hours=4.0,
            full_day_threshold_hours=8.0,
        )
        self.shift = Shift.objects.create(
            name="General",
            start_time=__import__("datetime").time(9, 0),
            end_time=__import__("datetime").time(18, 0),
            grace_period_mins=15,
        )
        self.leave_type = LeaveType.objects.create(
            name="Casual Leave",
            max_days_per_month=2.0,
            max_days_per_year=3.0,
        )
        # Wednesday Dec 2, 2026 is a holiday
        self.holiday = Holiday.objects.create(
            name="Founders Day",
            date=__import__("datetime").date(2026, 12, 2),
        )

    def _client(self, user):
        c = APIClient()
        c.force_authenticate(user=user)
        user.tenant_id = "acme-pol"
        return c

    def test_leave_excludes_weekends_and_holidays_and_checks_balance(self):
        from attendance.models import Leave, LeaveTransaction

        c = self._client(self.emp)
        # Mon Nov 30 to Thu Dec 3 = 4 calendar days, but Dec 2 is Holiday -> 3 working days (exact balance = 3.0)
        res_ok = c.post(
            "/api/populate/create/leaves",
            {
                "employeeId": self.emp.id,
                "leaveTypeId": self.leave_type.id,
                "startDate": "2026-11-30",
                "endDate": "2026-12-03",
                "reason": "Family trip",
            },
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertIn(res_ok.status_code, (200, 201))
        leave_id = res_ok.data["data"]["id"]
        leave = Leave.objects.get(pk=leave_id)
        self.assertEqual(leave.totalDays, 3.0)

        # Approve leave -> debits 3.0
        c_admin = self._client(self.admin)
        res_app = c_admin.put(
            f"/api/populate/update/leaves/{leave_id}",
            {"status": "Approved"},
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertEqual(res_app.status_code, 200)
        self.assertEqual(
            LeaveTransaction.objects.filter(sourceId=leave_id, type="LEAVE_DEBIT").count(),
            1,
        )

        # Now balance is 0 -> another 1-day leave must be rejected
        res_fail = c.post(
            "/api/populate/create/leaves",
            {
                "employeeId": self.emp.id,
                "leaveTypeId": self.leave_type.id,
                "startDate": "2026-12-10",
                "endDate": "2026-12-10",
                "reason": "Extra day",
            },
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertEqual(res_fail.status_code, 400)

        # Cancel approved leave -> idempotent reversal restores balance
        res_cancel = c_admin.put(
            f"/api/populate/update/leaves/{leave_id}",
            {"status": "Cancelled"},
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertEqual(res_cancel.status_code, 200)
        self.assertEqual(
            LeaveTransaction.objects.filter(sourceId=leave_id, type="LEAVE_REVERSAL").count(),
            1,
        )

    def test_compoff_half_day_uses_policy_not_hardcoded_1(self):
        from attendance.models import CompOffRequest, LeaveTransaction

        c = self._client(self.emp)
        res = c.post(
            "/api/populate/create/comp_off_requests",
            {
                "employeeId": self.emp.id,
                "workedDate": "2026-12-06",
                "hoursWorked": 4.5,  # >= half_day (4.0), < full_day (8.0) -> 0.5 credit
                "reason": "Weekend support",
            },
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertIn(res.status_code, (200, 201))
        co_id = res.data["data"]["id"]

        c_admin = self._client(self.admin)
        res_app = c_admin.put(
            f"/api/populate/update/comp_off_requests/{co_id}",
            {"status": "Approved"},
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertEqual(res_app.status_code, 200)
        tx = LeaveTransaction.objects.get(sourceId=co_id, type="COMPOFF_CREDIT")
        self.assertEqual(tx.quantity, 0.5)

    def test_seed_catalog_has_no_unbuilt_biometric_or_geofence_claims(self):
        from control_plane.management.commands.seed_workhub_modules import WORKHUB_MODULES
        att_mod = next(m for m in WORKHUB_MODULES if m["module_id"] == "attendance")
        blob = " ".join([att_mod["name"], att_mod["description"], *att_mod["features"]]).lower()
        for banned in ("biometric", "geofenc", "selfie", "fingerprint"):
            self.assertNotIn(banned, blob)

    def test_leave_and_reg_read_include_requester_name_type_duration_and_balance(self):
        from attendance.models import Attendance, Leave, Regularization

        self.emp.first_name = "Arun"
        self.emp.last_name = "Kumar"
        self.emp.save(update_fields=["first_name", "last_name"])

        lv = Leave.objects.create(
            employeeId=self.emp,
            leaveTypeId=self.leave_type,
            startDate=__import__("datetime").date(2026, 12, 10),
            endDate=__import__("datetime").date(2026, 12, 11),
            totalDays=2.0,
            reason="Personal",
            status="Pending",
        )
        att = Attendance.objects.create(
            employee=self.emp, date=__import__("datetime").date(2026, 12, 9), status="Absent"
        )
        reg = Regularization.objects.create(
            employeeId=self.emp,
            attendanceId=att,
            requestDate=__import__("datetime").date(2026, 12, 9),
            requestedCheckIn=__import__("datetime").time(9, 0),
            requestedCheckOut=__import__("datetime").time(18, 0),
            reason="Missed punch",
            status="Pending",
        )

        c_admin = self._client(self.admin)
        res_lv = c_admin.post(
            "/api/populate/read/leaves",
            {"filter": {"id": lv.id}},
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertEqual(res_lv.status_code, 200)
        lv_row = res_lv.data["data"][0]
        self.assertEqual(lv_row.get("employeeName"), "Arun Kumar")
        self.assertEqual(lv_row.get("leaveName"), "Casual Leave")
        self.assertEqual(lv_row.get("totalDays"), 2.0)
        self.assertIn("availableBalance", lv_row)

        res_reg = c_admin.post(
            "/api/populate/read/regularizations",
            {"filter": {"id": reg.id}},
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertEqual(res_reg.status_code, 200)
        reg_row = res_reg.data["data"][0]
        self.assertEqual(reg_row.get("employeeName"), "Arun Kumar")

    def test_shift_and_policy_editors_hide_unbacked_controls(self):
        repo_root = pathlib.Path(__file__).resolve().parents[2]
        shift_modal = (repo_root / "Frontend" / "src" / "components" / "Attendance" / "ShiftEditorModal.jsx").read_text(encoding="utf-8")
        policy_editor = (repo_root / "Frontend" / "src" / "components" / "Attendance" / "AttendancePolicyEditor.jsx").read_text(encoding="utf-8")

        self.assertNotIn("Applicable Gender Scope", shift_modal)
        self.assertNotIn("Sunday Special Timing Override", shift_modal)
        for unbacked_tab in ("5. Late Escalation", "6. Holiday Work", "7. Overtime & Fines", "8. Leave Encashment"):
            self.assertNotIn(unbacked_tab, policy_editor)

    def test_moved_payroll_and_tasks_endpoints_for_respective_tenants(self):
        from control_plane.models import Tenant, UserLogin
        from control_plane.licensing import LicenseEnforcement

        for mod, model_name in (("payroll", "expense"), ("tasks", "daily_activity")):
            tid = f"only-{mod}"
            u = User.objects.create_user(
                username=f"u_{mod}", email=f"u_{mod}@acme.test", password="Pass@123", role=self.role_admin
            )
            t, _ = Tenant.objects.update_or_create(
                tenant_id=tid,
                defaults={
                    "name": tid,
                    "subdomain": tid,
                    "database_name": f"db_{mod}",
                    "plan": "Standard",
                    "status": "Active",
                    "enabled_modules": [mod],
                },
            )
            LicenseEnforcement.issue_license(
                tenant=t, plan="Standard", seat_limit=20, enabled_modules=[mod], actor="Test"
            )
            UserLogin.objects.update_or_create(
                email=u.email, defaults={"tenant": t, "user_id": u.id, "is_superadmin": True}
            )
            c = APIClient()
            c.force_authenticate(user=u)
            u.tenant_id = tid
            res_own = c.post(f"/api/populate/read/{model_name}", {"limit": 5}, format="json", HTTP_X_TENANT_ID=tid)
            self.assertEqual(res_own.status_code, 200)
            res_att = c.post("/api/populate/read/attendance", {"limit": 5}, format="json", HTTP_X_TENANT_ID=tid)
            self.assertEqual(res_att.status_code, 403)

    def test_migration_0007_default_permission_quota(self):
        from attendance.models import AttendancePolicy, PermissionBalance

        pol = AttendancePolicy.objects.create(name="Legacy Policy")
        self.assertEqual(pol.permission_quota_hours, 2.0)

        c = self._client(self.emp)
        res = c.post(
            "/api/populate/create/permission_transactions",
            {"employee": self.emp.id, "date": "2026-12-01", "duration_minutes": 30, "type": "LATE_CHECKIN"},
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertIn(res.status_code, (200, 201))
        bal = PermissionBalance.objects.get(employee=self.emp, year=2026, month=12)
        self.assertEqual(bal.granted_hours, 2.0)
        self.assertEqual(bal.remaining_hours, 1.5)

    def test_lop_halfday_and_overlap_leave_rules(self):
        from attendance.models import Leave, LeaveType

        lop_type = LeaveType.objects.create(name="Loss of Pay (LOP)", max_days_per_month=0.0, max_days_per_year=0.0)
        c = self._client(self.emp)

        # 1. LOP / unpaid leave succeeds even with 0 quota
        res_lop = c.post(
            "/api/populate/create/leaves",
            {
                "employeeId": self.emp.id,
                "leaveTypeId": lop_type.id,
                "startDate": "2026-12-14",
                "endDate": "2026-12-15",
                "reason": "Unpaid time off",
            },
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertIn(res_lop.status_code, (200, 201))

        # 2. Overlapping leave request rejected
        res_overlap = c.post(
            "/api/populate/create/leaves",
            {
                "employeeId": self.emp.id,
                "leaveTypeId": lop_type.id,
                "startDate": "2026-12-15",
                "endDate": "2026-12-16",
                "reason": "Overlap",
            },
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertEqual(res_overlap.status_code, 400)

        # 3. Half-day leave sets totalDays = 0.5
        res_half = c.post(
            "/api/populate/create/leaves",
            {
                "employeeId": self.emp.id,
                "leaveTypeId": self.leave_type.id,
                "startDate": "2026-12-18",
                "endDate": "2026-12-18",
                "isHalfDay": True,
                "reason": "Doctor",
            },
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertIn(res_half.status_code, (200, 201))
        lv_half = Leave.objects.get(pk=res_half.data["data"]["id"])
        self.assertEqual(lv_half.totalDays, 0.5)

    def test_leave_list_constant_queries_and_non_approver_hides_balance(self):
        from attendance.models import Leave
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        # Create 5 leaves for 5 distinct employees
        emps = []
        for i in range(5):
            u = User.objects.create_user(
                username=f"q_emp_{i}",
                email=f"q_emp_{i}@acme.test",
                password="Pass@123",
                first_name=f"Emp{i}",
                last_name="Test",
                role=self.role_emp,
            )
            emps.append(u)
            Leave.objects.create(
                employeeId=u,
                leaveTypeId=self.leave_type,
                startDate=__import__("datetime").date(2026, 12, 21 + i),
                endDate=__import__("datetime").date(2026, 12, 21 + i),
                totalDays=1.0,
                reason="Test",
                status="Pending",
            )

        # 1. True non-approver (read+create only, no update/approve) must NOT see availableBalance
        role_non_approver, _ = Role.objects.get_or_create(
            name="NonApproverEmp", defaults={"is_superadmin": False, "status": 1}
        )
        AccessPolicy.objects.update_or_create(
            role_id=role_non_approver.id,
            model_name="leave",
            defaults={"actions": ["read", "create"], "conditions": {}, "status": 1},
        )
        non_approver = User.objects.create_user(
            username="non_app", email="non_app@acme.test", password="Pass@123", role=role_non_approver
        )
        from control_plane.models import Tenant, UserLogin
        t = Tenant.objects.get(tenant_id="acme-pol")
        UserLogin.objects.update_or_create(
            email=non_approver.email, defaults={"tenant": t, "user_id": non_approver.id, "is_superadmin": False}
        )
        c_emp = self._client(non_approver)
        Leave.objects.create(
            employeeId=non_approver,
            leaveTypeId=self.leave_type,
            startDate=__import__("datetime").date(2026, 12, 28),
            endDate=__import__("datetime").date(2026, 12, 28),
            totalDays=1.0,
            reason="Self",
            status="Pending",
        )
        res_emp = c_emp.post(
            "/api/populate/read/leaves",
            {"filter": {"employeeId": non_approver.id}},
            format="json",
            HTTP_X_TENANT_ID="acme-pol",
        )
        self.assertEqual(res_emp.status_code, 200)
        self.assertNotIn("availableBalance", res_emp.data["data"][0])

        # 2. Admin list query count for limit=1 vs limit=5 must be equal (constant O(1), no N+1)
        c_admin = self._client(self.admin)
        with CaptureQueriesContext(connection) as ctx1:
            c_admin.post("/api/populate/read/leaves", {"limit": 1}, format="json", HTTP_X_TENANT_ID="acme-pol")
        with CaptureQueriesContext(connection) as ctx5:
            c_admin.post("/api/populate/read/leaves", {"limit": 5}, format="json", HTTP_X_TENANT_ID="acme-pol")
        self.assertEqual(len(ctx1), len(ctx5))


class LeaveConcurrencyMySQLTestCase(TransactionTestCase):
    """F-ATT-006: Two concurrent threads competing for 1 remaining leave day on MySQL."""

    def setUp(self):
        from attendance.models import LeaveType

        self.role_emp, _ = Role.objects.get_or_create(
            name="ConcEmployee", defaults={"is_superadmin": False, "status": 1}
        )
        AccessPolicy.objects.update_or_create(
            role_id=self.role_emp.id,
            model_name="leave",
            defaults={"actions": ["read", "create"], "conditions": {}, "status": 1},
        )
        self.emp = User.objects.create_user(
            username="conc_emp", email="conc_emp@acme.test", password="Pass@123", role=self.role_emp
        )
        ensure_test_tenant_and_license(
            tenant_id="acme-conc",
            enabled_modules=["attendance"],
            users=[self.emp],
        )
        self.leave_type = LeaveType.objects.create(
            name="OneDayLeave", max_days_per_month=1.0, max_days_per_year=1.0
        )

    def test_two_concurrent_leave_requests_for_one_balance_only_one_succeeds(self):
        from django.db import connections
        from attendance.models import Leave

        barrier = threading.Barrier(2)
        results = []
        lock = threading.Lock()

        def submit(day_str):
            connections.close_all()
            try:
                c = APIClient()
                c.force_authenticate(user=self.emp)
                self.emp.tenant_id = "acme-conc"
                barrier.wait(timeout=5)
                res = c.post(
                    "/api/populate/create/leaves",
                    {
                        "employeeId": self.emp.id,
                        "leaveTypeId": self.leave_type.id,
                        "startDate": day_str,
                        "endDate": day_str,
                        "reason": "Concurrent test",
                    },
                    format="json",
                    HTTP_X_TENANT_ID="acme-conc",
                )
                with lock:
                    results.append(res.status_code)
            finally:
                connections.close_all()

        t1 = threading.Thread(target=submit, args=("2026-12-21",))
        t2 = threading.Thread(target=submit, args=("2026-12-22",))
        t1.start()
        t2.start()
        t1.join(timeout=15)
        t2.join(timeout=15)

        successes = [s for s in results if s in (200, 201)]
        rejections = [s for s in results if s == 400]
        self.assertEqual(len(successes), 1, msg=f"Expected 1 success, got results={results}")
        self.assertEqual(len(rejections), 1, msg=f"Expected 1 rejection, got results={results}")
        self.assertEqual(Leave.objects.filter(employeeId=self.emp).count(), 1)

    def test_four_concurrent_requests_no_orphan_side_effects(self):
        from django.db import connections
        from attendance.models import Leave, LeaveTransaction
        from notifications.models import Notification

        barrier = threading.Barrier(4)
        results = []
        lock = threading.Lock()

        def submit(idx):
            connections.close_all()
            try:
                c = APIClient()
                c.force_authenticate(user=self.emp)
                self.emp.tenant_id = "acme-conc"
                barrier.wait(timeout=5)
                res = c.post(
                    "/api/populate/create/leaves",
                    {
                        "employeeId": self.emp.id,
                        "leaveTypeId": self.leave_type.id,
                        "startDate": f"2026-12-{10 + idx}",
                        "endDate": f"2026-12-{10 + idx}",
                        "reason": f"Conc {idx}",
                    },
                    format="json",
                    HTTP_X_TENANT_ID="acme-conc",
                )
                with lock:
                    results.append(res.status_code)
            finally:
                connections.close_all()

        threads = [threading.Thread(target=submit, args=(i,)) for i in range(4)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=15)

        self.assertEqual(sum(1 for s in results if s in (200, 201)), 1, msg=f"results={results}")
        self.assertEqual(sum(1 for s in results if s == 400), 3, msg=f"results={results}")
        self.assertEqual(Leave.objects.filter(employeeId=self.emp).count(), 1)
        self.assertEqual(LeaveTransaction.objects.filter(employeeId=self.emp).count(), 0)
        self.assertEqual(Notification.objects.filter(recipient=self.emp).count(), 0)

    def test_seed_workhub_modules_preserves_custom_price_and_currency(self):
        from decimal import Decimal
        from django.core.management import call_command
        from control_plane.models import Module

        Module.objects.update_or_create(
            module_id="attendance",
            defaults={
                "name": "Old Name",
                "price_per_user_monthly": Decimal("99.00"),
                "currency": "USD",
                "is_active": False,
            },
        )
        call_command("seed_workhub_modules")
        mod = Module.objects.get(module_id="attendance")
        self.assertEqual(mod.price_per_user_monthly, Decimal("99.00"))
        self.assertEqual(mod.currency, "USD")
        self.assertFalse(mod.is_active)
        self.assertEqual(mod.name, "Attendance & Leave Management")
