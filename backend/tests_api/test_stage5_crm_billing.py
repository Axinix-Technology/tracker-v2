from decimal import Decimal
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import TestCase
from populate_core.response.exceptions import AuthorizationError, ValidationError

from billing.models import ClientLedger, Invoice, PeriodClosure, Quotation
from billing.services import (
    ClientLedgerService,
    InvoiceService,
    OrderAcknowledgementService,
    PaymentJournalService,
    PeriodClosureService,
    QuotationRevisionService,
    QuotationService,
)
from control_plane.licensing import LicenseEnforcement, require_feature
from control_plane.models import ExternalIntegration, Tenant
from control_plane.registry import is_model_entitled
from control_plane.tier_catalog import build_default_module_entitlements, calculate_module_quote
from crm.models import Contact
from crm.services import CRMMeetingService, OpportunityService
from system.models import WebsiteInquiry
from system.services import WebsiteInquiryService
from users.models import Client, Role


class Stage5CRMBillingTests(TestCase):
    """Stage 5: `crm_billing` SKU expansion, inquiry ingestion guard, tier matrix & ABAC."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="crm-co",
            name="CRM Co",
            subdomain="crmco",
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
        role = Role.objects.create(name="SalesRep", is_superadmin=False)
        User = get_user_model()
        self.alice = User.objects.create_user(username="crm_alice", email="crmalice@example.com", password="p", role=role)
        self.bob = User.objects.create_user(username="crm_bob", email="crmbob@example.com", password="p", role=role)
        self.alice.tenant_id = self.tenant.tenant_id
        self.bob.tenant_id = self.tenant.tenant_id
        self.ctx = SimpleNamespace(
            user=self.alice,
            tenant_id=self.tenant.tenant_id,
            is_superadmin=False,
            metadata={},
        )
        self.client_obj = Client.objects.create(name="Acme Buyer", email="buyer@acme.test", status=1)

    def _set_tier(self, tier: str | None):
        if tier is None:
            LicenseEnforcement.upgrade_license(tenant=self.tenant, plan="Standard", enabled_modules=[], module_entitlements={})
            return
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant,
            plan=tier.title(),
            enabled_modules=["crm_billing"],
            module_entitlements=build_default_module_entitlements(["crm_billing"], tier),
        )

    def test_commercial_sku_expands_to_crm_and_billing_models(self):
        self.assertFalse(is_model_entitled("contact", []))
        self.assertFalse(is_model_entitled("invoice", []))
        self.assertTrue(is_model_entitled("contact", ["crm_billing"]))
        self.assertTrue(is_model_entitled("opportunity", ["crm_billing"]))
        self.assertTrue(is_model_entitled("invoice", ["crm_billing"]))
        self.assertTrue(is_model_entitled("client_ledger", ["crm_billing"]))

    def test_external_inquiry_ingests_contact_only_when_crm_entitled(self):
        integration = ExternalIntegration.objects.create(
            tenant=self.tenant,
            website_name="Corp Site",
            website_base_url="https://corp.example.com",
            api_key="ext_crm_key_123",
            crm_inquiries_enabled=True,
        )
        anon_ctx = SimpleNamespace(
            user=None,
            tenant_id=self.tenant.tenant_id,
            is_superadmin=False,
            action="create",
            request=SimpleNamespace(external_integration=integration),
        )
        inq1 = WebsiteInquiry.objects.create(full_name="Lead One", email="lead1@example.com", message="Hi")
        WebsiteInquiryService().after_create(anon_ctx, inq1)
        self.assertEqual(Contact.objects.filter(email="lead1@example.com").count(), 0)

        # Subscribe to crm_billing -> inquiry now creates Contact
        self._set_tier("standard")
        inq2 = WebsiteInquiry.objects.create(full_name="Lead Two", email="lead2@example.com", message="Quote please")
        WebsiteInquiryService().after_create(anon_ctx, inq2)
        self.assertEqual(Contact.objects.filter(email="lead2@example.com").count(), 1)

    def test_crm_billing_tier_matrix_and_abac_scoping(self):
        with self.assertRaises(AuthorizationError) as ctx_off:
            require_feature(self.ctx, "crm_billing", "contacts")
        self.assertEqual(ctx_off.exception.code, "MODULE_NOT_SUBSCRIBED")

        # Standard -> contacts/invoices ok; crm_deals, crm_meetings, quote_revisions, period_closure blocked
        self._set_tier("standard")
        require_feature(self.ctx, "crm_billing", "contacts")
        with self.assertRaises(AuthorizationError) as ctx_deal:
            OpportunityService().before_create(self.ctx, {"name": "Big Deal", "account": self.client_obj.id})
        self.assertEqual(ctx_deal.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx_meet:
            CRMMeetingService().before_create(self.ctx, {"client": self.client_obj.id, "title": "Intro", "scheduled_time": "2026-12-20T10:00:00Z", "end_time": "2026-12-20T11:00:00Z"})
        self.assertEqual(ctx_meet.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx_rev:
            QuotationRevisionService().before_create(self.ctx, {})
        self.assertEqual(ctx_rev.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx_oa:
            OrderAcknowledgementService().before_create(self.ctx, {"client": self.client_obj.id})
        self.assertEqual(ctx_oa.exception.code, "FEATURE_NOT_ENTITLED")

        # Professional -> crm_deals & crm_meetings ok; payment_journals & period_closure blocked
        self._set_tier("professional")
        opp = OpportunityService().before_create(self.ctx, {"name": "Pro Deal", "account": self.client_obj.id})
        self.assertEqual(opp["owner_id"], self.alice.id)
        with self.assertRaises(AuthorizationError) as ctx_pj:
            PaymentJournalService().before_create(self.ctx, {"client": self.client_obj.id, "amount": "100"})
        self.assertEqual(ctx_pj.exception.code, "FEATURE_NOT_ENTITLED")

        # Scale -> payment_journals ok; period_closure still blocked
        self._set_tier("scale")
        pj = PaymentJournalService().before_create(self.ctx, {"client": self.client_obj.id, "amount": "100"})
        self.assertTrue(pj["receipt_number"].startswith("RCT-"))
        with self.assertRaises(AuthorizationError) as ctx_pc:
            PeriodClosureService().before_create(self.ctx, {"start_date": "2026-11-01", "end_date": "2026-11-30"})
        self.assertEqual(ctx_pc.exception.code, "FEATURE_NOT_ENTITLED")

        # Growth -> period_closure ok
        self._set_tier("growth")
        pc = PeriodClosureService().before_create(self.ctx, {"start_date": "2026-11-01", "end_date": "2026-11-30"})
        self.assertEqual(pc["status"], "Open")

        # ABAC scoping: alice cannot see bob's Quotation or Invoice, and sees 0 ClientLedger without capability
        q_alice = Quotation.objects.create(quotation_number="QT-2026-0001", client=self.client_obj, prepared_by=self.alice)
        q_bob = Quotation.objects.create(quotation_number="QT-2026-0002", client=self.client_obj, prepared_by=self.bob)
        q_ids = list(Quotation.objects.filter(QuotationService().get_policy_scope(self.ctx)).values_list("id", flat=True))
        self.assertIn(q_alice.id, q_ids)
        self.assertNotIn(q_bob.id, q_ids)

        inv_bob = Invoice.objects.create(invoice_number="INV-2026-0001", client=self.client_obj, due_date="2026-12-31", created_by=self.bob)
        self.assertNotIn(inv_bob.id, Invoice.objects.filter(InvoiceService().get_policy_scope(self.ctx)).values_list("id", flat=True))

        ClientLedger.objects.create(client=self.client_obj, type="Debit", amount=Decimal("100.00"), running_balance=Decimal("100.00"), reference_model="invoices", reference_id=inv_bob.id)
        self.assertEqual(ClientLedger.objects.filter(ClientLedgerService().get_policy_scope(self.ctx)).count(), 0)

        # Closed PeriodClosure blocks Invoice and PaymentJournal inside closed date range
        PeriodClosure.objects.create(start_date="2026-10-01", end_date="2026-10-31", status="Closed", created_by=self.alice)
        with self.assertRaises(ValidationError) as ctx_closed_inv:
            InvoiceService().before_create(self.ctx, {"client": self.client_obj.id, "due_date": "2026-10-20", "invoice_date": "2026-10-15"})
        self.assertEqual(ctx_closed_inv.exception.code, "PERIOD_CLOSED")
        with self.assertRaises(ValidationError) as ctx_closed_pj:
            PaymentJournalService().before_create(self.ctx, {"client": self.client_obj.id, "amount": "50", "payment_date": "2026-10-15"})
        self.assertEqual(ctx_closed_pj.exception.code, "PERIOD_CLOSED")

    def test_crm_billing_golden_pricing(self):
        q = calculate_module_quote("crm_billing", "standard", seats=25, billing_cycle_days=30, include_setup_fee=True)
        self.assertEqual(q["subtotal_inr"], Decimal("11998.00"))
        self.assertEqual(q["gst_inr"], Decimal("2159.64"))
        self.assertEqual(q["total_inr"], Decimal("14157.64"))
