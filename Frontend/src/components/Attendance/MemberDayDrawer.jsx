import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Clock, Calendar, CheckCircle2, XCircle, AlertTriangle, FileText } from "lucide-react";
import ProfileImage from "@components/Common/ProfileImage";
import { formatTime12, formatShiftWindow } from "../../utils/teamTodayHelpers";

/**
 * Slide-over Member Day Drawer for 3.2.1 Team Today.
 * Lets managers inspect a team member's shift, today's punch timeline,
 * and approve/reject pending requests in 1 click without losing table filters.
 */
export default function MemberDayDrawer({
  member,
  memberRequests = [],
  canApprove = false,
  actionBusy = false,
  onResolveApproval,
  onClose,
}) {
  const closeBtnRef = useRef(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectNote, setRejectNote] = useState("");
  const [noteError, setNoteError] = useState("");

  useEffect(() => {
    setRejectingId(null);
    setRejectNote("");
    setNoteError("");
    if (member) {
      closeBtnRef.current?.focus();
    }
  }, [member]);

  useEffect(() => {
    if (!member) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [member, onClose]);

  if (!member) return null;

  const handleApprove = async (reqItem) => {
    if (!onResolveApproval || actionBusy) return;
    await onResolveApproval(reqItem, "Approved", "Approved from Team Today");
  };

  const handleRejectSubmit = async (reqItem) => {
    const trimmed = rejectNote.trim();
    if (trimmed.length < 5) {
      setNoteError("Add a short reason (at least 5 characters) before rejecting.");
      return;
    }
    setNoteError("");
    const ok = await onResolveApproval(reqItem, "Rejected", trimmed);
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
      aria-labelledby="member-drawer-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close member details"
        onClick={onClose}
        className="flex-1 bg-black/30 backdrop-blur-[2px] cursor-pointer"
      />

      {/* Panel */}
      <aside
        className="w-full max-w-md h-full bg-surface border-l border-hairline flex flex-col overflow-hidden"
        style={{ boxShadow: "var(--att-shadow-drawer)" }}
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-hairline bg-surface-1">
          <div className="flex items-center gap-3 min-w-0">
            <ProfileImage
              profileImage={member.profileImage}
              firstName={member.firstName}
              lastName={member.lastName}
              px={40}
            />
            <div className="min-w-0">
              <h2
                id="member-drawer-title"
                className="text-[16px] leading-[1.25] font-semibold text-ink truncate"
              >
                {member.firstName} {member.lastName}
              </h2>
              <p className="text-[12px] leading-[1.35] text-ink-muted truncate mt-0.5">
                {member.designation} · {member.department}
              </p>
            </div>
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
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-hairline">
          {/* Today's Status Summary */}
          <section className="px-4 py-3.5 space-y-2">
            <p className="text-[11px] leading-[1.35] font-semibold uppercase tracking-wider text-ink-muted">
              Today&apos;s Status
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14px] leading-[1.45] font-semibold text-ink">
                {member.status}
              </span>
              {member.isException && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] leading-[1.35] font-semibold"
                  style={{ background: "var(--att-error-bg)", color: "var(--att-error)" }}
                >
                  <AlertTriangle size={12} aria-hidden="true" />
                  Needs Attention
                </span>
              )}
            </div>
            <p className="text-[13px] leading-[1.45] text-ink-muted">{member.statusDetail}</p>
          </section>

          {/* Shift & Punch Timeline */}
          <section className="px-4 py-3.5 space-y-2.5">
            <p className="text-[11px] leading-[1.35] font-semibold uppercase tracking-wider text-ink-muted">
              Shift &amp; Punch Timeline
            </p>
            <div className="flex items-center gap-2 text-[13px] leading-[1.45] text-ink">
              <Calendar size={14} className="text-ink-muted shrink-0" aria-hidden="true" />
              <span>{formatShiftWindow(member.shift)}</span>
            </div>
            <dl className="grid grid-cols-2 gap-3 pt-1">
              <div className="border-t border-hairline pt-2">
                <dt className="text-[11px] leading-[1.35] text-ink-muted">Clock In</dt>
                <dd className="text-[14px] leading-[1.35] font-mono tabular-nums font-semibold text-ink mt-0.5">
                  {member.checkIn ? formatTime12(member.checkIn) : "Not punched"}
                </dd>
              </div>
              <div className="border-t border-hairline pt-2">
                <dt className="text-[11px] leading-[1.35] text-ink-muted">Clock Out</dt>
                <dd className="text-[14px] leading-[1.35] font-mono tabular-nums font-semibold text-ink mt-0.5">
                  {member.checkOut ? formatTime12(member.checkOut) : "—"}
                </dd>
              </div>
            </dl>
          </section>

          {/* Pending Requests for this Member */}
          <section className="px-4 py-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] leading-[1.35] font-semibold uppercase tracking-wider text-ink-muted">
                Pending Requests ({memberRequests.length})
              </p>
            </div>

            {memberRequests.length === 0 ? (
              <p className="text-[13px] leading-[1.45] text-ink-muted">
                No pending leave, regularization, WFH, or comp-off requests from {member.firstName}.
              </p>
            ) : (
              <div className="divide-y divide-hairline border border-hairline rounded-lg overflow-hidden">
                {memberRequests.map((req) => {
                  const reqId = req._id || req.id;
                  const isRejecting = rejectingId === reqId;
                  return (
                    <div key={reqId} className="p-3 space-y-2 bg-surface">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[12px] leading-[1.35] font-semibold text-ink">
                          <FileText size={13} className="text-ink-muted" aria-hidden="true" />
                          {req.requestType}
                        </span>
                        {req.ageLabel && (
                          <span className="text-[11px] leading-[1.35] text-ink-muted inline-flex items-center gap-1">
                            <Clock size={11} aria-hidden="true" />
                            {req.ageLabel}
                          </span>
                        )}
                      </div>

                      <p className="text-[13px] leading-[1.45] font-medium text-ink">
                        {req.decisionHeadline || req.shortLine}
                      </p>
                      {(req.reason || req.decisionDetail) && (
                        <p className="text-[12px] leading-[1.45] text-ink-muted">
                          {req.reason || req.decisionDetail}
                        </p>
                      )}

                      {canApprove && (
                        <div className="pt-1">
                          {isRejecting ? (
                            <div className="space-y-2">
                              <label
                                htmlFor={`reject-note-${reqId}`}
                                className="block text-[11px] leading-[1.35] font-semibold text-ink"
                              >
                                Rejection reason <span aria-hidden="true">*</span>
                              </label>
                              <textarea
                                id={`reject-note-${reqId}`}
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
                                  onClick={() => handleRejectSubmit(req)}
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
                                onClick={() => handleApprove(req)}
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
                                  setRejectingId(reqId);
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
        </div>
      </aside>
    </div>,
    document.body
  );
}
