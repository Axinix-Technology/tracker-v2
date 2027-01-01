import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Lock, Unlock, X } from "lucide-react";

const UNLOCK_REASONS = ["Missed Punch", "Late Leave", "OT Fix", "Manager Correction"];

export default function LockConfirmModal({
  open,
  mode = "lock", // "lock" | "unlock"
  periodLabel = "",
  scopeLabel = "",
  blockers = { pendingApprovals: 0, missingPunches: 0, pendingOt: 0 },
  busy = false,
  onConfirm,
  onClose,
}) {
  const [ackChecked, setAckChecked] = useState(false);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) return;
    setAckChecked(false);
    setReason(mode === "lock" ? `Payroll lock (${periodLabel})` : "");
  }, [open, mode, periodLabel]);

  if (!open) return null;

  const totalBlockers =
    (blockers.pendingApprovals || 0) +
    (blockers.missingPunches || 0) +
    (blockers.pendingOt || 0);

  const canSubmit =
    mode === "lock"
      ? (totalBlockers === 0 || ackChecked) && reason.trim().length > 0
      : reason.trim().length > 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-confirm-title"
      data-attendance-theme="teal"
    >
      <div className="w-full max-w-md rounded-xl bg-surface border border-hairline shadow-xl overflow-hidden text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
          <div className="flex items-center gap-2">
            {mode === "lock" ? (
              <Lock size={15} style={{ color: "var(--att-primary-600)" }} />
            ) : (
              <Unlock size={15} style={{ color: "var(--att-warning)" }} />
            )}
            <h2 id="lock-confirm-title" className="text-[15px] leading-[22px] font-semibold text-ink">
              {mode === "lock" ? "Lock Attendance Period" : "Unlock Attendance Period"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation modal"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit && !busy) onConfirm?.(reason.trim());
          }}
          className="p-5 space-y-4 text-xs leading-[18px]"
        >
          <div className="p-3 rounded-lg border border-hairline bg-canvas space-y-1">
            <div className="font-semibold text-ink">{periodLabel}</div>
            <div className="text-[11px] leading-[16px] text-ink-muted">Scope: {scopeLabel}</div>
          </div>

          {mode === "lock" && totalBlockers > 0 && (
            <div
              className="p-3 rounded-lg border space-y-2"
              style={{
                borderColor: "var(--att-warning)",
                background: "var(--att-warning-soft)",
                color: "var(--att-warning)",
              }}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle size={14} />
                <span>{totalBlockers} unresolved item(s) in this period</span>
              </div>
              <ul className="text-[11px] leading-[16px] list-disc pl-5 space-y-0.5 text-ink">
                {blockers.pendingApprovals > 0 && (
                  <li>{blockers.pendingApprovals} pending leave/regularization approval(s)</li>
                )}
                {blockers.missingPunches > 0 && (
                  <li>{blockers.missingPunches} missing punch record(s)</li>
                )}
                {blockers.pendingOt > 0 && (
                  <li>{blockers.pendingOt} unapproved overtime request(s)</li>
                )}
              </ul>
              <label className="flex items-start gap-2 pt-1 text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={ackChecked}
                  onChange={(e) => setAckChecked(e.target.checked)}
                  className="mt-0.5"
                />
                <span className="text-[11px] leading-[16px]">
                  I acknowledge these unresolved exceptions and want to freeze this period now.
                </span>
              </label>
            </div>
          )}

          {mode === "unlock" && (
            <div className="space-y-1.5">
              <div className="text-[11px] leading-[16px] font-semibold text-ink-muted">
                Quick Reason
              </div>
              <div className="flex flex-wrap gap-1.5">
                {UNLOCK_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReason(r)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] cursor-pointer ${
                      reason === r
                        ? "font-semibold border-current bg-canvas"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                    style={reason === r ? { color: "var(--att-primary-600)" } : undefined}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
              {mode === "lock" ? "Lock Note" : "Unlock Reason"}{" "}
              <span style={{ color: "var(--att-error)" }}>*</span>
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                mode === "lock"
                  ? "Enter payroll lock reference (e.g. Dec 2026 Payroll Cut-off)"
                  : "Enter reason for reopening this period"
              }
              required
              className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-hairline">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-hairline text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !canSubmit}
              className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{
                background: mode === "lock" ? "var(--att-primary-600)" : "var(--att-warning)",
                color: "#FFFFFF",
              }}
            >
              {busy
                ? "Processing…"
                : mode === "lock"
                ? totalBlockers > 0
                  ? `Lock with ${totalBlockers} exception(s)`
                  : "Lock Period"
                : "Unlock Period"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
