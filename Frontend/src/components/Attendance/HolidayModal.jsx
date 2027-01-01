import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { AlertTriangle, RefreshCw, X } from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { getUserFriendlyError } from "../../utils/formatters";

const EMPTY_FORM = {
  id: null,
  name: "",
  date: "",
  is_optional: false,
  branch: "",
  description: "",
  status: 1,
};

export default function HolidayModal({
  open,
  initialHoliday = null,
  defaultDate = "",
  existingHolidays = [],
  branches = [],
  branchLoadError = false,
  onRetryBranches,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (initialHoliday) {
      const rawBranch = initialHoliday.branch ?? initialHoliday.branch_id;
      const branchId =
        rawBranch && typeof rawBranch === "object" ? rawBranch.id ?? rawBranch._id : rawBranch;
      setForm({
        id: initialHoliday.id ?? initialHoliday._id ?? null,
        name: initialHoliday.name || "",
        date: initialHoliday.date ? String(initialHoliday.date).slice(0, 10) : "",
        is_optional: Boolean(initialHoliday.is_optional),
        branch: branchId ? String(branchId) : "",
        description: initialHoliday.description || "",
        status: Number(initialHoliday.status ?? 1) === 0 ? 0 : 1,
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        date: defaultDate || "",
      });
    }
  }, [open, initialHoliday, defaultDate]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const isPastOrToday = Boolean(form.date && form.date <= todayStr);

  const duplicateHoliday = useMemo(() => {
    if (!form.date) return null;
    return existingHolidays.find((h) => {
      const hid = h.id ?? h._id;
      if (form.id && String(hid) === String(form.id)) return false;
      if (String(h.date || "").slice(0, 10) !== form.date) return false;
      const hBranch = h.branch && typeof h.branch === "object" ? h.branch.id ?? h.branch._id : h.branch;
      const hBranchStr = hBranch ? String(hBranch) : "";
      if (!form.branch || !hBranchStr) return true;
      return hBranchStr === form.branch;
    });
  }, [existingHolidays, form.date, form.branch, form.id]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Holiday name is required.");
      return;
    }
    if (!form.date) {
      setError("Holiday date is required.");
      return;
    }
    if (duplicateHoliday) {
      setError(`Conflicts with existing holiday "${duplicateHoliday.name}" on ${form.date}.`);
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        name: form.name.trim(),
        date: form.date,
        is_optional: Boolean(form.is_optional),
        branch: form.branch ? Number(form.branch) : null,
        description: form.description.trim(),
        status: Number(form.status) === 0 ? 0 : 1,
      };

      if (form.id) {
        await axiosInstance.put(`/populate/update/holidays/${form.id}`, payload);
        toast.success("Holiday updated");
      } else {
        await axiosInstance.post("/populate/create/holidays", payload);
        toast.success("Holiday added");
      }
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(getUserFriendlyError(err, "Unable to save holiday."));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-modal-title"
      data-attendance-theme="teal"
    >
      <div className="w-full max-w-lg rounded-xl bg-surface border border-hairline shadow-xl overflow-hidden text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
          <div>
            <h2 id="holiday-modal-title" className="text-[15px] leading-[22px] font-semibold text-ink">
              {form.id ? "Edit Holiday" : "Add Holiday"}
            </h2>
            <p className="text-[11px] leading-[16px] text-ink-muted">
              Set the holiday date, mandatory/optional status, and branch applicability.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close holiday modal"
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

          {isPastOrToday && (
            <div
              className="flex items-start gap-2 px-3 py-2 rounded-lg border text-[11px] leading-[16px]"
              style={{
                borderColor: "var(--att-warning)",
                background: "var(--att-warning-soft)",
                color: "var(--att-warning)",
              }}
            >
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>
                This date is today or in the past. Existing attendance records won&apos;t auto-recalculate.
              </span>
            </div>
          )}

          {duplicateHoliday && (
            <div
              className="flex items-start gap-2 px-3 py-2 rounded-lg border text-[11px] leading-[16px]"
              style={{
                borderColor: "var(--att-error)",
                background: "var(--att-error-soft)",
                color: "var(--att-error)",
              }}
            >
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>
                Duplicate date: &ldquo;{duplicateHoliday.name}&rdquo; is already scheduled on {form.date} for this scope.
              </span>
            </div>
          )}

          <div>
            <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
              Holiday Name <span style={{ color: "var(--att-error)" }}>*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Enter holiday name (e.g. Republic Day)"
              required
              className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                Date <span style={{ color: "var(--att-error)" }}>*</span>
              </label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                required
                className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                Category
              </label>
              <select
                value={form.is_optional ? "optional" : "mandatory"}
                onChange={(e) => setForm((p) => ({ ...p, is_optional: e.target.value === "optional" }))}
                className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
              >
                <option value="mandatory">Mandatory Holiday</option>
                <option value="optional">Optional / Floating Holiday</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] leading-[16px] font-semibold text-ink">
                  Applicable Branch
                </label>
                {branchLoadError && (
                  <button
                    type="button"
                    onClick={onRetryBranches}
                    className="inline-flex items-center gap-1 text-[11px] font-medium underline cursor-pointer"
                    style={{ color: "var(--att-primary-600)" }}
                  >
                    <RefreshCw size={10} />
                    Retry
                  </button>
                )}
              </div>
              <select
                value={form.branch}
                onChange={(e) => setForm((p) => ({ ...p, branch: e.target.value }))}
                className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
              >
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id ?? b._id} value={String(b.id ?? b._id)}>
                    {b.name}
                  </option>
                ))}
              </select>
              {branchLoadError && (
                <p className="text-[10px] leading-[14px] text-ink-muted mt-1">
                  Could not load branches; you can still save for All Branches.
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                Status
              </label>
              <select
                value={String(form.status)}
                onChange={(e) => setForm((p) => ({ ...p, status: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
              >
                <option value="1">Active</option>
                <option value="0">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Optional notes or regional details"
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
              disabled={saving || Boolean(duplicateHoliday)}
              className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              {saving ? "Saving…" : "Save Holiday"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
