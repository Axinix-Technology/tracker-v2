import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import FormPageLayout from "@components/Forms/FormPageLayout";
import PageLoader from "@components/Common/PageLoader";
import { DataStateView } from "@components/ui";
import SearchableDropdown from "@components/Common/SearchableDropdown";
import toast from "react-hot-toast";
import { getUserFriendlyError } from "@utils/formatters";

const AssetInvoiceFormPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const backTo = searchParams.get("backTo") || "/assets/invoices";

  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [purchaseId, setPurchaseId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split("T")[0]);
  const [dueDate, setDueDate] = useState("");
  const [subTotal, setSubTotal] = useState("");
  const [taxAmount, setTaxAmount] = useState("0");
  const [totalAmount, setTotalAmount] = useState("");
  const [status, setStatus] = useState("Pending");
  const [submitting, setSubmitting] = useState(false);

  const fetchPurchaseOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await axiosInstance.post("/populate/read/assets_purchases", {
        limit: 1000,
        populateFields: { vendorId: "name" }
      });
      const activePOs = (res.data?.data || []).filter((po) =>
        ["Approved", "Received", "Pending Approval"].includes(po.status)
      );
      setPurchaseOrders(activePOs);
      if (activePOs.length === 0) {
        setError("No Approved, Received, or Pending Approval purchase orders available to invoice.");
      }
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load purchase orders.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPurchaseOrders();
  }, [fetchPurchaseOrders]);

  const handlePoChange = (id) => {
    setPurchaseId(id);
    const po = purchaseOrders.find((p) => p._id === id);
    if (po) {
      setSubTotal(po.totalAmount ? String(po.totalAmount) : "");
      setTotalAmount(po.totalAmount ? String(po.totalAmount) : "");
    }
  };

  const calculateTotal = (sub, tax) => {
    const s = Number(sub) || 0;
    const t = Number(tax) || 0;
    setTotalAmount(String(s + t));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!purchaseId || !invoiceNumber.trim() || !invoiceDate || !dueDate || !subTotal || !totalAmount) {
      toast.error("Please fill in all required fields.");
      return;
    }

    setSubmitting(true);
    const payload = {
      purchaseId,
      invoiceNumber: invoiceNumber.trim(),
      invoiceDate,
      dueDate,
      subTotal: Number(subTotal),
      taxAmount: Number(taxAmount) || 0,
      totalAmount: Number(totalAmount),
      status
    };

    try {
      await axiosInstance.post("/populate/create/assets_invoices", payload);
      toast.success("Invoice recorded successfully");
      navigate(backTo);
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to record invoice."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader />;

  if (error) {
    return (
      <FormPageLayout title="Record Vendor Invoice Bill" backTo={backTo} maxWidth="max-w-2xl">
        <DataStateView error={error} onRetry={fetchPurchaseOrders} emptyTitle="No active purchase orders" />
      </FormPageLayout>
    );
  }

  return (
    <FormPageLayout
      title="Record Vendor Invoice Bill"
      subtitle="Match a supplier invoice against an active asset purchase order."
      backTo={backTo}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-[11px] text-ink-muted">
          <span className="text-red-500 font-bold">*</span> Required
        </p>

        <div>
          <span className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
            Associated Purchase Order <span className="text-red-500">*</span>
          </span>
          <SearchableDropdown
            placeholder="Select Purchase Order"
            value={purchaseId}
            options={purchaseOrders.map((po) => ({
              value: po._id,
              label: `${po.poNumber} — ${po.vendorId?.name || "Vendor"} (Amt: $${po.totalAmount?.toLocaleString()})`
            }))}
            onChange={(val) => handlePoChange(val)}
          />
        </div>

        <div>
          <label htmlFor="asset-inv-number" className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
            Invoice Number / Bill Ref <span className="text-red-500">*</span>
          </label>
          <input
            id="asset-inv-number"
            type="text"
            required
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
            className="lmx-input"
            placeholder="Enter invoice number or bill reference"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="asset-inv-date" className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
              Invoice Date <span className="text-red-500">*</span>
            </label>
            <input
              id="asset-inv-date"
              type="date"
              required
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="lmx-input"
            />
          </div>
          <div>
            <label htmlFor="asset-inv-due" className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
              Due Date <span className="text-red-500">*</span>
            </label>
            <input
              id="asset-inv-due"
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="lmx-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="asset-inv-sub" className="block text-[10px] font-bold text-ink-muted mb-1.5 uppercase">
              Sub Total <span className="text-red-500">*</span>
            </label>
            <input
              id="asset-inv-sub"
              type="number"
              min="0"
              required
              value={subTotal}
              onChange={(e) => {
                setSubTotal(e.target.value);
                calculateTotal(e.target.value, taxAmount);
              }}
              className="lmx-input"
              placeholder="Enter subtotal amount"
            />
          </div>
          <div>
            <label htmlFor="asset-inv-tax" className="block text-[10px] font-bold text-ink-muted mb-1.5 uppercase">
              Tax Amount
            </label>
            <input
              id="asset-inv-tax"
              type="number"
              min="0"
              value={taxAmount}
              onChange={(e) => {
                setTaxAmount(e.target.value);
                calculateTotal(subTotal, e.target.value);
              }}
              className="lmx-input"
              placeholder="Enter tax amount"
            />
          </div>
          <div>
            <label htmlFor="asset-inv-total" className="block text-[10px] font-bold text-ink-muted mb-1.5 uppercase">
              Total Amount <span className="text-red-500">*</span>
            </label>
            <input
              id="asset-inv-total"
              type="number"
              min="0"
              required
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              className="lmx-input bg-surface-1 font-semibold text-[#7C3AED]"
              placeholder="Enter total amount"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">Initial Invoice Status</span>
          <SearchableDropdown
            value={status}
            options={[
              { value: "Pending", label: "Pending Review" },
              { value: "Approved", label: "Approved for Payment" }
            ]}
            onChange={(val) => setStatus(val)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t border-hairline">
          <button
            type="button"
            onClick={() => navigate(backTo)}
            className="tracker-btn-secondary"
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="tracker-btn-accent"
          >
            {submitting ? "Saving..." : "Record Invoice"}
          </button>
        </div>
      </form>
    </FormPageLayout>
  );
};

export default AssetInvoiceFormPage;
