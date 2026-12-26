import { createPortal } from "react-dom";
import { Lock, X } from "lucide-react";

const RequestDetailDrawer = ({
  selectedRequest,
  onClose,
  drawerRef,
  drawerCloseRef,
  locksReady,
  isRangeLocked,
  confirmWithdrawId,
  setConfirmWithdrawId,
  withdrawingId,
  onWithdraw,
  onPreviewAttachment,
  getTimeString,
}) => {
  if (!selectedRequest) return null;

  const rStart = selectedRequest.raw?.startDate || selectedRequest.raw?.requestDate || selectedRequest.raw?.workedDate;
  const rEnd = selectedRequest.raw?.endDate || rStart;
  const drawerLocked = Boolean(locksReady && rStart && isRangeLocked(rStart, rEnd));

  return createPortal(
    <div data-module="hr" data-attendance-theme="teal" className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-center sm:justify-end bg-black/40 backdrop-blur-sm text-ink">
      <div className="absolute inset-0" onClick={onClose} />
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="req-drawer-title"
        className="relative w-full sm:max-w-md bg-surface text-ink max-h-[90dvh] sm:max-h-none sm:h-dvh rounded-t-3xl sm:rounded-none flex flex-col p-5 space-y-4 border-t sm:border-t-0 sm:border-l border-hairline att-drawer-in"
        style={{ boxShadow: "var(--att-shadow-drawer)" }}
      >
        <div className="flex items-center justify-between border-b border-hairline pb-3">
          <div>
            <span className="text-xs font-semibold text-ink-muted">{selectedRequest.type}</span>
            <h3 id="req-drawer-title" className="text-[17px] font-bold text-ink">{selectedRequest.title}</h3>
          </div>
          <button ref={drawerCloseRef} type="button" aria-label="Close" onClick={onClose} className="h-11 w-11 rounded-full flex items-center justify-center hover:bg-surface-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/40">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3 text-sm flex-1 overflow-y-auto">
          <div className="flex items-center justify-between">
            <span className="text-ink-muted">Status</span>
            <span
              className="px-2.5 py-0.5 rounded-full text-xs font-semibold"
              style={{
                background: selectedRequest.status === "Approved" ? "var(--att-success-bg)" : selectedRequest.status === "Rejected" ? "var(--att-error-bg)" : selectedRequest.status === "Cancelled" ? "var(--att-elevated)" : "var(--att-warning-bg)",
                color: selectedRequest.status === "Approved" ? "var(--att-success)" : selectedRequest.status === "Rejected" ? "var(--att-error)" : selectedRequest.status === "Cancelled" ? "var(--att-ink-muted)" : "var(--att-warning)",
              }}
            >
              {selectedRequest.status}
            </span>
          </div>
          <div className="flex items-center justify-between tabular-nums">
            <span className="text-ink-muted">Dates</span>
            <span className="font-semibold text-ink">{selectedRequest.dates} ({selectedRequest.days})</span>
          </div>
          {selectedRequest.type === "Regularization" && (selectedRequest.raw?.requestedCheckIn || selectedRequest.raw?.requestedCheckOut) && (
            <div className="flex items-center justify-between tabular-nums">
              <span className="text-ink-muted">Requested Times</span>
              <span className="font-semibold text-ink">
                {getTimeString(selectedRequest.raw.requestedCheckIn, "—")} → {getTimeString(selectedRequest.raw.requestedCheckOut, "—")}
              </span>
            </div>
          )}
          {selectedRequest.type === "Comp-Off" && selectedRequest.raw?.hoursWorked != null && (
            <div className="flex items-center justify-between tabular-nums">
              <span className="text-ink-muted">Hours Worked</span>
              <span className="font-semibold text-ink">{selectedRequest.raw.hoursWorked}h</span>
            </div>
          )}
          {(selectedRequest.raw?.document || selectedRequest.raw?.attachmentUrl) && (
            <div className="flex items-center justify-between">
              <span className="text-ink-muted">Attachment</span>
              <button
                type="button"
                onClick={() => onPreviewAttachment(selectedRequest.raw.document || selectedRequest.raw.attachmentUrl)}
                className="font-semibold underline cursor-pointer min-h-[44px] px-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/40"
                style={{ color: "var(--att-primary-600)" }}
              >
                View Attachment
              </button>
            </div>
          )}
          {selectedRequest.reason && (
            <div className="p-3 rounded-xl bg-surface-1 border border-hairline">
              <span className="text-xs text-ink-muted block mb-1">Reason</span>
              <p className="text-ink">{selectedRequest.reason}</p>
            </div>
          )}
          {selectedRequest.reviewerRemarks && (
            <div className="p-3 rounded-xl bg-surface-1 border border-hairline">
              <span className="text-xs text-ink-muted block mb-1">Reviewer Note</span>
              <p className="text-ink">{selectedRequest.reviewerRemarks}</p>
            </div>
          )}
        </div>

        {selectedRequest.status === "Pending" && (
          !locksReady ? (
            <div className="pt-3 border-t border-hairline flex justify-end">
              <span className="text-xs text-ink-muted">Verifying payroll locks…</span>
            </div>
          ) : (
            <div className="pt-3 border-t border-hairline flex items-center justify-end gap-2">
              {drawerLocked ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted"><Lock size={13} /> Payroll Locked (Read-Only)</span>
              ) : confirmWithdrawId === selectedRequest.id ? (
                <>
                  <span className="text-sm text-ink-muted mr-auto">Cancel this request?</span>
                  <button type="button" onClick={() => setConfirmWithdrawId(null)} className="h-11 px-3 rounded-xl text-sm font-semibold text-ink-muted hover:text-ink cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/40">
                    Keep
                  </button>
                  <button type="button" disabled={withdrawingId === selectedRequest.id} onClick={() => onWithdraw(selectedRequest)} className="att-tx att-press h-11 px-4 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/40" style={{ background: "var(--att-error)" }}>
                    {withdrawingId === selectedRequest.id ? "Withdrawing…" : "Confirm Withdraw"}
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirmWithdrawId(selectedRequest.id)} className="att-tx att-press h-11 px-4 rounded-xl text-sm font-semibold text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/40" style={{ background: "var(--att-error)" }}>
                  Withdraw Request
                </button>
              )}
            </div>
          )
        )}
      </div>
    </div>,
    document.body
  );
};

export default RequestDetailDrawer;
