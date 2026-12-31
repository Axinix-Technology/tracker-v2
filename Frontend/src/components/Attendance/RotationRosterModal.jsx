import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { addDaysYMD, buildRotationAssignmentRanges, toLocalYMD } from "../../utils/shiftRosterHelpers.js";

export default function RotationRosterModal({
  isOpen,
  isSubmitting = false,
  selectedEmployees = [],
  allEmployees = [],
  shifts = [],
  assignments = [],
  attendanceLocks = [],
  errorMessage = "",
  onClose,
  onSubmit,
}) {
  const todayKey = useMemo(() => toLocalYMD(new Date()), []);
  const [ruleName, setRuleName] = useState("");
  const [sequence, setSequence] = useState([]);
  const [intervalDays, setIntervalDays] = useState(7);
  const [horizonWeeks, setHorizonWeeks] = useState(4);
  const [startDate, setStartDate] = useState(todayKey);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setRuleName("");
    setSequence(shifts.slice(0, 2).map((s) => String(s._id)));
    setIntervalDays(7);
    setHorizonWeeks(4);
    setStartDate(todayKey);
    setLocalError("");
  }, [isOpen, shifts, todayKey]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !isSubmitting) onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, isSubmitting, onClose]);

  const targetEmployees = selectedEmployees.length > 0 ? selectedEmployees : allEmployees;
  const shiftById = useMemo(() => {
    const map = {};
    for (const s of shifts) map[String(s._id)] = s;
    return map;
  }, [shifts]);

  const generatedPayloads = useMemo(
    () =>
      buildRotationAssignmentRanges({
        employees: targetEmployees,
        shiftSequence: sequence.filter(Boolean).map(Number),
        intervalDays: Number(intervalDays) || 7,
        startDate,
        horizonDays: (Number(horizonWeeks) || 4) * 7,
        existingAssignments: assignments,
        attendanceLocks,
        todayKey,
      }),
    [targetEmployees, sequence, intervalDays, startDate, horizonWeeks, assignments, attendanceLocks, todayKey]
  );

  if (!isOpen) return null;

  const activeError = localError || errorMessage;

  const moveStep = (idx, dir) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= sequence.length) return;
    const next = [...sequence];
    [next[idx], next[nextIdx]] = [next[nextIdx], next[idx]];
    setSequence(next);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setLocalError("");
    if (!ruleName.trim()) {
      setLocalError("Enter a rotation rule name.");
      return;
    }
    const cleanSeq = sequence.filter(Boolean).map(Number);
    if (cleanSeq.length < 2) {
      setLocalError("Add at least 2 shifts to rotate between.");
      return;
    }
    if (!startDate) {
      setLocalError("Select a start date.");
      return;
    }
    if (generatedPayloads.length === 0) {
      setLocalError("No unassigned future slots found in the selected horizon.");
      return;
    }

    onSubmit?.({
      rule: {
        name: ruleName.trim(),
        shift_sequence: cleanSeq,
        interval_days: Number(intervalDays) || 7,
        start_date: startDate,
        employee_ids: targetEmployees.map((emp) => Number(emp._id)),
        is_active: true,
      },
      assignmentsPayload: generatedPayloads,
    });
  };

  return createPortal(
    <div
      data-module="hr"
      data-attendance-theme="teal"
      role="dialog"
      aria-modal="true"
      aria-label="Rotational Auto-Roster"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose?.();
      }}
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-hairline bg-surface text-ink p-5 space-y-4">
        <div className="flex items-start justify-between border-b border-hairline-soft pb-3">
          <div>
            <h2 className="text-base font-semibold text-ink leading-[1.25] flex items-center gap-2">
              <RefreshCw size={15} style={{ color: "var(--att-primary-600)" }} />
              <span>Rotational Auto-Roster</span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Applies to {targetEmployees.length} {targetEmployees.length === 1 ? "employee" : "employees"} (skips locked &amp; assigned days)
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close rotational roster modal"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label htmlFor="rotation-rule-name" className="block font-medium text-ink mb-1">
              Rotation Rule Name *
            </label>
            <input
              id="rotation-rule-name"
              type="text"
              autoFocus
              value={ruleName}
              onChange={(e) => {
                setRuleName(e.target.value);
                setLocalError("");
              }}
              placeholder="Enter rotation rule name"
              disabled={isSubmitting}
              className="w-full px-3 py-2 bg-surface border border-hairline rounded-lg text-ink outline-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-ink">Shift Sequence *</span>
              <button
                type="button"
                disabled={shifts.length === 0 || isSubmitting}
                onClick={() => setSequence((prev) => [...prev, String(shifts[0]?._id || "")])}
                className="inline-flex items-center gap-1 font-semibold cursor-pointer"
                style={{ color: "var(--att-primary-600)" }}
              >
                <Plus size={12} /> Add Step
              </button>
            </div>
            <div className="space-y-1.5">
              {sequence.map((sid, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-14 text-[11px] font-medium text-ink-muted tabular-nums">
                    Step {idx + 1}
                  </span>
                  <select
                    value={sid}
                    onChange={(e) => {
                      const next = [...sequence];
                      next[idx] = e.target.value;
                      setSequence(next);
                      setLocalError("");
                    }}
                    disabled={isSubmitting}
                    className="flex-1 px-2.5 py-1.5 bg-surface border border-hairline rounded-lg text-ink outline-none cursor-pointer"
                  >
                    {shifts.map((s) => (
                      <option key={s._id} value={String(s._id)}>
                        {s.name} ({s.startTime}–{s.endTime})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={idx === 0 || isSubmitting}
                    onClick={() => moveStep(idx, -1)}
                    aria-label="Move step up"
                    className="p-1.5 rounded border border-hairline hover:bg-surface-1 disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sequence.length - 1 || isSubmitting}
                    onClick={() => moveStep(idx, 1)}
                    aria-label="Move step down"
                    className="p-1.5 rounded border border-hairline hover:bg-surface-1 disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown size={12} />
                  </button>
                  {sequence.length > 2 && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setSequence((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove step"
                      className="p-1.5 rounded border border-hairline hover:bg-surface-1 cursor-pointer"
                      style={{ color: "var(--att-error)" }}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="rotation-start-date" className="block font-medium text-ink mb-1">
                Start Date *
              </label>
              <input
                id="rotation-start-date"
                type="date"
                value={startDate}
                min={todayKey}
                onChange={(e) => setStartDate(e.target.value)}
                disabled={isSubmitting}
                className="w-full px-2.5 py-1.5 bg-surface border border-hairline rounded-lg text-ink outline-none"
              />
            </div>
            <div>
              <label htmlFor="rotation-interval" className="block font-medium text-ink mb-1">
                Rotate Every
              </label>
              <select
                id="rotation-interval"
                value={intervalDays}
                onChange={(e) => setIntervalDays(Number(e.target.value))}
                disabled={isSubmitting}
                className="w-full px-2.5 py-1.5 bg-surface border border-hairline rounded-lg text-ink outline-none cursor-pointer"
              >
                <option value={7}>7 days (Weekly)</option>
                <option value={14}>14 days (Bi-Weekly)</option>
                <option value={30}>30 days (Monthly)</option>
              </select>
            </div>
            <div>
              <label htmlFor="rotation-horizon" className="block font-medium text-ink mb-1">
                Generate For
              </label>
              <select
                id="rotation-horizon"
                value={horizonWeeks}
                onChange={(e) => setHorizonWeeks(Number(e.target.value))}
                disabled={isSubmitting}
                className="w-full px-2.5 py-1.5 bg-surface border border-hairline rounded-lg text-ink outline-none cursor-pointer"
              >
                <option value={4}>4 weeks</option>
                <option value={8}>8 weeks</option>
                <option value={12}>12 weeks</option>
              </select>
            </div>
          </div>

          {/* Live Cycle Preview */}
          <div className="rounded-lg border border-hairline bg-surface-1 px-3 py-2.5 space-y-1 text-[11px]">
            <div className="font-semibold text-ink">
              Cycle Preview ({startDate} → {addDaysYMD(startDate, horizonWeeks * 7 - 1)})
            </div>
            <div className="text-ink-muted">
              {sequence
                .map((sid, idx) => `Cycle ${idx + 1}: ${shiftById[sid]?.name || "Shift"}`)
                .join(" → ")}
            </div>
            <div className="text-ink-muted tabular-nums">
              Generates <strong>{generatedPayloads.length}</strong> shift {generatedPayloads.length === 1 ? "range" : "ranges"} across unassigned dates.
            </div>
          </div>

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
              disabled={isSubmitting}
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-xs font-medium text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || shifts.length < 2 || generatedPayloads.length === 0}
              className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              {isSubmitting ? "Generating…" : "Save & Generate Roster"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
