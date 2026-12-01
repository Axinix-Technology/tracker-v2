import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import TableGenerator from "@components/Common/TableGenerator";
import toast from "react-hot-toast";
import { StatusBadge } from "@components/StatusBadge";
import { MdAdd } from "react-icons/md";
import { getUserFriendlyError, formatDisplayCurrency } from "@utils/formatters";

const Invoices = () => {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState([]);
  const [purchaseOrderCount, setPurchaseOrderCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchInitialData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [invRes, poRes] = await Promise.all([
        axiosInstance.post("/populate/read/assets_invoices", {
          limit: 1000,
          populateFields: { purchaseId: "poNumber,vendorId" }
        }),
        axiosInstance.post("/populate/read/assets_purchases", {
          limit: 1000
        })
      ]);
      setInvoices(invRes.data?.data || []);
      const activePOs = (poRes.data?.data || []).filter((po) =>
        ["Approved", "Received", "Pending Approval"].includes(po.status)
      );
      setPurchaseOrderCount(activePOs.length);
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load invoices list.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  const handleDelete = async (row) => {
    if (!window.confirm(`Are you sure you want to delete invoice "${row.invoiceNumber}"?`)) return;
    try {
      await axiosInstance.delete(`/populate/delete/assets_invoices/${row._id}`);
      toast.success("Invoice deleted successfully");
      fetchInitialData();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to delete invoice."));
    }
  };

  const handleUpdateStatus = async (id, targetStatus) => {
    try {
      await axiosInstance.put(`/populate/update/assets_invoices/${id}`, { status: targetStatus });
      toast.success(`Invoice status updated to "${targetStatus}"`);
      fetchInitialData();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to update status."));
    }
  };

  const tableData = invoices.map((inv) => {
    const po = inv.purchaseId || {};
    return {
      _id: inv._id,
      invoiceNumber: inv.invoiceNumber,
      poNumber: po.poNumber || "—",
      invoiceDate: inv.invoiceDate,
      dueDate: inv.dueDate,
      totalAmount: formatDisplayCurrency(inv.totalAmount, "USD", 2),
      status: inv.status || "Pending",
      rawDoc: inv
    };
  });

  return (
    <div className="tracker-page" data-module="hr">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-ink tracking-tight">Invoice Registry</h1>
          <p className="text-sm text-ink-muted mt-1">Track bills and invoices matched against active purchase orders.</p>
        </div>
        <button
          onClick={() => navigate("/assets/invoices/form")}
          className="tracker-btn-accent flex items-center gap-1.5 px-4 py-2"
          disabled={purchaseOrderCount === 0 && !loading}
        >
          <MdAdd className="text-lg" />
          Record Invoice
        </button>
      </div>

      <div className="tracker-card-plain overflow-hidden">
        <TableGenerator
          title="Vendor Invoices"
          data={tableData}
          loading={loading}
          error={error}
          onRetry={fetchInitialData}
          hiddenColumns={["_id", "rawDoc"]}
          customColumns={["invoiceNumber", "poNumber", "invoiceDate", "dueDate", "totalAmount", "status"]}
          onDelete={handleDelete}
          customRender={{
            status: (row) => <StatusBadge status={row.status} />,
            __actions: (row) => {
              const inv = row.rawDoc;
              return (
                <div className="flex gap-1">
                  {inv.status === "Pending" && (
                    <>
                      <button
                        onClick={() => handleUpdateStatus(inv._id, "Approved")}
                        className="px-2 py-1 text-xs font-semibold rounded bg-[#EDE9FE] text-[#7C3AED] hover:bg-[#7C3AED] hover:text-white transition-colors"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(inv._id, "Void")}
                        className="px-2 py-1 text-xs font-semibold rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white transition-colors"
                      >
                        Void
                      </button>
                    </>
                  )}
                  {inv.status === "Approved" && (
                    <button
                      onClick={() => handleUpdateStatus(inv._id, "Void")}
                      className="px-2 py-1 text-xs font-semibold rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white transition-colors"
                    >
                      Void
                    </button>
                  )}
                </div>
              );
            }
          }}
        />
      </div>
    </div>
  );
};

export default Invoices;
