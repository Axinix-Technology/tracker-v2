import hashlib
import hmac
import json
import os
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from populate_core.response.exceptions import AuthorizationError, ValidationError
from rest_framework.test import APIClient

from control_plane.licensing import LicenseEnforcement, require_feature
from control_plane.models import License, Tenant
from control_plane.tier_catalog import build_default_module_entitlements, calculate_module_quote
from saas_billing.adapters import RazorpayPaymentAdapter
from saas_billing.models import PaymentTransaction, SubscriptionOrder
from saas_billing.services import SaasBillingService
from tasks.services import (
    DailyActivityService,
    EmployeeTaskQueueService,
    MilestoneService,
    SprintService,
    TaskService,
    _is_tickets_entitled,
)
from users.models import Role
from users.signals import get_context_version


class Stage1TasksTierAndDecouplingTests(TestCase):
    """Stage 1: `tasks` tier gating & `tasks` <-> `tickets` decoupling."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="tasks-co",
            name="Tasks Co",
            subdomain="tasksco",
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
        self.user = User.objects.create_user(
            username="task_user",
            email="taskuser@example.com",
            password="pass",
            role=role,
        )
        self.user.tenant_id = self.tenant.tenant_id
        self.ctx = SimpleNamespace(
            user=self.user,
            tenant_id=self.tenant.tenant_id,
            is_superadmin=False,
            metadata={},
        )

    def _set_tasks_tier(self, tier: str | None):
        if tier is None:
            LicenseEnforcement.upgrade_license(
                tenant=self.tenant,
                plan="Standard",
                enabled_modules=[],
                module_entitlements={},
            )
            return
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant,
            plan=tier.title(),
            enabled_modules=["tasks"],
            module_entitlements=build_default_module_entitlements(["tasks"], tier),
        )

    def test_tasks_tier_matrix(self):
        with self.assertRaises(AuthorizationError) as ctx:
            require_feature(self.ctx, "tasks", "task_board")
        self.assertEqual(ctx.exception.code, "MODULE_NOT_SUBSCRIBED")

        # Standard -> task_board ok, sprints/milestones/daily_activity (create & update) blocked
        self._set_tasks_tier("standard")
        require_feature(self.ctx, "tasks", "task_board")
        with self.assertRaises(AuthorizationError) as ctx:
            SprintService().before_create(self.ctx, {"name": "Sprint 1"})
        self.assertEqual(ctx.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx:
            DailyActivityService().before_create(self.ctx, {"activity": "Did work"})
        self.assertEqual(ctx.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx:
            DailyActivityService().before_update(self.ctx, SimpleNamespace(), {"activity": "Updated"})
        self.assertEqual(ctx.exception.code, "FEATURE_NOT_ENTITLED")

        # Professional -> sprints ok, milestones & task_queue blocked
        self._set_tasks_tier("professional")
        sprint_data = SprintService().before_create(self.ctx, {"name": "Sprint 1"})
        self.assertEqual(sprint_data["state"], "Upcoming")
        with self.assertRaises(AuthorizationError) as ctx:
            MilestoneService().before_create(self.ctx, {"title": "M1", "clientId": 1, "projectTypeId": 1})
        self.assertEqual(ctx.exception.code, "FEATURE_NOT_ENTITLED")
        with self.assertRaises(AuthorizationError) as ctx:
            EmployeeTaskQueueService().before_update(self.ctx, SimpleNamespace(), {"queue": [1, 2]})
        self.assertEqual(ctx.exception.code, "FEATURE_NOT_ENTITLED")

        # Scale -> milestones & task_queue ok
        self._set_tasks_tier("scale")
        ms_data = MilestoneService().before_create(self.ctx, {"title": "M1", "clientId": 1, "projectTypeId": 1})
        self.assertEqual(ms_data["status"], "Pending")
        q_data = EmployeeTaskQueueService().before_update(self.ctx, SimpleNamespace(), {"queue": [1, 1, 2]})
        self.assertEqual(q_data["queue"], [1, 2])

    def test_tasks_standalone_blocks_unentitled_ticket_link(self):
        self._set_tasks_tier("standard")
        self.assertFalse(_is_tickets_entitled(self.ctx))
        payload = TaskService().before_create(self.ctx, {"title": "Standalone task"})
        self.assertEqual(payload["title"], "Standalone task")

        with self.assertRaises(AuthorizationError) as ctx:
            TaskService().before_create(self.ctx, {"title": "Linked task", "linkedTicketId": 9999})
        self.assertEqual(ctx.exception.code, "MODULE_NOT_SUBSCRIBED")


class Stage1PricingAndRazorpayUPITests(TestCase):
    """Stage 1: Pricing-as-Code golden tests + Razorpay & UPI billing + security attacks."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="rzp-co",
            name="Razorpay Co",
            subdomain="rzpco",
            database_name="default",
            plan="Standard",
            status="Active",
            enabled_modules=[],
        )
        self.env_patch = patch.dict(
            os.environ,
            {
                "RAZORPAY_KEY_ID": "rzp_test_key123",
                "RAZORPAY_KEY_SECRET": "rzp_test_secret456",
                "RAZORPAY_WEBHOOK_SECRET": "rzp_wh_secret789",
            },
        )
        self.env_patch.start()
        self.addCleanup(self.env_patch.stop)

    @staticmethod
    def _sign_payment(order_id: str, payment_id: str, secret: str = "rzp_test_secret456") -> str:
        return hmac.new(secret.encode("utf-8"), f"{order_id}|{payment_id}".encode("utf-8"), hashlib.sha256).hexdigest()

    @staticmethod
    def _sign_webhook(raw_body: bytes, secret: str = "rzp_wh_secret789") -> str:
        return hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()

    def test_golden_pricing_calculations(self):
        q1 = calculate_module_quote("attendance", "standard", seats=25, billing_cycle_days=30, include_setup_fee=True)
        self.assertEqual(q1["subtotal_inr"], Decimal("7798.00"))
        self.assertEqual(q1["gst_inr"], Decimal("1403.64"))
        self.assertEqual(q1["total_inr"], Decimal("9201.64"))

        q2 = calculate_module_quote("tasks", "professional", seats=35, billing_cycle_days=180, include_setup_fee=False)
        self.assertEqual(q2["extra_seats"], 10)
        self.assertEqual(q2["extra_seat_price_inr"], Decimal("9000.00"))
        self.assertEqual(q2["subtotal_inr"], Decimal("38699.00"))
        self.assertEqual(q2["gst_inr"], Decimal("6965.82"))
        self.assertEqual(q2["total_inr"], Decimal("45664.82"))

    def test_missing_razorpay_credentials_fails_closed(self):
        with patch.dict(os.environ, {"RAZORPAY_KEY_ID": "", "RAZORPAY_KEY_SECRET": ""}):
            with self.assertRaises(ValidationError) as ctx:
                SaasBillingService.create_order(
                    tenant=self.tenant,
                    module_id="tasks",
                    tier="standard",
                    payment_method="UPI",
                )
            self.assertEqual(ctx.exception.code, "PAYMENT_GATEWAY_NOT_CONFIGURED")

    @patch.object(RazorpayPaymentAdapter, "_create_remote_order", return_value={"id": "order_UPI_1001"})
    def test_upi_order_signature_verification_and_replay_protection(self, _mock_rzp):
        v_before = get_context_version(self.tenant.tenant_id)
        order, txn, checkout = SaasBillingService.create_order(
            tenant=self.tenant,
            module_id="tasks",
            tier="professional",
            seats=30,
            billing_cycle_days=30,
            include_setup_fee=True,
            payment_method="UPI",
            upi_vpa="founder@okicici",
        )
        self.assertEqual(order.gateway_order_id, "order_UPI_1001")
        self.assertEqual(order.payment_method, "UPI")
        self.assertTrue(checkout["upi_enabled"])
        self.assertEqual(checkout["preferred_method"], "upi")
        self.assertEqual(txn.upi_vpa, "founder@okicici")

        # Tampered signature -> 403 INVALID_PAYMENT_SIGNATURE
        with self.assertRaises(AuthorizationError) as ctx:
            SaasBillingService.verify_and_settle_razorpay("order_UPI_1001", "pay_UPI_1001", "bad_sig")
        self.assertEqual(ctx.exception.code, "INVALID_PAYMENT_SIGNATURE")
        self.assertFalse(License.objects.filter(tenant=self.tenant).exists())

        # Valid signature -> settles & activates license
        sig = self._sign_payment("order_UPI_1001", "pay_UPI_1001")
        confirmed, lic = SaasBillingService.verify_and_settle_razorpay(
            "order_UPI_1001",
            "pay_UPI_1001",
            sig,
            upi_vpa="founder@okicici",
            payment_channel="upi",
        )
        self.assertEqual(confirmed.status, "Confirmed")
        self.assertIn("tasks", lic.enabled_modules)
        self.assertEqual(lic.module_entitlements["tasks"]["tier"], "professional")
        self.assertGreater(get_context_version(self.tenant.tenant_id), v_before)

        # Idempotent replay on same order -> OK
        replayed, _ = SaasBillingService.verify_and_settle_razorpay("order_UPI_1001", "pay_UPI_1001", sig)
        self.assertEqual(replayed.id, confirmed.id)

        # Cross-order payment replay attack -> 403 PAYMENT_REPLAY_DETECTED
        with patch.object(RazorpayPaymentAdapter, "_create_remote_order", return_value={"id": "order_UPI_2002"}):
            order2, _, _ = SaasBillingService.create_order(
                tenant=self.tenant,
                module_id="attendance",
                tier="standard",
                payment_method="UPI",
            )
        sig2 = self._sign_payment("order_UPI_2002", "pay_UPI_1001")
        with self.assertRaises(AuthorizationError) as replay_ctx:
            SaasBillingService.verify_and_settle_razorpay("order_UPI_2002", "pay_UPI_1001", sig2)
        self.assertEqual(replay_ctx.exception.code, "PAYMENT_REPLAY_DETECTED")
        order2.refresh_from_db()
        self.assertEqual(order2.status, "Pending")

    @patch.object(RazorpayPaymentAdapter, "_create_remote_order", return_value={"id": "order_WH_3003"})
    def test_razorpay_webhook_upi_capture_and_tamper_guards(self, _mock_rzp):
        order, _, checkout = SaasBillingService.create_order(
            tenant=self.tenant,
            module_id="tasks",
            tier="scale",
            seats=25,
            billing_cycle_days=30,
            payment_method="RAZORPAY",
        )
        client = APIClient()

        # 1. Invalid webhook signature -> 403
        bad_body = json.dumps({"event": "payment.captured"}).encode("utf-8")
        resp = client.post("/api/platform/billing/webhooks/razorpay/", data=bad_body, content_type="application/json", HTTP_X_RAZORPAY_SIGNATURE="tampered")
        self.assertEqual(resp.status_code, 403)

        # 2. Tampered amount in signed webhook -> 403 PAYMENT_AMOUNT_MISMATCH
        tampered_payload = {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_WH_3003",
                        "order_id": "order_WH_3003",
                        "amount": 100,
                        "currency": "INR",
                        "method": "upi",
                        "vpa": "buyer@ybl",
                    }
                }
            },
        }
        tampered_raw = json.dumps(tampered_payload).encode("utf-8")
        resp_amt = client.post(
            "/api/platform/billing/webhooks/razorpay/",
            data=tampered_raw,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=self._sign_webhook(tampered_raw),
        )
        self.assertEqual(resp_amt.status_code, 403)
        self.assertEqual(resp_amt.json()["error"]["code"], "PAYMENT_AMOUNT_MISMATCH")

        # 3. Valid signed UPI webhook -> 200 & activates Scale tier
        valid_payload = {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_WH_3003",
                        "order_id": "order_WH_3003",
                        "amount": checkout["amount_paise"],
                        "currency": "INR",
                        "method": "upi",
                        "vpa": "buyer@ybl",
                    }
                }
            },
        }
        valid_raw = json.dumps(valid_payload).encode("utf-8")
        resp_ok = client.post(
            "/api/platform/billing/webhooks/razorpay/",
            data=valid_raw,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=self._sign_webhook(valid_raw),
        )
        self.assertEqual(resp_ok.status_code, 200)
        self.assertEqual(resp_ok.json()["status"], "Confirmed")
        lic = License.objects.get(tenant=self.tenant)
        self.assertEqual(lic.module_entitlements["tasks"]["tier"], "scale")
        self.assertEqual(PaymentTransaction.objects.get(order=order).upi_vpa, "buyer@ybl")

        # 4. Purchasing a second module adds its own per-module expiry without extending existing module expiry
        prev_tasks_exp = lic.module_entitlements["tasks"].get("expires_at") or lic.expires_at.isoformat()
        with patch.object(RazorpayPaymentAdapter, "_create_remote_order", return_value={"id": "order_RENEW_4004"}):
            renew_order, _, _ = SaasBillingService.create_order(
                tenant=self.tenant,
                module_id="attendance",
                tier="standard",
                billing_cycle_days=30,
                payment_method="UPI",
            )
        renew_sig = self._sign_payment("order_RENEW_4004", "pay_RENEW_4004")
        _, renewed_lic = SaasBillingService.verify_and_settle_razorpay("order_RENEW_4004", "pay_RENEW_4004", renew_sig)
        self.assertIn("expires_at", renewed_lic.module_entitlements["attendance"])
        self.assertEqual(renewed_lic.module_entitlements["tasks"]["expires_at"], prev_tasks_exp)
        self.assertIn("attendance", renewed_lic.enabled_modules)
        self.assertIn("tasks", renewed_lic.enabled_modules)

        # 5. GET /orders/ & /orders/<id>/ enforce tenant isolation
        role = Role.objects.create(name="Admin", is_superadmin=True)
        User = get_user_model()
        t_user = User.objects.create_user(username="rzp_u", email="rzp@example.com", password="p", role=role)
        t_user.tenant_id = self.tenant.tenant_id
        other_user = User.objects.create_user(username="other_u", email="other@example.com", password="p", role=role)
        other_user.tenant_id = "other-org"

        client.force_authenticate(user=t_user)
        list_resp = client.get("/api/platform/billing/orders/")
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(len(list_resp.json()["orders"]), 2)
        detail_resp = client.get(f"/api/platform/billing/orders/{renew_order.id}/")
        self.assertEqual(detail_resp.status_code, 200)

        client.force_authenticate(user=other_user)
        self.assertEqual(client.get(f"/api/platform/billing/orders/{renew_order.id}/").status_code, 403)
        self.assertEqual(client.get("/api/platform/billing/orders/").json()["orders"], [])
