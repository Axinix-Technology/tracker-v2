import { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import FormPageLayout from "@components/Forms/FormPageLayout";
import FormRenderer from "@components/Common/FormRenderer";
import PageLoader from "@components/Common/PageLoader";
import { DataStateView } from "@components/ui";
import toast from "react-hot-toast";
import { formatDisplayCurrency, getUserFriendlyError } from "@utils/formatters";

const approvalFields = [
  {
    name: "approvedBy",
    label: "Approving Agent",
    type: "AutoComplete",
    source: "/populate/read/agents",
    required: true
  },
  { name: "remarks", label: "Remarks", type: "textarea" },
  { name: "signatureRef", label: "Signature Reference", type: "text" }
];

const CRMOrderDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const backTo = searchParams.get("backTo") || "/crm/orders";

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showApprovalForm, setShowApprovalForm] = useState(searchParams.get("approve") === "true");

  const fetchOrder = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await axiosInstance.post("/populate/read/order_acknowledgements", {
        limit: 1,
        filter: { _id: id },
        populateFields: ["clientId", "quotationId", "salesPerson", "completedBy"]
      });
      const record = res.data?.data?.[0] || null;
      if (!record) {
        setError("Order acknowledgement not found.");
      } else {
        setOrder(record);
      }
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load order details.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) fetchOrder();
  }, [id, fetchOrder]);

  const handleApprovalSubmit = async (formData) => {
    try {
      await axiosInstance.put(`/populate/update/order_acknowledgements/${order._id}`, {
        status: "Client Approved",
        clientApproval: {
          approvedBy: formData.approvedBy,
          approvedAt: new Date(),
          remarks: formData.remarks,
          signatureRef: formData.signatureRef
        }
      });

      toast.success("Order approved by client! Client is now active and modules are linked.");
      setShowApprovalForm(false);
      await fetchOrder();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to approve order."));
    }
  };

  if (loading) return <PageLoader />;

  if (error || !order) {
    return (
      <FormPageLayout title="Order Acknowledgement" backTo={backTo} maxWidth="max-w-4xl">
        <DataStateView error={error || "Order acknowledgement not found."} onRetry={fetchOrder} emptyTitle="Order unavailable" />
      </FormPageLayout>
    );
  }

  return (
    <FormPageLayout
      title={`Order Details: ${order.orderNumber || order._id}`}
      subtitle={order.clientId?.name || "Sales Order Acknowledgement"}
      backTo={backTo}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-surface-1 p-4 rounded-tracker-md border border-hairline">
          <div>
            <p className="text-xs text-ink-muted uppercase font-semibold">Client Account</p>
            <p className="font-semibold text-ink mt-0.5">{order.clientId?.name || "N/A"}</p>
          </div>
          <div>
            <p className="text-xs text-ink-muted uppercase font-semibold">Status</p>
            <p className="font-semibold text-ink mt-0.5">{order.status}</p>
          </div>
          <div>
            <p className="text-xs text-ink-muted uppercase font-semibold">Quotation Reference</p>
            <p className="font-semibold text-ink mt-0.5">{order.quotationId?.quotationNumber || "Direct Order"}</p>
          </div>
        </div>

        <div className="border-t border-hairline pt-4">
          <h2 className="font-bold text-ink text-sm uppercase tracking-wider mb-3">Purchased Modules</h2>
          <div className="space-y-2">
            {order.modules?.map((mod, idx) => (
              <div key={idx} className="flex justify-between py-2 border-b border-hairline-soft text-sm">
                <div>
                  <p className="font-semibold text-ink">{mod.description || "Project Module/Service"}</p>
                </div>
                <span className="font-bold text-ink">{formatDisplayCurrency(mod.agreedValue)}</span>
              </div>
            ))}
          </div>
          <div className="text-right mt-4">
            <span className="text-sm text-ink-muted">Total Order Value: </span>
            <span className="text-xl font-bold text-brand">{formatDisplayCurrency(order.totalOrderValue)}</span>
          </div>
        </div>

        {order.status === "Pending Client Approval" && (
          <div className="border-t border-hairline pt-4">
            {!showApprovalForm ? (
              <div className="flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => navigate(backTo)}
                  className="tracker-btn-secondary px-4"
                >
                  Back to Orders
                </button>
                <button
                  type="button"
                  onClick={() => setShowApprovalForm(true)}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-tracker-md hover:bg-emerald-700 font-semibold text-sm"
                >
                  Approve as Client Agent
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-ink text-sm uppercase tracking-wider">Order Client Approval</h2>
                  <button
                    type="button"
                    onClick={() => setShowApprovalForm(false)}
                    className="text-xs text-ink-muted hover:text-ink"
                  >
                    Hide Form
                  </button>
                </div>
                <FormRenderer
                  fields={approvalFields}
                  onSubmit={handleApprovalSubmit}
                  onCancel={() => setShowApprovalForm(false)}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </FormPageLayout>
  );
};

export default CRMOrderDetailPage;
