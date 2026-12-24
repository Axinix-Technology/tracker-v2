"""
Stage A Verification — Scoped Effective-Dated PolicyAssignment & Immutable Daily Snapshot
========================================================================================
Covers all adversarial vectors found by red-team-hacker:
1. Full 5-tier scope priority: employee > designation > role > department > company.
2. Atomic post-insert overlap closure + rejection of backdated/same-day/closed-range overlaps.
3. Non-coincidental snapshot test (frozen => isLate=False, mutated live => isLate=True).
4. AttendancePolicyService validation (week_off_days, preserves [], finite/ordered floats).
5. Forged rules_snapshot / policy / shift stripped from client Attendance payloads.
"""

import datetime
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.test import TestCase

from attendance.models import (
    Attendance,
    AttendancePolicy,
    AttendancePunch,
    PolicyAssignment,
    Shift,
)
from attendance.services import (
    AttendancePolicyService,
    AttendanceService,
    PolicyAssignmentService,
    _resolve_policy_and_shift,
    _safe_week_off_days,
    _sync_attendance_from_punches,
)
from populate_core.response.exceptions import ValidationError
from users.models import Department, Designation, Role


class StageAPolicySnapshotTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.dept = Department.objects.create(name="Operations")
        self.role = Role.objects.create(name="Operator", is_superadmin=False)
        self.desg = Designation.objects.create(title="Lead Operator")
        self.emp = User.objects.create_user(
            username="stage_a_emp",
            email="stagea@example.com",
            password="StrongPassword!123",
            department=self.dept,
            role=self.role,
            designation=self.desg,
        )
        self.shift_generous = Shift.objects.create(
            name="Morning 09:00",
            start_time=datetime.time(9, 0),
            end_time=datetime.time(18, 0),
            grace_period_mins=30,
            is_active=True,
        )
        self.pol_company = AttendancePolicy.objects.create(
            name="Company Base", grace_period_mins=30, full_day_threshold_hours=8.0, overtime_enabled=True
        )
        self.pol_dept = AttendancePolicy.objects.create(
            name="Dept Policy", grace_period_mins=10, full_day_threshold_hours=8.0, overtime_enabled=True
        )
        self.pol_role = AttendancePolicy.objects.create(
            name="Role Policy", grace_period_mins=15, full_day_threshold_hours=8.0, overtime_enabled=True
        )
        self.pol_desg = AttendancePolicy.objects.create(
            name="Desg Policy", grace_period_mins=20, full_day_threshold_hours=8.0, overtime_enabled=True
        )
        self.pol_emp = AttendancePolicy.objects.create(
            name="Employee Special", grace_period_mins=30, full_day_threshold_hours=7.0, overtime_enabled=False
        )
        self.tz = ZoneInfo("Asia/Kolkata")

    def test_01_full_five_tier_scope_priority(self):
        d = datetime.date(2026, 12, 10)
        for pol, stype, sid, prio in [
            (self.pol_company, "company", None, 10),
            (self.pol_dept, "department", self.dept.id, 20),
            (self.pol_role, "role", self.role.id, 30),
            (self.pol_desg, "designation", self.desg.id, 40),
            (self.pol_emp, "employee", self.emp.id, 50),
        ]:
            PolicyAssignment.objects.create(
                policy=pol, scope_type=stype, scope_id=sid, effective_from=datetime.date(2026, 1, 1), priority=prio
            )
            resolved, _ = _resolve_policy_and_shift(self.emp, d)
            self.assertEqual(resolved.id, pol.id, f"Expected {stype} priority {prio} to win")

    def test_02_atomic_mid_month_switch_and_overlap_rejections(self):
        svc = PolicyAssignmentService()
        first_data = svc.before_create(
            None, {"policy": self.pol_company, "scope_type": "company", "effective_from": "2026-12-01"}
        )
        first = PolicyAssignment.objects.create(**first_data)
        svc.after_create(None, first)

        # Backdated before existing open-ended -> MUST reject without closing first!
        with self.assertRaises(ValidationError):
            svc.before_create(
                None, {"policy": self.pol_dept, "scope_type": "company", "effective_from": "2026-11-15"}
            )
        first.refresh_from_db()
        self.assertIsNone(first.effective_to)

        # Same effective_from -> MUST reject!
        with self.assertRaises(ValidationError):
            svc.before_create(
                None, {"policy": self.pol_dept, "scope_type": "company", "effective_from": "2026-12-01"}
            )

        # Valid forward switch -> closes first ONLY in after_create!
        second_data = svc.before_create(
            None, {"policy": self.pol_dept, "scope_type": "company", "effective_from": "2026-12-15"}
        )
        first.refresh_from_db()
        self.assertIsNone(first.effective_to)  # Not mutated before insert!
        second = PolicyAssignment.objects.create(**second_data)
        svc.after_create(None, second)
        first.refresh_from_db()
        self.assertEqual(first.effective_to, datetime.date(2026, 12, 14))

        # Shifting second into first's closed range via before_update -> MUST reject!
        with self.assertRaises(ValidationError):
            svc.before_update(None, second, {"effective_from": "2026-12-10"})

        self.assertEqual(_resolve_policy_and_shift(self.emp, datetime.date(2026, 12, 10))[0].id, self.pol_company.id)
        self.assertEqual(_resolve_policy_and_shift(self.emp, datetime.date(2026, 12, 20))[0].id, self.pol_dept.id)

    def test_03_non_coincidental_snapshot_prevents_retroactive_drift(self):
        PolicyAssignment.objects.create(
            policy=self.pol_emp, scope_type="employee", scope_id=self.emp.id, effective_from=datetime.date(2026, 12, 1), priority=50
        )
        att_date = datetime.date(2026, 12, 10)
        att = Attendance.objects.create(employee=self.emp, date=att_date, status="Present")
        # 09:20 against shift 09:00 + 30m grace => ON TIME (isLate = False).
        ci = datetime.datetime(2026, 12, 10, 9, 20, tzinfo=self.tz)
        co = datetime.datetime(2026, 12, 10, 18, 20, tzinfo=self.tz)
        AttendancePunch.objects.create(attendance=att, check_in=ci, check_out=co, punch_type="work", is_open=None)

        att = _sync_attendance_from_punches(att, self.tz)
        self.assertEqual(att.policy_id, self.pol_emp.id)
        self.assertEqual(att.shift_id, self.shift_generous.id)
        self.assertEqual(att.overtime_hours, 0.0)  # overtime_enabled=False honored!
        self.assertEqual(att.rules_snapshot["grace_period_mins"], 30)

        # Aggressively tighten live shift & policy so 09:20 WOULD BE LATE (09:00 + 0m grace).
        self.shift_generous.grace_period_mins = 0
        self.shift_generous.save()
        self.pol_emp.grace_period_mins = 0
        self.pol_emp.overtime_enabled = True
        self.pol_emp.save()

        ctx = SimpleNamespace(is_superadmin=True, user=self.emp, request=None)
        # With frozen snapshot -> MUST remain False (on time)!
        out_frozen = AttendanceService().after_read(
            ctx,
            {
                "id": att.id,
                "employee_id": self.emp.id,
                "date": att_date.isoformat(),
                "rules_snapshot": att.rules_snapshot,
                "work_hours": att.work_hours,
                "overtime_hours": att.overtime_hours,
            },
        )
        self.assertFalse(out_frozen["isLate"])

        # Re-sync MUST also keep overtime_hours=0.0 from frozen snapshot.
        att = _sync_attendance_from_punches(att, self.tz)
        self.assertEqual(att.overtime_hours, 0.0)

        # Sanity check: without snapshot, the mutated live shift returns True (late)!
        out_live = AttendanceService().after_read(
            ctx,
            {
                "id": att.id,
                "employee_id": self.emp.id,
                "date": att_date.isoformat(),
                "rules_snapshot": {},
                "work_hours": att.work_hours,
                "overtime_hours": att.overtime_hours,
            },
        )
        self.assertTrue(out_live["isLate"])

    def test_04_policy_and_assignment_validation(self):
        pol_svc = AttendancePolicyService()
        # Intentional empty [] week_off_days preserved (7-day workweek).
        self.assertEqual(_safe_week_off_days([]), [])
        self.assertEqual(_safe_week_off_days(None), [6])
        self.assertEqual(_safe_week_off_days(6), [6])

        for bad_days in ("Sunday", 6, [99], [-1], [True], {"day": 6}):
            with self.assertRaises(ValidationError):
                pol_svc.before_create(None, {"name": "Bad", "week_off_days": bad_days})

        for bad_payload in (
            {"name": "Neg", "full_day_threshold_hours": -1.0},
            {"name": "Inv", "half_day_threshold_hours": 8.0, "full_day_threshold_hours": 4.0},
            {"name": "NaN", "overtime_multiplier": float("nan")},
            {"name": "Inf", "leave_encashment_max_days": float("inf")},
        ):
            with self.assertRaises(ValidationError):
                pol_svc.before_create(None, bad_payload)

        pa_svc = PolicyAssignmentService()
        for bad_date in ("2026-99-99", "not-a-date", 123, "2026-12-01xyz"):
            with self.assertRaises(ValidationError):
                pa_svc.before_create(None, {"policy": self.pol_company, "scope_type": "company", "effective_from": bad_date})

        with self.assertRaises(ValidationError):
            pol_svc.before_create(None, {"name": "BoolBad", "full_day_threshold_hours": True})

        existing = PolicyAssignment.objects.create(
            policy=self.pol_company, scope_type="company", effective_from=datetime.date(2026, 12, 1), priority=10
        )
        for bad_status in ("abc", True, 9):
            with self.assertRaises(ValidationError):
                pa_svc.before_update(None, existing, {"status": bad_status})

    def test_05_client_cannot_forge_rules_snapshot_or_policy(self):
        att_svc = AttendanceService()
        ctx = SimpleNamespace(is_superadmin=False, user=self.emp, tenant_id=None, request=None, metadata={})
        forged_payload = {
            "employee": self.emp.id,
            "date": "2026-12-10",
            "status": "Present",
            "rules_snapshot": {"grace_period_mins": 999, "full_day_threshold_hours": 0.1},
            "rulesSnapshot": {"grace_period_mins": 999},
            "policy": self.pol_emp.id,
            "policy_id": self.pol_emp.id,
            "policyId": self.pol_emp.id,
            "shift": self.shift_generous.id,
            "shift_id": self.shift_generous.id,
            "shiftId": self.shift_generous.id,
        }
        cleaned_create = att_svc.before_create(ctx, dict(forged_payload))
        for key in ("rules_snapshot", "rulesSnapshot", "policy", "policy_id", "policyId", "shift", "shift_id", "shiftId"):
            self.assertNotIn(key, cleaned_create, f"before_create leaked {key}")

        att = Attendance.objects.create(employee=self.emp, date=datetime.date(2026, 12, 11), status="Present")
        cleaned_update = att_svc.before_update(ctx, att, dict(forged_payload))
        for key in ("rules_snapshot", "rulesSnapshot", "policy", "policy_id", "policyId", "shift", "shift_id", "shiftId"):
            self.assertNotIn(key, cleaned_update, f"before_update leaked {key}")
