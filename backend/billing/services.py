import datetime
from decimal import Decimal
import logging
from django.db import models, transaction
from django.db.models import Q, Max
from django.utils import timezone
from populate_core.registry import BaseService, register_service
from populate_core.response.exceptions import AuthorizationError, ValidationError, NotFoundError

logger = logging.getLogger("billing.services")


class _BillingTierGateMixin:
    feature_key: str | None = None

    def _check_tier(self, context):
        if self.feature_key:
            from control_plane.licensing import require_feature
            require_feature(context, "crm_billing", self.feature_key)

    def before_read(self, context, filters):
        self._check_tier(context)
        return super().before_read(context, filters)

    def before_create(self, context, data):
        self._check_tier(context)
        return data

    def before_update(self, context, instance, data):
        self._check_tier(context)
        return data

    def before_delete(self, context, instance):
        self._check_tier(context)


def _generate_sequential_number(model_cls, field_name: str, prefix: str, year: int = None) -> str:
    """
    Atomically generates a sequential YYYY-XXXX billing document number under a short DB lock.
    Prevents client-supplied document series spoofing and concurrent duplicate sequences.
    """
    yr = year or timezone.now().year
    base_prefix = f"{prefix}-{yr}-"
    with transaction.atomic():
        last_row = (
            model_cls.objects.select_for_update()
            .filter(**{f"{field_name}__startswith": base_prefix})
            .order_by("-id")
            .first()
        )
        if last_row and getattr(last_row, field_name, None):
            try:
                next_seq = int(str(getattr(last_row, field_name)).split("-")[-1]) + 1
            except Exception:
                next_seq = model_cls.objects.count() + 1
        else:
            next_seq = 1

        candidate = f"{base_prefix}{next_seq:04d}"
        while model_cls.objects.filter(**{field_name: candidate}).exists():
            next_seq += 1
            candidate = f"{base_prefix}{next_seq:04d}"
        return candidate


def _compute_quotation_totals(raw_items):
    """Deterministic line-item math for quotations (Rule §8 server-authoritative totals)."""
    items = list(raw_items or [])
    subtotal = Decimal('0.00')
    total_discount = Decimal('0.00')
    total_tax = Decimal('0.00')

    for item in items:
        qty = Decimal(str(item.get("quantity") or 1))
        unit_price = Decimal(str(item.get("unitPrice") or item.get("unit_price") or 0))
        disc_pct = Decimal(str(item.get("discount") or 0))
        tax_rate = Decimal(str(item.get("taxRate") or item.get("tax_rate") or 18))

        base_val = qty * unit_price
        disc_val = base_val * (disc_pct / Decimal('100.0'))
        taxable_val = base_val - disc_val
        tax_val = taxable_val * (tax_rate / Decimal('100.0'))
        line_tot = round(taxable_val + tax_val, 2)

        item["lineTotal"] = float(line_tot)
        subtotal += base_val
        total_discount += disc_val
        total_tax += tax_val

    return {
        "line_items": items,
        "subtotal": round(subtotal, 2),
        "total_discount": round(total_discount, 2),
        "total_tax": round(total_tax, 2),
        "grand_total": round(subtotal - total_discount + total_tax, 2),
    }


def _compute_invoice_totals(raw_items):
    """Deterministic line-item math for invoices (Rule §8 server-authoritative totals)."""
    items = list(raw_items or [])
    subtotal = Decimal('0.00')
    tax_amount = Decimal('0.00')
    discount_amount = Decimal('0.00')

    for item in items:
        qty = Decimal(str(item.get("quantity") or 1))
        unit_price = Decimal(str(item.get("unitPrice") or item.get("unit_price") or 0))
        disc = Decimal(str(item.get("discount") or 0))
        tax_rate = Decimal(str(item.get("taxRate") or item.get("tax_rate") or 18))

        amt = (qty * unit_price) - disc
        tax = amt * (tax_rate / Decimal('100.0'))
        item["amount"] = float(round(amt + tax, 2))

        subtotal += (qty * unit_price)
        discount_amount += disc
        tax_amount += tax

    tot = subtotal - discount_amount + tax_amount
    return {
        "line_items": items,
        "subtotal": round(subtotal, 2),
        "discount_amount": round(discount_amount, 2),
        "tax_amount": round(tax_amount, 2),
        "total_amount": round(tot, 2),
    }


def _assert_period_open(tx_date) -> None:
    if not tx_date:
        return
    from .models import PeriodClosure
    check_date = str(tx_date)[:10]
    if PeriodClosure.objects.filter(
        lifecycle_status=1,
        status="Closed",
        start_date__lte=check_date,
        end_date__gte=check_date,
    ).exists():
        raise ValidationError("Accounting period is closed for this date.", code="PERIOD_CLOSED")


# ============================================================================
# 1. QUOTATION SERVICE
# ============================================================================

@register_service("quotation")
class QuotationService(_BillingTierGateMixin, BaseService):
    feature_key = "quotations"
    def check_permission(self, context):
        if context.is_superadmin:
            return True

        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False

        # Defer read, create, update, delete to PolicyEngine (AccessPolicy & ABAC conditions)
        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return Q()

        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "quotation.read") or PolicyEngine.has_capability(context, "quotation.all"):
            return Q(lifecycle_status=1)

        # Standard sales representative: only quotes they prepared
        return Q(lifecycle_status=1, prepared_by=context.user)

    def before_create(self, context, data):
        from .models import Quotation

        if not data.get("client") and not data.get("client_id") and not data.get("clientId"):
            raise ValueError("client is required for quotation.")

        client_id = data.get("client") or data.get("client_id") or data.get("clientId")
        data["client_id"] = client_id if not hasattr(client_id, "id") else client_id.id

        # 1. Server-authoritative sequential quotation number: QUO-YYYY-XXXX
        data["quotation_number"] = _generate_sequential_number(Quotation, "quotation_number", "QUO")

        # 2. Line Items deterministic calculation
        totals = _compute_quotation_totals(data.get("line_items") or data.get("lineItems"))
        data.update(totals)

        data["prepared_by_id"] = getattr(context.user, "id", None)
        data["status"] = data.get("status", "Draft")
        data["meta_status"] = "active"
        data["revision_number"] = 1
        data["lifecycle_status"] = 1
        return data

    def before_update(self, context, instance, data):
        from .models import QuotationRevision

        # Never allow client updates to tamper with server-generated quotation_number
        data.pop("quotation_number", None)

        # Recalculate totals if line_items updated
        if "line_items" in data or "lineItems" in data:
            totals = _compute_quotation_totals(data.get("line_items") or data.get("lineItems"))
            data.update(totals)

        new_status = data.get("status")
        if new_status and new_status != instance.status:
            # If revision requested, snapshot current state and increment revision_number
            if new_status == "Revision Requested":
                QuotationRevision.objects.create(
                    quotation=instance,
                    revision_number=instance.revision_number,
                    snapshot={
                        "subtotal": float(instance.subtotal),
                        "total_tax": float(instance.total_tax),
                        "total_discount": float(instance.total_discount),
                        "grand_total": float(instance.grand_total),
                        "line_items": instance.line_items,
                        "status": instance.status,
                    },
                    changed_by=getattr(context.user, "id", None),
                    change_reason=data.get("change_reason") or "Revision requested"
                )
                data["revision_number"] = instance.revision_number + 1

            if new_status == "Internally Approved":
                data["approved_by_id"] = getattr(context.user, "id", None)

            # Record approval history entry
            history = list(instance.approval_history or [])
            history.append({
                "action": new_status,
                "by": getattr(context.user, "id", None),
                "at": timezone.now().isoformat(),
                "remarks": data.get("remarks", "")
            })
            data["approval_history"] = history

        return data


# ============================================================================
# 2. QUOTATION REVISION SERVICE (IMMUTABLE SNAPSHOTS)
# ============================================================================

@register_service("quotation_revision")
class QuotationRevisionService(_BillingTierGateMixin, BaseService):
    feature_key = "quote_revisions"
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_policy_scope(self, context):
        return Q(status=1)

    def before_create(self, context, data):
        from control_plane.licensing import require_feature
        require_feature(context, "crm_billing", "quote_revisions")
        return data


# ============================================================================
# 3. ORDER ACKNOWLEDGEMENT SERVICE (CONTRACT / OA)
# ============================================================================

@register_service("order_acknowledgement")
class OrderAcknowledgementService(_BillingTierGateMixin, BaseService):
    feature_key = "order_acknowledgements"
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "order_acknowledgement.read") or PolicyEngine.has_capability(context, "order_acknowledgement.all"):
            return Q(lifecycle_status=1)
        return Q(lifecycle_status=1, created_by=context.user)

    def before_create(self, context, data):
        from control_plane.licensing import require_feature
        require_feature(context, "crm_billing", "order_acknowledgements")
        from .models import OrderAcknowledgement

        if not data.get("client") and not data.get("client_id") and not data.get("clientId"):
            raise ValueError("client is required for order acknowledgement.")

        client_id = data.get("client") or data.get("client_id") or data.get("clientId")
        data["client_id"] = client_id if not hasattr(client_id, "id") else client_id.id

        # 1. Server-authoritative sequential OA number: OA-YYYY-XXXX
        data["order_number"] = _generate_sequential_number(OrderAcknowledgement, "order_number", "OA")

        # 2. Sum module values authoritatively on server
        modules = list(data.get("modules") or [])
        if modules:
            tot_val = sum(Decimal(str(m.get("agreedValue") or m.get("agreed_value") or 0)) for m in modules)
            data["total_order_value"] = round(tot_val, 2)

        data["sales_person_id"] = getattr(context.user, "id", None)
        data["status"] = data.get("status", "Pending Internal Approval")
        data["meta_status"] = "active"
        data["lifecycle_status"] = 1
        return data

    def before_update(self, context, instance, data):
        from control_plane.licensing import require_feature
        require_feature(context, "crm_billing", "order_acknowledgements")
        new_status = data.get("status")
        now = timezone.now()

        if new_status and new_status != instance.status:
            if new_status == "Completed":
                data["completed_by_id"] = getattr(context.user, "id", None)
                data["completed_at"] = now

        return data


# ============================================================================
# 4. INVOICE SERVICE
# ============================================================================

@register_service("invoice")
class InvoiceService(_BillingTierGateMixin, BaseService):
    feature_key = "invoices"
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "invoice.read") or PolicyEngine.has_capability(context, "invoice.all"):
            return Q(lifecycle_status=1)
        return Q(lifecycle_status=1, created_by=context.user)

    def before_create(self, context, data):
        from .models import Invoice

        if not data.get("client") and not data.get("client_id") and not data.get("clientId"):
            raise ValueError("client is required for invoice.")

        client_id = data.get("client") or data.get("client_id") or data.get("clientId")
        data["client_id"] = client_id if not hasattr(client_id, "id") else client_id.id

        if not data.get("due_date") and not data.get("dueDate"):
            raise ValueError("due_date is required for invoice.")
        data["due_date"] = data.get("due_date") or data.get("dueDate")
        _assert_period_open(data.get("invoice_date") or timezone.now().date())

        # 1. Server-authoritative sequential invoice number: INV-YYYY-XXXX
        data["invoice_number"] = _generate_sequential_number(Invoice, "invoice_number", "INV")

        # 2. Server-authoritative Line Items calculation
        totals = _compute_invoice_totals(data.get("line_items") or data.get("lineItems"))
        data.update(totals)
        data["paid_amount"] = Decimal('0.00')
        data["balance_due"] = totals["total_amount"]

        data["created_by_id"] = getattr(context.user, "id", None)
        data["status"] = data.get("status", "Draft")
        data["meta_status"] = "active"
        data["lifecycle_status"] = 1
        return data

    def before_update(self, context, instance, data):
        _assert_period_open(data.get("invoice_date") or getattr(instance, "invoice_date", None) or timezone.now().date())
        # Never allow client updates to tamper with server-generated invoice_number
        data.pop("invoice_number", None)

        # Once invoice is Paid or Cancelled, lock financial figures
        if instance.status in ("Paid", "Cancelled"):
            frozen = ["subtotal", "tax_amount", "discount_amount", "total_amount", "line_items", "lineItems"]
            for f in frozen:
                if f in data:
                    raise ValueError(f"Invoice #{instance.invoice_number} is {instance.status}. Figures are permanently locked.")

        # Recompute totals strictly from line_items if line items changed; otherwise preserve server total_amount
        if "line_items" in data or "lineItems" in data:
            totals = _compute_invoice_totals(data.get("line_items") or data.get("lineItems"))
            data.update(totals)
            total = totals["total_amount"]
        else:
            for server_field in ("subtotal", "tax_amount", "discount_amount", "total_amount"):
                data.pop(server_field, None)
            total = instance.total_amount

        paid = Decimal(str(data.get("paid_amount") if "paid_amount" in data else instance.paid_amount))
        bal = max(Decimal('0.00'), total - paid)
        data["balance_due"] = round(bal, 2)

        # Auto-update status based on balance
        if "paid_amount" in data:
            if bal == Decimal('0.00'):
                data["status"] = "Paid"
            elif paid > Decimal('0.00'):
                data["status"] = "Partially Paid"

        return data

    def after_update(self, context, instance):
        # When invoice is Issued, record a Debit in ClientLedger post-commit
        if instance.status == "Issued":
            from .models import ClientLedger

            def on_commit_invoice_issued():
                try:
                    already_posted = ClientLedger.objects.filter(
                        reference_model="invoices",
                        reference_id=instance.id
                    ).exists()
                    if not already_posted:
                        last_entry = ClientLedger.objects.filter(client=instance.client).order_by("-date", "-id").first()
                        last_bal = last_entry.running_balance if last_entry else Decimal('0.00')
                        new_bal = last_bal - instance.total_amount

                        ClientLedger.objects.create(
                            client=instance.client,
                            type="Debit",
                            amount=instance.total_amount,
                            running_balance=new_bal,
                            reference_model="invoices",
                            reference_id=instance.id,
                            description=f"Invoice #{instance.invoice_number} issued",
                            entry_by=getattr(context.user, "id", None),
                            status=1
                        )
                except Exception as e:
                    logger.error(f"[InvoiceService] Failed to post client ledger for invoice {instance.invoice_number}: {e}")

            transaction.on_commit(on_commit_invoice_issued)

        return instance


# ============================================================================
# 5. PAYMENT SERVICE (CLIENT PAYMENT RECEIPT)
# ============================================================================

@register_service("payment")
class PaymentService(_BillingTierGateMixin, BaseService):
    feature_key = "payment_receipts"
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "payment.read") or PolicyEngine.has_capability(context, "payment.all"):
            return Q(lifecycle_status=1)
        return Q(lifecycle_status=1, received_by=context.user)

    def before_create(self, context, data):
        client_id = data.get("client") or data.get("client_id") or data.get("clientId")
        if not client_id:
            raise ValueError("client is required for payment.")
        data["client_id"] = client_id if not hasattr(client_id, "id") else client_id.id

        amt = Decimal(str(data.get("amount") or 0))
        if amt <= Decimal('0.00'):
            raise ValueError("Payment amount must be greater than zero.")

        data["amount"] = round(amt, 2)
        _assert_period_open(data.get("payment_date") or data.get("paymentDate") or timezone.now().date())
        data["payment_date"] = data.get("payment_date") or data.get("paymentDate") or timezone.now().date()
        data["created_by_id"] = getattr(context.user, "id", None)
        data["status"] = data.get("status", "Confirmed")
        data["lifecycle_status"] = 1
        return data

    def after_create(self, context, instance):
        if instance.status == "Confirmed":
            from .models import Invoice, ClientLedger

            # 1. Reconcile against Invoice atomically under row lock to prevent concurrent lost updates
            if instance.invoice_id:
                with transaction.atomic():
                    inv = Invoice.objects.select_for_update().get(id=instance.invoice_id)
                    new_paid = inv.paid_amount + instance.amount
                    inv.paid_amount = round(new_paid, 2)
                    inv.balance_due = max(Decimal('0.00'), inv.total_amount - new_paid)
                    inv.status = "Paid" if inv.balance_due == Decimal('0.00') else "Partially Paid"
                    inv.save(update_fields=["paid_amount", "balance_due", "status", "updated_at"])

            # 2. Append Credit entry to ClientLedger post-commit
            def on_commit_payment_credit():
                try:
                    last_entry = ClientLedger.objects.filter(client=instance.client).order_by("-date", "-id").first()
                    last_bal = last_entry.running_balance if last_entry else Decimal('0.00')
                    new_bal = last_bal + instance.amount

                    ClientLedger.objects.create(
                        client=instance.client,
                        type="Credit",
                        amount=instance.amount,
                        running_balance=new_bal,
                        reference_model="payments",
                        reference_id=instance.id,
                        description=f"Payment received (Ref: {instance.reference_no or 'N/A'})",
                        entry_by=getattr(context.user, "id", None),
                        status=1
                    )
                except Exception as e:
                    logger.error(f"[PaymentService] Failed to post ledger for payment #{instance.id}: {e}")

            transaction.on_commit(on_commit_payment_credit)

        return instance


# ============================================================================
# 6. PAYMENT JOURNAL SERVICE (RECEIPT VOUCHERS)
# ============================================================================

@register_service("payment_journal")
class PaymentJournalService(_BillingTierGateMixin, BaseService):
    feature_key = "payment_journals"
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "payment_journal.read") or PolicyEngine.has_capability(context, "payment_journal.all"):
            return Q(lifecycle_status=1)
        return Q(lifecycle_status=1, received_by=context.user)

    def before_create(self, context, data):
        from control_plane.licensing import require_feature
        require_feature(context, "crm_billing", "payment_journals")
        from .models import PaymentJournal

        client_id = data.get("client") or data.get("client_id") or data.get("clientId")
        if not client_id:
            raise ValueError("client is required for payment journal.")
        data["client_id"] = client_id if not hasattr(client_id, "id") else client_id.id

        now = timezone.now()

        # Server-authoritative receipt number: RCT-YYYY-XXXX
        data["receipt_number"] = _generate_sequential_number(PaymentJournal, "receipt_number", "RCT", year=now.year)

        amt = Decimal(str(data.get("amount") or 0))
        data["amount"] = round(amt, 2)
        data["payment_date"] = data.get("payment_date") or data.get("paymentDate") or now.date()
        _assert_period_open(data["payment_date"])
        data["received_by_id"] = getattr(context.user, "id", None)
        data["status"] = data.get("status", "Draft")
        data["meta_status"] = "active"
        data["lifecycle_status"] = 1
        return data

    def before_update(self, context, instance, data):
        from control_plane.licensing import require_feature
        require_feature(context, "crm_billing", "payment_journals")
        new_status = data.get("status")
        if new_status and new_status != instance.status:
            if new_status == "Verified":
                data["verified_by_id"] = getattr(context.user, "id", None)
        return data


# ============================================================================
# 7. CLIENT LEDGER SERVICE (IMMUTABLE AUDIT LEDGER)
# ============================================================================

@register_service("client_ledger")
class ClientLedgerService(_BillingTierGateMixin, BaseService):
    feature_key = "client_ledger"
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        # Direct mutation blocked - ledger is append-only from invoice/payment services
        if context.action in ("read", "report", "statistics", "aggregate"):
            return None
        raise AuthorizationError("Direct modification of client ledger is prohibited. Entries are generated via accounting transactions.")

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "client_ledger.read") or PolicyEngine.has_capability(context, "client_ledger.all"):
            return Q(status=1)
        return Q(pk__in=[])


# ============================================================================
# 8. PERIOD CLOSURE SERVICE (ACCOUNTING PERIOD LOCK)
# ============================================================================

@register_service("period_closure")
class PeriodClosureService(_BillingTierGateMixin, BaseService):
    feature_key = "period_closure"
    def check_permission(self, context):
        if context.is_superadmin:
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "period_closure.read") or PolicyEngine.has_capability(context, "period_closure.all"):
            return Q(lifecycle_status=1)
        return Q(pk__in=[])

    def before_create(self, context, data):
        from control_plane.licensing import require_feature
        require_feature(context, "crm_billing", "period_closure")
        from .models import PeriodClosure

        start_date = data.get("start_date") or data.get("startDate")
        end_date = data.get("end_date") or data.get("endDate")

        if not start_date or not end_date:
            raise ValueError("start_date and end_date are required for period closure.")

        if str(end_date) < str(start_date):
            raise ValueError("end_date cannot be earlier than start_date.")

        # Prevent overlapping period closures
        overlapping = PeriodClosure.objects.filter(
            lifecycle_status=1,
            start_date__lte=end_date,
            end_date__gte=start_date
        ).exists()

        if overlapping:
            raise ValueError("Period closure dates overlap with an existing period closure.")

        data["start_date"] = start_date
        data["end_date"] = end_date
        data["created_by_id"] = context.user.id
        data["status"] = data.get("status", "Open")
        data["lifecycle_status"] = 1
        return data

    def before_update(self, context, instance, data):
        from control_plane.licensing import require_feature
        require_feature(context, "crm_billing", "period_closure")
        new_status = data.get("status")
        now = timezone.now()

        if new_status and new_status != instance.status:
            if new_status == "Closed":
                data["closed_by_id"] = getattr(context.user, "id", None)
                data["closed_at"] = now
            elif new_status == "Reopened":
                data["reopened_by_id"] = getattr(context.user, "id", None)
                data["reopened_at"] = now

        return data

