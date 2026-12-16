"""
Payment Gateway Adapter Interface (Razorpay + UPI enabled).
"""

import base64
import hashlib
import hmac
import json
import os
import urllib.error
import urllib.request
from decimal import Decimal
from typing import Any

from django.conf import settings
from populate_core.response.exceptions import AuthorizationError, ValidationError


class BasePaymentAdapter:
    method_code: str = "BASE"

    def initiate_payment(self, order: Any) -> dict[str, Any]:
        raise NotImplementedError

    def settle_payment(self, order: Any, reference_no: str = "") -> dict[str, Any]:
        raise NotImplementedError


class RazorpayPaymentAdapter(BasePaymentAdapter):
    """
    Razorpay Orders + Checkout + Webhook adapter with full UPI, Card & Netbanking support.
    Uses stdlib `urllib.request` + `hmac`/`hashlib` (no external SDK dependency required).
    """

    method_code: str = "RAZORPAY"
    API_BASE: str = "https://api.razorpay.com/v1"

    def __init__(self, preferred_method: str | None = None):
        self.preferred_method = preferred_method

    @staticmethod
    def _get_credentials() -> tuple[str, str]:
        key_id = (os.getenv("RAZORPAY_KEY_ID") or getattr(settings, "RAZORPAY_KEY_ID", "") or "").strip()
        key_secret = (os.getenv("RAZORPAY_KEY_SECRET") or getattr(settings, "RAZORPAY_KEY_SECRET", "") or "").strip()
        return key_id, key_secret

    @staticmethod
    def _get_webhook_secret() -> str:
        return (os.getenv("RAZORPAY_WEBHOOK_SECRET") or getattr(settings, "RAZORPAY_WEBHOOK_SECRET", "") or "").strip()

    @classmethod
    def _create_remote_order(cls, key_id: str, key_secret: str, payload: dict[str, Any]) -> dict[str, Any]:
        auth_token = base64.b64encode(f"{key_id}:{key_secret}".encode("utf-8")).decode("ascii")
        req = urllib.request.Request(
            f"{cls.API_BASE}/orders",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Basic {auth_token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="ignore")
            raise ValidationError(
                f"Razorpay order creation failed ({exc.code}): {body}",
                code="PAYMENT_GATEWAY_ERROR",
                status_code=502,
            )
        except Exception as exc:
            raise ValidationError(
                f"Razorpay gateway unreachable: {exc}",
                code="PAYMENT_GATEWAY_UNREACHABLE",
                status_code=502,
            )

    def initiate_payment(self, order: Any) -> dict[str, Any]:
        key_id, key_secret = self._get_credentials()
        if not key_id or not key_secret:
            raise ValidationError(
                "Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured.",
                code="PAYMENT_GATEWAY_NOT_CONFIGURED",
                status_code=503,
            )

        amount_paise = int((Decimal(str(order.total_inr)) * Decimal("100")).to_integral_value())
        payload = {
            "amount": amount_paise,
            "currency": "INR",
            "receipt": order.order_number,
            "payment_capture": 1,
            "notes": {
                "tenant_id": order.tenant.tenant_id,
                "module_id": order.module_id,
                "tier": order.tier,
                "invoice_number": order.invoice_number,
            },
        }
        remote = self._create_remote_order(key_id, key_secret, payload)
        rzp_order_id = remote.get("id")
        if not rzp_order_id:
            raise ValidationError(
                "Razorpay response missing order id.",
                code="PAYMENT_GATEWAY_ERROR",
                status_code=502,
            )

        return {
            "payment_method": "UPI" if self.preferred_method == "upi" else "RAZORPAY",
            "gateway": "razorpay",
            "gateway_order_id": rzp_order_id,
            "key_id": key_id,
            "amount_paise": amount_paise,
            "currency": "INR",
            "upi_enabled": True,
            "preferred_method": self.preferred_method or "upi",
            "checkout_methods": ["upi", "card", "netbanking", "wallet"],
            "status": "Pending",
        }

    def verify_payment_signature(
        self,
        razorpay_order_id: str,
        razorpay_payment_id: str,
        razorpay_signature: str,
    ) -> None:
        _key_id, key_secret = self._get_credentials()
        if not key_secret:
            raise AuthorizationError(
                "Razorpay secret is not configured.",
                code="PAYMENT_GATEWAY_NOT_CONFIGURED",
                status_code=503,
            )
        if not razorpay_order_id or not razorpay_payment_id or not razorpay_signature:
            raise AuthorizationError(
                "Missing Razorpay verification fields.",
                code="INVALID_PAYMENT_SIGNATURE",
                status_code=403,
            )
        msg = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
        expected = hmac.new(key_secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, razorpay_signature.strip()):
            raise AuthorizationError(
                "Razorpay payment signature verification failed.",
                code="INVALID_PAYMENT_SIGNATURE",
                status_code=403,
            )

    def verify_webhook_signature(self, raw_body: bytes, signature_header: str) -> None:
        webhook_secret = self._get_webhook_secret()
        if not webhook_secret:
            raise AuthorizationError(
                "Razorpay webhook secret is not configured.",
                code="PAYMENT_GATEWAY_NOT_CONFIGURED",
                status_code=503,
            )
        if not signature_header:
            raise AuthorizationError(
                "Missing X-Razorpay-Signature header.",
                code="INVALID_WEBHOOK_SIGNATURE",
                status_code=403,
            )
        expected = hmac.new(webhook_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, signature_header.strip()):
            raise AuthorizationError(
                "Razorpay webhook signature verification failed.",
                code="INVALID_WEBHOOK_SIGNATURE",
                status_code=403,
            )


PAYMENT_ADAPTERS: dict[str, BasePaymentAdapter] = {
    "RAZORPAY": RazorpayPaymentAdapter(),
    "UPI": RazorpayPaymentAdapter(preferred_method="upi"),
}


def get_payment_adapter(method: str | None) -> BasePaymentAdapter:
    clean = (method or "RAZORPAY").strip().upper()
    adapter = PAYMENT_ADAPTERS.get(clean)
    if adapter is None:
        raise ValueError(f"Payment method '{method}' is not enabled. Supported: {', '.join(PAYMENT_ADAPTERS)}.")
    return adapter
