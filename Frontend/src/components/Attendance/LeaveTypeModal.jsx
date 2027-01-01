import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { X } from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { getUserFriendlyError } from "../../utils/formatters";

const EMPTY_TYPE_FORM = {
  id: null,
  name: "",
  description: "",
  max_days_per_month: "2",
  max_days_per_year: "12",
  carry_forward: false,
  requires_approval: true,
  status: 1,
};

export default function LeaveTypeModal({
  open,
  initialType = null,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(EMPTY_TYPE_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (initialType) {
      setForm({
        id: initialType.id ?? initialType._id ?? null,
        name: initialType.name || "",
        description: initialType.description || "",
        max_days_per_month:
          initialType.max_days_per_month === null || initialType.max_days_per_month === undefined
            ? ""
            : String(initialType.max_days_per_month),
        max_days_per_year:
          initialType.max_days_per_year === null || initialType.max_days_per_year === undefined
            ? ""
            : String(initialType.max_days_per_year),
        carry_forward: Boolean(initialType.carry_forward),
        requires_approval: initialType.requires_approval !== false,
        status: Number(initialType.status ?? 1) === 0 ? 0 : 1,
      });
    } else {
      setForm(EMPTY_TYPE_FORM);
    }
  }, [open, initialType]);

  if (!open) return null;

  const yearNum = form.max_days_per_year === "" ? null : Number(form.max_days_per_year);
  const monthNum = form.max_days_per_month === "" ? null : Number(form.max_days_per_month);
  const quotaMismatch =
    yearNum !== null &&
    monthNum !== null &&
    !Number.isNaN(yearNum) &&
    !Number.isNaN(monthNum) &&
    yearNum > 0 &&
    monthNum > yearNum;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Leave type name is required.");
      return;
    }
    if (quotaMismatch) {
      setError("Max days per month cannot exceed annual quota.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        max_days_per_month: form.max_days_per_month === "" ? 0 : Number(form.max_days_per_month),
        max_days_per_year: form.max_days_per_year === "" ? 0 : Number(form.max_days_per_year),
        carry_forward: Boolean(form.carry_forward),
        requires_approval: Boolean(form.requires_approval),
        is_active: Number(form.status) === 1,
        status: Number(form.status) === 0 ? 0 : 1,
      };
      const res = form.id
        ? await axiosInstance.put(`/populate/update/leave_types/${form.id}`, payload)
        : await axiosInstance.post("/populate/create/leave_types", payload);
      const saved = res.data?.data || { ...payload, id: form.id };
      toast.success(form.id ? "Leave type updated" : "Leave type created");
      onSaved?.(saved);
      onClose?.();
    } catch (err) {
      setError(getUserFriendlyError(err, "Unable to save leave type."));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-type-modal-title"
      data-attendance-theme="teal"
    >
      <div className="w-full max-w-lg rounded-xl bg-surface border border-hairline shadow-xl overflow-hidden text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
          <div>
            <h2 id="leave-type-modal-title" className="text-[15px] leading-[22px] font-semibold text-ink">
              {form.id ? "Edit Leave Type" : "New Leave Type"}
            </h2>
            <p className="text-[11px] leading-[16px] text-ink-muted">
              Define default annual quota, monthly cap, and carry-forward behavior.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leave type modal"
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

          <div>
            <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
              Leave Type Name <span style={{ color: "var(--att-error)" }}>*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Enter leave type name (e.g. Casual Leave)"
              required
              className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none focus:border-current"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                Annual Quota (days)
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={form.max_days_per_year}
                onChange={(e) => setForm((p) => ({ ...p, max_days_per_year: e.target.value }))}
                placeholder="0 for None (0)"
                className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
              />
              <p className="text-[11px] leading-[16px] text-ink-muted mt-1">
                {form.max_days_per_year === "0" ? "None (0 days)" : "Default yearly entitlement."}
              </p>
            </div>

            <div>
              <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                Monthly Cap (days)
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={form.max_days_per_month}
                onChange={(e) => setForm((p) => ({ ...p, max_days_per_month: e.target.value }))}
                placeholder="0 for None (0)"
                className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
              />
              {quotaMismatch ? (
                <p className="text-[11px] leading-[16px] mt-1" style={{ color: "var(--att-error)" }}>
                  Monthly cap cannot exceed annual quota.
                </p>
              ) : (
                <p className="text-[11px] leading-[16px] text-ink-muted mt-1">
                  {form.max_days_per_month === "0" ? "None (0) — no monthly limit" : "Max days allowed per month."}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                Carry Forward
              </label>
              <select
                value={form.carry_forward ? "yes" : "no"}
                onChange={(e) => setForm((p) => ({ ...p, carry_forward: e.target.value === "yes" }))}
                className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
              >
                <option value="no">No (Lapses)</option>
                <option value="yes">Yes (Rollover)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                Approval
              </label>
              <select
                value={form.requires_approval ? "yes" : "no"}
                onChange={(e) => setForm((p) => ({ ...p, requires_approval: e.target.value === "yes" }))}
                className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
              >
                <option value="yes">Manager Approval</option>
                <option value="no">Auto-Approve</option>
              </select>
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
              placeholder="Describe eligibility or usage notes"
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
              disabled={saving || quotaMismatch}
              className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              {saving ? "Saving…" : form.id ? "Save Changes" : "Create Leave Type"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
