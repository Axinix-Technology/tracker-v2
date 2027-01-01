import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { X } from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { getUserFriendlyError } from "../../utils/formatters";

const QUICK_CHIPS = [-1, -0.5, 0.5, 1];

export default function AdjustBalanceModal({
  open,
  targets = [], // Array of { employeeId, employeeName, leaveTypeId, leaveTypeName, available }
  onClose,
  onSaved,
}) {
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDelta("");
    setReason("");
    setError("");
    setConfirmDiscard(false);
  }, [open]);

  if (!open || targets.length === 0) return null;

  const isBulk = targets.length > 1;
  const single = targets[0];
  const parsedDelta = delta === "" || delta === "-" ? null : Number(delta);
  const validDelta = parsedDelta !== null && !Number.isNaN(parsedDelta) && parsedDelta !== 0;
  const isDirty = delta !== "" || reason.trim() !== "";

  const handleRequestClose = () => {
    if (isDirty && !saving) {
      setConfirmDiscard(true);
      return;
    }
    onClose?.();
  };

  const applyQuickChip = (val) => {
    const base = validDelta ? parsedDelta : 0;
    const next = Math.round((base + val) * 100) / 100;
    setDelta(next === 0 ? "" : String(next));
    setConfirmDiscard(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validDelta) {
      setError("Enter a non-zero day adjustment (e.g. +1 or -0.5).");
      return;
    }
    if (!reason.trim()) {
      setError("A mandatory reason is required for audit traceability.");
      return;
    }

    setSaving(true);
    setError("");
    const txType = parsedDelta > 0 ? "adjustment_credit" : "adjustment_debit";
    const qty = Math.abs(parsedDelta);

    try {
      for (const t of targets) {
        await axiosInstance.post("/populate/create/leave_transactions", {
          employeeId: t.employeeId,
          leaveTypeId: t.leaveTypeId,
          type: txType,
          quantity: qty,
          description: reason.trim(),
        });
      }
      toast.success(
        isBulk
          ? `Adjusted ${targets.length} balance(s) by ${parsedDelta > 0 ? "+" : ""}${parsedDelta}d`
          : `Adjusted ${single.employeeName} (${single.leaveTypeName}) by ${parsedDelta > 0 ? "+" : ""}${parsedDelta}d`
      );
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(getUserFriendlyError(err, "Unable to save balance adjustment."));
    } finally {
      setSaving(false);
    }
  };

  const previewAvailable =
    !isBulk && validDelta
      ? Math.round((Number(single.available || 0) + parsedDelta) * 100) / 100
      : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1010] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adjust-balance-title"
      data-attendance-theme="teal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleRequestClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl bg-surface border border-hairline shadow-xl overflow-hidden text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
          <div>
            <h2 id="adjust-balance-title" className="text-[15px] leading-[22px] font-semibold text-ink">
              {isBulk ? `Bulk Adjust (${targets.length} Selected)` : "Adjust Leave Balance"}
            </h2>
            <p className="text-[11px] leading-[16px] text-ink-muted">
              {isBulk
                ? "Applies the same credit or debit entry to all selected balances."
                : `${single.employeeName} · ${single.leaveTypeName}`}
            </p>
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Close adjustment modal"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs leading-[18px]">
          {confirmDiscard && (
            <div
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-[11px] leading-[16px]"
              style={{
                borderColor: "var(--att-warning)",
                background: "var(--att-warning-soft)",
                color: "var(--att-warning)",
              }}
            >
              <span>Discard unsaved adjustment?</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onClose?.()}
                  className="font-semibold underline cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(false)}
                  className="text-ink underline cursor-pointer"
                >
                  Keep editing
                </button>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg border text-xs"
              style={{
                borderColor: "var(--att-error)",
                background: "var(--att-error-soft)",
                color: "var(--att-error)",
              }}
            >
              {error}
            </div>
          )}

          {!isBulk && (
            <div className="flex items-center justify-between p-3 rounded-lg border border-hairline bg-canvas tabular-nums">
              <div>
                <div className="text-[11px] leading-[16px] text-ink-muted">Current Available</div>
                <div className="text-[15px] leading-[22px] font-semibold text-ink">
                  {single.available} d
                </div>
              </div>
              {previewAvailable !== null && (
                <div className="text-right">
                  <div className="text-[11px] leading-[16px] text-ink-muted">New Available</div>
                  <div
                    className="text-[15px] leading-[22px] font-semibold"
                    style={{
                      color:
                        previewAvailable < 0 ? "var(--att-error)" : "var(--att-primary-600)",
                    }}
                  >
                    {previewAvailable} d
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] leading-[16px] font-semibold text-ink">
                Adjustment (days) <span style={{ color: "var(--att-error)" }}>*</span>
              </label>
              <div className="flex items-center gap-1">
                {QUICK_CHIPS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => applyQuickChip(c)}
                    className="px-2 py-0.5 rounded border border-hairline bg-canvas hover:bg-surface-1 text-[11px] leading-[16px] font-medium tabular-nums cursor-pointer"
                  >
                    {c > 0 ? `+${c}` : c}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="number"
              step="0.5"
              value={delta}
              onChange={(e) => {
                setDelta(e.target.value);
                setConfirmDiscard(false);
              }}
              placeholder="Enter positive to credit or negative to debit (e.g. 1.5 or -0.5)"
              className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
              Reason <span style={{ color: "var(--att-error)" }}>*</span>
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setConfirmDiscard(false);
              }}
              placeholder="Enter reason (e.g. Mid-year onboarding credit or balance correction)"
              required
              className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-hairline">
            <button
              type="button"
              onClick={handleRequestClose}
              className="px-3.5 py-2 rounded-lg border border-hairline text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !validDelta || !reason.trim()}
              className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              {saving ? "Saving…" : "Save Adjustment"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
