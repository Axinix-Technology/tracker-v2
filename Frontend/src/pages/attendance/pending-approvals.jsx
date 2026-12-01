import { useState, useEffect } from "react";
import { usePermissions } from "../../hooks/usePermissions";
import { usePendingApprovals } from "../../hooks/usePendingApprovals";
import TableGenerator from "../../components/Common/TableGenerator";
import { ShieldCheck } from "lucide-react";

const PendingApprovals = () => {
  const { can } = usePermissions();
  const canApprove =
    can("approve", "leaves") ||
    can("approve", "regularizations") ||
    can("update", "leaves") ||
    can("update", "regularizations");

  const {
    pendingApprovals: pendingRequests,
    loading,
    fetchPendingApprovals,
    resolveApproval,
  } = usePendingApprovals(true);

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const [actionType, setActionType] = useState("");
  const [comment, setComment] = useState("");

  useEffect(() => {
    fetchPendingApprovals();
  }, [fetchPendingApprovals]);

  const handleAction = (request, action) => {
    setSelectedRequest(request);
    setActionType(action);
    setShowDrawer(true);
  };

  const submitAction = async () => {
    if (!selectedRequest) return;
    const ok = await resolveApproval(selectedRequest, actionType, comment);
    if (ok) {
      setShowDrawer(false);
      setComment("");
    }
  };

  const customRender = {
    requestDate: (row) => (row.requestDate ? new Date(row.requestDate).toLocaleDateString() : "—"),
    requestType: (row) => (
      <span
        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
          row.requestType === "Regularization"
            ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300"
            : "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
        }`}
      >
        {row.requestType}
      </span>
    ),
    status: (row) => (
      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]">
        {row.status}
      </span>
    ),
    actions: (row) =>
      canApprove ? (
        <div className="flex gap-2">
          <button
            onClick={() => handleAction(row, "approve")}
            className="px-3 py-1 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors cursor-pointer shadow-xs"
          >
            Approve
          </button>
          <button
            onClick={() => handleAction(row, "reject")}
            className="px-3 py-1 text-xs font-semibold bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)] rounded-lg hover:bg-red-100 transition-colors cursor-pointer"
          >
            Reject
          </button>
        </div>
      ) : (
        <span className="text-xs text-ink-subtle italic">Review pending</span>
      ),
  };

  return (
    <div className="p-4 sm:p-6 bg-canvas min-h-screen text-ink space-y-4" data-module="hr">
      <div className="flex items-center justify-between">
        <div>
          <p className="lmx-page-eyebrow mb-0.5">HUMAN RESOURCES</p>
          <h1 className="text-[20px] font-semibold text-ink tracking-tight flex items-center gap-2">
            <ShieldCheck size={20} className="text-[var(--module-hr)]" />
            Pending Approvals
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Review and resolve pending leave, regularization, WFH, and comp-off requests
          </p>
        </div>
      </div>

      <div className="bg-surface border border-hairline rounded-tracker-card shadow-xs overflow-hidden">
        <TableGenerator
          data={pendingRequests}
          customColumns={["employeeName", "requestType", "leaveDetails", "requestDate", "reason", "status", "actions"]}
          customRender={customRender}
          enableActions={false}
          loading={loading}
          emptyMessage="No pending requests found"
        />
      </div>

      {showDrawer && selectedRequest && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs transition-opacity">
          <div className="absolute inset-0" onClick={() => setShowDrawer(false)} />
          <div className="relative w-full max-w-lg bg-surface h-full shadow-2xl flex flex-col p-6 animate-slide-in overflow-y-auto border-l border-hairline">
            <div className="flex items-center justify-between pb-4 border-b border-hairline">
              <h2 className="text-[17px] font-semibold text-ink">
                {actionType === "approve" ? "Approve" : "Reject"} Request
              </h2>
              <button
                type="button"
                onClick={() => setShowDrawer(false)}
                className="text-ink-muted hover:text-ink text-lg cursor-pointer"
              >
                ×
              </button>
            </div>
            <div className="py-4 space-y-3 text-sm flex-1">
              <p>
                <strong>Employee:</strong> {selectedRequest.employeeName}
              </p>
              <p>
                <strong>Type:</strong> {selectedRequest.requestType} ({selectedRequest.leaveDetails})
              </p>
              <p>
                <strong>Date:</strong>{" "}
                {selectedRequest.requestDate ? new Date(selectedRequest.requestDate).toLocaleDateString() : "—"}
              </p>
              {selectedRequest.reason && (
                <p>
                  <strong>Reason:</strong> {selectedRequest.reason}
                </p>
              )}
              <div className="pt-2">
                <label className="block text-xs font-medium text-ink-muted mb-1">Reviewer Comment</label>
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Enter optional approval or rejection note"
                  className="lmx-input w-full"
                />
              </div>
            </div>
            <div className="pt-4 border-t border-hairline flex justify-end gap-2">
              <button type="button" onClick={() => setShowDrawer(false)} className="tracker-btn-ghost cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={submitAction} className="tracker-btn-brand cursor-pointer">
                Confirm {actionType === "approve" ? "Approval" : "Rejection"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PendingApprovals;
