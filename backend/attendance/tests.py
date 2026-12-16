import datetime
import uuid

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from populate_core.response.exceptions import AuthorizationError, ValidationError

from attendance.models import (
    Attendance,
    AttendancePunch,
    Holiday,
    HolidayOverride,
    Leave,
    LeaveTransaction,
    LeaveType,
    PermissionBalance,
)
from attendance.services import (
    AttendancePunchService,
    LeaveService,
    PermissionTransactionService,
    _compute_available_leave_balance,
)
from control_plane.licensing import LicenseEnforcement
from control_plane.models import Tenant
from control_plane.tier_catalog import build_default_module_entitlements
from contributions.services import ContributionCategoryService

User = get_user_model()


class _FakeCtx:
    def __init__(self, user, tenant_id, action="create", is_superadmin=False):
        self.user = user
        self.tenant_id = tenant_id
        self.action = action
        self.is_superadmin = is_superadmin
        self.tenant_context = {"tenant_id": tenant_id}
        self.request_id = str(uuid.uuid4())
        self.filters = {}
        self.metadata = {}


class Phase2AttendanceCorrectnessTests(TestCase):
    def setUp(self):
        self.tenant_id = f"t_p2_{uuid.uuid4().hex[:8]}"
        self.tenant = Tenant.objects.using("default").create(
            tenant_id=self.tenant_id,
            name="Phase2 Org",
            subdomain=f"p2-{uuid.uuid4().hex[:6]}",
            database_name="default",
            status="Active",
            enabled_modules=["attendance", "contributions"],
        )
        ents = build_default_module_entitlements(["attendance", "contributions"], "standard")
        LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Standard",
            seat_limit=25,
            enabled_modules=["attendance", "contributions"],
            module_entitlements=ents,
            valid_days=90,
            actor="TestSetup",
        )
        self.emp = User.objects.create_user(
            username=f"p2emp_{uuid.uuid4().hex[:6]}",
            email=f"p2emp_{uuid.uuid4().hex[:6]}@example.com",
            password="Password@123",
        )
        self.mgr = User.objects.create_user(
            username=f"p2mgr_{uuid.uuid4().hex[:6]}",
            email=f"p2mgr_{uuid.uuid4().hex[:6]}@example.com",
            password="Password@123",
        )

    def test_compoff_expired_credits_excluded_from_balance(self):
        lt = LeaveType.objects.create(name=f"CompOff_{uuid.uuid4().hex[:4]}", max_days_per_year=0)
        LeaveTransaction.objects.create(
            employeeId=self.emp,
            leaveTypeId=lt,
            type="COMPOFF_CREDIT",
            quantity=2.0,
            expiryDate=datetime.date.today() - datetime.timedelta(days=1),
            status=1,
        )
        avail = _compute_available_leave_balance(self.emp.id, lt)
        self.assertEqual(avail, 0.0)

    def test_permission_transaction_rejects_over_quota_autoconsumed(self):
        # Upgrade attendance to scale so short_permissions is enabled
        scale_ents = build_default_module_entitlements(["attendance"], "scale")
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant,
            plan="Scale",
            seat_limit=25,
            enabled_modules=["attendance"],
            module_entitlements=scale_ents,
            actor="Test",
        )
        today = datetime.date.today()
        PermissionBalance.objects.create(
            employee=self.emp,
            year=today.year,
            month=today.month,
            granted_hours=2.0,
            used_hours=1.5,
            remaining_hours=0.5,
            status=1,
        )
        ctx = _FakeCtx(self.emp, self.tenant_id, action="create")
        with self.assertRaises(ValidationError):
            PermissionTransactionService().before_create(
                ctx,
                {
                    "date": today,
                    "duration_minutes": 60,  # 1.0h > 0.5h remaining
                    "status": "AutoConsumed",
                },
            )

    def test_attendance_punch_syncs_attendance_totals(self):
        att = Attendance.objects.create(
            employee=self.emp,
            date=datetime.date.today(),
            status="Absent",
        )
        now = timezone.now()
        punch = AttendancePunch.objects.create(
            attendance=att,
            tenant_id=self.tenant_id,
            check_in=now - datetime.timedelta(hours=8),
            check_out=now,
            is_open=None,
            status=1,
        )
        ctx = _FakeCtx(self.emp, self.tenant_id, action="update")
        AttendancePunchService().after_update(ctx, punch)
        att.refresh_from_db()
        self.assertEqual(att.status, "Present")
        self.assertGreaterEqual(att.work_hours, 7.9)

    def test_multi_tier_leave_requires_pro_feature(self):
        ctx = _FakeCtx(self.emp, self.tenant_id, action="create")
        with self.assertRaises(AuthorizationError):
            LeaveService().before_create(
                ctx,
                {
                    "employeeId": self.emp.id,
                    "startDate": "2026-12-21",
                    "endDate": "2026-12-21",
                    "approvals": [{"step": 1}, {"step": 2}],
                },
            )

    def test_holiday_override_working_day_counted_in_leave_days(self):
        # Pick a Monday so it's not Sunday
        target_date = datetime.date(2026, 12, 21)
        holiday = Holiday.objects.create(name="Special Holiday", date=target_date, status=1)
        HolidayOverride.objects.create(
            holiday=holiday,
            override_type="WORKING_DAY",
            scope="GLOBAL",
            effective_date=target_date,
            status=1,
        )
        ctx = _FakeCtx(self.emp, self.tenant_id, action="create")
        data = LeaveService().before_create(
            ctx,
            {
                "employeeId": self.emp.id,
                "startDate": target_date.isoformat(),
                "endDate": target_date.isoformat(),
            },
        )
        self.assertEqual(data["totalDays"], 1.0)

    def test_contributions_six_factor_weighting_gate_is_live(self):
        ctx = _FakeCtx(self.emp, self.tenant_id, action="create")
        with self.assertRaises(AuthorizationError):
            ContributionCategoryService().before_create(ctx, {"name": "Architecture"})
