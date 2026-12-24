"""
Attendance Lock / Freeze Period Tests
=====================================
Verifies that AttendanceLock freezes attendance mutations across all entry points
(Attendance, AttendancePunch, BiometricPunchAPIView including overnight lookback,
Regularization, Leave, WFH, CompOff, PermissionTransaction, ShiftAssignment),
respects department scoping, enforces admin-only lock/unlock with audit fields,
and restores mutations cleanly upon unlock.
"""

import datetime
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from attendance.models import (
    Attendance,
    AttendanceLock,
    AttendancePolicy,
    AttendancePunch,
    CompOffRequest,
    Leave,
    LeaveType,
    PermissionTransaction,
    Regularization,
    Shift,
    ShiftAssignment,
    WFHRequest,
)
from attendance.services import (
    AttendanceLockService,
    AttendancePunchService,
    AttendanceService,
    CompOffService,
    LeaveService,
    PermissionTransactionService,
    RegularizationService,
    ShiftAssignmentService,
    WFHService,
)
from control_plane.licensing import LicenseEnforcement
from control_plane.models import ExternalIntegration, Tenant
from populate_core.response.exceptions import AuthorizationError, ValidationError
from users.models import Department, Role


def _ctx(user, is_superadmin=False, tenant_id=None):
    return SimpleNamespace(
        user=user,
        is_superadmin=is_superadmin,
        tenant_id=tenant_id,
        metadata={},
    )


class AttendanceLockTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.dept_eng = Department.objects.create(name="Engineering")
        self.dept_sales = Department.objects.create(name="Sales")
        self.role_emp = Role.objects.create(name="Employee", is_superadmin=False)
        self.role_admin = Role.objects.create(name="HR Admin", is_superadmin=True)

        self.admin = User.objects.create_user(
            username="lock_admin",
            email="lock_admin@example.com",
            password="StrongPassword!123",
            role=self.role_admin,
            department=self.dept_eng,
        )
        self.emp_eng = User.objects.create_user(
            username="lock_emp_eng",
            email="lock_emp_eng@example.com",
            password="StrongPassword!123",
            role=self.role_emp,
            department=self.dept_eng,
        )
        self.emp_sales = User.objects.create_user(
            username="lock_emp_sales",
            email="lock_emp_sales@example.com",
            password="StrongPassword!123",
            role=self.role_emp,
            department=self.dept_sales,
        )

        self.policy = AttendancePolicy.objects.create(
            name="Standard",
            grace_period_mins=15,
            half_day_threshold_hours=4.0,
            full_day_threshold_hours=8.0,
            permission_quota_hours=2.0,
        )
        self.shift = Shift.objects.create(
            name="Day Shift",
            start_time=datetime.time(9, 0),
            end_time=datetime.time(18, 0),
            grace_period_mins=15,
            is_active=True,
        )
        self.leave_type = LeaveType.objects.create(name="Unpaid Leave", max_days_per_year=30)

        self.tenant = Tenant.objects.create(
            tenant_id="lock-tenant-main",
            name="Lock Main Tenant",
            subdomain="lockmain",
            database_name="default",
            status="Active",
            settings={"timezone": "UTC"},
            enabled_modules=["attendance"],
        )
        LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Enterprise",
            seat_limit=50,
            enabled_modules=["attendance"],
        )

        self.lock_svc = AttendanceLockService()
        self.att_svc = AttendanceService()
        self.punch_svc = AttendancePunchService()
        self.reg_svc = RegularizationService()
        self.leave_svc = LeaveService()
        self.wfh_svc = WFHService()
        self.comp_svc = CompOffService()
        self.perm_svc = PermissionTransactionService()
        self.shift_assign_svc = ShiftAssignmentService()

    def test_non_admin_cannot_create_or_unlock_lock(self):
        with self.assertRaises(AuthorizationError):
            self.lock_svc.before_create(
                _ctx(self.emp_eng, is_superadmin=False),
                {"start_date": "2026-11-01", "end_date": "2026-11-30", "reason": "Unauthorized"},
            )

        lock = AttendanceLock.objects.create(
            start_date=datetime.date(2026, 11, 1),
            end_date=datetime.date(2026, 11, 30),
            locked_by=self.admin,
            is_active=True,
        )
        with self.assertRaises(AuthorizationError):
            self.lock_svc.before_update(
                _ctx(self.emp_eng, is_superadmin=False),
                lock,
                {"is_active": False},
            )

    def test_lock_validation_overlap_and_immutability(self):
        data = self.lock_svc.before_create(
            _ctx(self.admin, is_superadmin=True),
            {
                "start_date": "2026-11-01",
                "end_date": "2026-11-30",
                "reason": "Nov Payroll Freeze",
            },
        )
        lock = AttendanceLock.objects.create(**data)

        # Overlapping company-wide lock rejected
        with self.assertRaises(ValidationError):
            self.lock_svc.before_create(
                _ctx(self.admin, is_superadmin=True),
                {"start_date": "2026-11-15", "end_date": "2026-12-05"},
            )

        # Department lock inside active company-wide lock rejected
        with self.assertRaises(ValidationError):
            self.lock_svc.before_create(
                _ctx(self.admin, is_superadmin=True),
                {"start_date": "2026-11-10", "end_date": "2026-11-20", "department": self.dept_eng.pk},
            )

        # Immutable dates cannot be mutated
        with self.assertRaises(ValidationError):
            self.lock_svc.before_update(
                _ctx(self.admin, is_superadmin=True),
                lock,
                {"start_date": "2026-11-02"},
            )

        # Active lock cannot be deleted directly
        with self.assertRaises(ValidationError):
            self.lock_svc.before_delete(_ctx(self.admin, is_superadmin=True), lock)

    def test_department_lock_isolation_and_unlock_lifecycle(self):
        data = self.lock_svc.before_create(
            _ctx(self.admin, is_superadmin=True),
            {
                "start_date": "2026-11-01",
                "end_date": "2026-11-10",
                "department": self.dept_eng.pk,
                "reason": "Eng Audit",
            },
        )
        lock = AttendanceLock.objects.create(**data)

        # Engineering employee is blocked
        with self.assertRaises(ValidationError):
            self.att_svc.before_create(
                _ctx(self.emp_eng),
                {"date": "2026-11-05", "status": "Present"},
            )

        # Sales employee is NOT blocked
        allowed = self.att_svc.before_create(
            _ctx(self.emp_sales),
            {"date": "2026-11-05", "status": "Present"},
        )
        self.assertEqual(allowed["employee_id"], self.emp_sales.pk)

        # Unlock records audit fields and restores Engineering mutations
        upd = self.lock_svc.before_update(
            _ctx(self.admin, is_superadmin=True),
            lock,
            {"is_active": False},
        )
        self.assertEqual(upd["unlocked_by_id"], self.admin.pk)
        self.assertIsNotNone(upd["unlocked_at"])
        lock.is_active = upd["is_active"]
        lock.unlocked_by_id = upd["unlocked_by_id"]
        lock.unlocked_at = upd["unlocked_at"]
        lock.save()

        allowed_after_unlock = self.att_svc.before_create(
            _ctx(self.emp_eng),
            {"date": "2026-11-05", "status": "Present"},
        )
        self.assertEqual(allowed_after_unlock["employee_id"], self.emp_eng.pk)

    def test_locked_period_blocks_all_attendance_services(self):
        # Create pre-existing records before locking
        att = Attendance.objects.create(
            employee=self.emp_eng,
            date=datetime.date(2026, 10, 15),
            status="Present",
        )
        punch = AttendancePunch.objects.create(
            attendance=att,
            check_in=datetime.datetime(2026, 10, 15, 9, 0, tzinfo=datetime.timezone.utc),
            is_open=True,
        )
        reg = Regularization.objects.create(
            employeeId=self.emp_eng,
            attendanceId=att,
            requestDate=datetime.date(2026, 10, 15),
            requestedCheckIn=datetime.time(9, 0),
            requestedCheckOut=datetime.time(18, 0),
            reason="Forgot punch",
            status="Pending",
        )
        leave = Leave.objects.create(
            employeeId=self.emp_eng,
            leaveTypeId=self.leave_type,
            startDate=datetime.date(2026, 10, 14),
            endDate=datetime.date(2026, 10, 16),
            totalDays=3.0,
            status="Pending",
        )
        wfh = WFHRequest.objects.create(
            employeeId=self.emp_eng,
            startDate=datetime.date(2026, 10, 15),
            endDate=datetime.date(2026, 10, 15),
            reason="WFH",
            status="Pending",
        )
        comp = CompOffRequest.objects.create(
            employeeId=self.emp_eng,
            workedDate=datetime.date(2026, 10, 11),
            hoursWorked=8.0,
            reason="Weekend deploy",
            status="Pending",
        )
        perm = PermissionTransaction.objects.create(
            employee=self.emp_eng,
            date=datetime.date(2026, 10, 15),
            duration_minutes=30,
            status="Pending",
        )
        sa = ShiftAssignment.objects.create(
            employeeId=self.emp_eng,
            shiftId=self.shift,
            start_date=datetime.date(2026, 10, 1),
            end_date=datetime.date(2026, 10, 31),
        )

        # Lock Oct 10 - Oct 20
        AttendanceLock.objects.create(
            start_date=datetime.date(2026, 10, 10),
            end_date=datetime.date(2026, 10, 20),
            locked_by=self.admin,
            is_active=True,
        )

        admin_ctx = _ctx(self.admin, is_superadmin=True, tenant_id=self.tenant.tenant_id)
        emp_ctx = _ctx(self.emp_eng, tenant_id=self.tenant.tenant_id)

        # Even SuperAdmin cannot mutate Attendance/Punch/Requests while locked
        with self.assertRaises(ValidationError):
            self.att_svc.before_update(admin_ctx, att, {"status": "Absent"})
        with self.assertRaises(ValidationError):
            self.att_svc.before_delete(admin_ctx, att)
        with self.assertRaises(ValidationError):
            self.punch_svc.before_create(emp_ctx, {"attendance": att.pk})
        with self.assertRaises(ValidationError):
            self.punch_svc.before_update(emp_ctx, punch, {"check_out": True})
        with self.assertRaises(ValidationError):
            self.punch_svc.before_delete(admin_ctx, punch)

        with self.assertRaises(ValidationError):
            self.reg_svc.before_create(emp_ctx, {"attendanceId": att.pk})
        with self.assertRaises(ValidationError):
            self.reg_svc.before_update(admin_ctx, reg, {"status": "Approved"})

        with self.assertRaises(ValidationError):
            self.leave_svc.before_create(
                emp_ctx,
                {"startDate": "2026-10-18", "endDate": "2026-10-22", "leaveTypeId": self.leave_type.pk},
            )
        with self.assertRaises(ValidationError):
            self.leave_svc.before_update(admin_ctx, leave, {"status": "Approved"})

        with self.assertRaises(ValidationError):
            self.wfh_svc.before_create(
                emp_ctx,
                {"startDate": "2026-10-12", "endDate": "2026-10-12"},
            )
        with self.assertRaises(ValidationError):
            self.wfh_svc.before_update(admin_ctx, wfh, {"status": "Approved"})

        with self.assertRaises(ValidationError):
            self.comp_svc.before_create(emp_ctx, {"workedDate": "2026-10-11"})
        with self.assertRaises(ValidationError):
            self.comp_svc.before_update(admin_ctx, comp, {"status": "Approved"})

        with self.assertRaises(ValidationError):
            self.perm_svc.before_create(
                emp_ctx,
                {"date": "2026-10-15", "duration_minutes": 30},
            )
        with self.assertRaises(ValidationError):
            self.perm_svc.before_update(admin_ctx, perm, {"status": "Approved"})
        with self.assertRaises(ValidationError):
            self.perm_svc.before_delete(admin_ctx, perm)

        with self.assertRaises(ValidationError):
            self.shift_assign_svc.before_create(
                admin_ctx,
                {"employeeId": self.emp_eng.pk, "shiftId": self.shift.pk, "start_date": "2026-10-15"},
            )
        with self.assertRaises(ValidationError):
            self.shift_assign_svc.before_update(
                admin_ctx,
                sa,
                {"end_date": "2026-10-25"},
            )

    def test_biometric_punch_blocked_on_locked_date_and_overnight_lookback(self):
        raw_key = "axn_ext_test_biometric_secret_key_123456"
        ExternalIntegration.objects.create(
            tenant=self.tenant,
            website_name="Lobby Bio",
            website_base_url="https://lobby.example.com",
            api_key=raw_key,
            is_active=True,
        )

        # Yesterday (2026-12-22) has an open night-shift punch and is NOW locked; today (2026-12-23) is unlocked.
        prev_att = Attendance.objects.create(
            employee=self.emp_eng,
            date=datetime.date(2026, 12, 22),
            status="Present",
        )
        AttendancePunch.objects.create(
            attendance=prev_att,
            check_in=datetime.datetime(2026, 12, 22, 22, 0, tzinfo=datetime.timezone.utc),
            is_open=True,
        )
        AttendanceLock.objects.create(
            start_date=datetime.date(2026, 12, 22),
            end_date=datetime.date(2026, 12, 22),
            locked_by=self.admin,
            is_active=True,
        )

        client = APIClient()
        # Overnight checkout on 2026-12-23 06:00 UTC attempts to close 2026-12-22 punch -> 423 Locked
        resp = client.post(
            "/api/attendance/biometric/punch/",
            data={
                "employee_email": self.emp_eng.email,
                "action": "check_out",
                "timestamp": "2026-12-23T06:00:00Z",
            },
            format="json",
            HTTP_X_INTEGRATION_KEY=raw_key,
        )
        self.assertEqual(resp.status_code, 423)

        # Direct punch on locked date -> 423 Locked
        resp2 = client.post(
            "/api/attendance/biometric/punch/",
            data={
                "employee_email": self.emp_eng.email,
                "action": "check_in",
                "timestamp": "2026-12-22T09:00:00Z",
            },
            format="json",
            HTTP_X_INTEGRATION_KEY=raw_key,
        )
        self.assertEqual(resp2.status_code, 423)

        # Conversely: if TODAY (2026-12-21) is locked and YESTERDAY (2026-12-20) is unlocked
        # with an open night-shift punch, checkout on 2026-12-21 morning MUST succeed on 2026-12-20.
        att_dec20 = Attendance.objects.create(
            employee=self.emp_eng,
            date=datetime.date(2026, 12, 20),
            status="Present",
        )
        AttendancePunch.objects.create(
            attendance=att_dec20,
            check_in=datetime.datetime(2026, 12, 20, 22, 0, tzinfo=datetime.timezone.utc),
            is_open=True,
        )
        AttendanceLock.objects.create(
            tenant_id=self.tenant.tenant_id,
            start_date=datetime.date(2026, 12, 21),
            end_date=datetime.date(2026, 12, 21),
            locked_by=self.admin,
            is_active=True,
        )
        resp3 = client.post(
            "/api/attendance/biometric/punch/",
            data={
                "employee_email": self.emp_eng.email,
                "action": "check_out",
                "timestamp": "2026-12-21T06:00:00Z",
            },
            format="json",
            HTTP_X_INTEGRATION_KEY=raw_key,
        )
        self.assertEqual(resp3.status_code, 200)

    def test_adversarial_bypasses_blocked(self):
        admin_ctx = _ctx(self.admin, is_superadmin=True, tenant_id=self.tenant.tenant_id)
        emp_ctx = _ctx(self.emp_eng, tenant_id=self.tenant.tenant_id)

        lock_data = self.lock_svc.before_create(
            admin_ctx,
            {"start_date": "2026-09-01", "end_date": "2026-09-30", "department": self.dept_eng.pk},
        )
        lock = AttendanceLock.objects.create(**lock_data)

        # 1. Soft-delete status=0 bypass blocked & non-boolean string "false" rejected strictly
        with self.assertRaises(ValidationError):
            self.lock_svc.before_update(admin_ctx, lock, {"status": 0})
        with self.assertRaises(ValidationError):
            self.lock_svc.before_update(admin_ctx, lock, {"is_active": "false"})
        with self.assertRaises(ValidationError):
            self.lock_svc.before_update(admin_ctx, lock, {"is_active": "not-a-bool"})

        # 2. Regularization re-targeting unlocked -> locked date/attendanceId blocked
        att_unlocked = Attendance.objects.create(employee=self.emp_eng, date=datetime.date(2026, 10, 1))
        att_locked = Attendance.objects.create(employee=self.emp_eng, date=datetime.date(2026, 9, 15))
        reg_ok = Regularization.objects.create(
            employeeId=self.emp_eng,
            attendanceId=att_unlocked,
            requestDate=datetime.date(2026, 10, 1),
            requestedCheckIn=datetime.time(9, 0),
            requestedCheckOut=datetime.time(18, 0),
            reason="Test",
            status="Pending",
        )
        with self.assertRaises(ValidationError):
            self.reg_svc.before_update(
                admin_ctx,
                reg_ok,
                {"attendanceId": att_locked.pk, "requestDate": "2026-09-15", "status": "Approved"},
            )

        # 3. Punch re-parenting unlocked -> locked attendance blocked
        punch_ok = AttendancePunch.objects.create(
            attendance=att_unlocked,
            check_in=datetime.datetime(2026, 10, 1, 9, 0, tzinfo=datetime.timezone.utc),
            is_open=True,
        )
        with self.assertRaises(ValidationError):
            self.punch_svc.before_update(emp_ctx, punch_ok, {"attendance": att_locked.pk})

        # 4. Cross-department employee reassignment into locked department blocked
        att_sales = Attendance.objects.create(employee=self.emp_sales, date=datetime.date(2026, 9, 15))
        with self.assertRaises(ValidationError):
            self.att_svc.before_update(admin_ctx, att_sales, {"employee_id": self.emp_eng.pk})

        # 5. Empty/missing dates in lock creation raise ValidationError (not TypeError)
        with self.assertRaises(ValidationError):
            self.lock_svc.before_create(admin_ctx, {"start_date": "", "end_date": "2026-08-31"})

        # 6. Tenant isolation: lock in tenant_a does NOT block tenant_b
        other_ctx = _ctx(self.emp_eng, tenant_id="other-tenant-xyz")
        allowed = self.att_svc.before_create(other_ctx, {"date": "2026-09-15", "status": "Present"})
        self.assertEqual(allowed["employee_id"], self.emp_eng.pk)

        # 7. Entitlement registry maps attendance_lock -> attendance module
        from control_plane.registry import get_module_for_model, is_model_entitled
        self.assertEqual(get_module_for_model("attendance_lock"), "attendance")
        self.assertTrue(is_model_entitled("attendance_lock", ["attendance"]))
        self.assertFalse(is_model_entitled("attendance_lock", ["payroll"]))
