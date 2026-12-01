import datetime
from django.test import TestCase
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from attendance.models import Attendance, Regularization
from control_plane.licensing import ensure_test_tenant_and_license
from control_plane.models import Tenant, UserLogin
from control_plane.licensing import LicenseEnforcement
from populate_core.models import AccessPolicy
from users.models import Role, ProfessionalInfo

User = get_user_model()


class AttendanceReadScopeP0TestCase(TestCase):
    """Reproduces and verifies F-ATT-002: tenant-wide attendance read & write scoping."""

    def setUp(self):
        self.role_emp, _ = Role.objects.get_or_create(
            name="Employee", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_mgr, _ = Role.objects.get_or_create(
            name="Manager", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_admin, _ = Role.objects.get_or_create(
            name="Admin", defaults={"is_superadmin": True, "status": 1}
        )

        AccessPolicy.objects.update_or_create(
            role_id=self.role_emp.id,
            model_name="attendance",
            defaults={"actions": ["read", "create", "update", "delete"], "conditions": {}, "status": 1},
        )
        AccessPolicy.objects.update_or_create(
            role_id=self.role_mgr.id,
            model_name="attendance",
            defaults={"actions": ["read", "create", "update", "delete"], "conditions": {}, "status": 1},
        )

        self.emp_a = User.objects.create_user(
            username="emp_a", email="emp_a@acme.test", password="Pass@123", role=self.role_emp
        )
        self.emp_b = User.objects.create_user(
            username="emp_b", email="emp_b@acme.test", password="Pass@123", role=self.role_emp
        )
        self.emp_c = User.objects.create_user(
            username="emp_c", email="emp_c@acme.test", password="Pass@123", role=self.role_emp
        )
        self.manager = User.objects.create_user(
            username="mgr_1", email="mgr_1@acme.test", password="Pass@123", role=self.role_mgr
        )
        self.admin = User.objects.create_user(
            username="admin_1", email="admin_1@acme.test", password="Pass@123", role=self.role_admin
        )

        ProfessionalInfo.objects.update_or_create(
            user=self.emp_b, defaults={"reporting_manager": self.manager}
        )

        ensure_test_tenant_and_license(
            tenant_id="acme-att",
            enabled_modules=["attendance"],
            users=[self.emp_a, self.emp_b, self.emp_c, self.manager, self.admin],
        )

        self.other_tenant_user = User.objects.create_user(
            username="beta_user", email="beta@beta.test", password="Pass@123", role=self.role_admin
        )
        self.beta_tenant, _ = Tenant.objects.update_or_create(
            tenant_id="beta-att",
            defaults={
                "name": "Beta Attendance Corp",
                "subdomain": "beta-att",
                "database_name": "tracker_beta_att",
                "plan": "Standard",
                "status": "Active",
                "enabled_modules": ["attendance"],
            },
        )
        LicenseEnforcement.issue_license(
            tenant=self.beta_tenant,
            plan="Standard",
            seat_limit=50,
            enabled_modules=["attendance"],
            actor="TestSetup",
        )
        UserLogin.objects.update_or_create(
            email=self.other_tenant_user.email,
            defaults={"tenant": self.beta_tenant, "user_id": self.other_tenant_user.id, "is_superadmin": True},
        )

        today = datetime.date(2026, 12, 1)
        self.att_a = Attendance.objects.create(employee=self.emp_a, date=today, status="Present")
        self.att_b = Attendance.objects.create(employee=self.emp_b, date=today, status="Present")
        self.att_c = Attendance.objects.create(employee=self.emp_c, date=today, status="Present")
        self.att_m = Attendance.objects.create(employee=self.manager, date=today, status="Present")

    def _client_for(self, user, tenant_id="acme-att"):
        client = APIClient()
        client.force_authenticate(user=user)
        user.tenant_id = tenant_id
        return client

    def test_employee_a_cannot_list_or_retrieve_employee_b(self):
        client = self._client_for(self.emp_a)
        res = client.post("/api/populate/read/attendance", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-att")
        self.assertEqual(res.status_code, 200)
        ids = {row["id"] for row in res.data.get("data", [])}
        self.assertEqual(ids, {self.att_a.id})

        res_single = client.post(
            "/api/populate/read/attendance",
            {"limit": 50, "filter": {"id": self.att_b.id}},
            format="json",
            HTTP_X_TENANT_ID="acme-att",
        )
        self.assertEqual(res_single.status_code, 200)
        self.assertEqual(res_single.data.get("data", []), [])

    def test_employee_a_cannot_update_or_delete_employee_b(self):
        client = self._client_for(self.emp_a)
        res_upd = client.put(
            f"/api/populate/update/attendance/{self.att_b.id}",
            {"status": "Absent"},
            format="json",
            HTTP_X_TENANT_ID="acme-att",
        )
        self.assertIn(res_upd.status_code, (403, 404))
        self.att_b.refresh_from_db()
        self.assertEqual(self.att_b.status, "Present")

        res_del = client.delete(
            f"/api/populate/delete/attendance/{self.att_b.id}",
            HTTP_X_TENANT_ID="acme-att",
        )
        self.assertIn(res_del.status_code, (403, 404))
        self.assertTrue(Attendance.objects.filter(id=self.att_b.id).exists())

    def test_manager_sees_only_self_and_team(self):
        client = self._client_for(self.manager)
        res = client.post("/api/populate/read/attendance", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-att")
        self.assertEqual(res.status_code, 200)
        ids = {row["id"] for row in res.data.get("data", [])}
        self.assertEqual(ids, {self.att_m.id, self.att_b.id})

    def test_admin_sees_all_in_tenant(self):
        client = self._client_for(self.admin)
        res = client.post("/api/populate/read/attendance", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-att")
        self.assertEqual(res.status_code, 200)
        ids = {row["id"] for row in res.data.get("data", [])}
        self.assertEqual(ids, {self.att_a.id, self.att_b.id, self.att_c.id, self.att_m.id})

    def test_cross_tenant_returns_nothing_or_403(self):
        client = self._client_for(self.other_tenant_user, tenant_id="beta-att")
        self.other_tenant_user._cross_tenant_mismatch = True
        res = client.post("/api/populate/read/attendance", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-att")
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.data.get("data", []), [])


class AttendanceContractP0TestCase(TestCase):
    """Reproduces and verifies F-ATT-001: punches source of truth, server timestamps, and serializer contract."""

    def setUp(self):
        self.role_emp, _ = Role.objects.get_or_create(
            name="Employee", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_admin, _ = Role.objects.get_or_create(
            name="Admin", defaults={"is_superadmin": True, "status": 1}
        )
        for model_name in ("attendance", "attendance_punch", "regularization"):
            AccessPolicy.objects.update_or_create(
                role_id=self.role_emp.id,
                model_name=model_name,
                defaults={"actions": ["read", "create", "update"], "conditions": {}, "status": 1},
            )

        self.emp_a = User.objects.create_user(
            username="punch_a", email="punch_a@acme.test", password="Pass@123", role=self.role_emp
        )
        self.emp_b = User.objects.create_user(
            username="punch_b", email="punch_b@acme.test", password="Pass@123", role=self.role_emp
        )
        self.admin = User.objects.create_user(
            username="punch_admin", email="punch_admin@acme.test", password="Pass@123", role=self.role_admin
        )

        ensure_test_tenant_and_license(
            tenant_id="acme-punch",
            enabled_modules=["attendance"],
            users=[self.emp_a, self.emp_b, self.admin],
        )

    def _client(self, user, tenant_id="acme-punch"):
        c = APIClient()
        c.force_authenticate(user=user)
        user.tenant_id = tenant_id
        return c

    def test_web_mobile_checkin_checkout_punches_and_server_timestamp(self):
        c = self._client(self.emp_a)
        today_str = timezone.localdate().isoformat()
        spoofed_in = "2020-01-01T01:00:00Z"

        # 1. Web/Mobile check-in payload
        res_in = c.post(
            "/api/populate/create/attendances",
            {
                "employee": self.emp_a.id,
                "date": today_str,
                "checkIn": spoofed_in,
                "status": "Present",
                "workType": "fixed",
                "location": {"latitude": 12.9716, "longitude": 77.5946},
            },
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertIn(res_in.status_code, (200, 201))
        att_id = res_in.data["data"]["id"]

        # Read back and verify contract shape (punches[], checkIn, workType, server timestamp)
        res_read = c.post(
            "/api/populate/read/attendances",
            {"filter": {"id": att_id}},
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertEqual(res_read.status_code, 200)
        rec = res_read.data["data"][0]
        self.assertIn("punches", rec)
        self.assertEqual(len(rec["punches"]), 1)
        self.assertNotIn("2020-01-01", str(rec["punches"][0]["checkIn"]))
        self.assertEqual(rec.get("workType"), "fixed")

        # 2. Double check-in while punch is open must be rejected
        res_double = c.put(
            f"/api/populate/update/attendances/{att_id}",
            {"checkIn": spoofed_in, "location": {"latitude": 12.9716, "longitude": 77.5946}},
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertEqual(res_double.status_code, 400)

        # 3. Check-out closes open punch
        res_out = c.put(
            f"/api/populate/update/attendances/{att_id}",
            {"checkOut": "2020-01-01T23:00:00Z", "location": {"latitude": 12.9716, "longitude": 77.5946}},
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertEqual(res_out.status_code, 200)

        # 4. Second check-in same day opens a 2nd punch
        res_in2 = c.put(
            f"/api/populate/update/attendances/{att_id}",
            {"checkIn": spoofed_in, "location": {"latitude": 12.9716, "longitude": 77.5946}},
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertEqual(res_in2.status_code, 200)

        res_read2 = c.post(
            "/api/populate/read/attendances",
            {"filter": {"id": att_id}},
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertEqual(len(res_read2.data["data"][0]["punches"]), 2)

    def test_legacy_overnight_timefield_conversion(self):
        # Existing legacy TimeField row (22:00 -> 06:00 next day)
        att = Attendance.objects.create(
            employee=self.emp_a,
            date=datetime.date(2026, 11, 30),
            check_in=datetime.time(22, 0),
            check_out=datetime.time(6, 0),
            work_hours=8.0,
            status="Present",
        )
        c = self._client(self.emp_a)
        res = c.post(
            "/api/populate/read/attendances",
            {"filter": {"id": att.id}},
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertEqual(res.status_code, 200)
        rec = res.data["data"][0]
        self.assertIn("2026-11-30", rec["checkIn"])
        self.assertIn("2026-12-01", rec["checkOut"])
        self.assertEqual(len(rec["punches"]), 1)

    def test_regularization_updates_punch_and_recomputes_work_hours(self):
        att = Attendance.objects.create(
            employee=self.emp_a,
            date=datetime.date(2026, 11, 29),
            status="Absent",
        )
        reg = Regularization.objects.create(
            employeeId=self.emp_a,
            attendanceId=att,
            requestDate=datetime.date(2026, 11, 29),
            requestedCheckIn=datetime.time(9, 0),
            requestedCheckOut=datetime.time(17, 30),
            reason="Forgot badge",
            status="Pending",
        )
        c_admin = self._client(self.admin)
        res = c_admin.put(
            f"/api/populate/update/regularizations/{reg.id}",
            {"status": "Approved"},
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertEqual(res.status_code, 200)
        att.refresh_from_db()
        self.assertEqual(att.status, "Present")
        self.assertAlmostEqual(att.work_hours, 8.5, places=2)

    def test_punch_scoping_client_readonly_and_db_unique_open_punch(self):
        from attendance.models import AttendancePunch
        from django.db import IntegrityError

        att_b = Attendance.objects.create(
            employee=self.emp_b, date=datetime.date(2026, 11, 28), status="Present"
        )
        punch_b = AttendancePunch.objects.create(
            attendance=att_b, tenant_id="acme-punch", check_in=timezone.now(), is_open=True
        )

        # 1. DB constraint: second open punch for same attendance must raise IntegrityError
        from django.db import transaction
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                AttendancePunch.objects.create(
                    attendance=att_b, tenant_id="acme-punch", check_in=timezone.now(), is_open=True
                )

        # 2. Employee A cannot read or write Employee B's punches
        c_a = self._client(self.emp_a)
        res_read = c_a.post(
            "/api/populate/read/attendance_punches",
            {"limit": 50},
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertEqual(res_read.status_code, 200)
        self.assertEqual(res_read.data.get("data", []), [])

        res_write = c_a.put(
            f"/api/populate/update/attendance_punches/{punch_b.id}",
            {"check_out": "2026-11-28T18:00:00Z"},
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertIn(res_write.status_code, (403, 404))

        # 3. Direct client write of work_hours / check_in on Attendance is ignored
        res_create = c_a.post(
            "/api/populate/create/attendances",
            {
                "employee": self.emp_a.id,
                "date": "2026-11-27",
                "work_hours": 99.0,
                "check_in": "01:00:00",
                "status": "Present",
            },
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertIn(res_create.status_code, (200, 201))
        att_a = Attendance.objects.get(pk=res_create.data["data"]["id"])
        self.assertEqual(att_a.work_hours, 0.0)
        self.assertNotEqual(att_a.check_in, datetime.time(1, 0, 0))
        self.assertEqual(att_a.punch_sessions.count(), 1)

    def test_mobile_and_web_boolean_flag_contract(self):
        c = self._client(self.emp_a)
        today_str = timezone.localdate().isoformat()

        # Exact Mobile payload (punchAction: "check_in", no client timestamp)
        res_in = c.post(
            "/api/populate/create/attendances",
            {
                "employee": self.emp_a.id,
                "date": today_str,
                "punchAction": "check_in",
                "status": "Present",
                "workType": "fixed",
                "location": {"latitude": 12.97, "longitude": 77.59},
            },
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertIn(res_in.status_code, (200, 201))
        att_id = res_in.data["data"]["id"]
        att = Attendance.objects.get(pk=att_id)
        self.assertIsNotNone(att.check_in)
        self.assertEqual(att.punch_sessions.count(), 1)

        # Exact Mobile/Web check-out payload (punchAction: "check_out")
        res_out = c.put(
            f"/api/populate/update/attendances/{att_id}",
            {"punchAction": "check_out"},
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertEqual(res_out.status_code, 200)

        # Read back and verify all fields parsed by attendance_page.dart
        res_read = c.post(
            "/api/populate/read/attendances",
            {"filter": {"id": att_id}},
            format="json",
            HTTP_X_TENANT_ID="acme-punch",
        )
        self.assertEqual(res_read.status_code, 200)
        rec = res_read.data["data"][0]
        for key in ("_id", "id", "date", "status", "checkIn", "checkOut", "workHours", "punches"):
            self.assertIn(key, rec)
        self.assertEqual(len(rec["punches"]), 1)
        self.assertIsNotNone(rec["punches"][0]["checkIn"])
        self.assertIsNotNone(rec["punches"][0]["checkOut"])


class AttendanceThreeServicesScopeTestCase(TestCase):
    """Reopened from scope-sweep.md: PermissionTransaction, PermissionBalance, HolidayOverride scoping."""

    def setUp(self):
        from attendance.models import PermissionTransaction, PermissionBalance, Holiday, HolidayOverride

        self.role_emp, _ = Role.objects.get_or_create(
            name="Att3Emp", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_mgr, _ = Role.objects.get_or_create(
            name="Att3Mgr", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_admin, _ = Role.objects.get_or_create(
            name="Att3Admin", defaults={"is_superadmin": True, "status": 1}
        )

        for model_name in ("permission_transaction", "permission_balance"):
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

        self.emp_a = User.objects.create_user(
            username="att3_a", email="att3_a@acme.test", password="Pass@123", role=self.role_emp
        )
        self.emp_b = User.objects.create_user(
            username="att3_b", email="att3_b@acme.test", password="Pass@123", role=self.role_emp
        )
        self.emp_c = User.objects.create_user(
            username="att3_c", email="att3_c@acme.test", password="Pass@123", role=self.role_emp
        )
        self.manager = User.objects.create_user(
            username="att3_mgr", email="att3_mgr@acme.test", password="Pass@123", role=self.role_mgr
        )
        self.admin = User.objects.create_user(
            username="att3_adm", email="att3_adm@acme.test", password="Pass@123", role=self.role_admin
        )

        ProfessionalInfo.objects.update_or_create(
            user=self.emp_b, defaults={"reporting_manager": self.manager}
        )
        ensure_test_tenant_and_license(
            tenant_id="acme-att3",
            enabled_modules=["attendance"],
            users=[self.emp_a, self.emp_b, self.emp_c, self.manager, self.admin],
        )

        today = datetime.date(2026, 12, 1)
        self.tx_a = PermissionTransaction.objects.create(employee=self.emp_a, date=today, duration_minutes=30)
        self.tx_b = PermissionTransaction.objects.create(employee=self.emp_b, date=today, duration_minutes=30)
        self.tx_c = PermissionTransaction.objects.create(employee=self.emp_c, date=today, duration_minutes=30)

        self.bal_a = PermissionBalance.objects.create(employee=self.emp_a, year=2026, month=12, granted_hours=2.0)
        self.bal_b = PermissionBalance.objects.create(employee=self.emp_b, year=2026, month=12, granted_hours=2.0)
        self.bal_c = PermissionBalance.objects.create(employee=self.emp_c, year=2026, month=12, granted_hours=2.0)

        hol = Holiday.objects.create(name="Test Holiday", date=today)
        self.ho = HolidayOverride.objects.create(holiday=hol, effective_date=today, override_type="WORKING_DAY", scope="GLOBAL")

    def _client(self, user):
        c = APIClient()
        c.force_authenticate(user=user)
        user.tenant_id = "acme-att3"
        return c

    def test_permission_transaction_and_balance_self_team_all_and_holiday_override_policy(self):
        c_a = self._client(self.emp_a)
        res_tx_a = c_a.post("/api/populate/read/permission_transactions", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-att3")
        self.assertEqual({r["id"] for r in res_tx_a.data.get("data", [])}, {self.tx_a.id})

        res_bal_a = c_a.post("/api/populate/read/permission_balances", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-att3")
        self.assertEqual({r["id"] for r in res_bal_a.data.get("data", [])}, {self.bal_a.id})

        # No AccessPolicy on holiday_override -> 403
        res_ho_a = c_a.post("/api/populate/read/holiday_overrides", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-att3")
        self.assertEqual(res_ho_a.status_code, 403)

        # Manager sees team (emp_b) only
        c_mgr = self._client(self.manager)
        res_tx_m = c_mgr.post("/api/populate/read/permission_transactions", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-att3")
        self.assertEqual({r["id"] for r in res_tx_m.data.get("data", [])}, {self.tx_b.id})

        res_bal_m = c_mgr.post("/api/populate/read/permission_balances", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-att3")
        self.assertEqual({r["id"] for r in res_bal_m.data.get("data", [])}, {self.bal_b.id})

        # Admin sees all
        c_adm = self._client(self.admin)
        res_tx_adm = c_adm.post("/api/populate/read/permission_transactions", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-att3")
        self.assertEqual({r["id"] for r in res_tx_adm.data.get("data", [])}, {self.tx_a.id, self.tx_b.id, self.tx_c.id})
        res_ho_adm = c_adm.post("/api/populate/read/holiday_overrides", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-att3")
        self.assertEqual(res_ho_adm.status_code, 200)
