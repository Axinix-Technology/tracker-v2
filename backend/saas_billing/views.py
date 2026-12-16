import json

from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from populate_core.response.exceptions import PopulateEngineError

from control_plane.models import PlatformUser, Tenant
from control_plane.tier_catalog import calculate_module_quote
from saas_billing.models import SubscriptionOrder
from saas_billing.services import SaasBillingService


def _serialize_order(order: SubscriptionOrder) -> dict:
    return {
        "id": order.id,
        "order_number": order.order_number,
        "invoice_number": order.invoice_number,
        "tenant_id": order.tenant.tenant_id,
        "gateway_order_id": order.gateway_order_id,
        "module_id": order.module_id,
        "tier": order.tier,
        "seats": order.seats,
        "billing_cycle_days": order.billing_cycle_days,
        "currency": order.currency,
        "subtotal_inr": str(order.subtotal_inr),
        "gst_inr": str(order.gst_inr),
        "total_inr": str(order.total_inr),
        "payment_method": order.payment_method,
        "status": order.status,
        "confirmed_by": order.confirmed_by,
        "confirmed_at": order.confirmed_at.isoformat() if order.confirmed_at else None,
        "created_at": order.created_at.isoformat() if order.created_at else None,
    }


def _resolve_target_tenant_id(request, requested_tenant_id: str) -> str | None:
    user = request.user
    if isinstance(user, PlatformUser):
        return requested_tenant_id
    user_tid = getattr(user, "tenant_id", None)
    if not requested_tenant_id:
        return user_tid
    if user_tid and requested_tenant_id == user_tid:
        return user_tid
    return None


class BillingQuoteView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        data = request.data or {}
        try:
            quote = calculate_module_quote(
                module_id=data.get("module_id", ""),
                tier=data.get("tier", "standard"),
                seats=int(data.get("seats", 25)),
                billing_cycle_days=int(data.get("billing_cycle_days", 30)),
                include_setup_fee=bool(data.get("include_setup_fee", True)),
            )
        except (ValueError, TypeError) as exc:
            return Response(
                {"success": False, "error": {"code": "INVALID_BILLING_QUOTE", "message": str(exc)}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"success": True, "quote": {k: str(v) if k.endswith("_inr") else v for k, v in quote.items()}})


class SubscriptionOrderCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        qs = SubscriptionOrder.objects.using("default").select_related("tenant").order_by("-created_at")
        if isinstance(user, PlatformUser):
            tid_filter = (request.query_params.get("tenant_id") or "").strip()
            if tid_filter:
                qs = qs.filter(tenant__tenant_id=tid_filter)
        else:
            user_tid = getattr(user, "tenant_id", None)
            if not user_tid:
                return Response(
                    {"success": False, "error": {"code": "TENANT_UNBOUND", "message": "Organization context missing."}},
                    status=status.HTTP_403_FORBIDDEN,
                )
            qs = qs.filter(tenant__tenant_id=user_tid)
        return Response({"success": True, "orders": [_serialize_order(o) for o in qs[:100]]})

    def post(self, request):
        data = request.data or {}
        requested_tid = (data.get("tenant_id") or "").strip()
        target_tid = _resolve_target_tenant_id(request, requested_tid)
        if not target_tid:
            return Response(
                {"success": False, "error": {"code": "CROSS_TENANT_ACCESS_DENIED", "message": "Cannot create order for another organization."}},
                status=status.HTTP_403_FORBIDDEN,
            )

        tenant = Tenant.objects.using("default").filter(tenant_id=target_tid).first()
        if not tenant:
            return Response(
                {"success": False, "error": {"code": "TENANT_NOT_FOUND", "message": "Tenant not found."}},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            order, txn, init_info = SaasBillingService.create_order(
                tenant=tenant,
                module_id=data.get("module_id", ""),
                tier=data.get("tier", "standard"),
                seats=int(data.get("seats", 25)),
                billing_cycle_days=int(data.get("billing_cycle_days", 30)),
                include_setup_fee=bool(data.get("include_setup_fee", True)),
                payment_method=data.get("payment_method", "RAZORPAY"),
                upi_vpa=data.get("upi_vpa", ""),
                notes=data.get("notes", ""),
            )
        except PopulateEngineError as exc:
            return Response(
                {"success": False, "error": {"code": exc.code, "message": exc.message}},
                status=exc.status_code,
            )
        except (ValueError, TypeError) as exc:
            return Response(
                {"success": False, "error": {"code": "INVALID_BILLING_ORDER", "message": str(exc)}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {
                "success": True,
                "order": _serialize_order(order),
                "transaction_id": txn.id,
                "checkout": init_info,
            },
            status=status.HTTP_201_CREATED,
        )


class SubscriptionOrderDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, order_id: int):
        order = (
            SubscriptionOrder.objects.using("default")
            .select_related("tenant")
            .filter(pk=order_id)
            .first()
        )
        if not order:
            return Response(
                {"success": False, "error": {"code": "ORDER_NOT_FOUND", "message": "Subscription order not found."}},
                status=status.HTTP_404_NOT_FOUND,
            )
        user = request.user
        if not isinstance(user, PlatformUser) and order.tenant.tenant_id != getattr(user, "tenant_id", None):
            return Response(
                {"success": False, "error": {"code": "CROSS_TENANT_ACCESS_DENIED", "message": "Access denied."}},
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response({"success": True, "order": _serialize_order(order)})


class VerifyRazorpayPaymentView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        data = request.data or {}
        actor = getattr(request.user, "username", None) or getattr(request.user, "email", None) or "RazorpayCheckout"
        expected_tid = None if isinstance(request.user, PlatformUser) else getattr(request.user, "tenant_id", None)
        try:
            order, lic = SaasBillingService.verify_and_settle_razorpay(
                razorpay_order_id=(data.get("razorpay_order_id") or "").strip(),
                razorpay_payment_id=(data.get("razorpay_payment_id") or "").strip(),
                razorpay_signature=(data.get("razorpay_signature") or "").strip(),
                upi_vpa=(data.get("upi_vpa") or "").strip(),
                payment_channel=(data.get("payment_channel") or "upi").strip(),
                actor=str(actor),
                expected_tenant_id=expected_tid,
            )
        except PopulateEngineError as exc:
            return Response(
                {"success": False, "error": {"code": exc.code, "message": exc.message}},
                status=exc.status_code,
            )

        return Response(
            {
                "success": True,
                "order_number": order.order_number,
                "status": order.status,
                "license_key": lic.license_key,
                "enabled_modules": lic.enabled_modules,
                "module_entitlements": lic.module_entitlements,
            }
        )


class RazorpayWebhookView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        raw_body = request.body or b""
        sig = request.META.get("HTTP_X_RAZORPAY_SIGNATURE", "")
        try:
            payload = json.loads(raw_body.decode("utf-8") or "{}")
        except Exception:
            return Response(
                {"success": False, "error": {"code": "INVALID_JSON", "message": "Invalid JSON webhook payload."}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            result = SaasBillingService.handle_razorpay_webhook(raw_body, sig, payload)
        except PopulateEngineError as exc:
            return Response(
                {"success": False, "error": {"code": exc.code, "message": exc.message}},
                status=exc.status_code,
            )
        return Response({"success": True, **result})
