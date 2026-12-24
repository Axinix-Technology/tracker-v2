import datetime
from decimal import Decimal
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import TestCase

from attendance.models import (
    Attendance,
    AttendancePolicy,
    LeaveType,
    PolicyAssignment,
)
from attendance.services import LeaveService
from control_plane.licensing import LicenseEnforcement
from control_plane.models import Tenant
from payroll.engine import aggregate_attendance_for_payroll, compute_payroll_for_employee
from payroll.models import SalaryStructure
from populate_core.response.exceptions import ValidationError


User = get_user_model()


class StageBPolicyWiringTests(TestCase):
    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="stage_b_wiring",
            name="Stage B Wiring Org",
            subdomain="stage-b-wiring",
            database_name="default",
            status="Active",
            enabled_modules=["attendance", "payroll"],
        )
        LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Enterprise",
            seat_limit=50,
            enabled_modules=["attendance", "payroll"],
        )
        self.emp = User.objects.create_user(
            username="wiring_emp",
            email="wiring_emp@example.com",
            password="StrongPassword!123",
            first_name="Wiring",
            last_name="Employee",
            doj=datetime.date(2026, 1, 1),
        )
        self.ctx = SimpleNamespace(
            user=self.emp,
            tenant_id=self.tenant.tenant_id,
            is_superadmin=True,
        )
        self.leave_type = LeaveType.objects.create(
            name="Casual Leave",
            max_days_per_year=30,
            max_days_per_month=10,
            is_active=True,
            status=1,
        )
        SalaryStructure.objects.create(
            employee=self.emp,
            version=1,
            effective_from=datetime.date(2026, 1, 1),
            ctc=Decimal("360000.00"),  # 30,000 / month = 1,000 / day for 30-day month
            pf_employee_percent=0.0,
            esi_applicable=False,
            overtime_rate=Decimal("200.00"),
            status=1,
        )

    def _future_weekday(self, target_weekday):
        # Find the next occurrence strictly in the future (>= tomorrow)
        d = datetime.date.today() + datetime.timedelta(days=2)
        while d.weekday() != target_weekday:
            d += datetime.timedelta(days=1)
        return d

    def test_01_week_off_days_mon_fri_skips_sat_sun(self):
        pol = AttendancePolicy.objects.create(
            name="Mon-Fri Policy",
            week_off_days=[5, 6],
            status=1,
        )
        PolicyAssignment.objects.create(
            policy=pol,
            scope_type="company",
            scope_id=None,
            effective_from=datetime.date(2026, 1, 1),
            priority=10,
        )
        fri = self._future_weekday(4)
        mon = fri + datetime.timedelta(days=3)
        data = LeaveService().before_create(
            self.ctx,
            {
                "employeeId": self.emp.id,
                "leaveTypeId": self.leave_type.id,
                "startDate": fri.isoformat(),
                "endDate": mon.isoformat(),
            },
        )
        self.assertEqual(data["totalDays"], 2.0)

    def test_02_seven_day_workweek_allows_sunday_leave(self):
        pol = AttendancePolicy.objects.create(
            name="7-Day Retail Policy",
            week_off_days=[],
            status=1,
        )
        PolicyAssignment.objects.create(
            policy=pol,
            scope_type="company",
            scope_id=None,
            effective_from=datetime.date(2026, 1, 1),
            priority=10,
        )
        sun = self._future_weekday(6)
        data = LeaveService().before_create(
            self.ctx,
            {
                "employeeId": self.emp.id,
                "leaveTypeId": self.leave_type.id,
                "startDate": sun.isoformat(),
                "endDate": sun.isoformat(),
            },
        )
        self.assertEqual(data["totalDays"], 1.0)

    def test_03_no_policy_defaults_to_sunday_week_off(self):
        sun = self._future_weekday(6)
        with self.assertRaises(ValidationError):
            LeaveService().before_create(
                self.ctx,
                {
                    "employeeId": self.emp.id,
                    "leaveTypeId": self.leave_type.id,
                    "startDate": sun.isoformat(),
                    "endDate": sun.isoformat(),
                },
            )

    def test_04_mid_range_policy_switch_and_before_doj_rejected(self):
        pol_5day = AttendancePolicy.objects.create(name="5-Day", week_off_days=[5, 6], status=1)
        pol_6day = AttendancePolicy.objects.create(name="6-Day", week_off_days=[6], status=1)
        fri = self._future_weekday(4)
        sat = fri + datetime.timedelta(days=1)
        sun = fri + datetime.timedelta(days=2)
        mon = fri + datetime.timedelta(days=3)

        # Mon-Fri up to Fri; switches to Mon-Sat starting Sat
        PolicyAssignment.objects.create(
            policy=pol_5day,
            scope_type="employee",
            scope_id=self.emp.id,
            effective_from=datetime.date(2026, 1, 1),
            effective_to=fri,
            priority=50,
        )
        PolicyAssignment.objects.create(
            policy=pol_6day,
            scope_type="employee",
            scope_id=self.emp.id,
            effective_from=sat,
            effective_to=None,
            priority=50,
        )
        data = LeaveService().before_create(
            self.ctx,
            {
                "employeeId": self.emp.id,
                "leaveTypeId": self.leave_type.id,
                "startDate": fri.isoformat(),
                "endDate": mon.isoformat(),
            },
        )
        # Fri (work) + Sat (work under 6-day policy!) + Sun (off) + Mon (work) = 3 days
        self.assertEqual(data["totalDays"], 3.0)

        # Leave before DOJ must be rejected
        late_joiner = User.objects.create_user(
            username="late_joiner_leave",
            email="late_joiner_leave@example.com",
            password="StrongPassword!123",
            doj=mon + datetime.timedelta(days=10),
        )
        with self.assertRaises(ValidationError):
            LeaveService().before_create(
                SimpleNamespace(user=late_joiner, tenant_id=self.tenant.tenant_id, is_superadmin=True),
                {
                    "employeeId": late_joiner.id,
                    "leaveTypeId": self.leave_type.id,
                    "startDate": fri.isoformat(),
                    "endDate": fri.isoformat(),
                },
            )

    def test_05_payroll_overtime_multiplier_and_disabled_snapshot(self):
        # Day 1: OT enabled, multiplier 1.5, 2h -> weighted 3.0h
        Attendance.objects.create(
            employee=self.emp,
            date=datetime.date(2026, 11, 2),
            status="Present",
            overtime_hours=2.0,
            rules_snapshot={"overtime_enabled": True, "overtime_multiplier": 1.5},
        )
        # Day 2: OT disabled in frozen snapshot, 4h -> ignored (0h)
        Attendance.objects.create(
            employee=self.emp,
            date=datetime.date(2026, 11, 3),
            status="Present",
            overtime_hours=4.0,
            rules_snapshot={"overtime_enabled": False, "overtime_multiplier": 2.0},
        )
        bridge = aggregate_attendance_for_payroll(self.emp.id, 11, 2026, context=self.ctx)
        self.assertEqual(bridge["overtime_hours"], Decimal("2.00"))
        self.assertEqual(bridge["overtime_weighted_hours"], Decimal("3.00"))

        calc = compute_payroll_for_employee(self.emp.id, 11, 2026, context=self.ctx)
        # 3.0h weighted * 200/hr = 600.00 OT pay
        self.assertEqual(calc["overtime_pay"], Decimal("600.00"))

    def test_06_payroll_mid_month_joiner_and_future_joiner_proration(self):
        # Joined Nov 16 of a 30-day month -> 15 eligible days (Nov 16..30).
        # 1 Absent on Nov 18 -> 14 paid days / 30 = 14,000 earned gross.
        # Absent row on Nov 5 (before DOJ) MUST be ignored.
        mid = User.objects.create_user(
            username="mid_joiner",
            email="mid_joiner@example.com",
            password="StrongPassword!123",
            doj=datetime.date(2026, 11, 16),
        )
        SalaryStructure.objects.create(
            employee=mid,
            version=1,
            effective_from=datetime.date(2026, 11, 1),
            ctc=Decimal("360000.00"),  # 30,000 / month
            pf_employee_percent=0.0,
            esi_applicable=False,
            status=1,
        )
        Attendance.objects.create(employee=mid, date=datetime.date(2026, 11, 5), status="Absent")
        Attendance.objects.create(employee=mid, date=datetime.date(2026, 11, 18), status="Absent")

        calc = compute_payroll_for_employee(mid.id, 11, 2026, context=self.ctx)
        self.assertEqual(calc["lop_days"], Decimal("1.00"))
        self.assertEqual(calc["gross_salary"], Decimal("14000.00"))

        # Future joiner (joined Dec 1, payroll for Nov) -> 0 eligible days, 0 gross.
        future = User.objects.create_user(
            username="future_joiner",
            email="future_joiner@example.com",
            password="StrongPassword!123",
            doj=datetime.date(2026, 12, 1),
        )
        SalaryStructure.objects.create(
            employee=future,
            version=1,
            effective_from=datetime.date(2026, 11, 1),
            ctc=Decimal("360000.00"),
            pf_employee_percent=0.0,
            esi_applicable=False,
            status=1,
        )
        calc_future = compute_payroll_for_employee(future.id, 11, 2026, context=self.ctx)
        self.assertEqual(calc_future["gross_salary"], Decimal("0.00"))
        self.assertEqual(calc_future["eligible_days"], Decimal("0.00"))
        self.assertEqual(calc_future["pre_joining_days"], Decimal("30.00"))

    def test_07_adversarial_ot_multiplier_overrides_and_query_bound(self):
        # P0-1: 120-day leave range must run bounded prefetched queries (NOT 5 queries/day = 600+).
        pol = AttendancePolicy.objects.create(name="5-Day Perf", week_off_days=[5, 6], status=1)
        PolicyAssignment.objects.create(
            policy=pol, scope_type="company", scope_id=None, effective_from=datetime.date(2026, 1, 1), priority=10
        )
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        start = datetime.date.today() + datetime.timedelta(days=2)
        end = start + datetime.timedelta(days=119)
        with CaptureQueriesContext(connection) as qctx:
            with self.assertRaises(ValidationError):
                LeaveService().before_create(
                    self.ctx,
                    {"employeeId": self.emp.id, "leaveTypeId": self.leave_type.id, "startDate": start.isoformat(), "endDate": end.isoformat()},
                )
        self.assertLessEqual(len(qctx), 20, f"Expected <=20 queries for 120-day leave range, got {len(qctx)}")

        # P0-2: Malformed/negative/NaN/bool overtime_multiplier in rules_snapshot must NOT crash or subtract OT.
        from payroll.engine import _safe_overtime_multiplier
        bad_mults = ["bad", "", "NaN", "Infinity", -2.0, True, False]
        for idx, bad in enumerate(bad_mults):
            Attendance.objects.create(
                employee=self.emp,
                date=datetime.date(2026, 10, 1 + idx),
                status="Present",
                overtime_hours=1.0,
                rules_snapshot={"overtime_enabled": True, "overtime_multiplier": bad},
            )
        self.assertEqual(_safe_overtime_multiplier(float("inf")), Decimal("1.00"))
        self.assertEqual(_safe_overtime_multiplier(float("nan")), Decimal("1.00"))
        bridge = aggregate_attendance_for_payroll(self.emp.id, 10, 2026, context=self.ctx)
        self.assertEqual(bridge["overtime_hours"], Decimal("7.00"))
        self.assertEqual(bridge["overtime_weighted_hours"], Decimal("7.00"))  # safely fell back to 1.00 each

        # P1-1: Cannot override overtime_hours when OT disabled by snapshot.
        disabled_emp = User.objects.create_user(
            username="ot_disabled_emp", email="ot_dis@example.com", password="StrongPassword!123", doj=datetime.date(2026, 1, 1)
        )
        SalaryStructure.objects.create(
            employee=disabled_emp, version=1, effective_from=datetime.date(2026, 1, 1),
            ctc=Decimal("360000.00"), pf_employee_percent=0.0, overtime_rate=Decimal("200.00"), status=1,
        )
        Attendance.objects.create(
            employee=disabled_emp, date=datetime.date(2026, 11, 2), status="Present",
            rules_snapshot={"overtime_enabled": False, "overtime_multiplier": 1.5},
        )
        with self.assertRaises(ValueError):
            compute_payroll_for_employee(
                disabled_emp.id, 11, 2026, attendance_override={"overtime_hours": 10}, context=self.ctx
            )

        # P1-2, P2-1, P2-2: working_days=0, negative lop_days, mid-month working_days without eligible_days, fixed deductions on future joiner.
        with self.assertRaises(ValueError):
            compute_payroll_for_employee(self.emp.id, 11, 2026, attendance_override={"working_days": 0}, context=self.ctx)
        with self.assertRaises(ValueError):
            compute_payroll_for_employee(self.emp.id, 11, 2026, attendance_override={"lop_days": -2}, context=self.ctx)

        mid_ov = User.objects.create_user(
            username="mid_ov_emp", email="mid_ov@example.com", password="StrongPassword!123", doj=datetime.date(2026, 11, 16)
        )
        SalaryStructure.objects.create(
            employee=mid_ov, version=1, effective_from=datetime.date(2026, 11, 1),
            ctc=Decimal("360000.00"), pf_employee_percent=0.0, status=1,
        )
        with self.assertRaises(ValueError):
            compute_payroll_for_employee(mid_ov.id, 11, 2026, attendance_override={"working_days": 22}, context=self.ctx)

        future_ded = User.objects.create_user(
            username="future_ded_emp", email="fut_ded@example.com", password="StrongPassword!123", doj=datetime.date(2026, 12, 1)
        )
        SalaryStructure.objects.create(
            employee=future_ded, version=1, effective_from=datetime.date(2026, 11, 1),
            ctc=Decimal("360000.00"), pf_employee_percent=0.0, deductions=[{"name": "Canteen", "amount": 1000}], status=1,
        )
        calc_fd = compute_payroll_for_employee(future_ded.id, 11, 2026, context=self.ctx)
        self.assertEqual(calc_fd["deduction_breakdown"], {})
        self.assertEqual(calc_fd["net_salary"], Decimal("0.00"))
