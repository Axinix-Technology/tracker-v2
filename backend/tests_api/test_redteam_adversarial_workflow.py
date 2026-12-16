import datetime
import uuid
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.http import JsonResponse
from django.test import RequestFactory, TestCase
from django.utils import timezone
from populate_core.response.exceptions import AuthorizationError, ValidationError
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.test import APIClient

from attendance.models import PermissionBalance, PermissionTransaction
from attendance.services import CompOffService, PermissionTransactionService, WFHService
from billing.models import OrderAcknowledgement, PaymentJournal
from billing.services import OrderAcknowledgementService, PaymentJournalService
from control_plane.hardening import ApiHardeningMiddleware
from control_plane.licensing import LicenseEnforcement, require_feature
from control_plane.models import License, PlatformRole, PlatformUser, Tenant
from control_plane.tier_catalog import build_default_module_entitlements, resolve_module_entitlement
from contributions.models import WorkContribution
from contributions.services import WorkContributionService
from feed.models import FeedPost
from feed.services import FeedPostService
from users.authentication import _bind_tenant_context
from users.models import Client

User = get_user_model()


class _Ctx:
    def __init__(self, user, tenant_id, action="create", is_superadmin=False):
        self.user = user
        self.tenant_id = tenant_id
        self.action = action
        self.is_superadmin = is_superadmin
        self.tenant_context = {"tenant_id": tenant_id}
        self.request_id = str(uuid.uuid4())
        self.filters = {}
        self.metadata = {}


class RedTeamAdversarialWorkflowTests(TestCase):
    def setUp(self):
        self.tenant_id = f"t_rt_{uuid.uuid4().hex[:6]}"
        self.tenant = Tenant.objects.using("default").create(
            tenant_id=self.tenant_id,
            name="RedTeam Org",
            subdomain=f"rt-{uuid.uuid4().hex[:6]}",
            database_name="default",
            status="Active",
            enabled_modules=["tickets_internal"],
        )
        self.lic = LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Standard",
            seat_limit=25,
            enabled_modules=["tickets_internal"],
            module_entitlements=build_default_module_entitlements(["tickets_internal"], "standard"),
            valid_days=90,
            actor="Setup",
        )
        self.u1 = User.objects.create_user(username=f"rt1_{uuid.uuid4().hex[:5]}", email=f"rt1_{uuid.uuid4().hex[:5]}@test.com", password="Password@123")
        self.u2 = User.objects.create_user(username=f"rt2_{uuid.uuid4().hex[:5]}", email=f"rt2_{uuid.uuid4().hex[:5]}@test.com", password="Password@123")

    def test_01_tickets_sku_resolution(self):
        ctx = _Ctx(self.u1, self.tenant_id)
        ent = resolve_module_entitlement(self.lic, "tickets")
        self.assertEqual(ent["tier"], "standard")
        require_feature(ctx, "tickets", "internal_desk")

        # Upgrade to tickets_external Growth
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant,
            plan="Growth",
            seat_limit=25,
            enabled_modules=["tickets_external"],
            module_entitlements=build_default_module_entitlements(["tickets_external"], "growth"),
            actor="Setup",
        )
        require_feature(ctx, "tickets", "sla_analytics")

    def test_02_feed_core_with_empty_modules_and_mentions(self):
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant,
            plan="Standard",
            seat_limit=25,
            enabled_modules=[],
            module_entitlements={},
            actor="Setup",
        )
        ctx = _Ctx(self.u1, self.tenant_id)
        require_feature(ctx, "feed", "feed_posts")
        data = FeedPostService().before_create(ctx, {"content": "Core feed", "mentions": [self.u2.id]})
        post = FeedPost.objects.create(author_id=data["author_id"], content=data["content"])
        FeedPostService().after_create(ctx, post)
        self.assertIn(self.u2.id, list(post.mentions.values_list("id", flat=True)))

    def test_03_per_module_expires_at_and_malformed_date_fail_closed(self):
        past = (timezone.now() - datetime.timedelta(days=10)).isoformat()
        ents = build_default_module_entitlements(["tasks"], "standard")
        ents["tasks"]["expires_at"] = past
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant,
            plan="Standard",
            seat_limit=25,
            enabled_modules=["tasks"],
            module_entitlements=ents,
            actor="Setup",
        )
        ctx = _Ctx(self.u1, self.tenant_id)
        with self.assertRaises(AuthorizationError) as cm:
            require_feature(ctx, "tasks", "task_list")
        self.assertEqual(cm.exception.code, "MODULE_SUBSCRIPTION_EXPIRED")

        # Malformed date must also fail closed
        ents["tasks"]["expires_at"] = "not-a-date"
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Standard", seat_limit=25, enabled_modules=["tasks"], module_entitlements=ents, actor="Setup"
        )
        with self.assertRaises(AuthorizationError) as cm2:
            require_feature(ctx, "tasks", "task_list")
        self.assertEqual(cm2.exception.code, "MODULE_SUBSCRIPTION_EXPIRED")

    def test_04_permission_transaction_negative_zero_and_pending_quota(self):
        ents = build_default_module_entitlements(["attendance"], "scale")
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Scale", seat_limit=25, enabled_modules=["attendance"], module_entitlements=ents, actor="Setup"
        )
        today = datetime.date.today()
        PermissionBalance.objects.create(
            employee=self.u1, year=today.year, month=today.month, granted_hours=2.0, used_hours=0.0, remaining_hours=2.0, status=1
        )
        ctx = _Ctx(self.u1, self.tenant_id)
        with self.assertRaises(ValidationError):
            PermissionTransactionService().before_create(ctx, {"date": today, "duration_minutes": -600})
        with self.assertRaises(ValueError):
            PermissionTransactionService().before_create(ctx, {"date": today, "duration_minutes": 0})

        # Multi-Pending bypass guard: first 90m Pending succeeds, second 90m Pending exceeds 2.0h quota
        PermissionTransaction.objects.create(
            employee=self.u1, date=today, duration_minutes=90, status="Pending", lifecycle_status=1
        )
        with self.assertRaises(ValidationError):
            PermissionTransactionService().before_create(ctx, {"date": today, "duration_minutes": 90, "status": "Pending"})

    def test_05_license_upgrade_preserves_expires_at_and_ai_enabled(self):
        exp_iso = (timezone.now() + datetime.timedelta(days=120)).isoformat()
        ents = build_default_module_entitlements(["attendance"], "standard")
        ents["attendance"]["expires_at"] = exp_iso
        ents["attendance"]["ai_enabled"] = True
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Standard", seat_limit=25, enabled_modules=["attendance"], module_entitlements=ents, actor="Setup"
        )
        prole = PlatformRole.objects.create(name="Root", is_root_admin=True)
        puser = PlatformUser.objects.create(username="rt_root", email="rt_root@test.com", role=prole, is_active=True)
        puser.plane = "platform"
        puser.is_root_admin = True
        client = APIClient()
        client.force_authenticate(user=puser)
        res = client.post(
            "/api/platform/licenses/upgrade/",
            {"tenant_id": self.tenant_id, "plan": "Professional", "tier": "professional", "enabled_modules": ["attendance"]},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        lic = License.objects.get(tenant=self.tenant)
        self.assertEqual(lic.module_entitlements["attendance"]["expires_at"], exp_iso)
        self.assertTrue(lic.module_entitlements["attendance"]["ai_enabled"])

    def test_06_hardening_xss_extensions_and_no_ticket_attachment_double_count(self):
        mw = ApiHardeningMiddleware(lambda r: JsonResponse({"success": True}, status=200))
        rf = RequestFactory()
        for bad_name in ("xss.html", "xss.svg ", "xss.xhtml"):
            f = SimpleUploadedFile(bad_name, b"<svg/>", content_type="image/svg+xml")
            resp = mw(rf.post("/api/populate/create/ticket_attachment", {"file": f}))
            self.assertEqual(resp.status_code, 400)

        f_ok = SimpleUploadedFile("ok.txt", b"hello", content_type="text/plain")
        req_ok = rf.post("/api/populate/create/ticket_attachment", {"file": f_ok})
        req_ok.tenant = self.tenant
        with patch("control_plane.storage.record_storage_usage") as mock_rec:
            resp_ok = mw(req_ok)
            self.assertEqual(resp_ok.status_code, 200)
            mock_rec.assert_not_called()

    def test_07_billing_oa_and_payment_journal_update_on_pro_scale(self):
        cli = Client.objects.create(name="Billing Client", email="bc@test.com")
        ents = build_default_module_entitlements(["crm_billing"], "professional")
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Professional", seat_limit=25, enabled_modules=["crm_billing"], module_entitlements=ents, actor="Setup"
        )
        ctx = _Ctx(self.u1, self.tenant_id, action="update")
        oa = OrderAcknowledgement.objects.create(client=cli, order_number="OA-2026-0001", status="Pending Internal Approval")
        OrderAcknowledgementService().before_update(ctx, oa, {"status": "Completed"})

        scale_ents = build_default_module_entitlements(["crm_billing"], "scale")
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Scale", seat_limit=25, enabled_modules=["crm_billing"], module_entitlements=scale_ents, actor="Setup"
        )
        pj = PaymentJournal.objects.create(client=cli, receipt_number="RCT-2026-0001", amount=100, payment_date=datetime.date.today(), status="Draft")
        PaymentJournalService().before_update(ctx, pj, {"status": "Verified"})

    def test_08_work_contribution_update_enforces_six_factor_weighting(self):
        ents = build_default_module_entitlements(["contributions"], "standard")
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Standard", seat_limit=25, enabled_modules=["contributions"], module_entitlements=ents, actor="Setup"
        )
        wc = WorkContribution.objects.create(user=self.u1, activity="Bugfix", date=datetime.date.today())
        ctx = _Ctx(self.u1, self.tenant_id, action="update")
        with self.assertRaises(AuthorizationError):
            WorkContributionService().before_update(ctx, wc, {"factor_effort": True})

    def test_09_compoff_and_wfh_anti_impersonation(self):
        ents = build_default_module_entitlements(["attendance"], "professional")
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Professional", seat_limit=25, enabled_modules=["attendance"], module_entitlements=ents, actor="Setup"
        )
        ctx = _Ctx(self.u1, self.tenant_id, action="create")
        with self.assertRaises(AuthorizationError):
            CompOffService().before_create(ctx, {"employeeId": self.u2.id, "workedDate": datetime.date.today()})
        with self.assertRaises(AuthorizationError):
            WFHService().before_create(ctx, {"employeeId": self.u2.id, "startDate": datetime.date.today(), "endDate": datetime.date.today()})

        own_wfh = WFHService().before_create(ctx, {"employeeId": self.u1.id, "status": "Approved", "startDate": datetime.date.today(), "endDate": datetime.date.today()})
        self.assertEqual(own_wfh["status"], "Pending")

    def test_10_bind_tenant_context_rejects_suspended_tenant(self):
        self.tenant.status = "Suspended"
        self.tenant.save(update_fields=["status"])
        req = RequestFactory().get("/api/populate/read/attendance")
        with self.assertRaises(AuthenticationFailed):
            _bind_tenant_context(req, self.u1, claimed_tenant_id=self.tenant_id)
