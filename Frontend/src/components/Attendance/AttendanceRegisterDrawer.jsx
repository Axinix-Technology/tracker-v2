import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { ChevronLeft, ChevronRight, Lock, RotateCcw, Trash2, X } from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { getUserFriendlyError } from "../../utils/formatters";

const fmtTime = (raw) => {
  if (!raw) return "—";
  const s = String(raw);
  if (/^\d{2}:\d{2}/.test(s)) return s.slice(0, 5);
  const dt = new Date(s);
  return Number.isNaN(dt.getTime())
    ? s.slice(0, 5)
    : dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
};

const computePreviewHours = (ci, co, overnight) => {
  if (!ci || !co) return null;
  const [h1, m1] = ci.split(":").map(Number);
  const [h2, m2] = co.split(":").map(Number);
  if ([h1, m1, h2, m2].some((n) => Number.isNaN(n))) return null;
  let mins1 = h1 * 60 + m1;
  let mins2 = h2 * 60 + m2;
  if (overnight || mins2 <= mins1) mins2 += 24 * 60;
  return Math.round(((mins2 - mins1) / 60) * 100) / 100;
};

export default function AttendanceRegisterDrawer({
  open,
  row,
  isLocked = false,
  lockReason = "",
  canEdit = false,
  hasPrevException = false,
  hasNextException = false,
  onPrevException,
  onNextException,
  onClose,
  onSaved,
}) {
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [overnight, setOvernight] = useState(false);
  const [status, setStatus] = useState("Present");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [togglingPunchId, setTogglingPunchId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !row) return;
    setError("");
    setReason("");
    const ci = row.checkInRaw ? fmtTime(row.checkInRaw) : "";
    const co = row.checkOutRaw ? fmtTime(row.checkOutRaw) : "";
    setCheckIn(ci === "—" ? "" : ci);
    setCheckOut(co === "—" ? "" : co);
    setOvernight(Boolean(row.isOvernight));
    setStatus(row.status || "Present");
  }, [open, row]);

  const previewHours = useMemo(
    () => computePreviewHours(checkIn, checkOut, overnight),
    [checkIn, checkOut, overnight]
  );

  if (!open || !row) return null;

  const punches = Array.isArray(row.punches) ? row.punches : [];
  const manualEdits = Array.isArray(row.rulesSnapshot?.manual_edits)
    ? row.rulesSnapshot.manual_edits
    : [];
  const readOnly = isLocked || !canEdit;

  const handleSaveCorrection = async (e) => {
    e.preventDefault();
    if (readOnly) return;
    if (!reason.trim()) {
      setError("A mandatory correction reason is required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await axiosInstance.put(`/populate/update/attendances/${row.id}`, {
        manual_correction: true,
        correction_reason: reason.trim(),
        corrected_check_in: checkIn || null,
        corrected_check_out: checkOut || null,
        overnight_checkout: overnight,
        status,
      });
      toast.success("Attendance correction saved");
      setReason("");
      onSaved?.();
    } catch (err) {
      setError(getUserFriendlyError(err, "Unable to save attendance correction."));
    } finally {
      setSaving(false);
    }
  };

  const handleIgnoreDuplicatePunch = async (punch) => {
    if (readOnly || togglingPunchId) return;
    setTogglingPunchId(punch.id);
    try {
      await axiosInstance.put(`/populate/update/attendance_punches/${punch.id}`, {
        status: 0,
      });
      toast.success("Duplicate punch ignored and hours recalculated");
      onSaved?.();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to ignore punch."));
    } finally {
      setTogglingPunchId(null);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[990] flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-drawer-title"
      data-attendance-theme="teal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-xl h-full bg-surface border-l border-hairline shadow-2xl flex flex-col text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline gap-2">
          <div className="min-w-0">
            <h2 id="register-drawer-title" className="text-[16px] leading-[22px] font-semibold text-ink truncate">
              {row.employeeName}
            </h2>
            <p className="text-[11px] leading-[16px] text-ink-muted tabular-nums">
              {row.date} · Shift: {row.shiftLabel}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!hasPrevException}
              onClick={onPrevException}
              title="Previous exception"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-hairline text-[11px] font-medium text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft size={13} />
              Prev
            </button>
            <button
              type="button"
              disabled={!hasNextException}
              onClick={onNextException}
              title="Next exception"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-hairline text-[11px] font-medium text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
            >
              Next
              <ChevronRight size={13} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close attendance drawer"
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs leading-[18px]">
          {isLocked && (
            <div
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs"
              style={{
                borderColor: "var(--att-warning)",
                background: "var(--att-warning-soft)",
                color: "var(--att-warning)",
              }}
            >
              <Lock size={14} className="shrink-0" />
              <span>
                <strong>Locked by Payroll</strong>
                {lockReason ? ` — ${lockReason}` : ". Editing is disabled for this date."}
              </span>
            </div>
          )}

          {/* Chronological Punch Timeline */}
          <section className="space-y-2">
            <h3 className="text-[11px] leading-[16px] font-semibold uppercase tracking-wider text-ink-muted">
              Punch Timeline ({punches.length})
            </h3>
            {punches.length === 0 ? (
              <div className="p-3 rounded-xl border border-hairline bg-canvas text-ink-muted">
                No raw punch sessions recorded for this date.
              </div>
            ) : (
              <div className="space-y-2">
                {punches.map((p, idx) => (
                  <div
                    key={p.id || idx}
                    className="p-3 rounded-xl border border-hairline bg-canvas flex items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-ink capitalize">
                          {p.punch_type || "work"}
                        </span>
                        <span className="tabular-nums text-ink">
                          {fmtTime(p.check_in)} → {p.check_out ? fmtTime(p.check_out) : "Open"}
                        </span>
                        {p.source && (
                          <span className="px-1.5 py-0.5 rounded border border-hairline text-[10px] leading-[14px] text-ink-muted">
                            {p.source}
                          </span>
                        )}
                        {p.auto_closed && (
                          <span className="px-1.5 py-0.5 rounded border border-hairline text-[10px] leading-[14px] text-ink-muted">
                            Auto-Closed
                          </span>
                        )}
                      </div>
                    </div>
                    {!readOnly && punches.length > 1 && p.id && (
                      <button
                        type="button"
                        disabled={togglingPunchId === p.id}
                        onClick={() => handleIgnoreDuplicatePunch(p)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-hairline text-[11px] text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 size={11} />
                        Ignore Duplicate
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Raw vs Edited Audit History */}
          <section className="space-y-2">
            <h3 className="text-[11px] leading-[16px] font-semibold uppercase tracking-wider text-ink-muted">
              Edit Audit Trail ({manualEdits.length})
            </h3>
            {manualEdits.length === 0 ? (
              <div className="p-3 rounded-xl border border-hairline bg-canvas text-ink-muted">
                No manual edits applied.
              </div>
            ) : (
              <div className="space-y-2">
                {manualEdits
                  .slice()
                  .reverse()
                  .map((ed, i) => (
                    <div key={i} className="p-3 rounded-xl border border-hairline bg-canvas space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">{ed.actor_name || "HR Admin"}</span>
                        <span className="text-[10px] leading-[14px] text-ink-muted tabular-nums">
                          {String(ed.edited_at || "").slice(0, 16).replace("T", " ")}
                        </span>
                      </div>
                      <div className="text-[11px] leading-[16px] tabular-nums text-ink-muted">
                        Raw: {ed.raw_check_in || "—"} – {ed.raw_check_out || "—"} ({ed.previous_status}) →{" "}
                        <span className="text-ink font-medium">
                          {ed.new_check_in || "—"} – {ed.new_check_out || "—"} ({ed.new_status})
                        </span>
                      </div>
                      <div className="text-[11px] leading-[16px] text-ink">Reason: {ed.reason}</div>
                    </div>
                  ))}
              </div>
            )}
          </section>

          {/* Manual Correction Form (Unlocked only) */}
          {!readOnly && (
            <form onSubmit={handleSaveCorrection} className="space-y-3 pt-3 border-t border-hairline">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] leading-[16px] font-semibold uppercase tracking-wider text-ink-muted">
                  Manual Correction
                </h3>
                {previewHours !== null && (
                  <span
                    className="text-[11px] leading-[16px] font-semibold tabular-nums"
                    style={{ color: "var(--att-primary-600)" }}
                  >
                    Preview: {previewHours}h worked
                  </span>
                )}
              </div>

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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                    Check-In (24h)
                  </label>
                  <input
                    type="time"
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                    Check-Out (24h)
                  </label>
                  <input
                    type="time"
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                  >
                    <option value="Present">Present</option>
                    <option value="Half Day">Half Day</option>
                    <option value="Absent">Absent</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Work From Home">Work From Home</option>
                  </select>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={overnight}
                  onChange={(e) => setOvernight(e.target.checked)}
                />
                <span>Check-Out is next day (+1d overnight shift)</span>
              </label>

              <div>
                <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                  Correction Reason <span style={{ color: "var(--att-error)" }}>*</span>
                </label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Enter reason for audit trail (e.g. Missed biometric punch-out)"
                  required
                  className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const ci = row.checkInRaw ? fmtTime(row.checkInRaw) : "";
                    const co = row.checkOutRaw ? fmtTime(row.checkOutRaw) : "";
                    setCheckIn(ci === "—" ? "" : ci);
                    setCheckOut(co === "—" ? "" : co);
                    setStatus(row.status || "Present");
                    setReason("");
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-hairline text-xs text-ink-muted hover:text-ink cursor-pointer"
                >
                  <RotateCcw size={12} />
                  Reset
                </button>
                <button
                  type="submit"
                  disabled={saving || !reason.trim()}
                  className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  {saving ? "Saving…" : "Save Correction"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
