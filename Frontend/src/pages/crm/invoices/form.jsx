import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import FormPageLayout from "@components/Forms/FormPageLayout";
import PageLoader from "@components/Common/PageLoader";
import { Plus, Trash2, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import { formatDisplayCurrency, getUserFriendlyError } from "@utils/formatters";

const fmtCurrency = (n) => formatDisplayCurrency(n, "INR", 0);

const CRMInvoiceFormPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const backTo = searchParams.get("backTo") || "/crm/invoices";

  const [clients, setClients] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    clientId: "",
    contractId: "",
    issueDate: new Date().toISOString().split("T")[0],
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    status: "Draft",
    discountAmount: 0,
    notes: "",
    terms: "",
    lineItems: [
      { description: "", quantity: 1, unitPrice: 0, taxRate: 18, discount: 0, amount: 0 }
    ]
  });

  useEffect(() => {
    const fetchLookups = async () => {
      try {
        setLoading(true);
        const [clientsRes, ordersRes] = await Promise.all([
          axiosInstance.post("/populate/read/clients", { limit: 1000, select: "name _id Status" }),
          axiosInstance.post("/populate/read/order_acknowledgements", {
            limit: 1000,
            select: "orderNumber totalOrderValue clientId"
          })
        ]);
        setClients(clientsRes.data?.data || []);
        setOrders(ordersRes.data?.data || []);
      } catch (err) {
        toast.error(getUserFriendlyError(err, "Failed to load invoice references"));
      } finally {
        setLoading(false);
      }
    };
    fetchLookups();
  }, []);

  const handleAddLineItem = () => {
    setFormData((prev) => ({
      ...prev,
      lineItems: [
        ...prev.lineItems,
        { description: "", quantity: 1, unitPrice: 0, taxRate: 18, discount: 0, amount: 0 }
      ]
    }));
  };

  const handleRemoveLineItem = (index) => {
    setFormData((prev) => ({
      ...prev,
      lineItems: prev.lineItems.filter((_, i) => i !== index)
    }));
  };

  const handleLineItemChange = (index, field, value) => {
    setFormData((prev) => ({
      ...prev,
      lineItems: prev.lineItems.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    }));
  };

  const computedTotals = useMemo(() => {
    let subtotal = 0;
    let totalTax = 0;

    formData.lineItems.forEach((item) => {
      const qty = Number(item.quantity) || 1;
      const rate = Number(item.unitPrice) || 0;
      const taxRate = Number(item.taxRate) || 0;
      const disc = Number(item.discount) || 0;

      const base = qty * rate;
      const afterDisc = base - (base * disc) / 100;
      const tax = (afterDisc * taxRate) / 100;

      subtotal += afterDisc;
      totalTax += tax;
    });

    const discount = Number(formData.discountAmount) || 0;
    const grandTotal = subtotal + totalTax - discount;

    return { subtotal, totalTax, grandTotal };
  }, [formData.lineItems, formData.discountAmount]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.clientId) {
      toast.error("Please select a client account");
      return;
    }
    if (formData.lineItems.length === 0 || formData.lineItems.some((i) => !i.description.trim() || Number(i.unitPrice) <= 0)) {
      toast.error("Please provide valid line item descriptions and positive unit prices");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        ...formData,
        discountAmount: Number(formData.discountAmount) || 0,
        lineItems: formData.lineItems.map((item) => ({
          ...item,
          quantity: Number(item.quantity) || 1,
          unitPrice: Number(item.unitPrice) || 0,
          taxRate: Number(item.taxRate) || 0,
          discount: Number(item.discount) || 0
        }))
      };

      const res = await axiosInstance.post("/populate/create/invoices", payload);
      if (res.data?.success) {
        toast.success(
          formData.status === "Issued"
            ? "Tax Invoice Issued & Posted to Client Ledger!"
            : "Invoice Draft Created"
        );
        navigate(backTo);
      }
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to create invoice"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageLoader />;

  return (
    <FormPageLayout
      title="Issue Tax Invoice"
      subtitle="Create a draft invoice or post directly to client accounts receivable."
      backTo={backTo}
      maxWidth="max-w-4xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex justify-end">
          <span className="text-[11px] text-ink-muted">
            <span className="text-rose-500 font-bold">*</span> Required
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="inv-client" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Client Account <span className="text-rose-500">*</span>
            </label>
            <select
              id="inv-client"
              required
              value={formData.clientId}
              onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
              className="lmx-input mt-1"
            >
              <option value="">Select customer account...</option>
              {clients.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="inv-contract" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Contract / OA Link
            </label>
            <select
              id="inv-contract"
              value={formData.contractId}
              onChange={(e) => setFormData({ ...formData, contractId: e.target.value })}
              className="lmx-input mt-1"
            >
              <option value="">Direct invoice (no order acknowledgement linked)</option>
              {orders.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.orderNumber} — {fmtCurrency(o.totalOrderValue || 0)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="inv-issue-date" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Issue Date <span className="text-rose-500">*</span>
            </label>
            <input
              id="inv-issue-date"
              type="date"
              required
              value={formData.issueDate}
              onChange={(e) => setFormData({ ...formData, issueDate: e.target.value })}
              className="lmx-input mt-1"
            />
          </div>

          <div>
            <label htmlFor="inv-due-date" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Payment Due Date <span className="text-rose-500">*</span>
            </label>
            <input
              id="inv-due-date"
              type="date"
              required
              value={formData.dueDate}
              onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
              className="lmx-input mt-1"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="inv-status" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Invoice Status
            </label>
            <select
              id="inv-status"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              className="lmx-input mt-1"
            >
              <option value="Draft">Draft (Save without ledger posting)</option>
              <option value="Issued">Issued (Post AR Credit immediately to Client Ledger)</option>
            </select>
          </div>
        </div>

        <div className="border-t border-hairline pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-ink uppercase tracking-wider">
              Line Items <span className="text-rose-500">*</span>
            </h2>
            <button
              type="button"
              onClick={handleAddLineItem}
              className="text-xs font-semibold text-brand hover:underline flex items-center gap-1"
            >
              <Plus size={14} /> Add Item
            </button>
          </div>

          <div className="space-y-2">
            {formData.lineItems.map((item, idx) => (
              <div key={idx} className="p-3 bg-surface-1 rounded-tracker-md border border-hairline-soft space-y-2">
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <label htmlFor={`inv-item-desc-${idx}`} className="sr-only">
                      Item or service description
                    </label>
                    <input
                      id={`inv-item-desc-${idx}`}
                      type="text"
                      placeholder="Enter item or service description *"
                      value={item.description}
                      onChange={(e) => handleLineItemChange(idx, "description", e.target.value)}
                      className="lmx-input w-full"
                      required
                    />
                  </div>
                  {formData.lineItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveLineItem(idx)}
                      className="p-2 text-rose-500 hover:bg-rose-500/10 rounded"
                      aria-label={`Remove line item ${idx + 1}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <label htmlFor={`inv-item-qty-${idx}`} className="text-[10px] text-ink-subtle uppercase">Qty</label>
                    <input
                      id={`inv-item-qty-${idx}`}
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) => handleLineItemChange(idx, "quantity", e.target.value)}
                      className="lmx-input mt-0.5"
                    />
                  </div>
                  <div>
                    <label htmlFor={`inv-item-price-${idx}`} className="text-[10px] text-ink-subtle uppercase">Unit Price (INR)</label>
                    <input
                      id={`inv-item-price-${idx}`}
                      type="number"
                      min="0"
                      value={item.unitPrice}
                      onChange={(e) => handleLineItemChange(idx, "unitPrice", e.target.value)}
                      className="lmx-input mt-0.5"
                    />
                  </div>
                  <div>
                    <label htmlFor={`inv-item-tax-${idx}`} className="text-[10px] text-ink-subtle uppercase">Tax (%)</label>
                    <input
                      id={`inv-item-tax-${idx}`}
                      type="number"
                      min="0"
                      value={item.taxRate}
                      onChange={(e) => handleLineItemChange(idx, "taxRate", e.target.value)}
                      className="lmx-input mt-0.5"
                    />
                  </div>
                  <div>
                    <label htmlFor={`inv-item-disc-${idx}`} className="text-[10px] text-ink-subtle uppercase">Disc (%)</label>
                    <input
                      id={`inv-item-disc-${idx}`}
                      type="number"
                      min="0"
                      value={item.discount}
                      onChange={(e) => handleLineItemChange(idx, "discount", e.target.value)}
                      className="lmx-input mt-0.5"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-surface-2 p-3 rounded-tracker-md text-right space-y-1 text-xs">
            <p>Subtotal: <span className="font-semibold">{fmtCurrency(computedTotals.subtotal)}</span></p>
            <p>GST / Tax: <span className="font-semibold">{fmtCurrency(computedTotals.totalTax)}</span></p>
            <p className="text-sm font-bold text-ink">
              Estimated Total: <span className="text-emerald-600">{fmtCurrency(computedTotals.grandTotal)}</span>
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-hairline">
          <button
            type="button"
            onClick={() => navigate(backTo)}
            className="tracker-btn-secondary px-5"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="tracker-btn-brand px-6 flex items-center gap-2"
          >
            <CheckCircle2 size={16} />
            <span>{saving ? "Processing..." : (formData.status === "Issued" ? "Issue & Post to Ledger" : "Save Draft")}</span>
          </button>
        </div>
      </form>
    </FormPageLayout>
  );
};

export default CRMInvoiceFormPage;
