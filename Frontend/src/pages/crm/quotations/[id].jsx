import { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import FormPageLayout from "@components/Forms/FormPageLayout";
import PageLoader from "@components/Common/PageLoader";
import { DataStateView } from "@components/ui";
import toast from "react-hot-toast";
import { formatDisplayCurrency, getUserFriendlyError } from "@utils/formatters";

const CRMQuotationDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const backTo = searchParams.get("backTo") || "/crm/quotations";

  const [quotation, setQuotation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [converting, setConverting] = useState(false);

  const fetchQuotation = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await axiosInstance.post("/populate/read/quotations", {
        limit: 1,
        filter: { _id: id },
        populateFields: ["clientId", "contactId"]
      });
      const record = res.data?.data?.[0] || null;
      if (!record) {
        setError("Quotation not found.");
      } else {
        setQuotation(record);
      }
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load quotation details.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) fetchQuotation();
  }, [id, fetchQuotation]);

  const convertToOrder = async () => {
    if (!quotation?._id) return;
    try {
      setConverting(true);
      const orderPayload = {
        quotationId: quotation._id,
        clientId: quotation.clientId?._id || quotation.clientId,
        modules: (quotation.lineItems || []).map((item) => ({
          projectTypeId: item.projectTypeId,
          serviceProviderId: item.serviceProviderId,
          agreedValue: item.lineTotal,
          description: item.description
        })),
        totalOrderValue: quotation.grandTotal,
        status: "Pending Client Approval"
      };
      await axiosInstance.post("/populate/create/order_acknowledgements", orderPayload);
      toast.success("Order Acknowledgement created successfully!");
      await fetchQuotation();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to convert quotation to order."));
    } finally {
      setConverting(false);
    }
  };

  if (loading) return <PageLoader />;

  if (error || !quotation) {
    return (
      <FormPageLayout title="Quotation Details" backTo={backTo} maxWidth="max-w-4xl">
        <DataStateView error={error || "Quotation not found."} onRetry={fetchQuotation} emptyTitle="Quotation unavailable" />
      </FormPageLayout>
    );
  }

  return (
    <FormPageLayout
      title={`Quotation Details: ${quotation.quotationNumber || quotation._id}`}
      subtitle={quotation.clientId?.name || "Quotation Overview"}
      backTo={backTo}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-surface-1 p-4 rounded-tracker-md border border-hairline">
          <div>
            <p className="text-xs text-ink-muted uppercase font-semibold">Client</p>
            <p className="font-semibold text-ink mt-0.5">{quotation.clientId?.name || "N/A"}</p>
          </div>
          <div>
            <p className="text-xs text-ink-muted uppercase font-semibold">Workflow Status</p>
            <p className="font-semibold text-ink mt-0.5">{quotation.status}</p>
          </div>
          <div>
            <p className="text-xs text-ink-muted uppercase font-semibold">Revision</p>
            <p className="font-semibold text-ink mt-0.5">Rev {quotation.revisionNumber || 0}</p>
          </div>
        </div>

        <div className="border-t border-hairline pt-4">
          <h2 className="font-bold text-ink text-sm uppercase tracking-wider mb-3">Itemized Summary</h2>
          <div className="space-y-2">
            {quotation.lineItems?.map((item, idx) => (
              <div key={idx} className="flex justify-between py-2 border-b border-hairline-soft text-sm">
                <div>
                  <p className="font-semibold text-ink">{item.description || "Quoted Service"}</p>
                  <p className="text-xs text-ink-muted">
                    Qty: {item.quantity} x {formatDisplayCurrency(item.unitPrice)}
                  </p>
                </div>
                <span className="font-bold text-ink">{formatDisplayCurrency(item.lineTotal)}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-1 text-right text-sm bg-surface-2 p-4 rounded-tracker-md">
            <p>Subtotal: <span className="font-semibold">{formatDisplayCurrency(quotation.subtotal)}</span></p>
            <p>Tax: <span className="font-semibold">{formatDisplayCurrency(quotation.totalTax)}</span></p>
            <p>Discount: <span className="font-semibold">-{formatDisplayCurrency(quotation.totalDiscount)}</span></p>
            <p className="text-lg font-bold text-ink">
              Grand Total: <span className="text-brand">{formatDisplayCurrency(quotation.grandTotal)}</span>
            </p>
          </div>
        </div>

        <div className="border-t border-hairline pt-4 flex flex-wrap justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(`/crm/quotations/form?id=${quotation._id}`)}
            className="tracker-btn-secondary px-4"
          >
            Edit Quotation
          </button>
          {quotation.status === "Client Approved" && (
            <button
              type="button"
              disabled={converting}
              onClick={convertToOrder}
              className="px-4 py-2 bg-emerald-600 text-white rounded-tracker-md hover:bg-emerald-700 font-semibold text-sm"
            >
              {converting ? "Converting..." : "Convert to Sales Order"}
            </button>
          )}
        </div>
      </div>
    </FormPageLayout>
  );
};

export default CRMQuotationDetailPage;
