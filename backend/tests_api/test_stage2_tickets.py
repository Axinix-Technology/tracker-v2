from decimal import Decimal
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import TestCase
from populate_core.response.exceptions import AuthorizationError

from control_plane.licensing import LicenseEnforcement, require_feature
from control_plane.models import Tenant
from control_plane.tier_catalog import build_default_module_entitlements, calculate_module_quote
from tickets.models import (
    Ticket,
    TicketActivityLog,
    TicketAttachment,
    TicketComment,
    TicketParticipant,
    TicketStatusHistory,
)
from tickets.services import (
    TicketActivityLogService,
    TicketAttachmentService,
    TicketCommentService,
    TicketParticipantService,
    TicketService,
    TicketStatusHistoryService,
    _is_tasks_entitled,
)
from users.models import Role


class Stage2TicketsTierAndDecouplingTests(TestCase):
    """Stage 2: `tickets` tier matrix, internal/external desk isolation, ABAC scoping & `tasks` decoupling."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="tickets-co",
            name="Tickets Co",
            subdomain="ticketsco",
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
        role = Role.objects.create(name="Agent", is_superadmin=False)
        User = get_user_model()
        self.alice = User.objects.create_user(username="t_alice", email="talice@example.com", password="p", role=role)
        self.bob = User.objects.create_user(username="t_bob", email="tbob@example.com", password="p", role=role)
        self.alice.tenant_id = self.tenant.tenant_id
        self.bob.tenant_id = self.tenant.tenant_id
        self.ctx = SimpleNamespace(
            user=self.alice,
            tenant_id=self.tenant.tenant_id,
            is_superadmin=False,
            metadata={},
        )

    def _set_tickets(self, tier: str | None, extra_modules: list[str] | None = None, custom_features: list[str] | None = None):
        if tier is None:
            LicenseEnforcement.upgrade_license(tenant=self.tenant, plan="Standard", enabled_modules=[], module_entitlements={})
            return
        mods = ["tickets", *(extra_modules or [])]
        ents = build_default_module_entitlements(mods, tier)
        if custom_features is not None:
            ents["tickets"]["features"] = custom_features
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant,
            plan=tier.title(),
            enabled_modules=mods,
            module_entitlements=ents,
        )

    def test_tickets_tier_matrix_and_desk_isolation(self):
        # Module off -> 403 MODULE_NOT_SUBSCRIBED
        with self.assertRaises(AuthorizationError) as ctx:
            require_feature(self.ctx, "tickets", "ticket_queue")
        self.assertEqual(ctx.exception.code, "MODULE_NOT_SUBSCRIBED")

        # Standard -> internal/external ok, sla_timers/csat/ticket_to_task blocked
        self._set_tickets("standard")
        payload = TicketService().before_create(self.ctx, {"title": "Help", "desk_type": "internal"})
        self.assertEqual(payload["ticket_status"], "Open")

        with self.assertRaises(AuthorizationError) as ctx_sla:
            TicketService().before_create(self.ctx, {"title": "Help", "sla_due_at": "2026-12-31T00:00:00Z"})
        self.assertEqual(ctx_sla.exception.code, "FEATURE_NOT_ENTITLED")

        with self.assertRaises(AuthorizationError) as ctx_csat:
            TicketService().before_update(self.ctx, SimpleNamespace(ticket_status="Open", linked_task_id=None), {"csat_rating": 5})
        self.assertEqual(ctx_csat.exception.code, "FEATURE_NOT_ENTITLED")

        # Internal-only SKU blocks external_desk
        self._set_tickets("standard", custom_features=["ticket_queue", "internal_desk"])
        with self.assertRaises(AuthorizationError) as ctx_ext:
            TicketService().before_create(self.ctx, {"title": "Ext Help", "desk_type": "external"})
        self.assertEqual(ctx_ext.exception.code, "FEATURE_NOT_ENTITLED")

        # Professional -> sla_timers ok, ticket_to_task still blocked
        self._set_tickets("professional")
        TicketService().before_create(self.ctx, {"title": "SLA Help", "sla_due_at": "2026-12-31T00:00:00Z"})
        with self.assertRaises(AuthorizationError) as ctx_t2t:
            TicketService().before_update(self.ctx, SimpleNamespace(ticket_status="Open", linked_task_id=None), {"pushTaskSync": True})
        self.assertEqual(ctx_t2t.exception.code, "FEATURE_NOT_ENTITLED")

    def test_tickets_standalone_without_tasks_module(self):
        # Scale tier without `tasks` subscribed -> pushTaskSync fails closed with 403 MODULE_NOT_SUBSCRIBED
        self._set_tickets("scale", extra_modules=[])
        self.assertFalse(_is_tasks_entitled(self.ctx))
        with self.assertRaises(AuthorizationError) as ctx:
            TicketService().before_update(
                self.ctx,
                SimpleNamespace(ticket_status="Open", linked_task_id=None),
                {"pushTaskSync": True},
            )
        self.assertEqual(ctx.exception.code, "MODULE_NOT_SUBSCRIBED")

        # Scale tier WITH `tasks` subscribed -> pushTaskSync passes before_update
        self._set_tickets("scale", extra_modules=["tasks"])
        self.assertTrue(_is_tasks_entitled(self.ctx))
        TicketService().before_update(
            self.ctx,
            SimpleNamespace(ticket_status="Open", linked_task_id=None),
            {"pushTaskSync": True},
        )

    def test_ticket_abac_row_scoping_isolates_private_tickets(self):
        t_alice = Ticket.objects.create(title="Alice Private", created_by=self.alice)
        t_bob = Ticket.objects.create(title="Bob Private", created_by=self.bob)
        scope = TicketService().get_policy_scope(self.ctx)
        visible_ids = list(Ticket.objects.filter(scope).values_list("id", flat=True))
        self.assertIn(t_alice.id, visible_ids)
        self.assertNotIn(t_bob.id, visible_ids)

        # Child services must also isolate bob's private ticket records from alice
        c_alice = TicketComment.objects.create(ticket=t_alice, author=self.alice, content="Alice note")
        c_bob = TicketComment.objects.create(ticket=t_bob, author=self.bob, content="Bob secret note")
        a_bob = TicketAttachment.objects.create(ticket=t_bob, uploaded_by=self.bob, file_url="/x", file_name="secret.pdf")
        l_bob = TicketActivityLog.objects.create(ticket=t_bob, action="created", performed_by=self.bob)
        p_bob = TicketParticipant.objects.create(ticket=t_bob, user=self.bob, role="creator")
        h_bob = TicketStatusHistory.objects.create(ticket=t_bob, to_status="Open", changed_by=self.bob)

        c_ids = list(TicketComment.objects.filter(TicketCommentService().get_policy_scope(self.ctx)).values_list("id", flat=True))
        self.assertIn(c_alice.id, c_ids)
        self.assertNotIn(c_bob.id, c_ids)
        self.assertNotIn(a_bob.id, TicketAttachment.objects.filter(TicketAttachmentService().get_policy_scope(self.ctx)).values_list("id", flat=True))
        self.assertNotIn(l_bob.id, TicketActivityLog.objects.filter(TicketActivityLogService().get_policy_scope(self.ctx)).values_list("id", flat=True))
        self.assertNotIn(p_bob.id, TicketParticipant.objects.filter(TicketParticipantService().get_policy_scope(self.ctx)).values_list("id", flat=True))
        self.assertNotIn(h_bob.id, TicketStatusHistory.objects.filter(TicketStatusHistoryService().get_policy_scope(self.ctx)).values_list("id", flat=True))

    def test_tickets_golden_pricing(self):
        q = calculate_module_quote("tickets", "standard", seats=25, billing_cycle_days=30, include_setup_fee=True)
        self.assertEqual(q["subtotal_inr"], Decimal("7998.00"))
        self.assertEqual(q["gst_inr"], Decimal("1439.64"))
        self.assertEqual(q["total_inr"], Decimal("9437.64"))
