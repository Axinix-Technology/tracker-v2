import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { AlertTriangle, X } from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { getUserFriendlyError } from "../../utils/formatters";

const addDaysStr = (ymd, delta) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
};

export default function FinancialYearModal({
  open,
  initialFy = null,
  existingFys = [],
  onClose,
  onSaved,
}) {
  const [label, setLabel] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [fyStatus, setFyStatus] = useState("Upcoming");
  const [reopenReason, setReopenReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setReopenReason("");
    if (initialFy) {
      setLabel(initialFy.label || "");
      setStartDate(String(initialFy.start_date || "").slice(0, 10));
      setEndDate(String(initialFy.end_date || "").slice(0, 10));
      setFyStatus(initialFy.fy_status || "Upcoming");
    } else {
      const sorted = [...existingFys].sort((a, b) =>
        String(b.end_date || "").localeCompare(String(a.end_date || ""))
      );
      const latestEnd = sorted[0]?.end_date ? String(sorted[0].end_date).slice(0, 10) : "";
      const nextStart = latestEnd ? addDaysStr(latestEnd, 1) : `${new Date().getFullYear()}-04-01`;
      const startYr = Number(nextStart.slice(0, 4));
      const nextEnd = `${startYr + 1}-03-31`;
      setLabel(`FY ${startYr}-${String(startYr + 1).slice(2)}`);
      setStartDate(nextStart);
      setEndDate(nextEnd);
      setFyStatus(existingFys.length === 0 ? "Active" : "Upcoming");
    }
  }, [open, initialFy, existingFys]);

  const overlapFy = useMemo(() => {
    if (!startDate || !endDate) return null;
    return existingFys.find((fy) => {
      if (initialFy && String(fy.id ?? fy._id) === String(initialFy.id ?? initialFy._id)) {
        return false;
      }
      const s = String(fy.start_date || "").slice(0, 10);
      const e = String(fy.end_date || "").slice(0, 10);
      return s && e && startDate <= e && endDate >= s;
    });
  }, [existingFys, startDate, endDate, initialFy]);

  const datesLocked = Boolean(initialFy && initialFy.fy_status !== "Upcoming");
  const needsReopenReason = Boolean(
    initialFy &&
      (initialFy.fy_status === "Locked" || initialFy.fy_status === "Closed") &&
      fyStatus === "Active"
  );

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!label.trim()) {
      setError("Financial year label is required.");
      return;
    }
    if (!startDate || !endDate || endDate <= startDate) {
      setError("End date must be after start date.");
      return;
    }
    if (overlapFy) {
      setError(`Overlaps with existing financial year "${overlapFy.label}".`);
      return;
    }
    if (needsReopenReason && !reopenReason.trim()) {
      setError("A reopen reason is required to reactivate a Locked or Closed financial year.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        label: label.trim(),
        start_date: startDate,
        end_date: endDate,
        fy_status: fyStatus,
        ...(needsReopenReason ? { reopen_reason: reopenReason.trim() } : {}),
      };
      if (initialFy) {
        await axiosInstance.put(
          `/populate/update/financial_years/${initialFy.id ?? initialFy._id}`,
          payload
        );
        toast.success("Financial year updated");
      } else {
        await axiosInstance.post("/populate/create/financial_years", payload);
        toast.success("Financial year created");
      }
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(getUserFriendlyError(err, "Unable to save financial year."));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fy-modal-title"
      data-attendance-theme="teal"
    >
      <div className="w-full max-w-md rounded-xl bg-surface border border-hairline shadow-xl overflow-hidden text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
          <div>
            <h2 id="fy-modal-title" className="text-[15px] leading-[22px] font-semibold text-ink">
              {initialFy ? "Edit Financial Year" : "New Financial Year"}
            </h2>
            <p className="text-[11px] leading-[16px] text-ink-muted">
              Only one financial year can be Active at a time. Overlapping ranges are blocked.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close financial year modal"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs leading-[18px]">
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

          {overlapFy && (
            <div
              className="flex items-start gap-2 px-3 py-2 rounded-lg border text-[11px]"
              style={{
                borderColor: "var(--att-error)",
                background: "var(--att-error-soft)",
                color: "var(--att-error)",
              }}
            >
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>
                Overlaps with <strong>{overlapFy.label}</strong> ({String(overlapFy.start_date).slice(0, 10)} →{" "}
                {String(overlapFy.end_date).slice(0, 10)}).
              </span>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-ink mb-1">
              Label <span style={{ color: "var(--att-error)" }}>*</span>
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Enter label (e.g. FY 2026-27)"
              required
              className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-ink mb-1">
                Start Date <span style={{ color: "var(--att-error)" }}>*</span>
              </label>
              <input
                type="date"
                value={startDate}
                disabled={datesLocked}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-ink mb-1">
                End Date <span style={{ color: "var(--att-error)" }}>*</span>
              </label>
              <input
                type="date"
                value={endDate}
                disabled={datesLocked}
                onChange={(e) => setEndDate(e.target.value)}
                required
                className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none disabled:opacity-60"
              />
            </div>
          </div>
          {datesLocked && (
            <p className="text-[11px] text-ink-muted -mt-2">
              Dates are locked because this financial year is {initialFy.fy_status}.
            </p>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-ink mb-1">Status</label>
            <select
              value={fyStatus}
              onChange={(e) => setFyStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
            >
              <option value="Upcoming">Upcoming</option>
              <option value="Active">Active (Default Posting)</option>
              <option value="Locked">Locked (Read-Only)</option>
              <option value="Closed">Closed</option>
            </select>
          </div>

          {needsReopenReason && (
            <div>
              <label className="block text-[11px] font-semibold text-ink mb-1">
                Reopen Reason <span style={{ color: "var(--att-error)" }}>*</span>
              </label>
              <input
                type="text"
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Enter audit reason for reactivating this financial year"
                required
                className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
              />
            </div>
          )}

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
              disabled={saving || Boolean(overlapFy)}
              className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              {saving ? "Saving…" : initialFy ? "Save Financial Year" : "Create Financial Year"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
