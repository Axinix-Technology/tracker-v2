import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import TableGenerator from "@components/Common/TableGenerator";
import toast from "react-hot-toast";
import { StatusBadge } from "@components/StatusBadge";
import { MdAdd, MdPrint } from "react-icons/md";
import { getUserFriendlyError, formatDisplayCurrency } from "@utils/formatters";

const Grn = () => {
  const navigate = useNavigate();
  const [grns, setGrns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchGrns = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await axiosInstance.post("/populate/read/assets_purchases", {
        limit: 1000,
        populateFields: {
          vendorId: "name,gstIN,contactPerson,email,phone,address"
        }
      });
      const sorted = (res.data?.data || []).sort(
        (a, b) => new Date(b.purchaseDate) - new Date(a.purchaseDate)
      );
      setGrns(sorted);
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load Purchase Orders list.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGrns();
  }, [fetchGrns]);

  const handleTransitionStatus = async (grn, targetStatus) => {
    const actionText =
      targetStatus === "Received"
        ? "Marking as Received will generate assets and stock ledger entries. Continue?"
        : `Transition PO status to "${targetStatus}"?`;
    if (!window.confirm(actionText)) return;

    try {
      await axiosInstance.put(`/populate/update/assets_purchases/${grn._id}`, {
        status: targetStatus
      });
      toast.success(`Purchase Order status updated to "${targetStatus}"`);
      if (targetStatus === "Received") {
        toast.success("Assets successfully generated and ledger updated!", { duration: 5000 });
      }
      fetchGrns();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Invalid status transition."));
    }
  };

  const tableData = grns.map((g) => ({
    _id: g._id,
    poNumber: g.poNumber,
    vendor: g.vendorId?.name || "—",
    purchaseDate: g.purchaseDate,
    totalAmount: formatDisplayCurrency(g.totalAmount, "USD", 2),
    status: g.status,
    paymentStatus: g.paymentStatus || "Unpaid",
    rawDoc: g
  }));

  return (
    <div className="tracker-page" data-module="hr">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-ink tracking-tight">GRN Entries</h1>
          <p className="text-sm text-ink-muted mt-1">
            Manage purchase orders and goods receipt notes to receive asset stocks.
          </p>
        </div>
        <button
          onClick={() => navigate("/assets/grn/form")}
          className="tracker-btn-accent flex items-center gap-1.5 px-4 py-2"
        >
          <MdAdd className="text-lg" />
          Add GRN / PO
        </button>
      </div>

      <div className="tracker-card-plain overflow-hidden">
        <TableGenerator
          title="Purchase Orders and GRN List"
          data={tableData}
          loading={loading}
          error={error}
          onRetry={fetchGrns}
          hiddenColumns={["_id", "rawDoc"]}
          customColumns={["poNumber", "vendor", "purchaseDate", "totalAmount", "status", "paymentStatus"]}
          customRender={{
            poNumber: (row) => (
              <button
                type="button"
                onClick={() => navigate(`/assets/grn/${row._id}`)}
                className="text-brand hover:underline font-semibold"
              >
                {row.poNumber}
              </button>
            ),
            status: (row) => <StatusBadge status={row.status} />,
            paymentStatus: (row) => <StatusBadge status={row.paymentStatus} />,
            __actions: (row) => {
              const grn = row.rawDoc;
              return (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => navigate(`/assets/grn/${grn._id}`)}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-[6px] bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500 hover:text-white transition-colors"
                    title="Print Invoice / PO"
                  >
                    <MdPrint size={15} />
                  </button>

                  {grn.status === "Draft" && (
                    <button
                      onClick={() => handleTransitionStatus(grn, "Pending Approval")}
                      className="px-2 py-1 text-xs font-semibold rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-white transition-colors"
                    >
                      Submit
                    </button>
                  )}

                  {grn.status === "Pending Approval" && (
                    <div className="flex gap-1">
                      <button
                        onClick={() => handleTransitionStatus(grn, "Approved")}
                        className="px-2 py-1 text-xs font-semibold rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white transition-colors"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleTransitionStatus(grn, "Cancelled")}
                        className="px-2 py-1 text-xs font-semibold rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {grn.status === "Approved" && (
                    <div className="flex gap-1">
                      <button
                        onClick={() => handleTransitionStatus(grn, "Received")}
                        className="px-2 py-1 text-xs font-semibold rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500 hover:text-white transition-colors"
                      >
                        Receive
                      </button>
                      <button
                        onClick={() => handleTransitionStatus(grn, "Cancelled")}
                        className="px-2 py-1 text-xs font-semibold rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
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

export default Grn;
