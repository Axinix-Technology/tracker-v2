from django.urls import path

from saas_billing.views import (
    BillingQuoteView,
    RazorpayWebhookView,
    SubscriptionOrderCreateView,
    SubscriptionOrderDetailView,
    VerifyRazorpayPaymentView,
)

urlpatterns = [
    path("quote/", BillingQuoteView.as_view(), name="saas-billing-quote"),
    path("orders/", SubscriptionOrderCreateView.as_view(), name="saas-billing-create-order"),
    path("orders/<int:order_id>/", SubscriptionOrderDetailView.as_view(), name="saas-billing-order-detail"),
    path("orders/verify-razorpay/", VerifyRazorpayPaymentView.as_view(), name="saas-billing-verify-razorpay"),
    path("webhooks/razorpay/", RazorpayWebhookView.as_view(), name="saas-billing-razorpay-webhook"),
]
