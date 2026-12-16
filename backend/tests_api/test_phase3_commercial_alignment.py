import datetime
import io
import uuid

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from control_plane.licensing import LicenseEnforcement
from control_plane.models import Tenant
from control_plane.registry import COMMERCIAL_SKU_EXPANSIONS
from control_plane.tier_catalog import MODULE_TIER_CATALOG, calculate_module_quote


class Phase3CommercialAlignmentTests(TestCase):
    def test_blueprint_v3_prices_for_six_reconciled_modules(self):
        self.assertEqual(MODULE_TIER_CATALOG["tasks"]["standard"]["monthly_inr"], 3999)
        self.assertEqual(MODULE_TIER_CATALOG["tasks"]["standard"]["extra_seat_inr"], 110)
        self.assertEqual(MODULE_TIER_CATALOG["tasks"]["growth"]["yearly_inr"], 86399)

        self.assertEqual(MODULE_TIER_CATALOG["crm_billing"]["standard"]["monthly_inr"], 6999)
        self.assertEqual(MODULE_TIER_CATALOG["crm_billing"]["standard"]["extra_seat_inr"], 200)
        self.assertEqual(MODULE_TIER_CATALOG["crm_billing"]["growth"]["monthly_inr"], 15999)

        self.assertEqual(MODULE_TIER_CATALOG["feed"]["standard"]["monthly_inr"], 2299)
        self.assertEqual(MODULE_TIER_CATALOG["feed"]["professional"]["monthly_inr"], 3199)
        self.assertEqual(MODULE_TIER_CATALOG["feed"]["professional"]["storage_limit_gb"], 25)

        self.assertEqual(MODULE_TIER_CATALOG["contributions"]["standard"]["monthly_inr"], 3499)
        self.assertEqual(MODULE_TIER_CATALOG["contributions"]["growth"]["monthly_inr"], 7999)

        self.assertEqual(MODULE_TIER_CATALOG["payroll"]["professional"]["monthly_inr"], 4899)
        self.assertEqual(MODULE_TIER_CATALOG["payroll"]["professional"]["extra_seat_inr"], 105)
        self.assertEqual(MODULE_TIER_CATALOG["payroll"]["scale"]["monthly_inr"], 6299)

        self.assertEqual(MODULE_TIER_CATALOG["assets"]["standard"]["monthly_inr"], 2699)
        self.assertEqual(MODULE_TIER_CATALOG["assets"]["scale"]["monthly_inr"], 4899)

    def test_tickets_split_into_internal_external_combined(self):
        for sku in ("tickets_internal", "tickets_external", "tickets_combined"):
            self.assertIn(sku, MODULE_TIER_CATALOG)
            self.assertIn(sku, COMMERCIAL_SKU_EXPANSIONS)
        self.assertEqual(MODULE_TIER_CATALOG["tickets_internal"]["standard"]["monthly_inr"], 2999)
        self.assertEqual(MODULE_TIER_CATALOG["tickets_external"]["standard"]["monthly_inr"], 4499)
        self.assertEqual(MODULE_TIER_CATALOG["tickets_combined"]["standard"]["monthly_inr"], 6399)

    def test_control_plane_subscription_models_and_bundle_quote(self):
        from control_plane.models import BillingCycle, BundleRule, ModuleTier, TenantModuleSubscription
        from control_plane.tier_catalog import calculate_bundle_quote

        self.assertTrue(hasattr(TenantModuleSubscription, "expires_at"))
        self.assertTrue(hasattr(ModuleTier, "monthly_inr"))
        self.assertTrue(hasattr(BillingCycle, "days"))
        self.assertTrue(hasattr(BundleRule, "discount_percent"))

        quote = calculate_bundle_quote(
            modules=[("hr_recruitment", "standard"), ("attendance", "standard")],
            seats=25,
            billing_cycle_days=30,
        )
        self.assertEqual(quote["discount_percent"], 12)
        self.assertLess(quote["discounted_base_inr"], quote["raw_base_inr"])

    def test_backfill_command_dry_run_execute_and_rollback(self):
        from control_plane.models import TenantModuleSubscription

        tenant = Tenant.objects.using("default").create(
            tenant_id=f"t_bf_{uuid.uuid4().hex[:6]}",
            name="Backfill Org",
            subdomain=f"bf-{uuid.uuid4().hex[:6]}",
            database_name="default",
            status="Active",
            enabled_modules=["attendance", "tasks"],
        )
        lic = LicenseEnforcement.issue_license(
            tenant=tenant,
            plan="Standard",
            seat_limit=30,
            enabled_modules=["attendance", "tasks"],
            valid_days=90,
            actor="Test",
        )

        out_dry = io.StringIO()
        call_command("backfill_commercial_subscriptions", "--dry-run", stdout=out_dry)
        self.assertIn("DRY-RUN", out_dry.getvalue())
        self.assertEqual(TenantModuleSubscription.objects.filter(tenant=tenant).count(), 0)

        out_live = io.StringIO()
        call_command("backfill_commercial_subscriptions", stdout=out_live)
        subs = TenantModuleSubscription.objects.filter(tenant=tenant)
        self.assertEqual(subs.count(), 2)
        for sub in subs:
            self.assertEqual(sub.seat_limit, 30)
            self.assertLessEqual(abs((sub.expires_at - lic.expires_at).total_seconds()), 5)

        out_rb = io.StringIO()
        call_command("backfill_commercial_subscriptions", "--rollback", stdout=out_rb)
        self.assertEqual(TenantModuleSubscription.objects.filter(tenant=tenant).count(), 0)
