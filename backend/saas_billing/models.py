from django.db import models
from populate_core.registry import register_model

from control_plane.models import Tenant


@register_model(
    "subscription_order",
    table_type="system",
    aliases=["subscription_orders"],
    search_fields=["order_number", "invoice_number", "module_id", "tier", "status"],
    status_field="status",
    public_fields=[],
)
class SubscriptionOrder(models.Model):
    order_number = models.CharField(max_length=64, unique=True, db_index=True)
    invoice_number = models.CharField(max_length=64, unique=True, db_index=True)
    tenant = models.ForeignKey(
        Tenant,
        on_delete=models.CASCADE,
        related_name="subscription_orders",
        db_index=True,
    )
    module_id = models.CharField(max_length=64, db_index=True)
    tier = models.CharField(max_length=32, default="standard")
    seats = models.PositiveIntegerField(default=25)
    billing_cycle_days = models.PositiveIntegerField(default=30)
    include_setup_fee = models.BooleanField(default=True)
    currency = models.CharField(max_length=8, default="INR")
    subtotal_inr = models.DecimalField(max_digits=12, decimal_places=2)
    gst_inr = models.DecimalField(max_digits=12, decimal_places=2)
    total_inr = models.DecimalField(max_digits=12, decimal_places=2)
    payment_method = models.CharField(max_length=32, default="RAZORPAY", db_index=True)
    gateway_order_id = models.CharField(max_length=128, blank=True, default="", db_index=True)
    status = models.CharField(max_length=32, default="Pending", db_index=True)
    notes = models.TextField(blank=True, default="")
    confirmed_by = models.CharField(max_length=128, blank=True, default="")
    confirmed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "saas_billing_subscription_orders"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.order_number} ({self.tenant.tenant_id}: {self.module_id}/{self.tier} [{self.status}])"


@register_model(
    "payment_transaction",
    table_type="system",
    aliases=["payment_transactions"],
    search_fields=["reference_no", "payment_method", "status", "idempotency_key"],
    status_field="status",
    public_fields=[],
)
class PaymentTransaction(models.Model):
    order = models.ForeignKey(
        SubscriptionOrder,
        on_delete=models.CASCADE,
        related_name="transactions",
        db_index=True,
    )
    payment_method = models.CharField(max_length=32, default="RAZORPAY")
    gateway_payment_id = models.CharField(max_length=128, blank=True, default="", db_index=True)
    upi_vpa = models.CharField(max_length=128, blank=True, default="")
    reference_no = models.CharField(max_length=128, blank=True, default="")
    amount_inr = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=32, default="Pending", db_index=True)
    idempotency_key = models.CharField(max_length=128, unique=True)
    metadata = models.JSONField(default=dict)
    settled_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "saas_billing_payment_transactions"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Txn[{self.payment_method}] {self.order.order_number} ({self.status})"
