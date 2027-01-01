import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  CalendarOff,
  Users,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import ProfileImage from "@components/Common/ProfileImage";
import {
  resolveLeaveEmployeeId,
  resolveLeaveTypeInfo,
  getHalfDayTag,
  computeApprovalCapacityDelta,
  normalizeYmd,
} from "../../utils/teamCalendarHelpers";

/**
 * Slide-over Day Coverage Drawer for 3.2.2 Team Calendar.
 * Pins Pending Requests at top with live "If approved: X/Y available" delta,
 * followed by On Leave (with AM/PM tags) and collapsible Available team members.
 */
export default function DayCoverageDrawer({
  dayCoverage,
  formattedDate,
  employeesMap,
  leaveTypesMap,
  canApprove = false,
  actionBusy = false,
  hasPrevDay = false,
  hasNextDay = false,
  onPrevDay,
  onNextDay,
  onResolveApproval,
  onClose,
}) {
  const closeBtnRef = useRef(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectNote, setRejectNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const [showAvailable, setShowAvailable] = useState(false);

  const hasDayCoverage = Boolean(dayCoverage);
  const activeYmd = dayCoverage?.ymd || "";

  useEffect(() => {
    setRejectingId(null);
    setRejectNote("");
    setNoteError("");
    if (hasDayCoverage) {
      closeBtnRef.current?.focus();
    }
  }, [hasDayCoverage, activeYmd]);

  useEffect(() => {
    if (!dayCoverage) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dayCoverage, onClose]);

  if (!dayCoverage) return null;

  const handleApprove = async (leave) => {
    if (!onResolveApproval || actionBusy) return;
    await onResolveApproval(leave, "Approved", "Approved from Team Calendar");
  };

  const handleRejectSubmit = async (leave) => {
    const trimmed = rejectNote.trim();
    if (trimmed.length < 5) {
      setNoteError("Add a short reason (at least 5 characters) before rejecting.");
      return;
    }
    setNoteError("");
    const ok = await onResolveApproval(leave, "Rejected", trimmed);
    if (ok) {
      setRejectingId(null);
      setRejectNote("");
    }
  };

  return createPortal(
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-coverage-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close day coverage"
        onClick={onClose}
        className="flex-1 bg-black/30 backdrop-blur-[2px] cursor-pointer"
      />

      {/* Drawer Panel */}
      <aside
        className="w-full max-w-md h-full bg-surface border-l border-hairline flex flex-col overflow-hidden"
        style={{ boxShadow: "var(--att-shadow-drawer)" }}
      >
        {/* Header with < Prev Day | Next Day > stepper */}
        <header className="px-4 py-3.5 border-b border-hairline bg-surface-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] leading-[1.35] font-semibold uppercase tracking-wider text-ink-muted">
                Day Coverage
              </p>
              <h2
                id="day-coverage-title"
                className="text-[16px] leading-[1.25] font-semibold text-ink mt-0.5"
              >
                {formattedDate}
              </h2>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="att-tx att-press p-1.5 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="inline-flex items-center gap-1.5 text-[12px] leading-[1.35] font-mono tabular-nums font-semibold text-ink">
              <Users size={13} className="text-ink-muted" aria-hidden="true" />
              Available: {dayCoverage.availableCount}/{dayCoverage.totalTeam}
              {dayCoverage.isLowCoverage && (
                <span
                  className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] leading-[1.2] font-sans font-semibold"
                  style={{ background: "var(--att-warning-bg)", color: "var(--att-warning)" }}
                >
                  <AlertTriangle size={11} aria-hidden="true" />
                  Low coverage
                </span>
              )}
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!hasPrevDay}
                onClick={onPrevDay}
                aria-label="Previous day"
                className="att-tx px-2 py-1 rounded-md border border-hairline bg-surface text-[11px] leading-[1.35] font-semibold text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer inline-flex items-center gap-0.5"
              >
                <ChevronLeft size={13} aria-hidden="true" />
                Prev
              </button>
              <button
                type="button"
                disabled={!hasNextDay}
                onClick={onNextDay}
                aria-label="Next day"
                className="att-tx px-2 py-1 rounded-md border border-hairline bg-surface text-[11px] leading-[1.35] font-semibold text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer inline-flex items-center gap-0.5"
              >
                Next
                <ChevronRight size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-hairline">
          {/* Holiday Banner */}
          {dayCoverage.holiday && (
            <section className="px-4 py-3 bg-surface-1/50 flex items-center gap-2 text-[13px] leading-[1.45] text-ink">
              <CalendarOff size={15} style={{ color: "var(--att-primary-600)" }} aria-hidden="true" />
              <span>
                Holiday: <strong>{dayCoverage.holiday.name || "Scheduled Holiday"}</strong>
              </span>
            </section>
          )}

          {/* Section 1: Pending Requests (Pinned at Top) */}
          <section className="px-4 py-3.5 space-y-2.5">
            <p className="text-[11px] leading-[1.35] font-semibold uppercase tracking-wider text-ink-muted">
              Pending Requests ({dayCoverage.pending.length})
            </p>

            {dayCoverage.pending.length === 0 ? (
              <p className="text-[13px] leading-[1.45] text-ink-muted">
                No pending leave requests for this day.
              </p>
            ) : (
              <div className="divide-y divide-hairline border border-hairline rounded-lg overflow-hidden">
                {dayCoverage.pending.map((leave) => {
                  const lid = leave._id || leave.id;
                  const eid = resolveLeaveEmployeeId(leave);
                  const emp = employeesMap?.get(eid);
                  const typeInfo = resolveLeaveTypeInfo(leave, leaveTypesMap);
                  const halfTag = getHalfDayTag(leave);
                  const delta = computeApprovalCapacityDelta(dayCoverage, leave);
                  const isRejecting = rejectingId === lid;

                  return (
                    <div key={lid} className="p-3 space-y-2 bg-surface">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <ProfileImage
                            profileImage={emp?.profileImage}
                            firstName={emp?.firstName || "E"}
                            lastName={emp?.lastName || ""}
                            px={28}
                          />
                          <div className="min-w-0">
                            <p className="text-[13px] leading-[1.45] font-semibold text-ink truncate">
                              {emp?.fullName || "Employee"}
                            </p>
                            <p className="text-[11px] leading-[1.35] text-ink-muted">
                              {typeInfo.name}
                              {halfTag && (
                                <span className="ml-1.5 px-1.5 py-0.2 rounded border border-hairline bg-surface-1 font-semibold">
                                  {halfTag}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <span
                          className="text-[11px] leading-[1.35] font-mono tabular-nums px-2 py-0.5 rounded font-semibold shrink-0"
                          style={{
                            background: delta.dropsBelowThreshold
                              ? "var(--att-warning-bg)"
                              : "var(--att-elevated)",
                            color: delta.dropsBelowThreshold
                              ? "var(--att-warning)"
                              : "var(--att-ink-muted)",
                          }}
                        >
                          If approved: {delta.nextAvailable}/{delta.totalTeam} available
                        </span>
                      </div>

                      <p className="text-[11px] leading-[1.35] text-ink-muted font-mono tabular-nums">
                        {normalizeYmd(leave.startDate ?? leave.start_date)} →{" "}
                        {normalizeYmd(leave.endDate ?? leave.end_date)}
                      </p>

                      {canApprove && (
                        <div className="pt-1">
                          {isRejecting ? (
                            <div className="space-y-2">
                              <label
                                htmlFor={`cal-reject-note-${lid}`}
                                className="block text-[11px] leading-[1.35] font-semibold text-ink"
                              >
                                Rejection reason <span aria-hidden="true">*</span>
                              </label>
                              <textarea
                                id={`cal-reject-note-${lid}`}
                                rows={2}
                                value={rejectNote}
                                onChange={(e) => {
                                  setRejectNote(e.target.value);
                                  if (noteError) setNoteError("");
                                }}
                                placeholder="Explain why this request is rejected (min 5 characters)"
                                className="w-full px-2.5 py-1.5 text-[12px] leading-[1.45] rounded-lg border border-hairline bg-surface text-ink outline-none"
                              />
                              {noteError && (
                                <p className="text-[11px] leading-[1.35]" style={{ color: "var(--att-error)" }}>
                                  {noteError}
                                </p>
                              )}
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => handleRejectSubmit(leave)}
                                  className="att-tx att-press px-3 py-1.5 rounded-lg text-[12px] leading-[1.35] font-semibold cursor-pointer disabled:opacity-50"
                                  style={{ background: "var(--att-error)", color: "#FFFFFF" }}
                                >
                                  Confirm Reject
                                </button>
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => {
                                    setRejectingId(null);
                                    setRejectNote("");
                                    setNoteError("");
                                  }}
                                  className="att-tx px-2.5 py-1.5 rounded-lg border border-hairline text-[12px] leading-[1.35] font-medium text-ink-muted hover:text-ink cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => handleApprove(leave)}
                                className="att-tx att-press inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] leading-[1.35] font-semibold cursor-pointer disabled:opacity-50"
                                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                              >
                                <CheckCircle2 size={13} aria-hidden="true" />
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => {
                                  setRejectingId(lid);
                                  setRejectNote("");
                                  setNoteError("");
                                }}
                                className="att-tx att-press inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-hairline text-[12px] leading-[1.35] font-semibold text-ink hover:bg-surface-1 cursor-pointer disabled:opacity-50"
                              >
                                <XCircle size={13} aria-hidden="true" />
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Approved On Leave (with AM/PM tags) */}
          <section className="px-4 py-3.5 space-y-2.5">
            <p className="text-[11px] leading-[1.35] font-semibold uppercase tracking-wider text-ink-muted">
              On Leave ({dayCoverage.approved.length})
            </p>
            {dayCoverage.approved.length === 0 ? (
              <p className="text-[13px] leading-[1.45] text-ink-muted">
                No approved leaves on this day.
              </p>
            ) : (
              <ul className="divide-y divide-hairline border border-hairline rounded-lg overflow-hidden">
                {dayCoverage.approved.map((leave) => {
                  const lid = leave._id || leave.id;
                  const eid = resolveLeaveEmployeeId(leave);
                  const emp = employeesMap?.get(eid);
                  const typeInfo = resolveLeaveTypeInfo(leave, leaveTypesMap);
                  const halfTag = getHalfDayTag(leave);

                  return (
                    <li key={lid} className="px-3 py-2 flex items-center justify-between gap-2 bg-surface">
                      <div className="flex items-center gap-2 min-w-0">
                        <ProfileImage
                          profileImage={emp?.profileImage}
                          firstName={emp?.firstName || "E"}
                          lastName={emp?.lastName || ""}
                          px={26}
                        />
                        <div className="min-w-0">
                          <p className="text-[13px] leading-[1.45] font-semibold text-ink truncate">
                            {emp?.fullName || "Employee"}
                          </p>
                          <p className="text-[11px] leading-[1.35] text-ink-muted truncate">
                            {typeInfo.name}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {halfTag && (
                          <span className="px-1.5 py-0.5 rounded border border-hairline bg-surface-1 text-[10px] leading-[1.2] font-semibold text-ink">
                            {halfTag}
                          </span>
                        )}
                        <span
                          className="px-2 py-0.5 rounded text-[11px] leading-[1.35] font-semibold"
                          style={{ background: "var(--att-primary-50)", color: "var(--att-primary-600)" }}
                        >
                          Approved
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Section 3: Collapsible Available Team Members */}
          <section className="px-4 py-3.5 space-y-2">
            <button
              type="button"
              onClick={() => setShowAvailable((s) => !s)}
              aria-expanded={showAvailable}
              className="w-full flex items-center justify-between text-[11px] leading-[1.35] font-semibold uppercase tracking-wider text-ink-muted hover:text-ink cursor-pointer"
            >
              <span>Available Team Members ({dayCoverage.availableEmployees.length})</span>
              {showAvailable ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showAvailable && (
              <ul className="divide-y divide-hairline border border-hairline rounded-lg overflow-hidden">
                {dayCoverage.availableEmployees.map((emp) => (
                  <li key={emp.id} className="px-3 py-2 flex items-center justify-between gap-2 bg-surface">
                    <span className="text-[13px] leading-[1.45] font-medium text-ink truncate">
                      {emp.fullName}
                    </span>
                    <span className="text-[11px] leading-[1.35] text-ink-muted truncate">
                      {emp.department}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </aside>
    </div>,
    document.body
  );
}
