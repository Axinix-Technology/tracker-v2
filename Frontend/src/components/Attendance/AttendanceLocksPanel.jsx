import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import axiosInstance from "../../api/axiosInstance.js";
import { getUserFriendlyError } from "../../utils/formatters.js";
import SearchableDropdown from "../Common/SearchableDropdown.jsx";
import DataStateView, { TableSkeleton } from "../ui/DataStateView.jsx";
import { Lock, Unlock, Plus, Trash2, RefreshCw } from "lucide-react";

const EMPTY_LOCK_FORM = {
  start_date: "",
  end_date: "",
  department_id: "",
  reason: "",
};

const fmtDate = (val) => {
  if (!val) return "—";
  return String(val).slice(0, 10);
};

export default function AttendanceLocksPanel({ canManage = false }) {
  const [locks, setLocks] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_LOCK_FORM });
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [confirmUnlockId, setConfirmUnlockId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const fetchLocks = useCallback(async () => {
    setLoading(true);
    setFetchError("");
    try {
      const res = await axiosInstance.post("/populate/read/attendance_locks", {
        filter: { status: 1 },
        sort: { start_date: -1 },
        limit: 50,
      });
      setLocks(res?.data?.data || []);
    } catch (err) {
      setFetchError(getUserFriendlyError(err) || "Unable to load attendance lock periods.");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchDepartments = useCallback(async () => {
    try {
      const res = await axiosInstance.post("/populate/read/departments", {
        fields: ["id", "name"],
        limit: 200,
      });
      setDepartments(res?.data?.data || []);
    } catch {
      setDepartments([]);
    }
  }, []);

  useEffect(() => {
    fetchLocks();
    if (canManage) fetchDepartments();
  }, [fetchLocks, fetchDepartments, canManage]);

  const deptNameById = (id) => {
    if (!id) return "Company-wide";
    const found = departments.find((d) => String(d.id ?? d._id) === String(id));
    return found?.name || `Department #${id}`;
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!form.start_date || !form.end_date) {
      setFormError("Start date and end date are required.");
      return;
    }
    if (form.end_date < form.start_date) {
      setFormError("End date must be on or after start date.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        start_date: form.start_date,
        end_date: form.end_date,
        reason: form.reason.trim(),
      };
      if (form.department_id) {
        payload.department_id = Number(form.department_id);
      }
      await axiosInstance.post("/populate/create/attendance_locks", payload);
      toast.success("Attendance period locked.");
      setShowForm(false);
      setForm({ ...EMPTY_LOCK_FORM });
      await fetchLocks();
    } catch (err) {
      setFormError(getUserFriendlyError(err) || "Unable to lock attendance period.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (lock, nextActive) => {
    const id = lock.id ?? lock._id;
    setBusyId(id);
    try {
      await axiosInstance.put(`/populate/update/attendance_locks/${id}`, {
        is_active: nextActive,
      });
      toast.success(nextActive ? "Attendance period re-locked." : "Attendance period unlocked.");
      setConfirmUnlockId(null);
      await fetchLocks();
    } catch (err) {
      toast.error(getUserFriendlyError(err) || "Unable to update lock state.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id) => {
    setBusyId(id);
    try {
      await axiosInstance.delete(`/populate/delete/attendance_locks/${id}`);
      toast.success("Lock record deleted.");
      setConfirmDeleteId(null);
      await fetchLocks();
    } catch (err) {
      toast.error(getUserFriendlyError(err) || "Unable to delete lock record.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-3 pt-2 border-t border-hairline-soft">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
            <Lock size={14} aria-hidden="true" />
            Attendance freeze periods
          </h2>
          <p className="text-xs text-ink-muted">
            Locked periods block punches, regularizations, leaves, WFH, comp-off, and shift edits until unlocked.
          </p>
        </div>

        {!showForm && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchLocks}
              disabled={loading}
              aria-label="Refresh freeze periods"
              className="p-2 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setForm({ ...EMPTY_LOCK_FORM });
                  setFormError("");
                  setShowForm(true);
                }}
                className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border border-hairline bg-surface hover:bg-surface-1 text-ink"
              >
                <Plus size={13} aria-hidden="true" />
                Lock period
              </button>
            )}
          </div>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="relative z-10 bg-surface border border-hairline rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between border-b border-hairline pb-2">
            <div>
              <h3 className="text-xs font-semibold text-ink">New attendance freeze period</h3>
              <p className="text-[11px] text-ink-muted">Fields marked * are required.</p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setShowForm(false);
                setFormError("");
              }}
              className="text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="lock-start-date" className="block text-xs font-medium text-ink mb-1">
                Start date *
              </label>
              <input
                id="lock-start-date"
                type="date"
                required
                value={form.start_date}
                onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                className="lmx-input w-full"
              />
            </div>

            <div>
              <label htmlFor="lock-end-date" className="block text-xs font-medium text-ink mb-1">
                End date *
              </label>
              <input
                id="lock-end-date"
                type="date"
                required
                min={form.start_date || undefined}
                value={form.end_date}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                className="lmx-input w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink mb-1">
                Scope
              </label>
              <SearchableDropdown
                options={[
                  { value: "", label: "Company-wide (all departments)" },
                  ...departments.map((d) => ({
                    value: String(d.id ?? d._id),
                    label: d.name,
                  })),
                ]}
                value={form.department_id}
                onChange={(val) => setForm((f) => ({ ...f, department_id: val }))}
                placeholder="Company-wide (all departments)"
                searchPlaceholder="Search department..."
              />
            </div>

            <div>
              <label htmlFor="lock-reason" className="block text-xs font-medium text-ink mb-1">
                Reason
              </label>
              <input
                id="lock-reason"
                type="text"
                maxLength={255}
                value={form.reason}
                onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="Enter lock reason"
                className="lmx-input w-full"
              />
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-3 py-2 text-xs text-[var(--color-danger)]"
            >
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              <Lock size={12} aria-hidden="true" />
              {saving ? "Locking..." : "Lock period"}
            </button>
          </div>
        </form>
      )}

      <DataStateView
        loading={loading}
        error={fetchError}
        isEmpty={locks.length === 0}
        skeleton={<TableSkeleton rows={3} />}
        emptyTitle="No attendance freeze periods configured"
        emptyDescription="Lock a date range before running monthly payroll."
        onRetry={fetchLocks}
      >
        <div className="overflow-x-auto rounded-xl border border-hairline bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-hairline bg-surface-1 text-[11px] font-medium text-ink-muted">
              <tr>
                <th className="px-3.5 py-2.5">Period</th>
                <th className="px-3.5 py-2.5">Scope</th>
                <th className="px-3.5 py-2.5">Reason</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-soft">
              {locks.map((lock) => {
                const id = lock.id ?? lock._id;
                const active = Boolean(lock.is_active);
                const isBusy = busyId === id;
                const deptLabel = lock.department?.name || deptNameById(lock.department_id ?? lock.department);
                return (
                  <tr key={id} className="hover:bg-surface-1/60 transition-colors">
                    <td className="px-3.5 py-2.5 font-medium text-ink whitespace-nowrap">
                      {fmtDate(lock.start_date)} &rarr; {fmtDate(lock.end_date)}
                    </td>
                    <td className="px-3.5 py-2.5 text-ink-muted">{deptLabel}</td>
                    <td className="px-3.5 py-2.5 text-ink-muted max-w-xs truncate">
                      {lock.reason || "—"}
                    </td>
                    <td className="px-3.5 py-2.5">
                      {active ? (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium bg-[var(--color-warning)]/15 text-[var(--color-warning)]">
                          <Lock size={10} aria-hidden="true" />
                          Locked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium bg-[var(--color-success)]/15 text-[var(--color-success)]">
                          <Unlock size={10} aria-hidden="true" />
                          Unlocked
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      {!canManage ? (
                        <span className="text-ink-muted">Read only</span>
                      ) : active ? (
                        confirmUnlockId === id ? (
                          <span className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleActive(lock, false)}
                              className="text-xs font-semibold text-[var(--color-warning)] hover:underline cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? "Unlocking..." : "Confirm unlock"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmUnlockId(null)}
                              className="text-xs text-ink-muted hover:text-ink cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmUnlockId(id)}
                            className="text-xs font-medium text-ink hover:underline underline-offset-4 cursor-pointer"
                          >
                            Unlock
                          </button>
                        )
                      ) : confirmDeleteId === id ? (
                        <span className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(id)}
                            className="text-xs font-semibold text-[var(--color-danger)] hover:underline cursor-pointer disabled:opacity-50"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-xs text-ink-muted hover:text-ink cursor-pointer"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleActive(lock, true)}
                            className="text-xs font-medium hover:underline underline-offset-4 cursor-pointer disabled:opacity-50"
                            style={{ color: "var(--att-primary-600)" }}
                          >
                            Re-lock
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete lock ${fmtDate(lock.start_date)} to ${fmtDate(lock.end_date)}`}
                            onClick={() => setConfirmDeleteId(id)}
                            className="text-ink-muted hover:text-ink cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </DataStateView>
    </section>
  );
}
