import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  CreditCard,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  AlertCircle,
} from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { useTenant } from "../../context/TenantContext";

const MODULES = [
  { id: "attendance", label: "Attendance & Leave" },
  { id: "tasks", label: "Tasks & Project Sprints" },
];

const TIERS = [
  { id: "standard", label: "Standard" },
  { id: "professional", label: "Professional" },
  { id: "scale", label: "Scale" },
  { id: "growth", label: "Growth" },
];

const CYCLES = [
  { days: 30, label: "30 Days (Monthly)" },
  { days: 180, label: "180 Days (Half-Yearly)" },
  { days: 365, label: "365 Days (Annual)" },
];

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function RazorpaySubscriptionCheckout() {
  const { tenantId, enabledModules = [], moduleEntitlements = {}, updateTenantState } = useTenant();

  const [moduleId, setModuleId] = useState("tasks");
  const [tier, setTier] = useState("professional");
  const [seats, setSeats] = useState(25);
  const [billingCycleDays, setBillingCycleDays] = useState(30);
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [upiVpa, setUpiVpa] = useState("");
  const [includeSetupFee, setIncludeSetupFee] = useState(true);

  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fetchQuote = useCallback(async () => {
    setQuoteLoading(true);
    setQuoteError("");
    try {
      const res = await axiosInstance.post("/platform/billing/quote/", {
        module_id: moduleId,
        tier,
        seats: Math.max(1, Number(seats) || 25),
        billing_cycle_days: Number(billingCycleDays),
        include_setup_fee: includeSetupFee,
      });
      setQuote(res.data?.quote || null);
    } catch (err) {
      setQuote(null);
      setQuoteError(err?.response?.data?.error?.message || "Unable to calculate quote.");
    } finally {
      setQuoteLoading(false);
    }
  }, [moduleId, tier, seats, billingCycleDays, includeSetupFee]);

  const fetchOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const res = await axiosInstance.get("/platform/billing/orders/");
      setOrders(Array.isArray(res.data?.orders) ? res.data.orders : []);
    } catch {
      setOrders([]);
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQuote();
  }, [fetchQuote]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!moduleId || !tier || !seats || Number(seats) < 1) {
      toast.error("Please enter valid module, tier, and seat count.");
      return;
    }
    setSubmitting(true);
    try {
      const orderRes = await axiosInstance.post("/platform/billing/orders/", {
        tenant_id: tenantId,
        module_id: moduleId,
        tier,
        seats: Number(seats),
        billing_cycle_days: Number(billingCycleDays),
        include_setup_fee: includeSetupFee,
        payment_method: paymentMethod,
        upi_vpa: upiVpa.trim(),
      });

      const { order, checkout } = orderRes.data || {};
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        toast.error("Razorpay Checkout script failed to load. Check network access.");
        await fetchOrders();
        return;
      }

      const rzp = new window.Razorpay({
        key: checkout.key_id,
        amount: checkout.amount_paise,
        currency: checkout.currency || "INR",
        name: "Workhub ERP",
        description: `${order.module_id} (${order.tier}) — ${order.invoice_number}`,
        order_id: checkout.gateway_order_id,
        prefill: upiVpa.trim() ? { vpa: upiVpa.trim() } : undefined,
        method: {
          upi: true,
          card: paymentMethod === "RAZORPAY",
          netbanking: paymentMethod === "RAZORPAY",
          wallet: paymentMethod === "RAZORPAY",
        },
        handler: async (response) => {
          try {
            const verifyRes = await axiosInstance.post("/platform/billing/orders/verify-razorpay/", {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              upi_vpa: upiVpa.trim(),
              payment_channel: paymentMethod === "UPI" ? "upi" : "razorpay",
            });
            if (verifyRes.data?.success) {
              updateTenantState?.({
                enabledModules: verifyRes.data.enabled_modules,
                moduleEntitlements: verifyRes.data.module_entitlements,
              });
              toast.success(`Subscription activated (${verifyRes.data.order_number}).`);
              fetchOrders();
            }
          } catch (verifyErr) {
            toast.error(verifyErr?.response?.data?.error?.message || "Payment verification failed.");
          }
        },
        modal: {
          ondismiss: () => {
            fetchOrders();
          },
        },
      });
      rzp.open();
    } catch (err) {
      toast.error(err?.response?.data?.error?.message || "Could not initiate Razorpay order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 text-[var(--tracker-ink)]">
      {/* Compact Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--tracker-border)] pb-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Subscription &amp; UPI Billing</h1>
          <p className="text-xs text-[var(--tracker-ink-muted)]">
            Active modules:{" "}
            {enabledModules.length > 0
              ? enabledModules.map((m) => `${m} (${moduleEntitlements?.[m]?.tier || "standard"})`).join(", ")
              : "Core only"}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] px-2.5 py-1 text-xs font-medium text-[var(--tracker-ink-muted)]">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand-solid)]" />
          Razorpay &amp; UPI Verified
        </span>
      </div>

      {/* Main Grid: Configuration Form + Server Quote Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <form
          onSubmit={handleCheckout}
          className="lg:col-span-7 rounded-lg border border-[var(--tracker-border)] bg-[var(--tracker-surface)] p-4 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Configure Module Plan</h2>
            <span className="text-[11px] text-[var(--tracker-ink-muted)]">* Required</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="font-medium text-[var(--tracker-ink-muted)]">Module *</span>
              <select
                value={moduleId}
                onChange={(e) => setModuleId(e.target.value)}
                required
                className="mt-1 w-full rounded-md border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] px-2.5 py-1.5 text-xs focus:border-[var(--tracker-border-focus)] focus:outline-none"
              >
                {MODULES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs">
              <span className="font-medium text-[var(--tracker-ink-muted)]">Tier *</span>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value)}
                required
                className="mt-1 w-full rounded-md border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] px-2.5 py-1.5 text-xs focus:border-[var(--tracker-border-focus)] focus:outline-none"
              >
                {TIERS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs">
              <span className="font-medium text-[var(--tracker-ink-muted)]">Employee Seats *</span>
              <input
                type="number"
                min={1}
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                placeholder="Enter total employee seats"
                required
                className="mt-1 w-full rounded-md border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] px-2.5 py-1.5 text-xs focus:border-[var(--tracker-border-focus)] focus:outline-none"
              />
            </label>

            <label className="block text-xs">
              <span className="font-medium text-[var(--tracker-ink-muted)]">Billing Cycle *</span>
              <select
                value={billingCycleDays}
                onChange={(e) => setBillingCycleDays(Number(e.target.value))}
                required
                className="mt-1 w-full rounded-md border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] px-2.5 py-1.5 text-xs focus:border-[var(--tracker-border-focus)] focus:outline-none"
              >
                {CYCLES.map((c) => (
                  <option key={c.days} value={c.days}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="text-xs">
              <span className="font-medium text-[var(--tracker-ink-muted)]">Payment Method *</span>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("UPI")}
                  className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                    paymentMethod === "UPI"
                      ? "border-[var(--brand-solid)] bg-[var(--tracker-surface-chip)] text-[var(--brand-solid)]"
                      : "border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] text-[var(--tracker-ink-muted)]"
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  UPI Instant
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("RAZORPAY")}
                  className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                    paymentMethod === "RAZORPAY"
                      ? "border-[var(--brand-solid)] bg-[var(--tracker-surface-chip)] text-[var(--brand-solid)]"
                      : "border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] text-[var(--tracker-ink-muted)]"
                  }`}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Cards / Netbanking
                </button>
              </div>
            </div>

            <label className="block text-xs">
              <span className="font-medium text-[var(--tracker-ink-muted)]">UPI ID (Optional)</span>
              <input
                type="text"
                value={upiVpa}
                onChange={(e) => setUpiVpa(e.target.value)}
                placeholder="Enter UPI ID (optional)"
                className="mt-1 w-full rounded-md border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] px-2.5 py-1.5 text-xs focus:border-[var(--tracker-border-focus)] focus:outline-none"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[var(--tracker-ink-muted)]">
            <input
              type="checkbox"
              checked={includeSetupFee}
              onChange={(e) => setIncludeSetupFee(e.target.checked)}
              className="rounded border-[var(--tracker-border)]"
            />
            Include one-time onboarding &amp; setup fee (INR 4,999)
          </label>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting || quoteLoading || !quote}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand-solid)] px-3.5 py-2 text-xs font-semibold text-[var(--tracker-on-brand)] transition active:scale-[0.98] disabled:opacity-50"
            >
              <IndianRupee className="h-3.5 w-3.5" />
              {submitting ? "Opening Razorpay..." : "Pay via Razorpay / UPI"}
            </button>
          </div>
        </form>

        {/* Authoritative Server Quote Breakdown */}
        <div className="lg:col-span-5 rounded-lg border border-[var(--tracker-border)] bg-[var(--tracker-surface)] p-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-[var(--tracker-border-soft)] pb-2">
            <h2 className="text-sm font-semibold">Invoice Summary (INR)</h2>
            {quoteLoading && <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--tracker-ink-muted)]" />}
          </div>

          {quoteError ? (
            <div className="mt-3 flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-2.5 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{quoteError}</span>
            </div>
          ) : quote ? (
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-[var(--tracker-ink-muted)]">Base slab ({quote.base_seats} seats)</dt>
                <dd className="font-medium">₹{quote.base_price_inr}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--tracker-ink-muted)]">Extra seats ({quote.extra_seats})</dt>
                <dd className="font-medium">₹{quote.extra_seat_price_inr}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--tracker-ink-muted)]">Setup fee</dt>
                <dd className="font-medium">₹{quote.setup_fee_inr}</dd>
              </div>
              <div className="flex justify-between border-t border-[var(--tracker-border-soft)] pt-2">
                <dt className="text-[var(--tracker-ink-muted)]">Subtotal</dt>
                <dd className="font-medium">₹{quote.subtotal_inr}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--tracker-ink-muted)]">GST (18%)</dt>
                <dd className="font-medium">₹{quote.gst_inr}</dd>
              </div>
              <div className="flex justify-between border-t border-[var(--tracker-border)] pt-2 text-sm font-semibold">
                <dt>Total Payable</dt>
                <dd className="text-[var(--brand-solid)]">₹{quote.total_inr}</dd>
              </div>
            </dl>
          ) : null}
        </div>
      </div>

      {/* Order & Invoice History */}
      <div className="rounded-lg border border-[var(--tracker-border)] bg-[var(--tracker-surface)] p-4 shadow-sm">
        <div className="flex items-center justify-between pb-2">
          <h2 className="text-sm font-semibold">Subscription Orders &amp; Invoices</h2>
          <button
            type="button"
            onClick={fetchOrders}
            disabled={ordersLoading}
            className="inline-flex items-center gap-1 rounded border border-[var(--tracker-border)] px-2 py-1 text-[11px] font-medium text-[var(--tracker-ink-muted)] hover:bg-[var(--tracker-surface-1)]"
          >
            <RefreshCw className={`h-3 w-3 ${ordersLoading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--tracker-border)] text-[var(--tracker-ink-muted)]">
                <th className="py-1.5 pr-3 font-medium">Order</th>
                <th className="py-1.5 pr-3 font-medium">Invoice</th>
                <th className="py-1.5 pr-3 font-medium">Module / Tier</th>
                <th className="py-1.5 pr-3 font-medium">Method</th>
                <th className="py-1.5 pr-3 font-medium">Total</th>
                <th className="py-1.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-3 text-center text-[var(--tracker-ink-muted)]">
                    No subscription orders yet.
                  </td>
                </tr>
              ) : (
                orders.map((ord) => (
                  <tr
                    key={ord.id}
                    className="border-b border-[var(--tracker-border-soft)] transition hover:bg-[var(--tracker-surface-1)]"
                  >
                    <td className="py-1.5 pr-3 font-mono text-[11px]">{ord.order_number}</td>
                    <td className="py-1.5 pr-3 font-mono text-[11px]">{ord.invoice_number}</td>
                    <td className="py-1.5 pr-3 capitalize">
                      {ord.module_id} · {ord.tier} ({ord.seats} seats)
                    </td>
                    <td className="py-1.5 pr-3">{ord.payment_method}</td>
                    <td className="py-1.5 pr-3 font-medium">₹{ord.total_inr}</td>
                    <td className="py-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          ord.status === "Confirmed"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                        }`}
                      >
                        {ord.status === "Confirmed" && <CheckCircle2 className="h-3 w-3" />}
                        {ord.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
