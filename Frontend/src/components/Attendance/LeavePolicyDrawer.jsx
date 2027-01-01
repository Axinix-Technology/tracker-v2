import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { Info, Plus, Trash2, X } from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { getUserFriendlyError } from "../../utils/formatters";
import SearchableMultiSelect from "../Common/SearchableMultiSelect";

const makeEmptyConfigRow = (defaultLeaveTypeId = "") => ({
  leaveType: defaultLeaveTypeId ? String(defaultLeaveTypeId) : "",
  maxDaysPerYear: "12",
  maxDaysPerMonth: "2",
  carryForward: false,
  carryForwardLimit: "",
  maxContinuousDays: "",
});

const validateQuotaRow = (row) => {
  const errors = {};
  const yr = row.maxDaysPerYear === "" || row.maxDaysPerYear === null || row.maxDaysPerYear === undefined
    ? null
    : Number(row.maxDaysPerYear);
  const mo = row.maxDaysPerMonth === "" || row.maxDaysPerMonth === null || row.maxDaysPerMonth === undefined
    ? null
    : Number(row.maxDaysPerMonth);
  const cf = row.carryForwardLimit === "" || row.carryForwardLimit === null || row.carryForwardLimit === undefined
    ? null
    : Number(row.carryForwardLimit);
  const cont = row.maxContinuousDays === "" || row.maxContinuousDays === null || row.maxContinuousDays === undefined
    ? null
    : Number(row.maxContinuousDays);

  if (yr !== null && yr > 0) {
    if (mo !== null && mo > yr) errors.maxDaysPerMonth = "Cannot exceed annual quota";
    if (row.carryForward && cf !== null && cf > yr) errors.carryForwardLimit = "Cannot exceed annual quota";
    if (cont !== null && cont > yr) errors.maxContinuousDays = "Cannot exceed annual quota";
  }
  return errors;
};

export default function LeavePolicyDrawer({
  open,
  draft,
  setDraft,
  leaveTypes = [],
  roles = [],
  departments = [],
  designations = [],
  onClose,
  onSaved,
  onOpenQuickLeaveType,
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const rowErrors = useMemo(
    () => (Array.isArray(draft?.leaves_config) ? draft.leaves_config.map(validateQuotaRow) : []),
    [draft?.leaves_config]
  );

  const hasRowErrors = rowErrors.some((e) => Object.keys(e).length > 0);

  if (!open || !draft) return null;

  const updateRow = (index, patch) => {
    setDraft((prev) => {
      const list = Array.isArray(prev.leaves_config) ? [...prev.leaves_config] : [];
      list[index] = { ...list[index], ...patch };
      return { ...prev, leaves_config: list };
    });
  };

  const addRow = () => {
    const usedIds = new Set((draft.leaves_config || []).map((r) => String(r.leaveType)));
    const nextAvailable = leaveTypes.find((lt) => !usedIds.has(String(lt.id ?? lt._id)));
    setDraft((prev) => ({
      ...prev,
      leaves_config: [
        ...(prev.leaves_config || []),
        makeEmptyConfigRow(nextAvailable ? (nextAvailable.id ?? nextAvailable._id) : ""),
      ],
    }));
  };

  const removeRow = (index) => {
    setDraft((prev) => ({
      ...prev,
      leaves_config: (prev.leaves_config || []).filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!draft.name.trim()) {
      setError("Policy name is required.");
      return;
    }
    if (!draft.effective_from) {
      setError("Effective from date is required.");
      return;
    }
    if (draft.effective_to && draft.effective_to < draft.effective_from) {
      setError("Effective to date cannot be earlier than effective from date.");
      return;
    }
    if (!Array.isArray(draft.leaves_config) || draft.leaves_config.length === 0) {
      setError("Add at least one leave type rule to this policy.");
      return;
    }
    const missingType = draft.leaves_config.some((r) => !r.leaveType);
    if (missingType) {
      setError("Select a leave type for every quota row.");
      return;
    }
    if (hasRowErrors) {
      setError("Fix the highlighted quota boundary errors before saving.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        name: draft.name.trim(),
        description: draft.description?.trim() || "",
        effective_from: draft.effective_from,
        effective_to: draft.effective_to || null,
        version: Number(draft.version || 1),
        is_active: Number(draft.status) === 1,
        status: Number(draft.status) === 0 ? 0 : 1,
        sandwich_rule_enabled: Boolean(draft.sandwich_rule_enabled),
        role_ids: (draft.applicable_roles || []).map((x) => (typeof x === "object" ? x.id ?? x._id : x)),
        department_ids: (draft.applicable_departments || []).map((x) => (typeof x === "object" ? x.id ?? x._id : x)),
        designation_ids: (draft.applicable_designations || []).map((x) => (typeof x === "object" ? x.id ?? x._id : x)),
        leaves_config: draft.leaves_config.map((r) => ({
          leaveType: Number(r.leaveType),
          maxDaysPerYear: r.maxDaysPerYear === "" ? null : Number(r.maxDaysPerYear),
          maxDaysPerMonth: r.maxDaysPerMonth === "" ? null : Number(r.maxDaysPerMonth),
          carryForward: Boolean(r.carryForward),
          carryForwardLimit:
            r.carryForward && r.carryForwardLimit !== "" ? Number(r.carryForwardLimit) : null,
          maxContinuousDays: r.maxContinuousDays === "" ? null : Number(r.maxContinuousDays),
        })),
      };

      if (draft.id) {
        await axiosInstance.put(`/populate/update/leave_policies/${draft.id}`, payload);
        toast.success("Leave policy updated");
      } else {
        await axiosInstance.post("/populate/create/leave_policies", payload);
        toast.success("Leave policy created");
      }
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(getUserFriendlyError(err, "Unable to save leave policy."));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[990] flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-policy-drawer-title"
      data-attendance-theme="teal"
    >
      <div className="w-full max-w-2xl h-full bg-surface border-l border-hairline shadow-2xl flex flex-col text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
          <div>
            <h2 id="leave-policy-drawer-title" className="text-[16px] leading-[22px] font-semibold text-ink">
              {draft.id ? "Edit Leave Policy" : "New Leave Policy"}
            </h2>
            <p className="text-[11px] leading-[16px] text-ink-muted">
              Configure entitlement quotas, carry-forward caps, scope, and sandwich rules.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leave policy drawer"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs leading-[18px]">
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

          {/* Section 1: Policy & Scope */}
          <section className="space-y-3">
            <h3 className="text-[11px] leading-[16px] font-semibold uppercase tracking-wider text-ink-muted">
              1. Policy & Scope
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                  Policy Name <span style={{ color: "var(--att-error)" }}>*</span>
                </label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Enter policy name (e.g. Standard Full-Time Leave)"
                  required
                  className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                  Status
                </label>
                <select
                  value={String(draft.status)}
                  onChange={(e) => setDraft((p) => ({ ...p, status: Number(e.target.value) }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                >
                  <option value="1">Active</option>
                  <option value="0">Inactive</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                  Effective From <span style={{ color: "var(--att-error)" }}>*</span>
                </label>
                <input
                  type="date"
                  value={draft.effective_from || ""}
                  onChange={(e) => setDraft((p) => ({ ...p, effective_from: e.target.value }))}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                  Effective To
                </label>
                <input
                  type="date"
                  value={draft.effective_to || ""}
                  onChange={(e) => setDraft((p) => ({ ...p, effective_to: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                  Version
                </label>
                <input
                  type="number"
                  min="1"
                  value={draft.version ?? 1}
                  onChange={(e) => setDraft((p) => ({ ...p, version: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={draft.description || ""}
                onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
                placeholder="Describe who this leave policy applies to"
                className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <SearchableMultiSelect
                label="Roles"
                items={roles}
                selected={draft.applicable_roles || []}
                onChange={(vals) => setDraft((p) => ({ ...p, applicable_roles: vals }))}
                placeholder="All roles"
              />
              <SearchableMultiSelect
                label="Departments"
                items={departments}
                selected={draft.applicable_departments || []}
                onChange={(vals) => setDraft((p) => ({ ...p, applicable_departments: vals }))}
                placeholder="All departments"
              />
              <SearchableMultiSelect
                label="Designations"
                items={designations}
                selected={draft.applicable_designations || []}
                onChange={(vals) => setDraft((p) => ({ ...p, applicable_designations: vals }))}
                placeholder="All designations"
              />
            </div>
          </section>

          {/* Section 2: Entitlements & Carry-Forward */}
          <section className="space-y-3 pt-2 border-t border-hairline">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[11px] leading-[16px] font-semibold uppercase tracking-wider text-ink-muted">
                  2. Leave Quotas & Carry-Forward
                </h3>
                <p className="text-[11px] leading-[16px] text-ink-muted">
                  Enter <span className="font-medium text-ink">0</span> for None (0), or leave blank for Unlimited.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenQuickLeaveType?.()}
                  className="px-2.5 py-1.5 rounded-lg border border-hairline text-[11px] font-medium text-ink hover:bg-surface-1 cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus size={12} />
                  Create Leave Type
                </button>
                <button
                  type="button"
                  onClick={addRow}
                  className="att-tx px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  <Plus size={12} />
                  Add Leave Row
                </button>
              </div>
            </div>

            {leaveTypes.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-hairline bg-canvas text-center space-y-2">
                <p className="text-xs font-medium text-ink">No leave types available yet</p>
                <p className="text-[11px] leading-[16px] text-ink-muted">
                  Create your first leave type inline without losing your policy draft.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenQuickLeaveType?.()}
                  className="att-tx px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  <Plus size={13} />
                  + Create Leave Type
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {(draft.leaves_config || []).map((row, idx) => {
                  const errs = rowErrors[idx] || {};
                  return (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl border border-hairline bg-canvas space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1">
                          <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                            Leave Type <span style={{ color: "var(--att-error)" }}>*</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <select
                              value={String(row.leaveType || "")}
                              onChange={(e) => {
                                if (e.target.value === "__create__") {
                                  onOpenQuickLeaveType?.(idx);
                                  return;
                                }
                                updateRow(idx, { leaveType: e.target.value });
                              }}
                              className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-surface text-ink outline-none"
                            >
                              <option value="">Select leave type…</option>
                              {leaveTypes.map((lt) => (
                                <option key={lt.id ?? lt._id} value={String(lt.id ?? lt._id)}>
                                  {lt.name}
                                </option>
                              ))}
                              <option value="__create__">+ Create Leave Type…</option>
                            </select>
                          </div>
                        </div>

                        {(draft.leaves_config || []).length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeRow(idx)}
                            aria-label="Remove leave row"
                            className="mt-5 p-1.5 rounded-lg text-ink-muted hover:text-ink cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[11px] leading-[16px] font-medium text-ink mb-1">
                            Annual Quota
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={row.maxDaysPerYear ?? ""}
                            onChange={(e) => updateRow(idx, { maxDaysPerYear: e.target.value })}
                            placeholder="Unlimited"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
                          />
                          <span className="text-[10px] leading-[14px] text-ink-muted">
                            {row.maxDaysPerYear === "" ? "Unlimited" : row.maxDaysPerYear === "0" ? "None (0)" : `${row.maxDaysPerYear} d/yr`}
                          </span>
                        </div>

                        <div>
                          <label className="block text-[11px] leading-[16px] font-medium text-ink mb-1">
                            Monthly Cap
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={row.maxDaysPerMonth ?? ""}
                            onChange={(e) => updateRow(idx, { maxDaysPerMonth: e.target.value })}
                            placeholder="Unlimited"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
                          />
                          {errs.maxDaysPerMonth ? (
                            <span className="text-[10px] leading-[14px]" style={{ color: "var(--att-error)" }}>
                              {errs.maxDaysPerMonth}
                            </span>
                          ) : (
                            <span className="text-[10px] leading-[14px] text-ink-muted">
                              {row.maxDaysPerMonth === "" ? "Unlimited" : row.maxDaysPerMonth === "0" ? "None (0)" : `${row.maxDaysPerMonth} d/mo`}
                            </span>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] leading-[16px] font-medium text-ink mb-1">
                            Carry Forward
                          </label>
                          <select
                            value={row.carryForward ? "yes" : "no"}
                            onChange={(e) =>
                              updateRow(idx, {
                                carryForward: e.target.value === "yes",
                                carryForwardLimit: e.target.value === "yes" ? row.carryForwardLimit : "",
                              })
                            }
                            className="w-full px-2 py-1.5 rounded-lg border border-hairline bg-surface text-ink outline-none"
                          >
                            <option value="no">No (Lapses)</option>
                            <option value="yes">Yes (Rollover)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] leading-[16px] font-medium text-ink mb-1">
                            {row.carryForward ? "Carry-Fwd Cap" : "Max Continuous"}
                          </label>
                          {row.carryForward ? (
                            <>
                              <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={row.carryForwardLimit ?? ""}
                                onChange={(e) => updateRow(idx, { carryForwardLimit: e.target.value })}
                                placeholder="Unlimited"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
                              />
                              {errs.carryForwardLimit ? (
                                <span className="text-[10px] leading-[14px]" style={{ color: "var(--att-error)" }}>
                                  {errs.carryForwardLimit}
                                </span>
                              ) : (
                                <span className="text-[10px] leading-[14px] text-ink-muted">
                                  {row.carryForwardLimit === "" ? "Unlimited" : row.carryForwardLimit === "0" ? "None (0)" : `Max ${row.carryForwardLimit}d`}
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={row.maxContinuousDays ?? ""}
                                onChange={(e) => updateRow(idx, { maxContinuousDays: e.target.value })}
                                placeholder="Unlimited"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
                              />
                              {errs.maxContinuousDays ? (
                                <span className="text-[10px] leading-[14px]" style={{ color: "var(--att-error)" }}>
                                  {errs.maxContinuousDays}
                                </span>
                              ) : (
                                <span className="text-[10px] leading-[14px] text-ink-muted">
                                  {row.maxContinuousDays === "" ? "Unlimited" : `${row.maxContinuousDays}d max`}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 3: Sandwich Rule */}
          <section className="space-y-2 pt-2 border-t border-hairline">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[11px] leading-[16px] font-semibold uppercase tracking-wider text-ink-muted">
                3. Sandwich Rule
              </h3>
              <span
                title="When enabled, week-offs and holidays falling strictly between two leave days are counted as leave days."
                className="text-ink-muted cursor-help"
              >
                <Info size={13} />
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-hairline bg-canvas">
              <div>
                <div className="font-medium text-ink">Count sandwiched week-offs & holidays as leave</div>
                <p className="text-[11px] leading-[16px] text-ink-muted">
                  Applies when an employee takes leave on both sides of a weekend or holiday.
                </p>
              </div>
              <select
                value={draft.sandwich_rule_enabled ? "yes" : "no"}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, sandwich_rule_enabled: e.target.value === "yes" }))
                }
                className="px-3 py-1.5 rounded-lg border border-hairline bg-surface text-ink outline-none"
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </div>
          </section>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-hairline text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || hasRowErrors}
              className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              {saving ? "Saving…" : draft.id ? "Save Policy" : "Create Policy"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
