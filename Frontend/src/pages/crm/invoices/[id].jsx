import { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import FormPageLayout from "@components/Forms/FormPageLayout";
import PageLoader from "@components/Common/PageLoader";
import { DataStateView } from "@components/ui";
import { Send } from "lucide-react";
import toast from "react-hot-toast";
import { formatDisplayCurrency, getUserFriendlyError } from "@utils/formatters";

const INVOICE_STATUS_COLORS = {
  Draft: "bg-gray-100 text-gray-700 border-gray-200",
  Issued: "bg-blue-50 text-blue-700 border-blue-200",
  "Partially Paid": "bg-amber-50 text-amber-700 border-amber-200",
  Paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Overdue: "bg-rose-50 text-rose-700 border-rose-200",
  Cancelled: "bg-slate-100 text-slate-500 border-slate-200"
};

const fmtCurrency = (n) => formatDisplayCurrency(n, "INR", 0);

const CRMInvoiceDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const backTo = searchParams.get("backTo") || "/crm/invoices";

  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [issuing, setIssuing] = useState(false);

  const fetchInvoice = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await axiosInstance.post("/populate/read/invoices", {
        limit: 1,
        filter: { _id: id },
        populate: [
          { path: "clientId", select: "name email" },
          { path: "contractId", select: "orderNumber totalOrderValue" }
        ]
      });
      const record = res.data?.data?.[0] || null;
      if (!record) {
        setError("Invoice not found.");
      } else {
        setInvoice(record);
      }
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load invoice details");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) fetchInvoice();
  }, [id, fetchInvoice]);

  const handleIssueInvoice = async () => {
    if (!invoice?._id) return;
    try {
      setIssuing(true);
      toast.loading("Issuing invoice & posting to AR Ledger...", { id: "issue-inv" });
      await axiosInstance.put(`/populate/update/invoices/${invoice._id}`, { status: "Issued" });
      toast.success("Invoice Issued & Posted to Client Ledger!", { id: "issue-inv" });
      await fetchInvoice();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to issue invoice"), { id: "issue-inv" });
    } finally {
      setIssuing(false);
    }
  };

  if (loading) return <PageLoader />;

  if (error || !invoice) {
    return (
      <FormPageLayout title="Tax Invoice" backTo={backTo} maxWidth="max-w-4xl">
        <DataStateView error={error || "Invoice not found."} onRetry={fetchInvoice} emptyTitle="Invoice unavailable" />
      </FormPageLayout>
    );
  }

  return (
    <FormPageLayout
      title={`Tax Invoice: ${invoice.invoiceNumber || invoice._id}`}
      subtitle={invoice.clientId?.name || "Client Invoice"}
      backTo={backTo}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-5 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-surface-1 p-3.5 rounded-tracker-md border border-hairline">
          <div>
            <p className="text-ink-subtle uppercase font-bold text-[10px]">Client Account</p>
            <p className="font-semibold text-ink text-sm mt-0.5">{invoice.clientId?.name || "N/A"}</p>
          </div>
          <div>
            <p className="text-ink-subtle uppercase font-bold text-[10px]">Invoice Status</p>
            <span className={`inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${INVOICE_STATUS_COLORS[invoice.status] || "bg-gray-100 text-gray-800"}`}>
              {invoice.status}
            </span>
          </div>
          <div>
            <p className="text-ink-subtle uppercase font-bold text-[10px]">Issue Date</p>
            <p className="font-medium text-ink mt-0.5">
              {invoice.issueDate ? new Date(invoice.issueDate).toLocaleDateString() : "—"}
            </p>
          </div>
          <div>
            <p className="text-ink-subtle uppercase font-bold text-[10px]">Due Date</p>
            <p className="font-medium text-ink mt-0.5">
              {invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : "—"}
            </p>
          </div>
        </div>

        <div className="space-y-2 border-t border-hairline pt-4">
          <h2 className="font-bold text-ink uppercase text-[11px]">Billed Scope Items</h2>
          <div className="space-y-1.5">
            {invoice.lineItems?.map((item, idx) => (
              <div key={idx} className="flex justify-between py-2 border-b border-hairline-soft">
                <div>
                  <p className="font-semibold text-ink">{item.description}</p>
                  <p className="text-[10px] text-ink-subtle">
                    Qty: {item.quantity} x {fmtCurrency(item.unitPrice)} (Tax: {item.taxRate}%)
                  </p>
                </div>
                <span className="font-bold text-ink">{fmtCurrency(item.amount)}</span>
              </div>
            ))}
          </div>

          <div className="mt-3 space-y-1 text-right bg-surface-2 p-3.5 rounded-tracker-md">
            <p>Total Billed: <span className="font-bold text-ink">{fmtCurrency(invoice.totalAmount)}</span></p>
            <p>Paid Amount: <span className="font-bold text-emerald-600">{fmtCurrency(invoice.paidAmount)}</span></p>
            <p className="text-sm font-bold">Balance Due: <span className="text-rose-600">{fmtCurrency(invoice.balanceDue)}</span></p>
          </div>
        </div>

        <div className="flex justify-between items-center pt-3 border-t border-hairline">
          <button
            type="button"
            onClick={() => navigate(backTo)}
            className="tracker-btn-secondary px-4"
          >
            Back to Invoices
          </button>
          {invoice.status === "Draft" && (
            <button
              type="button"
              disabled={issuing}
              onClick={handleIssueInvoice}
              className="tracker-btn-brand px-6 flex items-center gap-2"
            >
              <Send size={16} />
              <span>{issuing ? "Issuing..." : "Issue Invoice & Post to Ledger"}</span>
            </button>
          )}
        </div>
      </div>
    </FormPageLayout>
  );
};

export default CRMInvoiceDetailPage;
