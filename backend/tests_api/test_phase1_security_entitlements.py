import datetime
import uuid
from unittest.mock import patch

import jwt
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connections
from django.http import JsonResponse
from django.test import RequestFactory, SimpleTestCase, TestCase
from django.utils import timezone
from populate_core.registry import ServiceRegistry
from populate_core.response.exceptions import AuthorizationError, ValidationError
from rest_framework.exceptions import AuthenticationFailed

from attendance.models import Attendance, Leave, LeaveType, Regularization, CompOffRequest, WFHRequest
from attendance.services import (
    CompOffService,
    LeaveService,
    RegularizationService,
    ShiftService,
    WFHService,
)
from billing.services import QuotationService
from control_plane.hardening import ApiHardeningMiddleware
from control_plane.licensing import LicenseEnforcement
from control_plane.models import License, Tenant
from control_plane.storage import record_storage_usage
from control_plane.tier_catalog import build_default_module_entitlements
from contributions.ai_parser import WorkStatusAIParser
from crm.services import ContactService
from saas_billing.models import SubscriptionOrder
from saas_billing.services import SaasBillingService
from users.authentication import DualTokenAndBearerAuthentication
from users.navigation import get_user_navigation

User = get_user_model()


class _FakeCtx:
    def __init__(self, user, tenant_id, action="read", is_superadmin=False):
        self.user = user
        self.tenant_id = tenant_id
        self.action = action
        self.is_superadmin = is_superadmin
        self.tenant_context = {"tenant_id": tenant_id}
        self.request_id = str(uuid.uuid4())
        self.filters = {}


class Phase1SecurityEntitlementsTests(TestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.tenant_id = f"t_p1_{uuid.uuid4().hex[:8]}"
        self.tenant = Tenant.objects.using("default").create(
            tenant_id=self.tenant_id,
            name="Phase1 Org",
            subdomain=f"p1-{uuid.uuid4().hex[:6]}",
            database_name="default",
            status="Active",
            enabled_modules=["attendance"],
            settings={"storage_limit_bytes": 1024},
        )
        self.entitlements = build_default_module_entitlements(["attendance"], "standard")
        self.lic = LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Standard",
            seat_limit=25,
            enabled_modules=["attendance"],
            module_entitlements=self.entitlements,
            valid_days=180,
            actor="TestSetup",
        )
        self.emp1 = User.objects.create_user(
            username=f"emp1_{uuid.uuid4().hex[:6]}",
            email=f"emp1_{uuid.uuid4().hex[:6]}@example.com",
            password="Password@123",
        )
        self.emp2 = User.objects.create_user(
            username=f"emp2_{uuid.uuid4().hex[:6]}",
            email=f"emp2_{uuid.uuid4().hex[:6]}@example.com",
            password="Password@123",
        )

    # 1. C2: Tenant Isolation in DualTokenAndBearerAuthentication
    def test_c2_unknown_tenant_jwt_fails_closed_no_default_fallback(self):
        token = jwt.encode(
            {"id": self.emp1.id, "plane": "client", "tenantId": "nonexistent_tenant_xyz"},
            settings.SECRET_KEY,
            algorithm="HS256",
        )
        req = self.factory.get("/api/populate/read/attendance", HTTP_AUTHORIZATION=f"Bearer {token}")
        with self.assertRaises(AuthenticationFailed):
            DualTokenAndBearerAuthentication().authenticate(req)

    def test_c2_unregistered_tenant_db_calls_register_and_fails_closed_if_unavailable(self):
        isolated_tenant = Tenant.objects.using("default").create(
            tenant_id=f"t_iso_{uuid.uuid4().hex[:6]}",
            name="Isolated Org",
            subdomain=f"iso-{uuid.uuid4().hex[:6]}",
            database_name="tracker_nonexistent_worker_db",
            status="Active",
            enabled_modules=["attendance"],
        )
        token = jwt.encode(
            {"id": self.emp1.id, "plane": "client", "tenantId": isolated_tenant.tenant_id},
            settings.SECRET_KEY,
            algorithm="HS256",
        )
        req = self.factory.get("/api/populate/read/attendance", HTTP_AUTHORIZATION=f"Bearer {token}")
        with patch("control_plane.provisioning.register_tenant_database") as mock_reg:
            with self.assertRaises(AuthenticationFailed):
                DualTokenAndBearerAuthentication().authenticate(req)
            mock_reg.assert_called_once_with("tracker_nonexistent_worker_db")

    def test_c2_default_physical_db_name_resolves_to_default_alias(self):
        default_name = str((connections.databases.get("default") or {}).get("NAME") or "workhub_db")
        t_def = Tenant.objects.using("default").create(
            tenant_id=f"t_def_{uuid.uuid4().hex[:6]}",
            name="Default Physical DB Org",
            subdomain=f"def-{uuid.uuid4().hex[:6]}",
            database_name=default_name,
            status="Active",
            enabled_modules=["attendance"],
        )
        token = jwt.encode(
            {"id": self.emp1.id, "plane": "client", "tenantId": t_def.tenant_id},
            settings.SECRET_KEY,
            algorithm="HS256",
        )
        req = self.factory.get("/api/populate/read/attendance", HTTP_AUTHORIZATION=f"Bearer {token}")
        user, _ = DualTokenAndBearerAuthentication().authenticate(req)
        self.assertEqual(user.tenant_db, "default")

    # 2. C1: Storage Quota Metering & tenantId JWT claim
    def test_c1_storage_quota_meters_uploads_and_blocks_over_quota(self):
        token = jwt.encode(
            {"id": self.emp1.id, "plane": "client", "tenantId": self.tenant_id},
            settings.SECRET_KEY,
            algorithm="HS256",
        )
        mw = ApiHardeningMiddleware(lambda r: JsonResponse({"success": True}, status=200))

        file1 = SimpleUploadedFile("doc1.txt", b"a" * 600, content_type="text/plain")
        req1 = self.factory.post("/api/populate/create/ticket", {"file": file1}, HTTP_AUTHORIZATION=f"Bearer {token}")
        resp1 = mw(req1)
        self.assertEqual(resp1.status_code, 200)
        self.tenant.refresh_from_db()
        self.assertEqual(self.tenant.storage_used_bytes, 600)

        file2 = SimpleUploadedFile("doc2.txt", b"b" * 600, content_type="text/plain")
        req2 = self.factory.post("/api/populate/create/ticket", {"file": file2}, HTTP_AUTHORIZATION=f"Bearer {token}")
        resp2 = mw(req2)
        self.assertEqual(resp2.status_code, 403)

        record_storage_usage(self.tenant, -600)
        self.tenant.refresh_from_db()
        self.assertEqual(self.tenant.storage_used_bytes, 0)

    # 3. C4: Billing Exploits (per-module expiry + min 25-seat slab)
    def test_c4_buying_second_module_does_not_extend_existing_module_expiry(self):
        orig_expiry = self.lic.expires_at
        with patch("saas_billing.adapters.RazorpayPaymentAdapter.initiate_payment", return_value={"gateway_order_id": "order_test_1"}):
            order, _, _ = SaasBillingService.create_order(
                tenant=self.tenant,
                module_id="feed",
                tier="standard",
                seats=25,
                billing_cycle_days=30,
            )
        _, updated_lic = SaasBillingService._settle_locked_order(order, gateway_payment_id=f"pay_{uuid.uuid4().hex[:8]}", confirmed_by="TestAdmin")
        # Existing attendance module expiry must not be extended for free by buying 30-day feed
        att_ent = (updated_lic.module_entitlements or {}).get("attendance") or {}
        if att_ent.get("expires_at"):
            att_exp = datetime.datetime.fromisoformat(att_ent["expires_at"])
            self.assertLessEqual(abs((att_exp - orig_expiry).total_seconds()), 5)
        else:
            self.assertLessEqual(abs((updated_lic.expires_at - orig_expiry).total_seconds()), 5)

    def test_c4_settle_order_enforces_25_seat_minimum_slab(self):
        t2 = Tenant.objects.using("default").create(
            tenant_id=f"t_slab_{uuid.uuid4().hex[:6]}",
            name="Slab Org",
            subdomain=f"slab-{uuid.uuid4().hex[:6]}",
            database_name=f"db_slab_{uuid.uuid4().hex[:6]}",
            status="Active",
            enabled_modules=[],
        )
        with patch("saas_billing.adapters.RazorpayPaymentAdapter.initiate_payment", return_value={"gateway_order_id": "order_test_2"}):
            order, _, _ = SaasBillingService.create_order(
                tenant=t2,
                module_id="attendance",
                tier="standard",
                seats=1,
                billing_cycle_days=30,
            )
        _, lic = SaasBillingService._settle_locked_order(order, gateway_payment_id=f"pay_{uuid.uuid4().hex[:8]}", confirmed_by="TestAdmin")
        self.assertGreaterEqual(lic.seat_limit, 25)

    # 4. C3: Attendance Tier Gate (before_read + Holiday/LeaveType/LeavePolicy services)
    def test_c3_standard_tenant_cannot_read_pro_attendance_tables(self):
        ctx = _FakeCtx(self.emp1, self.tenant_id, action="read")
        with self.assertRaises(AuthorizationError):
            ShiftService().before_read(ctx, {})
        with self.assertRaises(AuthorizationError):
            RegularizationService().before_read(ctx, {})

    def test_c3_holiday_leavetype_leavepolicy_services_registered(self):
        self.assertIsNotNone(ServiceRegistry.get("holiday"))
        self.assertIsNotNone(ServiceRegistry.get("leave_type"))
        self.assertIsNotNone(ServiceRegistry.get("leave_policy"))

    # 5. HIGH-1: Privilege Bugs (Impersonation & Self-Approval)
    def test_high1_employee_cannot_file_leave_for_another_employee(self):
        ctx = _FakeCtx(self.emp1, self.tenant_id, action="create")
        with self.assertRaises(AuthorizationError):
            LeaveService().before_create(
                ctx,
                {
                    "employeeId": self.emp2.id,
                    "startDate": "2026-12-21",
                    "endDate": "2026-12-21",
                },
            )

    def test_high1_employee_cannot_self_approve_or_make_illegal_transition(self):
        lt = LeaveType.objects.create(name=f"Casual_{uuid.uuid4().hex[:4]}")
        leave = Leave.objects.create(
            employeeId=self.emp1,
            leaveTypeId=lt,
            leaveName="Casual",
            startDate=datetime.date(2026, 12, 22),
            endDate=datetime.date(2026, 12, 22),
            totalDays=1.0,
            status="Pending",
        )
        ctx = _FakeCtx(self.emp1, self.tenant_id, action="update")
        with self.assertRaises(AuthorizationError):
            LeaveService().before_update(ctx, leave, {"status": "Approved"})

        att = Attendance.objects.create(employee=self.emp1, date=datetime.date(2026, 12, 20), status="Absent")
        reg = Regularization.objects.create(
            employeeId=self.emp1,
            attendanceId=att,
            requestDate=datetime.date(2026, 12, 20),
            requestedCheckIn=datetime.time(9, 0),
            requestedCheckOut=datetime.time(18, 0),
            reason="Forgot punch",
            status="Pending",
        )
        # Upgrade tenant to pro for regularization test
        pro_ent = build_default_module_entitlements(["attendance"], "professional")
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Professional", seat_limit=25,
            enabled_modules=["attendance"], module_entitlements=pro_ent, actor="Test"
        )
        with self.assertRaises(AuthorizationError):
            RegularizationService().before_update(ctx, reg, {"status": "Approved"})

    # 6. HIGH-2: AI fail-closed, SuperAdmin nav leak, CRM/Billing gates
    def test_high2_ai_parser_fails_closed_when_tenant_is_none(self):
        with self.assertRaises(AuthorizationError):
            WorkStatusAIParser.parse_raw_text("Built API module", tenant=None)

    def test_high2_superadmin_navigation_does_not_expose_unsubscribed_modules(self):
        nodes = get_user_navigation(self.emp1, enabled_modules=["attendance"], is_superadmin=True)
        routes = [str(n.get("mainRoute") or "").lower() for n in nodes]
        self.assertFalse(any("/crm" in r for r in routes))
        self.assertFalse(any("/payroll" in r for r in routes))

    def test_high2_crm_and_billing_enforce_module_entitlement(self):
        ctx = _FakeCtx(self.emp1, self.tenant_id, action="read")
        with self.assertRaises(AuthorizationError):
            ContactService().before_read(ctx, {})
        with self.assertRaises(AuthorizationError):
            QuotationService().before_read(ctx, {})
