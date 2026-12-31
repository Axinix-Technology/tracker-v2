import { createPortal } from "react-dom";
import { RefreshCw, SlidersHorizontal, X } from "lucide-react";

const fmtDate = (raw) => {
  if (!raw) return "—";
  const dt = new Date(raw);
  return Number.isNaN(dt.getTime())
    ? String(raw).slice(0, 10)
    : dt.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
};

export default function LeaveLedgerDrawer({
  open,
  row,
  timeline = [],
  loadingTimeline = false,
  timelineError = "",
  onRetryTimeline,
  onOpenAdjust,
  onClose,
}) {
  if (!open || !row) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[990] flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-ledger-title"
      data-attendance-theme="teal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-xl h-full bg-surface border-l border-hairline shadow-2xl flex flex-col text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
          <div>
            <h2 id="leave-ledger-title" className="text-[16px] leading-[22px] font-semibold text-ink">
              {row.employeeName}
            </h2>
            <p className="text-[11px] leading-[16px] text-ink-muted">
              {row.leaveTypeName} · {row.year} Ledger History
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenAdjust?.(row)}
              className="att-tx inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              <SlidersHorizontal size={12} />
              Adjust Balance
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ledger drawer"
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Pinned Summary Bar (always visible even if timeline fails) */}
        <div className="grid grid-cols-5 gap-2 px-5 py-3 border-b border-hairline bg-canvas text-center tabular-nums">
          <div>
            <div className="text-[10px] leading-[14px] text-ink-muted uppercase">Opening</div>
            <div className="text-xs leading-[18px] font-semibold">{row.opening}</div>
          </div>
          <div>
            <div className="text-[10px] leading-[14px] text-ink-muted uppercase">Accrued</div>
            <div className="text-xs leading-[18px] font-semibold">{row.accrued}</div>
          </div>
          <div>
            <div className="text-[10px] leading-[14px] text-ink-muted uppercase">Used</div>
            <div className="text-xs leading-[18px] font-semibold">{row.used}</div>
          </div>
          <div>
            <div className="text-[10px] leading-[14px] text-ink-muted uppercase">Pending</div>
            <div className="text-xs leading-[18px] font-semibold">{row.pending}</div>
          </div>
          <div>
            <div className="text-[10px] leading-[14px] text-ink-muted uppercase">Available</div>
            <div
              className="text-xs leading-[18px] font-semibold"
              style={{
                color: row.available < 0 ? "var(--att-error)" : "var(--att-primary-600)",
              }}
            >
              {row.available}
            </div>
          </div>
        </div>

        {/* Chronological Timeline */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2.5 text-xs leading-[18px]">
          {loadingTimeline ? (
            <div className="py-10 text-center text-ink-muted">Loading ledger transactions…</div>
          ) : timelineError ? (
            <div className="py-10 text-center space-y-2.5 border border-hairline rounded-xl bg-canvas p-4">
              <p className="text-xs font-semibold text-ink">Could not load full timeline</p>
              <p className="text-[11px] leading-[16px] text-ink-muted">{timelineError}</p>
              <button
                type="button"
                onClick={onRetryTimeline}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
              >
                <RefreshCw size={12} />
                Retry
              </button>
            </div>
          ) : timeline.length === 0 ? (
            <div className="py-10 text-center text-ink-muted border border-hairline rounded-xl bg-canvas">
              No manual adjustments, rollovers, or leave entries recorded for {row.year}.
            </div>
          ) : (
            timeline.map((ev, idx) => (
              <div
                key={ev.id || idx}
                className="p-3 rounded-xl border border-hairline bg-canvas flex items-start justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-ink">{ev.label}</span>
                    {ev.sandwichDays > 0 && (
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] leading-[14px] font-medium border"
                        style={{
                          borderColor: "var(--att-warning)",
                          background: "var(--att-warning-soft)",
                          color: "var(--att-warning)",
                        }}
                      >
                        Includes {ev.sandwichDays}d Sandwich
                      </span>
                    )}
                    {ev.statusBadge && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] leading-[14px] border border-hairline text-ink-muted">
                        {ev.statusBadge}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] leading-[16px] text-ink-muted">
                    {fmtDate(ev.date)} {ev.note ? `· ${ev.note}` : ""}
                  </div>
                </div>
                <div
                  className="font-semibold tabular-nums whitespace-nowrap"
                  style={{
                    color: ev.signedQty > 0 ? "var(--att-primary-600)" : "var(--att-error)",
                  }}
                >
                  {ev.signedQty > 0 ? `+${ev.signedQty}d` : `${ev.signedQty}d`}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
