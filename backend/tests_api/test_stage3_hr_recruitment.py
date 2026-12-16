from decimal import Decimal
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import TestCase
from populate_core.response.exceptions import AuthorizationError

from control_plane.licensing import LicenseEnforcement, require_feature
from control_plane.models import ExternalIntegration, Tenant
from control_plane.registry import is_model_entitled
from control_plane.tier_catalog import build_default_module_entitlements, calculate_module_quote
from hr.models import HRPolicy
from hr.services import (
    EmployeeDocumentService,
    EmployeeLifecycleHistoryService,
    HRPolicyService,
    UserOverrideService,
)
from recruitment.models import Candidate, JobOpening
from recruitment.services import CandidateService, JobOpeningService, OnboardingService
from users.models import Role


class Stage3HRRecruitmentTests(TestCase):
    """Stage 3: `hr_recruitment` SKU expansion, public career-board guard, tier matrix, and ABAC."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="hr-co",
            name="HR Co",
            subdomain="hrco",
            database_name="default",
            plan="Standard",
            status="Active",
            enabled_modules=[],
        )
        LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Standard",
            seat_limit=25,
            enabled_modules=[],
        )
        role = Role.objects.create(name="Employee", is_superadmin=False)
        User = get_user_model()
        self.emp = User.objects.create_user(username="hr_emp", email="hremp@example.com", password="p", role=role)
        self.emp.tenant_id = self.tenant.tenant_id
        self.ctx = SimpleNamespace(
            user=self.emp,
            tenant_id=self.tenant.tenant_id,
            is_superadmin=False,
            metadata={},
        )

    def _set_tier(self, tier: str | None):
        if tier is None:
            LicenseEnforcement.upgrade_license(tenant=self.tenant, plan="Standard", enabled_modules=[], module_entitlements={})
            return
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant,
            plan=tier.title(),
            enabled_modules=["hr_recruitment"],
            module_entitlements=build_default_module_entitlements(["hr_recruitment"], tier),
        )

    def test_commercial_sku_expands_to_hr_and_recruitment_models(self):
        self.assertFalse(is_model_entitled("candidate", []))
        self.assertTrue(is_model_entitled("candidate", ["hr_recruitment"]))
        self.assertTrue(is_model_entitled("employee_document", ["hr_recruitment"]))
        self.assertTrue(is_model_entitled("onboarding", ["hr_recruitment"]))

    def test_public_career_board_blocked_when_unsubscribed(self):
        integration = ExternalIntegration.objects.create(
            tenant=self.tenant,
            website_name="Careers Site",
            website_base_url="https://careers.example.com",
            api_key="ext_test_hr_key_123",
            careers_enabled=True,
        )
        anon_ctx = SimpleNamespace(
            user=None,
            is_superadmin=False,
            tenant_id=self.tenant.tenant_id,
            action="create",
            request=SimpleNamespace(external_integration=integration, headers={}, META={}),
        )
        anon_read_ctx = SimpleNamespace(
            user=None,
            is_superadmin=False,
            tenant_id=self.tenant.tenant_id,
            action="read",
            request=SimpleNamespace(external_integration=integration, headers={}, META={}),
        )

        # Unsubscribed -> public create/read returns False
        self.assertFalse(CandidateService().check_permission(anon_ctx))
        self.assertFalse(JobOpeningService().check_permission(anon_read_ctx))

        # Subscribed -> public create/read allowed
        self._set_tier("standard")
        self.assertTrue(CandidateService().check_permission(anon_ctx))
        self.assertTrue(JobOpeningService().check_permission(anon_read_ctx))

    def test_hr_recruitment_tier_matrix_and_abac(self):
        with self.assertRaises(AuthorizationError) as ctx_off:
            require_feature(self.ctx, "hr_recruitment", "job_openings")
        self.assertEqual(ctx_off.exception.code, "MODULE_NOT_SUBSCRIBED")

        # Standard -> job_openings ok, document_vault / onboarding / policy_acknowledgments blocked
        self._set_tier("standard")
        require_feature(self.ctx, "hr_recruitment", "job_openings")
        with self.assertRaises(AuthorizationError) as ctx_doc:
            EmployeeDocumentService().before_create(self.ctx, {"document_type": "PAN", "file_url": "/x"})
        self.assertEqual(ctx_doc.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx_onb:
            OnboardingService().before_create(self.ctx, {"employee": self.emp.id, "joining_date": "2026-12-20"})
        self.assertEqual(ctx_onb.exception.code, "FEATURE_NOT_ENTITLED")

        # Professional -> document_vault ok, lifecycle_history & onboarding blocked
        self._set_tier("professional")
        doc_data = EmployeeDocumentService().before_create(self.ctx, {"document_type": "PAN", "file_url": "/x"})
        self.assertEqual(doc_data["status"], "Pending")
        with self.assertRaises(AuthorizationError) as ctx_lc:
            EmployeeLifecycleHistoryService().before_create(self.ctx, {"employee": self.emp.id})
        self.assertEqual(ctx_lc.exception.code, "FEATURE_NOT_ENTITLED")

        # Scale -> lifecycle_history & hr_policies ok, user_override & policy_acknowledgments blocked
        self._set_tier("scale")
        lc_data = EmployeeLifecycleHistoryService().before_create(self.ctx, {"employee": self.emp.id})
        self.assertEqual(lc_data["employee_id"], self.emp.id)
        with self.assertRaises(AuthorizationError) as ctx_uo:
            UserOverrideService().before_create(self.ctx, {"user": self.emp.id})
        self.assertEqual(ctx_uo.exception.code, "FEATURE_NOT_ENTITLED")

        # Growth -> user_override & policy_acknowledgments ok (and Draft policy ack blocked!)
        self._set_tier("growth")
        UserOverrideService().before_create(self.ctx, {"user": self.emp.id})
        draft_policy = HRPolicy.objects.create(title="Draft", content="Text", status="Draft", is_public=False, created_by=self.emp)
        with self.assertRaises(AuthorizationError) as ctx_draft:
            HRPolicyService().before_update(self.ctx, draft_policy, {"new_acknowledgment": True})
        self.assertEqual(ctx_draft.exception.status_code, 403)

        # Candidate ABAC: non-HR employee sees 0 candidates
        job = JobOpening.objects.create(title="Dev", created_by=self.emp)
        Candidate.objects.create(first_name="Jane", email="jane@example.com", job_opening=job)
        self.assertEqual(Candidate.objects.filter(CandidateService().get_policy_scope(self.ctx)).count(), 0)

    def test_hr_recruitment_golden_pricing(self):
        q = calculate_module_quote("hr_recruitment", "standard", seats=25, billing_cycle_days=30, include_setup_fee=True)
        self.assertEqual(q["subtotal_inr"], Decimal("7998.00"))
        self.assertEqual(q["gst_inr"], Decimal("1439.64"))
        self.assertEqual(q["total_inr"], Decimal("9437.64"))
