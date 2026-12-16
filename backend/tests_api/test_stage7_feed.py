from decimal import Decimal
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import TestCase
from populate_core.response.exceptions import AuthorizationError

from control_plane.licensing import LicenseEnforcement, require_feature
from control_plane.models import Tenant
from control_plane.tier_catalog import build_default_module_entitlements, calculate_module_quote
from feed.models import FeedComment, FeedGroup, FeedPost, TeamMessage
from feed.services import FeedChannelService, FeedCommentService, FeedPostService, TeamMessageService
from users.models import Role


class Stage7FeedTests(TestCase):
    """Stage 7: `feed` tier matrix, TeamMessage sender/recipient privacy, and golden pricing."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="feed-co",
            name="Feed Co",
            subdomain="feedco",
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
        role = Role.objects.create(name="Member", is_superadmin=False)
        User = get_user_model()
        self.alice = User.objects.create_user(username="fd_alice", email="fd_alice@example.com", password="p", role=role)
        self.bob = User.objects.create_user(username="fd_bob", email="fd_bob@example.com", password="p", role=role)
        self.charlie = User.objects.create_user(username="fd_charlie", email="fd_charlie@example.com", password="p", role=role)
        for u in (self.alice, self.bob, self.charlie):
            u.tenant_id = self.tenant.tenant_id
        self.ctx_alice = SimpleNamespace(user=self.alice, tenant_id=self.tenant.tenant_id, is_superadmin=False, metadata={})
        self.ctx_charlie = SimpleNamespace(user=self.charlie, tenant_id=self.tenant.tenant_id, is_superadmin=False, metadata={})

    def _set_tier(self, tier: str | None):
        if tier is None:
            LicenseEnforcement.upgrade_license(tenant=self.tenant, plan="Standard", enabled_modules=[], module_entitlements={})
            return
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant,
            plan=tier.title(),
            enabled_modules=["feed"],
            module_entitlements=build_default_module_entitlements(["feed"], tier),
        )

    def test_feed_tier_matrix(self):
        with self.assertRaises(AuthorizationError) as ctx_off:
            require_feature(self.ctx_alice, "feed", "feed_posts")
        self.assertEqual(ctx_off.exception.code, "MODULE_NOT_SUBSCRIBED")

        # Standard -> regular posts ok; broadcast (moderation), read_receipts, external channels blocked
        self._set_tier("standard")
        post_data = FeedPostService().before_create(self.ctx_alice, {"content": "Hello team"})
        self.assertEqual(post_data["author_id"], self.alice.id)

        with self.assertRaises(AuthorizationError) as ctx_mod:
            FeedPostService().before_create(self.ctx_alice, {"content": "Announcement", "is_broadcast": True})
        self.assertEqual(ctx_mod.exception.code, "FEATURE_NOT_ENTITLED")

        post = FeedPost.objects.create(author=self.alice, content="Regular")
        with self.assertRaises(AuthorizationError) as ctx_rr:
            FeedPostService().before_update(self.ctx_alice, post, {"record_view": True})
        self.assertEqual(ctx_rr.exception.code, "FEATURE_NOT_ENTITLED")

        with self.assertRaises(AuthorizationError) as ctx_ext:
            FeedChannelService().before_create(self.ctx_alice, {"name": "Partner", "is_external": True})
        self.assertEqual(ctx_ext.exception.code, "FEATURE_NOT_ENTITLED")

        # Professional -> broadcast & read_receipts ok; external channels still blocked
        self._set_tier("professional")
        FeedPostService().before_create(self.ctx_alice, {"content": "Announcement", "is_broadcast": True})
        FeedPostService().before_update(self.ctx_alice, post, {"record_view": True})
        with self.assertRaises(AuthorizationError):
            FeedChannelService().before_create(self.ctx_alice, {"name": "Partner", "is_external": True})

        # Scale -> external channels ok
        self._set_tier("scale")
        ch = FeedChannelService().before_create(self.ctx_alice, {"name": "Partner", "is_external": True})
        self.assertTrue(ch["is_external"])

    def test_team_message_strict_sender_recipient_privacy(self):
        msg = TeamMessage.objects.create(
            sender=self.alice,
            recipient=self.bob,
            conversation_id=f"{self.alice.id}_{self.bob.id}",
            message="Private DM",
        )
        alice_ids = list(TeamMessage.objects.filter(TeamMessageService().get_policy_scope(self.ctx_alice)).values_list("id", flat=True))
        charlie_ids = list(TeamMessage.objects.filter(TeamMessageService().get_policy_scope(self.ctx_charlie)).values_list("id", flat=True))
        self.assertIn(msg.id, alice_ids)
        self.assertNotIn(msg.id, charlie_ids)

        # FeedComment on private group post must not leak to non-member charlie
        priv_group = FeedGroup.objects.create(name="Exec", created_by=self.alice)
        priv_group.members.add(self.alice)
        priv_post = FeedPost.objects.create(author=self.alice, group=priv_group, content="Secret")
        priv_comment = FeedComment.objects.create(post=priv_post, author=self.alice, content="Secret reply")
        self.assertIn(priv_comment.id, FeedComment.objects.filter(FeedCommentService().get_policy_scope(self.ctx_alice)).values_list("id", flat=True))
        self.assertNotIn(priv_comment.id, FeedComment.objects.filter(FeedCommentService().get_policy_scope(self.ctx_charlie)).values_list("id", flat=True))

    def test_feed_golden_pricing(self):
        q = calculate_module_quote("feed", "standard", seats=25, billing_cycle_days=30, include_setup_fee=True)
        self.assertEqual(q["subtotal_inr"], Decimal("6498.00"))
        self.assertEqual(q["gst_inr"], Decimal("1169.64"))
        self.assertEqual(q["total_inr"], Decimal("7667.64"))
