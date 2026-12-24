import datetime
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import TestCase

from attendance.models import (
    Leave,
    LeavePolicy,
    LeaveTransaction,
    LeaveType,
)
from attendance.services import (
    LeavePolicyService,
    LeaveService,
    _compute_available_leave_balance,
    _resolve_leave_policy_quota,
)
from populate_core.response.exceptions import ValidationError
from users.models import Department, Designation, Role


User = get_user_model()


class StageBLeavePolicyResolutionTests(TestCase):
    def setUp(self):
        self.dept = Department.objects.create(name="Engineering")
        self.other_dept = Department.objects.create(name="Sales")
        self.role = Role.objects.create(name="Engineer", is_superadmin=False)
        self.desg = Designation.objects.create(title="Senior Engineer")
        self.emp = User.objects.create_user(
            username="lp_emp",
            email="lp_emp@example.com",
            password="StrongPassword!123",
            department=self.dept,
            role=self.role,
            designation=self.desg,
        )
        self.ctx = SimpleNamespace(user=self.emp, is_superadmin=True)
        self.lt = LeaveType.objects.create(
            name="Casual Leave",
            max_days_per_year=12,
            max_days_per_month=3,
            is_active=True,
            status=1,
        )

    def _future_weekday(self, weekday=0):
        d = datetime.date.today() + datetime.timedelta(days=2)
        while d.weekday() != weekday:
            d += datetime.timedelta(days=1)
        return d

    def test_01_company_wide_policy_overrides_leave_type_default(self):
        LeavePolicy.objects.create(
            name="Company Leave 2026",
            leaves_config=[{"leave_type_id": self.lt.id, "max_days_per_year": 18, "max_days_per_month": 4}],
            effective_from=datetime.date(2026, 1, 1),
            is_active=True,
            version=1,
            status=1,
        )
        bal = _compute_available_leave_balance(self.emp.id, self.lt, target_date=datetime.date(2026, 12, 24))
        self.assertEqual(bal, 18.0)

    def test_02_specificity_designation_gt_role_gt_department_gt_company(self):
        d = datetime.date(2026, 12, 24)
        pol_co = LeavePolicy.objects.create(
            name="Co", leaves_config=[{"leave_type_id": self.lt.id, "max_days_per_year": 10}],
            effective_from=datetime.date(2026, 1, 1), is_active=True, status=1,
        )
        self.assertEqual(_resolve_leave_policy_quota(self.emp.id, self.lt, d)[0], 10.0)

        pol_dept = LeavePolicy.objects.create(
            name="Dept", leaves_config=[{"leave_type_id": self.lt.id, "max_days_per_year": 14}],
            effective_from=datetime.date(2026, 1, 1), is_active=True, status=1,
        )
        pol_dept.applicable_departments.add(self.dept)
        self.assertEqual(_resolve_leave_policy_quota(self.emp.id, self.lt, d)[0], 14.0)

        pol_role = LeavePolicy.objects.create(
            name="Role", leaves_config=[{"leave_type_id": self.lt.id, "max_days_per_year": 16}],
            effective_from=datetime.date(2026, 1, 1), is_active=True, status=1,
        )
        pol_role.applicable_roles.add(self.role)
        self.assertEqual(_resolve_leave_policy_quota(self.emp.id, self.lt, d)[0], 16.0)

        pol_desg = LeavePolicy.objects.create(
            name="Desg", leaves_config=[{"leave_type_id": self.lt.id, "max_days_per_year": 22}],
            effective_from=datetime.date(2026, 1, 1), is_active=True, status=1,
        )
        pol_desg.applicable_designations.add(self.desg)
        self.assertEqual(_resolve_leave_policy_quota(self.emp.id, self.lt, d)[0], 22.0)

        # Unrelated department policy must NOT match
        pol_sales = LeavePolicy.objects.create(
            name="Sales Only", leaves_config=[{"leave_type_id": self.lt.id, "max_days_per_year": 99}],
            effective_from=datetime.date(2026, 1, 1), is_active=True, version=5, status=1,
        )
        pol_sales.applicable_departments.add(self.other_dept)
        self.assertEqual(_resolve_leave_policy_quota(self.emp.id, self.lt, d)[0], 22.0)

    def test_03_monthly_cap_and_leave_credit_precedence(self):
        LeavePolicy.objects.create(
            name="Strict Monthly",
            leaves_config=[{"leave_type_id": self.lt.id, "max_days_per_year": 20, "max_days_per_month": 2}],
            effective_from=datetime.date(2026, 1, 1),
            is_active=True,
            status=1,
        )
        mon = self._future_weekday(0)
        wed = mon + datetime.timedelta(days=2)
        with self.assertRaises(ValidationError):
            LeaveService().before_create(
                self.ctx,
                {"employeeId": self.emp.id, "leaveTypeId": self.lt.id, "startDate": mon.isoformat(), "endDate": wed.isoformat()},
            )

        # Explicit LEAVE_CREDIT ledger still takes precedence over policy base quota
        LeaveTransaction.objects.create(
            employeeId=self.emp,
            leaveTypeId=self.lt,
            type="LEAVE_CREDIT",
            quantity=7.0,
            status=1,
        )
        bal = _compute_available_leave_balance(self.emp.id, self.lt, target_date=mon)
        self.assertEqual(bal, 7.0)

    def test_04_max_span_guard_and_policy_service_validation(self):
        start = datetime.date.today() + datetime.timedelta(days=2)
        too_far = start + datetime.timedelta(days=400)
        with self.assertRaises(ValidationError):
            LeaveService().before_create(
                self.ctx,
                {"employeeId": self.emp.id, "leaveTypeId": self.lt.id, "startDate": start.isoformat(), "endDate": too_far.isoformat()},
            )

        svc = LeavePolicyService()
        for bad in [
            {"effective_from": "2026-12-10", "effective_to": "2026-12-01"},
            {"effective_from": "2026-12-01", "is_active": "false"},
            {"effective_from": "2026-12-01", "status": 2},
            {"effective_from": "2026-12-01", "leaves_config": "not-a-list"},
            {"effective_from": "2026-12-01", "leaves_config": [{"leave_type_id": self.lt.id, "max_days_per_year": -5}]},
            {"effective_from": "2026-12-01", "leaves_config": [{"leave_type_id": 99999, "max_days_per_year": 5}]},
            {"effective_from": "2026-12-01", "leaves_config": [{"leave_type_id": True, "max_days_per_year": 5}]},
            {"effective_from": "2026-12-01", "leaves_config": [{"max_days_per_year": 5}]},
            {"effective_from": "2026-12-01", "leaves_config": [{"leave_type_id": self.lt.id, "max_days_per_year": 5}, {"leave_type_id": self.lt.id, "max_days_per_year": 10}]},
        ]:
            with self.assertRaises(ValidationError, msg=f"Should reject {bad}"):
                svc.before_create(self.ctx, bad)

    def test_05_p0_zombie_delete_commits_and_cache_balance_matches(self):
        from attendance.services import _compute_balance_from_cache, _get_leave_read_cache

        LeavePolicy.objects.create(
            name="Cache Parity Policy",
            leaves_config=[{"leave_type_id": self.lt.id, "max_days_per_year": 5, "max_days_per_month": 5}],
            effective_from=datetime.date(2026, 1, 1),
            is_active=True,
            status=1,
        )
        # P0: Force after_create over-balance rejection -> instance MUST be deleted from DB (no zombie row).
        start = self._future_weekday(0)
        z = Leave.objects.create(
            employeeId=self.emp,
            leaveTypeId=self.lt,
            startDate=start,
            endDate=start + datetime.timedelta(days=1),
            totalDays=8.0,
            status="Pending",
        )
        with self.assertRaises(ValidationError):
            LeaveService().after_create(self.ctx, z)
        self.assertFalse(Leave.objects.filter(pk=z.pk).exists(), "Zombie Pending leave row MUST NOT survive after_create rejection!")

        # P1: _compute_balance_from_cache MUST match _compute_available_leave_balance (policy quota + pending subtracted).
        p = Leave.objects.create(
            employeeId=self.emp,
            leaveTypeId=self.lt,
            startDate=start,
            endDate=start,
            totalDays=1.5,
            status="Pending",
        )
        cache_ctx = SimpleNamespace(user=self.emp, is_superadmin=True, metadata={})
        cache = _get_leave_read_cache(cache_ctx)
        cached_bal = _compute_balance_from_cache(cache, self.emp.id, self.lt.id)
        live_bal = _compute_available_leave_balance(self.emp.id, self.lt, target_date=start)
        self.assertEqual(cached_bal, 3.5)
        self.assertEqual(cached_bal, live_bal)
        p.delete()

        # Unpaid leave returns None from cache helper
        lop = LeaveType.objects.create(name="Unpaid LOP", max_days_per_year=0, max_days_per_month=0, is_active=True, status=1)
        cache_ctx2 = SimpleNamespace(user=self.emp, is_superadmin=True, metadata={})
        self.assertIsNone(_compute_balance_from_cache(_get_leave_read_cache(cache_ctx2), self.emp.id, lop.id))

    def test_06_cross_month_cap_explicit_zero_and_inactive_m2m(self):
        # Cross-month split: 1 day in Dec + 2 days in Jan should PASS when max_days_per_month=2.
        # (Use a real future month boundary relative to today so past-date guard never triggers.)
        LeavePolicy.objects.create(
            name="Monthly 2 Cap",
            leaves_config=[{"leave_type_id": self.lt.id, "max_days_per_year": 20, "max_days_per_month": 2}],
            effective_from=datetime.date(2026, 1, 1),
            is_active=True,
            status=1,
        )
        # Find next month-end where last day is Wednesday/Thursday so [last, last+1, last+2] has 3 weekdays.
        import calendar
        y, m = datetime.date.today().year, datetime.date.today().month
        m += 1
        if m > 12:
            m = 1
            y += 1
        # Advance until month's last day is Mon..Thu (so +1 and +2 are weekdays, never Sunday)
        while datetime.date(y, m, calendar.monthrange(y, m)[1]).weekday() > 3:
            m += 1
            if m > 12:
                m = 1
                y += 1
        m_end = datetime.date(y, m, calendar.monthrange(y, m)[1])
        next_2 = m_end + datetime.timedelta(days=2)
        res = LeaveService().before_create(
            self.ctx,
            {"employeeId": self.emp.id, "leaveTypeId": self.lt.id, "startDate": m_end.isoformat(), "endDate": next_2.isoformat()},
        )
        self.assertEqual(res["totalDays"], 3.0)

        # Explicit max_days_per_month=0 blocks even a 1-day leave (does NOT fail open as unlimited).
        zero_pol = LeavePolicy.objects.create(
            name="Zero Monthly",
            leaves_config=[{"leave_type_id": self.lt.id, "max_days_per_year": 12, "max_days_per_month": 0}],
            effective_from=datetime.date(2026, 1, 1),
            is_active=True,
            version=10,
            status=1,
        )
        wd = self._future_weekday(1)
        with self.assertRaises(ValidationError):
            LeaveService().before_create(
                self.ctx,
                {"employeeId": self.emp.id, "leaveTypeId": self.lt.id, "startDate": wd.isoformat(), "endDate": wd.isoformat()},
            )
        zero_pol.delete()

        # Inactive M2M department must NOT match/block scoping.
        inactive_dept = Department.objects.create(name="Archived Dept", status=0)
        pol_inactive_m2m = LeavePolicy.objects.create(
            name="Archived Scope",
            leaves_config=[{"leave_type_id": self.lt.id, "max_days_per_year": 99}],
            effective_from=datetime.date(2026, 1, 1),
            is_active=True,
            version=20,
            status=1,
        )
        pol_inactive_m2m.applicable_departments.add(inactive_dept)
        # Fail-closed: archiving the only scoped department must NEVER widen the policy to company-wide.
        self.assertEqual(_resolve_leave_policy_quota(self.emp.id, self.lt, wd)[0], 20.0)
