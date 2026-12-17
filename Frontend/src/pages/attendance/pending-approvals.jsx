import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { usePermissions } from "../../hooks/usePermissions";
import { useCapability } from "../../hooks/useCapability";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import { usePendingApprovals } from "../../hooks/usePendingApprovals";
import TableGenerator from "../../components/Common/TableGenerator";
import "../../styles/attendanceTheme.css";
import { ShieldCheck, Clock, Users, CheckSquare, Check, X, ShieldAlert } from "lucide-react";

const PendingApprovals = () => {
  const navigate = useNavigate();
  const { can, isSuperAdmin } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");

  const canApprove = Boolean(
    isSuperAdmin ||
    hasAnyCapability(["pending_approvals:view", "attendance_approvals:view", "pending_approvals:approve"]) ||
    can("read", "pending_approvals") ||
    can("approve", "leaves") ||
    can("approve", "regularizations") ||
    can("approve", "wfh_requests") ||
    can("approve", "comp_off_requests") ||
    can("update", "leaves") ||
    can("update", "regularizations")
  );

  if (!isAttendanceLicensed || !canApprove) {
    return (
      <div data-module="hr" data-attendance-theme="teal" className="h-full flex items-center justify-center bg-canvas text-ink p-4">
        <div className="max-w-md rounded-xl border border-hairline bg-surface p-5 text-center space-y-3" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <ShieldAlert size={28} className="mx-auto" style={{ color: "var(--att-warning)" }} />
          <h1 className="text-base font-semibold">
            {!isAttendanceLicensed ? "Attendance Module Not Enabled" : "Approvals Access Restricted"}
          </h1>
          <p className="text-xs text-ink-muted max-w-[65ch] mx-auto">
            {!isAttendanceLicensed
              ? "Your current workspace subscription does not include the Attendance module. Contact your administrator to enable it."
              : "Your role does not include approval permissions. Use My Attendance to submit or track your own requests."}
          </p>
          <button
            type="button"
            onClick={() => navigate("/attendance")}
            className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Go to My Attendance
          </button>
        </div>
      </div>
    );
  }

  const canViewTeam = Boolean(
    isSuperAdmin ||
      hasAnyCapability(["team_attendance:view", "attendance:team:view"]) ||
      can("read", "team_attendance")
  );

  const {
    pendingApprovals: pendingRequests,
    loading,
    fetchPendingApprovals,
    resolveApproval,
  } = usePendingApprovals(canApprove);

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

  const isRejectDisabled = actionType === "reject" && comment.trim().length < 5;

  const submitAction = async () => {
    if (!selectedRequest || isRejectDisabled) return;
    const ok = await resolveApproval(selectedRequest, actionType, comment.trim());
    if (ok) {
      setShowDrawer(false);
      setComment("");
    }
  };

  const customRender = {
    requestDate: (row) => (row.requestDate ? new Date(row.requestDate).toLocaleDateString() : "—"),
    requestType: (row) => (
      <span
        className="px-2.5 py-0.5 rounded-full text-xs font-bold"
        style={
          row.requestType === "Regularization"
            ? { background: "var(--module-hr-light)", color: "var(--module-hr)" }
            : { background: "var(--att-warning-bg)", color: "var(--att-warning)" }
        }
      >
        {row.requestType}
      </span>
    ),
    status: (row) => (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]">
        <Clock size={11} aria-hidden="true" />
        {row.status}
      </span>
    ),
    actions: (row) =>
      canApprove ? (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleAction(row, "approve")}
            className="att-tx att-press inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-lg cursor-pointer shadow-xs"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            <Check size={12} aria-hidden="true" />
            Approve
          </button>
          <span className="h-4 w-px bg-hairline" aria-hidden="true" />
          <button
            type="button"
            onClick={() => handleAction(row, "reject")}
            className="att-tx att-press inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)] rounded-lg cursor-pointer"
          >
            <X size={12} aria-hidden="true" />
            Reject
          </button>
        </div>
      ) : (
        <span className="text-xs text-ink-subtle italic">Review pending</span>
      ),
  };

  return (
    <div className="p-2 sm:p-4 bg-canvas min-h-screen text-ink space-y-4" data-module="hr" data-attendance-theme="teal">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-hairline-soft pb-3">
        <div>
          <p className="lmx-page-eyebrow mb-0.5">MANAGER OPERATIONS</p>
          <h1 className="text-[20px] font-semibold text-ink tracking-tight flex items-center gap-2">
            <ShieldCheck size={20} style={{ color: "var(--module-hr)" }} />
            Pending Approvals
          </h1>
          <p className="text-xs text-ink-muted mt-0.5 max-w-[65ch]">
            Review and resolve pending leave, regularization, WFH, and comp-off requests from your direct reports.
          </p>
        </div>

        <nav aria-label="Attendance navigation" className="lmx-tab-bar flex items-center gap-1 p-1 rounded-xl">
          <button type="button" onClick={() => navigate("/attendance")} className="lmx-tab cursor-pointer">
            <Clock size={14} aria-hidden="true" />
            <span>My Attendance</span>
          </button>
          {canViewTeam && (
            <button type="button" onClick={() => navigate("/attendance/team")} className="lmx-tab cursor-pointer">
              <Users size={14} aria-hidden="true" />
              <span>My Team</span>
            </button>
          )}
          <button type="button" aria-current="page" className="lmx-tab lmx-tab-active cursor-pointer">
            <CheckSquare size={14} aria-hidden="true" />
            <span>Approvals ({pendingRequests.length})</span>
          </button>
        </nav>
      </div>

      <div className="bg-surface border border-hairline rounded-tracker-card shadow-xs overflow-hidden">
        <TableGenerator
          data={pendingRequests}
          customColumns={["employeeName", "requestType", "leaveDetails", "requestDate", "reason", "status", "actions"]}
          customRender={customRender}
          enableActions={false}
          loading={loading}
          emptyMessage="All team requests are resolved. New leave or regularization requests will appear here automatically."
        />
      </div>

      {showDrawer && selectedRequest && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs att-backdrop-in">
          <div className="absolute inset-0" onClick={() => setShowDrawer(false)} />
          <div role="dialog" aria-modal="true" className="relative w-full max-w-lg bg-surface h-full flex flex-col p-4 att-drawer-in overflow-y-auto border-l border-hairline" style={{ boxShadow: "var(--att-shadow-drawer)" }}>
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <h2 className="text-[17px] font-semibold text-ink">
                {actionType === "approve" ? "Approve" : "Reject"} Request
              </h2>
              <button
                type="button"
                aria-label="Close approval drawer"
                onClick={() => setShowDrawer(false)}
                className="text-ink-muted hover:text-ink text-lg cursor-pointer p-1"
              >
                ×
              </button>
            </div>
            <div className="py-4 space-y-3 text-sm flex-1 max-w-[65ch]">
              <p><strong>Employee:</strong> {selectedRequest.employeeName}</p>
              <p><strong>Type:</strong> {selectedRequest.requestType} ({selectedRequest.leaveDetails})</p>
              <p>
                <strong>Date:</strong>{" "}
                {selectedRequest.requestDate ? new Date(selectedRequest.requestDate).toLocaleDateString() : "—"}
              </p>
              {selectedRequest.reason && (
                <p><strong>Reason:</strong> {selectedRequest.reason}</p>
              )}
              <div className="pt-2">
                <label htmlFor="approval-comment" className="block text-xs font-semibold text-ink mb-1">
                  Reviewer Comment {actionType === "reject" ? <span style={{ color: "var(--att-error)" }}>*</span> : "(Optional)"}
                </label>
                <textarea
                  id="approval-comment"
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={actionType === "reject" ? "Explain why this request is rejected (min 5 characters)" : "Enter optional approval note"}
                  className="lmx-input w-full"
                />
                {isRejectDisabled && (
                  <p className="text-[11px] mt-1" style={{ color: "var(--att-error)" }}>
                    Enter at least 5 characters explaining the rejection so the employee knows what to correct.
                  </p>
                )}
              </div>
            </div>
            <div className="pt-3 border-t border-hairline flex flex-col gap-2">
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowDrawer(false)} className="tracker-btn-ghost cursor-pointer">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isRejectDisabled}
                  onClick={submitAction}
                  className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  style={
                    actionType === "approve"
                      ? { background: "var(--att-primary-600)", color: "#FFFFFF" }
                      : { background: "var(--att-error)", color: "#FFFFFF" }
                  }
                >
                  Confirm {actionType === "approve" ? "Approval" : "Rejection"}
                </button>
              </div>
              {isRejectDisabled && (
                <p className="text-[11px] text-right text-ink-muted">
                  Confirm Rejection is disabled until you provide a 5+ character explanation above.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PendingApprovals;
