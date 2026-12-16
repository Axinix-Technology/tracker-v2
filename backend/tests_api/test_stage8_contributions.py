from decimal import Decimal
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import TestCase
from populate_core.response.exceptions import AuthorizationError

from contributions.services import ContributionFactorService, WorkContributionService
from control_plane.licensing import LicenseEnforcement, require_ai_access, require_feature
from control_plane.models import Tenant
from control_plane.tier_catalog import build_default_module_entitlements, calculate_module_quote
from users.models import Role


class Stage8ContributionsTests(TestCase):
    """Stage 8: `contributions` tier matrix, 6-factor weighting, S0-09 AI isolation & golden pricing."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="contrib-co",
            name="Contrib Co",
            subdomain="contribco",
            database_name="default",
            plan="Standard",
            status="Active",
            enabled_modules=[],
            settings={},
        )
        LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Standard",
            seat_limit=25,
            enabled_modules=[],
        )
        role = Role.objects.create(name="Member", is_superadmin=False)
        User = get_user_model()
        self.user = User.objects.create_user(username="c_user", email="cuser@example.com", password="p", role=role)
        self.user.tenant_id = self.tenant.tenant_id
        self.ctx = SimpleNamespace(
            user=self.user,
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
            enabled_modules=["contributions"],
            module_entitlements=build_default_module_entitlements(["contributions"], tier),
        )

    def test_contributions_tier_matrix_and_six_factor_calc(self):
        with self.assertRaises(AuthorizationError) as ctx_off:
            require_feature(self.ctx, "contributions", "daily_work_log")
        self.assertEqual(ctx_off.exception.code, "MODULE_NOT_SUBSCRIBED")

        # Standard -> manual_contributions ok; six_factor_weighting & AI blocked
        self._set_tier("standard")
        manual = WorkContributionService().before_create(self.ctx, {"activity": "Shipped module"})
        self.assertEqual(manual["approval_status"], "submitted")

        with self.assertRaises(AuthorizationError) as ctx_fac:
            ContributionFactorService().before_create(self.ctx, {"name": "Impact"})
        self.assertEqual(ctx_fac.exception.code, "FEATURE_NOT_ENTITLED")

        with self.assertRaises(AuthorizationError) as ctx_override:
            WorkContributionService().before_create(self.ctx, {"activity": "Weighted", "factor_effort": True})
        self.assertEqual(ctx_override.exception.code, "FEATURE_NOT_ENTITLED")

        with self.assertRaises(AuthorizationError) as ctx_ai:
            require_ai_access(self.tenant)
        self.assertEqual(ctx_ai.exception.code, "FEATURE_NOT_ENTITLED")

        # Professional -> six_factor_weighting ok, deterministic points calculation
        self._set_tier("professional")
        weighted = WorkContributionService().before_create(
            self.ctx,
            {
                "activity": "Core architecture",
                "worked_days": 2.0,
                "base_points": 10.0,
                "factor_effort": True,
                "factor_complexity": True,
                "factor_deliverable": False,
                "factor_quality": True,
                "factor_evidence": False,
                "factor_outcome": False,
            },
        )
        # 20 + 15 + 20 = 55% -> (2 * 10) * 0.55 = 11.0
        self.assertEqual(weighted["factor_percentage"], 55.0)
        self.assertEqual(weighted["final_points"], 11.0)
        self.assertEqual(weighted["delivery_status"], "in_progress")

    def test_contributions_golden_pricing(self):
        q = calculate_module_quote("contributions", "standard", seats=25, billing_cycle_days=30, include_setup_fee=True)
        self.assertEqual(q["subtotal_inr"], Decimal("8498.00"))
        self.assertEqual(q["gst_inr"], Decimal("1529.64"))
        self.assertEqual(q["total_inr"], Decimal("10027.64"))
