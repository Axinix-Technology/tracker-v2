import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Users, Calendar, AlertTriangle } from "lucide-react";

const toLocalYMD = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const BulkShiftAssignModal = ({
  isOpen,
  isSubmitting = false,
  selectedEmployees = [],
  hiddenSelectedCount = 0,
  shifts = [],
  assignments = [],
  errorMessage = "",
  onClose,
  onSubmit,
}) => {
  const [shiftId, setShiftId] = useState("");
  const [startDate, setStartDate] = useState(() => toLocalYMD(new Date()));
  const [endDate, setEndDate] = useState("");
  const [assignMode, setAssignMode] = useState("unassigned");
  const [localError, setLocalError] = useState("");

  const dialogRef = useRef(null);
  const firstFieldRef = useRef(null);
  const prevFocusedRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    prevFocusedRef.current = document.activeElement;
    setShiftId(shifts[0]?._id ? String(shifts[0]._id) : "");
    setStartDate(toLocalYMD(new Date()));
    setEndDate("");
    setAssignMode("unassigned");
    setLocalError("");
    const timer = window.setTimeout(() => {
      firstFieldRef.current?.focus();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      if (prevFocusedRef.current && typeof prevFocusedRef.current.focus === "function") {
        prevFocusedRef.current.focus();
      }
    };
  }, [isOpen, shifts]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose?.();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  const deptBreakdown = useMemo(() => {
    const counts = {};
    for (const emp of selectedEmployees) {
      const rawDept = emp.professionalInfo?.department;
      const dept = typeof rawDept === "object" ? rawDept?.name || "Unassigned" : rawDept || "Unassigned";
      counts[dept] = (counts[dept] || 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [selectedEmployees]);

  const shiftNameById = useMemo(() => {
    const map = {};
    for (const s of shifts) {
      map[String(s._id)] = s.name;
    }
    return map;
  }, [shifts]);

  const previewSummary = useMemo(() => {
    if (!isOpen || !startDate) {
      return { willAutoClose: 0, conflicts: [], eligibleIds: [], skippedIds: [] };
    }
    const effEnd = endDate || null;
    let willAutoClose = 0;
    const conflicts = [];
    const eligibleIds = [];
    const skippedIds = [];

    const byEmp = {};
    for (const a of assignments) {
      const key = String(a.employeeId || "");
      if (!key) continue;
      if (!byEmp[key]) byEmp[key] = [];
      byEmp[key].push(a);
    }

    for (const emp of selectedEmployees) {
      const empId = String(emp._id);
      const list = byEmp[empId] || [];
      const empName =
        `${emp.basicInfo?.firstName || ""} ${emp.basicInfo?.lastName || ""}`.trim() ||
        emp.email ||
        `Employee #${empId}`;

      let empBlocked = false;
      for (const a of list) {
        const aStart = a.startDateKey || "";
        const aEnd = a.endDateKey || null;
        if (!aStart) continue;

        const overlaps =
          (effEnd === null || aStart <= effEnd) && (aEnd === null || aEnd >= startDate);
        if (!overlaps) continue;

        // Open-ended rows starting strictly before the new start date are safely auto-closed.
        if (aEnd === null && aStart < startDate) {
          willAutoClose += 1;
        } else {
          empBlocked = true;
          const shiftName =
            typeof a.shiftId === "object"
              ? a.shiftId?.name || shiftNameById[String(a.shiftId?._id || "")] || "Existing shift"
              : shiftNameById[String(a.shiftId || "")] || "Existing shift";
          conflicts.push({
            empId,
            empName,
            detail: `${shiftName} (${aStart} to ${aEnd || "ongoing"})`,
          });
          break;
        }
      }

      if (empBlocked && assignMode === "unassigned") {
        skippedIds.push(emp._id);
      } else {
        eligibleIds.push(emp._id);
      }
    }

    return { willAutoClose, conflicts, eligibleIds, skippedIds };
  }, [isOpen, startDate, endDate, assignments, selectedEmployees, shiftNameById, assignMode]);

  if (!isOpen) return null;

  const activeError = localError || errorMessage;
  const selectedShift = shifts.find((s) => String(s._id) === String(shiftId));
  const hasBlockingConflicts = assignMode === "overwrite" && previewSummary.conflicts.length > 0;
  const targetIds = assignMode === "unassigned" ? previewSummary.eligibleIds : selectedEmployees.map((emp) => emp._id);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setLocalError("");

    if (!selectedEmployees.length) {
      setLocalError("Select at least one employee to assign a shift.");
      return;
    }
    if (!shiftId) {
      setLocalError("Please choose a shift profile.");
      return;
    }
    if (!startDate) {
      setLocalError("Please choose a start date.");
      return;
    }
    if (endDate && endDate < startDate) {
      setLocalError("End date cannot be earlier than start date.");
      return;
    }
    if (assignMode === "unassigned" && targetIds.length === 0) {
      setLocalError("All selected employees already have overlapping shifts. Switch to Overwrite if you want to replace them.");
      return;
    }
    if (hasBlockingConflicts) {
      setLocalError("Resolve or deselect conflicting employees before assigning.");
      return;
    }

    onSubmit?.({
      shiftId: Number(shiftId),
      start_date: startDate,
      end_date: endDate || null,
      employeeIds: targetIds,
      mode: assignMode,
    });
  };

  return createPortal(
    <div
      data-attendance-theme="teal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-shift-assign-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 overflow-y-auto backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-hairline bg-surface text-ink my-auto"
        style={{ boxShadow: "var(--att-shadow-md)" }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-3.5 border-b border-hairline-soft bg-surface">
          <div>
            <h2 id="bulk-shift-assign-title" className="text-[15px] font-semibold text-ink">
              Assign Shift
            </h2>
            <p className="text-[11px] text-ink-muted flex items-center gap-1.5 mt-0.5">
              <Users size={12} aria-hidden="true" />
              <span>
                {selectedEmployees.length}{" "}
                {selectedEmployees.length === 1 ? "employee" : "employees"} selected
                {hiddenSelectedCount > 0 && ` (${hiddenSelectedCount} outside current filter)`}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => !isSubmitting && onClose?.()}
            disabled={isSubmitting}
            aria-label="Close assign shift modal"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
            <span>* Required fields</span>
            {deptBreakdown.length > 0 && (
              <span className="truncate max-w-xs" title={deptBreakdown.map(([d, c]) => `${d}: ${c}`).join(", ")}>
                {deptBreakdown.slice(0, 3).map(([d, c]) => `${d} (${c})`).join(" · ")}
                {deptBreakdown.length > 3 ? ` · +${deptBreakdown.length - 3} more` : ""}
              </span>
            )}
          </div>

          <div>
            <label
              htmlFor="bulk-shift-select"
              className="block text-xs font-medium text-ink mb-1"
            >
              Shift Profile *
            </label>
            <select
              ref={firstFieldRef}
              id="bulk-shift-select"
              value={shiftId}
              onChange={(e) => {
                setShiftId(e.target.value);
                setLocalError("");
              }}
              disabled={isSubmitting}
              className="w-full px-3 py-2 text-xs bg-surface border border-hairline rounded-lg text-ink outline-none cursor-pointer"
            >
              <option value="">Select shift profile</option>
              {shifts.map((s) => (
                <option key={s._id} value={String(s._id)}>
                  {s.name} ({s.startTime} – {s.endTime})
                </option>
              ))}
            </select>
            {selectedShift && (
              <p className="text-[11px] text-ink-muted mt-1">
                Grace period: {selectedShift.grace_period_mins ?? 15} mins
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="bulk-shift-start"
                className="block text-xs font-medium text-ink mb-1"
              >
                Start Date *
              </label>
              <div className="relative">
                <Calendar
                  size={13}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
                />
                <input
                  id="bulk-shift-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setLocalError("");
                  }}
                  disabled={isSubmitting}
                  className="w-full pl-8 pr-2.5 py-2 text-xs bg-surface border border-hairline rounded-lg text-ink outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="bulk-shift-end"
                className="block text-xs font-medium text-ink mb-1"
              >
                End Date (optional)
              </label>
              <input
                id="bulk-shift-end"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setLocalError("");
                }}
                disabled={isSubmitting}
                className="w-full px-2.5 py-2 text-xs bg-surface border border-hairline rounded-lg text-ink outline-none"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-ink mb-1.5">Assignment Mode</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label
                className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer transition"
                style={{
                  borderColor: assignMode === "unassigned" ? "var(--att-primary-600)" : "var(--att-border)",
                  background: assignMode === "unassigned" ? "var(--att-primary-50)" : "transparent",
                }}
              >
                <input
                  type="radio"
                  name="bulk-assign-mode"
                  value="unassigned"
                  checked={assignMode === "unassigned"}
                  onChange={() => {
                    setAssignMode("unassigned");
                    setLocalError("");
                  }}
                  className="mt-0.5 accent-teal-700"
                />
                <span>
                  <span className="block font-semibold text-ink">Fill Unassigned only</span>
                  <span className="block text-[11px] text-ink-muted">
                    Skips {previewSummary.skippedIds.length} with existing overlap
                  </span>
                </span>
              </label>
              <label
                className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer transition"
                style={{
                  borderColor: assignMode === "overwrite" ? "var(--att-primary-600)" : "var(--att-border)",
                  background: assignMode === "overwrite" ? "var(--att-primary-50)" : "transparent",
                }}
              >
                <input
                  type="radio"
                  name="bulk-assign-mode"
                  value="overwrite"
                  checked={assignMode === "overwrite"}
                  onChange={() => {
                    setAssignMode("overwrite");
                    setLocalError("");
                  }}
                  className="mt-0.5 accent-teal-700"
                />
                <span>
                  <span className="block font-semibold text-ink">Overwrite check</span>
                  <span className="block text-[11px] text-ink-muted">
                    Flags {previewSummary.conflicts.length} existing overlap
                    {previewSummary.conflicts.length === 1 ? "" : "s"}
                  </span>
                </span>
              </label>
            </div>
          </div>

          {previewSummary.willAutoClose > 0 && !hasBlockingConflicts && (
            <div className="rounded-lg border border-hairline bg-surface-1 px-3 py-2 text-[11px] text-ink">
              {previewSummary.willAutoClose} ongoing{" "}
              {previewSummary.willAutoClose === 1 ? "assignment" : "assignments"} will
              automatically close the day before {startDate}.
            </div>
          )}

          {hasBlockingConflicts && (
            <div
              role="alert"
              className="rounded-lg border px-3 py-2.5 text-[11px] space-y-1.5"
              style={{
                borderColor: "var(--att-warning)",
                background: "color-mix(in srgb, var(--att-warning) 10%, transparent)",
                color: "var(--att-text-primary)",
              }}
            >
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle size={13} aria-hidden="true" style={{ color: "var(--att-warning)" }} />
                <span>
                  {previewSummary.conflicts.length} date{" "}
                  {previewSummary.conflicts.length === 1 ? "overlap" : "overlaps"} block this assignment
                </span>
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-ink-muted max-h-32 overflow-y-auto pr-1">
                {previewSummary.conflicts.map((c) => (
                  <li key={c.empId}>
                    <span className="font-medium text-ink">{c.empName}</span>: {c.detail}
                  </li>
                ))}
              </ul>
              <p className="text-ink-muted">
                Choose a later Start Date or close this modal to deselect these employees.
              </p>
            </div>
          )}

          {activeError && (
            <div
              role="alert"
              className="rounded-lg border px-3 py-2 text-xs"
              style={{
                borderColor: "var(--att-error)",
                background: "color-mix(in srgb, var(--att-error) 10%, transparent)",
                color: "var(--att-error)",
              }}
            >
              {activeError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-hairline-soft">
            <button
              type="button"
              onClick={() => !isSubmitting && onClose?.()}
              disabled={isSubmitting}
              className="att-tx px-3.5 py-2 rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-xs font-medium text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                isSubmitting ||
                shifts.length === 0 ||
                targetIds.length === 0 ||
                hasBlockingConflicts
              }
              className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              {isSubmitting
                ? "Assigning…"
                : `Assign to ${targetIds.length}`}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default BulkShiftAssignModal;
