import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import "../../styles/attendanceTheme.css";

const EMPTY_SHIFT = {
  name: "",
  start_time: "09:00",
  end_time: "18:00",
  grace_period_mins: 15,
  is_active: true,
};

const toHHMM = (val, fallback) => {
  if (!val) return fallback;
  const s = String(val).trim();
  return /^\d{2}:\d{2}/.test(s) ? s.slice(0, 5) : fallback;
};

export default function ShiftEditorModal({
  shiftData,
  assignedCount = 0,
  isOpen,
  isSaving = false,
  onClose,
  onSave,
}) {
  const [formData, setFormData] = useState(EMPTY_SHIFT);
  const [validationError, setValidationError] = useState("");

  // Always reset modal state when opening or switching target shift.
  useEffect(() => {
    if (!isOpen) return;
    setValidationError("");
    if (shiftData) {
      setFormData({
        _id: shiftData._id || shiftData.id,
        name: shiftData.name || "",
        start_time: toHHMM(shiftData.start_time ?? shiftData.startTime, "09:00"),
        end_time: toHHMM(shiftData.end_time ?? shiftData.endTime, "18:00"),
        grace_period_mins: Number(shiftData.grace_period_mins ?? shiftData.allowedLateness ?? 15),
        is_active: shiftData.is_active ?? shiftData.isActive ?? true,
      });
    } else {
      setFormData({ ...EMPTY_SHIFT });
    }
  }, [shiftData, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !isSaving) onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const handleChange = (field, value) => {
    if (validationError) setValidationError("");
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const isOvernight = Boolean(
    formData.start_time && formData.end_time && formData.end_time < formData.start_time
  );
  const isZeroDuration = Boolean(
    formData.start_time && formData.end_time && formData.end_time === formData.start_time
  );

  const durationText = (() => {
    if (!formData.start_time || !formData.end_time || isZeroDuration) return "0h 00m";
    const [sh, sm] = formData.start_time.split(":").map(Number);
    const [eh, em] = formData.end_time.split(":").map(Number);
    const startMins = sh * 60 + sm;
    let endMins = eh * 60 + em;
    if (endMins <= startMins) endMins += 1440;
    const diff = endMins - startMins;
    return `${Math.floor(diff / 60)}h ${String(diff % 60).padStart(2, "0")}m`;
  })();

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isSaving) return;
    if (!formData.name.trim()) {
      setValidationError("Enter a shift profile name.");
      return;
    }
    if (isZeroDuration) {
      setValidationError("Start time and end time cannot be identical.");
      return;
    }
    onSave({
      ...(formData._id ? { _id: formData._id } : {}),
      name: formData.name.trim(),
      start_time: formData.start_time,
      end_time: formData.end_time,
      grace_period_mins: Math.max(0, Number(formData.grace_period_mins) || 0),
      is_active: Boolean(formData.is_active),
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      data-module="hr"
      data-attendance-theme="teal"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shift-modal-title"
        className="w-full max-w-lg rounded-xl border border-hairline bg-surface overflow-hidden flex flex-col max-h-[90vh]"
        style={{ boxShadow: "var(--att-shadow-drawer)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-hairline flex items-center justify-between bg-surface-1/60">
          <div>
            <h3 id="shift-modal-title" className="text-base font-semibold text-ink">
              {formData._id ? "Edit Shift Profile" : "Create Shift Profile"}
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">Configure shift timings and grace period</p>
          </div>
          <button
            type="button"
            aria-label="Close shift editor"
            onClick={onClose}
            className="text-ink-muted hover:text-ink text-xl font-bold p-1 rounded-md transition-colors cursor-pointer"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1">
          <p className="text-[11px] text-ink-muted">Fields marked <span style={{ color: "var(--att-error)" }}>*</span> are required.</p>

          <div>
            <label htmlFor="shift-name" className="block text-xs font-semibold text-ink-muted mb-1 uppercase tracking-wider">
              Shift Profile Name <span style={{ color: "var(--att-error)" }}>*</span>
            </label>
            <input
              id="shift-name"
              type="text"
              required
              autoFocus
              value={formData.name}
              onChange={(e) => handleChange("name", e.target.value)}
              placeholder="Enter shift name"
              className="lmx-input w-full"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="shift-start" className="block text-xs font-semibold text-ink-muted mb-1 uppercase">
                Start Time <span style={{ color: "var(--att-error)" }}>*</span>
              </label>
              <input
                id="shift-start"
                type="time"
                required
                value={formData.start_time}
                onChange={(e) => handleChange("start_time", e.target.value)}
                className="lmx-input w-full"
              />
            </div>
            <div>
              <label htmlFor="shift-end" className="block text-xs font-semibold text-ink-muted mb-1 uppercase">
                End Time <span style={{ color: "var(--att-error)" }}>*</span>
              </label>
              <input
                id="shift-end"
                type="time"
                required
                value={formData.end_time}
                onChange={(e) => handleChange("end_time", e.target.value)}
                className="lmx-input w-full"
              />
            </div>
            <div>
              <label htmlFor="shift-grace" className="block text-xs font-semibold text-ink-muted mb-1 uppercase">
                Grace (mins)
              </label>
              <input
                id="shift-grace"
                type="number"
                min={0}
                max={180}
                value={formData.grace_period_mins}
                onChange={(e) => handleChange("grace_period_mins", Number(e.target.value))}
                className="lmx-input w-full"
              />
            </div>
          </div>

          <div className="rounded-lg border border-hairline bg-surface-1 px-3 py-2 text-xs flex items-center justify-between gap-2">
            <span className="text-ink-muted">Live Schedule Preview</span>
            <span className="font-semibold text-ink tabular-nums">
              {durationText}
              {isOvernight ? ` · Ends next day ${formData.end_time}` : ""}
            </span>
          </div>

          {formData._id && assignedCount > 0 && (
            <div
              className="rounded-lg border px-3 py-2 text-xs"
              style={{
                borderColor: "var(--att-warning)",
                background: "color-mix(in srgb, var(--att-warning) 10%, transparent)",
                color: "var(--att-text-primary)",
              }}
            >
              Affects <strong>{assignedCount}</strong> assigned {assignedCount === 1 ? "employee" : "employees"} on future roster dates.
            </div>
          )}

          <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(formData.is_active)}
              onChange={(e) => handleChange("is_active", e.target.checked)}
            />
            Active shift profile
          </label>

          {validationError && (
            <p className="text-xs font-medium" style={{ color: "var(--att-error)" }}>
              {validationError}
            </p>
          )}

          <div className="pt-3 border-t border-hairline flex justify-end gap-3">
            <button type="button" disabled={isSaving} onClick={onClose} className="tracker-btn-ghost cursor-pointer disabled:opacity-50">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              {isSaving ? "Saving..." : formData._id ? "Update Shift" : "Create Shift"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
