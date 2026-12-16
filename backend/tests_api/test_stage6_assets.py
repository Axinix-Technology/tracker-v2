import datetime
from decimal import Decimal
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import TestCase
from populate_core.response.exceptions import AuthorizationError, ValidationError

from assets.models import (
    Asset,
    AssetAllocation,
    AssetCategory,
    AssetIncident,
    AssetInvoice,
    AssetPayment,
    AssetPurchase,
    AssetVendor,
)
from assets.services import (
    AssetAllocationService,
    AssetIncidentService,
    AssetInvoiceService,
    AssetPaymentService,
    AssetPurchaseService,
    AssetRepairService,
    AssetVendorService,
)
from control_plane.licensing import LicenseEnforcement, require_feature
from control_plane.models import Tenant
from control_plane.tier_catalog import build_default_module_entitlements, calculate_module_quote
from users.models import Role


class Stage6AssetsTests(TestCase):
    """Stage 6: `assets` tier matrix, invoice/payment immutability, and ABAC row scoping."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="assets-co",
            name="Assets Co",
            subdomain="assetsco",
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
        role = Role.objects.create(name="Staff", is_superadmin=False)
        User = get_user_model()
        self.alice = User.objects.create_user(username="ast_alice", email="ast_alice@example.com", password="p", role=role)
        self.bob = User.objects.create_user(username="ast_bob", email="ast_bob@example.com", password="p", role=role)
        self.alice.tenant_id = self.tenant.tenant_id
        self.bob.tenant_id = self.tenant.tenant_id
        self.ctx = SimpleNamespace(
            user=self.alice,
            tenant_id=self.tenant.tenant_id,
            is_superadmin=False,
            metadata={},
        )
        self.cat = AssetCategory.objects.create(name="Laptops")
        self.asset = Asset.objects.create(asset_id="AST-001", name="MacBook Pro", category=self.cat)

    def _set_tier(self, tier: str | None):
        if tier is None:
            LicenseEnforcement.upgrade_license(tenant=self.tenant, plan="Standard", enabled_modules=[], module_entitlements={})
            return
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant,
            plan=tier.title(),
            enabled_modules=["assets"],
            module_entitlements=build_default_module_entitlements(["assets"], tier),
        )

    def test_assets_tier_matrix_and_immutability(self):
        with self.assertRaises(AuthorizationError) as ctx_off:
            require_feature(self.ctx, "assets", "asset_registry")
        self.assertEqual(ctx_off.exception.code, "MODULE_NOT_SUBSCRIBED")

        # Standard -> asset_registry ok; vendors/repairs/incidents/purchases/invoices/payments blocked
        self._set_tier("standard")
        require_feature(self.ctx, "assets", "asset_registry")
        with self.assertRaises(AuthorizationError) as ctx_v:
            AssetVendorService().before_create(self.ctx, {"name": "Dell India"})
        self.assertEqual(ctx_v.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx_r:
            AssetRepairService().before_create(self.ctx, {"asset": self.asset.id})
        self.assertEqual(ctx_r.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx_i:
            AssetIncidentService().before_create(self.ctx, {"asset": self.asset.id})
        self.assertEqual(ctx_i.exception.code, "FEATURE_NOT_ENTITLED")

        # Professional -> vendors/repairs/incidents ok; purchases/invoices/payments blocked
        self._set_tier("professional")
        v_data = AssetVendorService().before_create(self.ctx, {"name": "Dell India"})
        self.assertEqual(v_data["name"], "Dell India")
        with self.assertRaises(AuthorizationError) as ctx_po:
            AssetPurchaseService().before_create(self.ctx, {})
        self.assertEqual(ctx_po.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx_inv:
            AssetInvoiceService().before_create(self.ctx, {"purchase": 1})
        self.assertEqual(ctx_inv.exception.code, "FEATURE_NOT_ENTITLED")

        # Scale -> invoices & payments ok, and Paid/Success records are immutable
        self._set_tier("scale")
        vendor = AssetVendor.objects.create(name="Dell India")
        po = AssetPurchase.objects.create(po_number="PO-9001", vendor=vendor, total_amount=Decimal("50000.00"))
        inv = AssetInvoice.objects.create(
            purchase=po,
            invoice_number="AINV-1",
            invoice_date=datetime.date(2026, 12, 1),
            due_date=datetime.date(2026, 12, 31),
            sub_total=Decimal("50000.00"),
            tax_amount=Decimal("0.00"),
            total_amount=Decimal("50000.00"),
            status="Paid",
        )
        with self.assertRaises(ValidationError):
            AssetInvoiceService().before_update(self.ctx, inv, {"total_amount": "1.00"})

        pay = AssetPayment.objects.create(
            invoice=inv,
            amount_paid=Decimal("50000.00"),
            payment_date=datetime.date(2026, 12, 2),
            status="Success",
        )
        with self.assertRaises(ValidationError):
            AssetPaymentService().before_update(self.ctx, pay, {"amount_paid": "1.00"})

    def test_asset_allocation_and_incident_abac_scoping(self):
        alloc_a = AssetAllocation.objects.create(asset=self.asset, employee=self.alice, allocation_type="Allocation")
        alloc_b = AssetAllocation.objects.create(asset=self.asset, employee=self.bob, allocation_type="Allocation")
        alloc_ids = list(AssetAllocation.objects.filter(AssetAllocationService().get_policy_scope(self.ctx)).values_list("id", flat=True))
        self.assertIn(alloc_a.id, alloc_ids)
        self.assertNotIn(alloc_b.id, alloc_ids)

        inc_a = AssetIncident.objects.create(asset=self.asset, employee=self.alice, incident_type="Damage", description="Screen crack")
        inc_b = AssetIncident.objects.create(asset=self.asset, employee=self.bob, incident_type="Loss", description="Lost charger")
        inc_ids = list(AssetIncident.objects.filter(AssetIncidentService().get_policy_scope(self.ctx)).values_list("id", flat=True))
        self.assertIn(inc_a.id, inc_ids)
        self.assertNotIn(inc_b.id, inc_ids)

    def test_assets_golden_pricing(self):
        q = calculate_module_quote("assets", "standard", seats=25, billing_cycle_days=30, include_setup_fee=True)
        self.assertEqual(q["subtotal_inr"], Decimal("7498.00"))
        self.assertEqual(q["gst_inr"], Decimal("1349.64"))
        self.assertEqual(q["total_inr"], Decimal("8847.64"))
