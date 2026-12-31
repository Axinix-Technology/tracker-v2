import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, ExternalLink, Filter, X } from "lucide-react";

const ENTITY_ROUTES = {
  attendance: "/hrms/daily-attendance",
  attendances: "/hrms/daily-attendance",
  attendance_policy: "/attendance/policies",
  attendance_policies: "/attendance/policies",
  attendance_lock: "/attendance/locks",
  attendance_locks: "/attendance/locks",
  leave_policy: "/master-data/leave-policies",
  leave_policies: "/master-data/leave-policies",
  leave_type: "/master-data/leave-policies",
  leave_types: "/master-data/leave-policies",
  holiday: "/master-data/holidays",
  holidays: "/master-data/holidays",
  leave_transaction: "/master-data/leave-transactions",
  leave_transactions: "/master-data/leave-transactions",
  leave: "/attendance/pending-approvals",
  leaves: "/attendance/pending-approvals",
  regularization: "/attendance/pending-approvals",
  regularizations: "/attendance/pending-approvals",
  user: "/master-data/employees",
  users: "/master-data/employees",
};

const fmtVal = (v) => {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "object") {
    try {
      return JSON.stringify(v, null, 2);
    } catch {
      return String(v);
    }
  }
  return String(v);
};

const extractDiffEntries = (changes) => {
  if (!changes || typeof changes !== "object") return { changed: [], unchanged: [] };
  const changed = [];
  const unchanged = [];

  if (changes.before && changes.after && typeof changes.before === "object" && typeof changes.after === "object") {
    const keys = Array.from(new Set([...Object.keys(changes.before), ...Object.keys(changes.after)]));
    keys.forEach((k) => {
      const b = changes.before[k];
      const a = changes.after[k];
      const same = JSON.stringify(b) === JSON.stringify(a);
      (same ? unchanged : changed).push({ field: k, before: b, after: a });
    });
    return { changed, unchanged };
  }

  Object.entries(changes).forEach(([k, val]) => {
    if (val && typeof val === "object" && ("before" in val || "after" in val || "old" in val || "new" in val)) {
      const b = "before" in val ? val.before : val.old;
      const a = "after" in val ? val.after : val.new;
      const same = JSON.stringify(b) === JSON.stringify(a);
      (same ? unchanged : changed).push({ field: k, before: b, after: a });
    } else {
      changed.push({ field: k, before: undefined, after: val });
    }
  });
  return { changed, unchanged };
};

export default function AuditDiffDrawer({
  open,
  entry,
  hasPrev = false,
  hasNext = false,
  onPrev,
  onNext,
  onFilterByActor,
  onFilterByTarget,
  onClose,
}) {
  const { tenantSlug } = useParams();
  const tenantPrefix = tenantSlug ? `/${tenantSlug}` : "";
  const [showUnchanged, setShowUnchanged] = useState(false);

  const { changed, unchanged } = useMemo(
    () => extractDiffEntries(entry?.changes),
    [entry?.changes]
  );

  if (!open || !entry) return null;

  const entityKey = String(entry.entity || "").toLowerCase();
  const baseRoute = ENTITY_ROUTES[entityKey] || null;
  const targetRoute = baseRoute ? `${tenantPrefix}${baseRoute}` : null;
  const isDeleted = String(entry.action || "").toLowerCase() === "delete";
  const displayed = showUnchanged ? [...changed, ...unchanged] : changed;

  return createPortal(
    <div
      className="fixed inset-0 z-[990] flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audit-diff-title"
      data-attendance-theme="teal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-xl h-full bg-surface border-l border-hairline shadow-2xl flex flex-col text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline gap-2">
          <div className="min-w-0">
            <h2 id="audit-diff-title" className="text-[16px] leading-[22px] font-semibold text-ink truncate">
              {entry.actionLabel} · {entry.entityLabel}
            </h2>
            <p className="text-[11px] leading-[16px] text-ink-muted tabular-nums">
              {entry.timestampLabel} · {entry.actorLabel}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!hasPrev}
              onClick={onPrev}
              className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border border-hairline text-[11px] font-medium text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft size={13} />
              Prev
            </button>
            <button
              type="button"
              disabled={!hasNext}
              onClick={onNext}
              className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border border-hairline text-[11px] font-medium text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
            >
              Next
              <ChevronRight size={13} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close audit diff drawer"
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs leading-[18px]">
          {/* Quick Filter & Open Record Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
            <div className="flex flex-wrap items-center gap-1.5">
              {entry.actorLabel && (
                <button
                  type="button"
                  onClick={() => {
                    onFilterByActor?.(entry.actorLabel);
                    onClose?.();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-hairline bg-canvas text-[11px] font-medium text-ink hover:bg-surface-1 cursor-pointer"
                >
                  <Filter size={11} />
                  Filter by Actor
                </button>
              )}
              {entry.entity_id && (
                <button
                  type="button"
                  onClick={() => {
                    onFilterByTarget?.(String(entry.entity_id));
                    onClose?.();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-hairline bg-canvas text-[11px] font-medium text-ink hover:bg-surface-1 cursor-pointer"
                >
                  <Filter size={11} />
                  Filter by Target #{entry.entity_id}
                </button>
              )}
            </div>

            {isDeleted ? (
              <span className="px-2.5 py-1 rounded-lg border border-hairline bg-canvas text-[11px] text-ink-muted">
                Record Deleted
              </span>
            ) : targetRoute ? (
              <Link
                to={targetRoute}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-hairline bg-canvas text-[11px] font-semibold hover:bg-surface-1"
                style={{ color: "var(--att-primary-600)" }}
              >
                Open Record
                <ExternalLink size={11} />
              </Link>
            ) : null}
          </div>

          {entry.description && (
            <div className="p-3 rounded-xl border border-hairline bg-canvas space-y-1">
              <div className="text-[11px] font-semibold text-ink-muted uppercase">Summary</div>
              <div className="text-ink">{entry.description}</div>
              {entry.details && (
                <div className="text-[11px] text-ink-muted">{entry.details}</div>
              )}
            </div>
          )}

          {/* Stacked Before -> After Diff */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Field Changes ({changed.length})
              </h3>
              {unchanged.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowUnchanged((v) => !v)}
                  className="text-[11px] font-medium underline cursor-pointer"
                  style={{ color: "var(--att-primary-600)" }}
                >
                  {showUnchanged ? "Hide unchanged" : `Show ${unchanged.length} unchanged`}
                </button>
              )}
            </div>

            {displayed.length === 0 ? (
              <div className="p-4 rounded-xl border border-hairline bg-canvas text-ink-muted text-center">
                No field-level diff recorded for this event.
              </div>
            ) : (
              <div className="space-y-2">
                {displayed.map((d) => (
                  <div key={d.field} className="p-3 rounded-xl border border-hairline bg-canvas space-y-1.5">
                    <div className="font-mono text-[11px] font-semibold text-ink">{d.field}</div>
                    <div className="grid grid-cols-1 gap-1.5 text-[11px]">
                      {d.before !== undefined && (
                        <div className="px-2.5 py-1.5 rounded bg-surface border border-hairline-soft text-ink-muted whitespace-pre-wrap break-words">
                          <span className="font-semibold text-ink">Before: </span>
                          {fmtVal(d.before)}
                        </div>
                      )}
                      <div className="px-2.5 py-1.5 rounded bg-surface border border-hairline-soft text-ink whitespace-pre-wrap break-words">
                        <span className="font-semibold" style={{ color: "var(--att-primary-600)" }}>
                          After:{" "}
                        </span>
                        {fmtVal(d.after)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
