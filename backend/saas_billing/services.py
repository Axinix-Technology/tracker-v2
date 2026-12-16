import uuid
import datetime
from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from populate_core.response.exceptions import AuthorizationError, ValidationError

from control_plane.licensing import LicenseEnforcement
from control_plane.models import License, Tenant
from control_plane.tier_catalog import build_default_module_entitlements, calculate_module_quote
from saas_billing.adapters import RazorpayPaymentAdapter, get_payment_adapter
from saas_billing.models import PaymentTransaction, SubscriptionOrder


class SaasBillingService:
    """
    Commercial SaaS subscription billing service (Razorpay + UPI).
    - All prices/totals are computed server-side via `calculate_module_quote`.
    - Orders remain `Pending` until Razorpay signature or webhook is verified.
    - Settlement is idempotent and atomically updates `License.module_entitlements`.
    """

    @classmethod
    def create_order(
        cls,
        tenant: Tenant,
        module_id: str,
        tier: str,
        seats: int = 25,
        billing_cycle_days: int = 30,
        include_setup_fee: bool = True,
        payment_method: str = "RAZORPAY",
        upi_vpa: str = "",
        notes: str = "",
    ) -> tuple[SubscriptionOrder, PaymentTransaction, dict]:
        adapter = get_payment_adapter(payment_method)
        try:
            quote = calculate_module_quote(
                module_id=module_id,
                tier=tier,
                seats=seats,
                billing_cycle_days=billing_cycle_days,
                include_setup_fee=include_setup_fee,
            )
        except ValueError as exc:
            raise ValidationError(str(exc), code="INVALID_BILLING_QUOTE")

        today_tag = timezone.now().strftime("%Y%m%d")
        suffix = uuid.uuid4().hex[:8].upper()
        order_number = f"ORD-{today_tag}-{suffix}"
        invoice_number = f"INV-{today_tag}-{suffix}"

        with transaction.atomic(using="default"):
            order = SubscriptionOrder.objects.using("default").create(
                order_number=order_number,
                invoice_number=invoice_number,
                tenant=tenant,
                module_id=quote["module_id"],
                tier=quote["tier"],
                seats=quote["seats"],
                billing_cycle_days=quote["billing_cycle_days"],
                include_setup_fee=include_setup_fee,
                currency=quote["currency"],
                subtotal_inr=quote["subtotal_inr"],
                gst_inr=quote["gst_inr"],
                total_inr=quote["total_inr"],
                payment_method=adapter.method_code,
                status="Pending",
                notes=notes or "",
            )
            init_info = adapter.initiate_payment(order)
            gateway_order_id = init_info.get("gateway_order_id", "")
            order.gateway_order_id = gateway_order_id
            order.payment_method = init_info.get("payment_method", adapter.method_code)
            order.save(update_fields=["gateway_order_id", "payment_method", "updated_at"])

            txn = PaymentTransaction.objects.using("default").create(
                order=order,
                payment_method=order.payment_method,
                upi_vpa=(upi_vpa or "").strip(),
                amount_inr=order.total_inr,
                status="Pending",
                idempotency_key=f"init:{order.order_number}",
                metadata={"quote": {k: str(v) for k, v in quote.items()}, **init_info},
            )
        return order, txn, init_info

    @classmethod
    def _settle_locked_order(
        cls,
        order: SubscriptionOrder,
        gateway_payment_id: str,
        confirmed_by: str,
        upi_vpa: str = "",
        payment_channel: str = "",
    ) -> tuple[SubscriptionOrder, License]:
        if order.status == "Cancelled":
            raise ValidationError("Cancelled orders cannot be confirmed.", code="ORDER_CANCELLED")

        # Prevent cross-order payment replay
        reused = (
            PaymentTransaction.objects.using("default")
            .filter(gateway_payment_id=gateway_payment_id, status="Settled")
            .exclude(order_id=order.pk)
            .exists()
        )
        if reused:
            raise AuthorizationError(
                "Payment ID has already been applied to another order.",
                code="PAYMENT_REPLAY_DETECTED",
                status_code=403,
            )

        # Idempotent replay on the same order
        if order.status == "Confirmed":
            lic = License.objects.using("default").get(tenant=order.tenant)
            return order, lic

        now = timezone.now()
        txn = order.transactions.using("default").filter(status="Pending").first()
        if txn is not None:
            txn.status = "Settled"
            txn.gateway_payment_id = gateway_payment_id
            txn.reference_no = gateway_payment_id
            if upi_vpa:
                txn.upi_vpa = upi_vpa
            if payment_channel:
                meta = dict(txn.metadata or {})
                meta["payment_channel"] = payment_channel
                txn.metadata = meta
            txn.settled_at = now
            txn.save(update_fields=["status", "gateway_payment_id", "reference_no", "upi_vpa", "metadata", "settled_at", "updated_at"])
        else:
            PaymentTransaction.objects.using("default").create(
                order=order,
                payment_method=order.payment_method,
                gateway_payment_id=gateway_payment_id,
                upi_vpa=upi_vpa,
                reference_no=gateway_payment_id,
                amount_inr=order.total_inr,
                status="Settled",
                idempotency_key=f"settle:{gateway_payment_id}",
                settled_at=now,
            )

        order.status = "Confirmed"
        order.confirmed_by = confirmed_by
        order.confirmed_at = now
        order.save(update_fields=["status", "confirmed_by", "confirmed_at", "updated_at"])

        tenant = order.tenant
        existing_lic = License.objects.using("default").select_for_update().filter(tenant=tenant).first()
        new_ent = build_default_module_entitlements([order.module_id], order.tier)[order.module_id]
        module_expiry_dt = now + datetime.timedelta(days=int(order.billing_cycle_days or 30))
        new_ent["expires_at"] = module_expiry_dt.isoformat()
        effective_seats = max(25, int(order.seats or 25))

        if existing_lic is None:
            lic = LicenseEnforcement.issue_license(
                tenant=tenant,
                plan=order.tier.title(),
                seat_limit=effective_seats,
                enabled_modules=[order.module_id],
                module_entitlements={order.module_id: new_ent},
                valid_days=order.billing_cycle_days,
                actor=confirmed_by,
            )
        else:
            merged_modules = list(dict.fromkeys([*(existing_lic.enabled_modules or []), order.module_id]))
            merged_entitlements = dict(existing_lic.module_entitlements or {})
            # Preserve existing per-module expiry dates so buying one module never extends others for free
            for mod_key in existing_lic.enabled_modules or []:
                if mod_key != order.module_id:
                    mod_ent = dict(merged_entitlements.get(mod_key) or {})
                    if not mod_ent.get("expires_at") and existing_lic.expires_at:
                        mod_ent["expires_at"] = existing_lic.expires_at.isoformat()
                    merged_entitlements[mod_key] = mod_ent
            merged_entitlements[order.module_id] = new_ent
            new_seat_limit = max(25, int(existing_lic.seat_limit or 0), effective_seats)
            lic = LicenseEnforcement.upgrade_license(
                tenant=tenant,
                plan=existing_lic.plan,
                seat_limit=new_seat_limit,
                enabled_modules=merged_modules,
                module_entitlements=merged_entitlements,
                actor=confirmed_by,
            )
        return order, lic

    @classmethod
    def verify_and_settle_razorpay(
        cls,
        razorpay_order_id: str,
        razorpay_payment_id: str,
        razorpay_signature: str,
        upi_vpa: str = "",
        payment_channel: str = "upi",
        actor: str = "RazorpayCheckout",
        expected_tenant_id: str | None = None,
    ) -> tuple[SubscriptionOrder, License]:
        adapter = RazorpayPaymentAdapter()
        adapter.verify_payment_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature)

        with transaction.atomic(using="default"):
            order = (
                SubscriptionOrder.objects.using("default")
                .select_for_update()
                .select_related("tenant")
                .filter(gateway_order_id=razorpay_order_id)
                .first()
            )
            if order is None:
                raise ValidationError("SubscriptionOrder not found for Razorpay order ID.", code="ORDER_NOT_FOUND")
            if expected_tenant_id and order.tenant.tenant_id != expected_tenant_id:
                raise AuthorizationError(
                    "Cannot verify payment for another organization's order.",
                    code="CROSS_TENANT_ACCESS_DENIED",
                    status_code=403,
                )
            return cls._settle_locked_order(
                order=order,
                gateway_payment_id=razorpay_payment_id,
                confirmed_by=actor,
                upi_vpa=upi_vpa,
                payment_channel=payment_channel,
            )

    @classmethod
    def handle_razorpay_webhook(
        cls,
        raw_body: bytes,
        signature_header: str,
        payload: dict,
    ) -> dict:
        adapter = RazorpayPaymentAdapter()
        adapter.verify_webhook_signature(raw_body, signature_header)

        event = (payload.get("event") or "").strip()
        payment_entity = ((payload.get("payload") or {}).get("payment") or {}).get("entity") or {}
        rzp_order_id = payment_entity.get("order_id") or (((payload.get("payload") or {}).get("order") or {}).get("entity") or {}).get("id")
        rzp_payment_id = payment_entity.get("id") or ""

        if event in ("payment.captured", "order.paid"):
            if not rzp_order_id or not rzp_payment_id:
                raise ValidationError("Webhook missing order_id or payment_id.", code="INVALID_WEBHOOK_PAYLOAD")

            with transaction.atomic(using="default"):
                order = (
                    SubscriptionOrder.objects.using("default")
                    .select_for_update()
                    .select_related("tenant")
                    .filter(gateway_order_id=rzp_order_id)
                    .first()
                )
                if order is None:
                    raise ValidationError("SubscriptionOrder not found for webhook order_id.", code="ORDER_NOT_FOUND")

                expected_paise = int((Decimal(str(order.total_inr)) * Decimal("100")).to_integral_value())
                actual_paise = payment_entity.get("amount")
                actual_currency = (payment_entity.get("currency") or "INR").upper()
                if actual_paise is not None and int(actual_paise) != expected_paise:
                    raise AuthorizationError(
                        "Webhook payment amount does not match order total.",
                        code="PAYMENT_AMOUNT_MISMATCH",
                        status_code=403,
                    )
                if actual_currency != "INR":
                    raise AuthorizationError(
                        "Webhook currency mismatch.",
                        code="PAYMENT_CURRENCY_MISMATCH",
                        status_code=403,
                    )

                order, lic = cls._settle_locked_order(
                    order=order,
                    gateway_payment_id=rzp_payment_id,
                    confirmed_by="RazorpayWebhook",
                    upi_vpa=payment_entity.get("vpa") or "",
                    payment_channel=payment_entity.get("method") or "upi",
                )
                return {
                    "event": event,
                    "order_number": order.order_number,
                    "status": order.status,
                    "license_key": lic.license_key,
                }

        if event == "payment.failed" and rzp_order_id:
            with transaction.atomic(using="default"):
                order = SubscriptionOrder.objects.using("default").filter(gateway_order_id=rzp_order_id).first()
                if order is not None and order.status == "Pending":
                    txn = order.transactions.using("default").filter(status="Pending").first()
                    if txn is not None:
                        txn.status = "Failed"
                        txn.gateway_payment_id = rzp_payment_id
                        txn.save(update_fields=["status", "gateway_payment_id", "updated_at"])
            return {"event": event, "order_id": rzp_order_id, "status": "Failed"}

        return {"event": event, "ignored": True}
