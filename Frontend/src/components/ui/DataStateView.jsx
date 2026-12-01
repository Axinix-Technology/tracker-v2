import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

export function TableSkeleton({ rows = 6 }) {
  return (
    <div className="p-4 space-y-2.5 animate-pulse" role="status" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-9 rounded-tracker-md bg-surface-2/80 border border-hairline-soft"
        />
      ))}
    </div>
  );
}

/**
 * Strict 4-state async view controller (LOADING -> ERROR -> EMPTY -> DATA).
 * Prevents false empty-state flashes before API resolution or during failures.
 */
export default function DataStateView({
  loading = false,
  error = null,
  isEmpty = false,
  skeleton = <TableSkeleton rows={5} />,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  emptyView = null,
  onRetry = null,
  children,
}) {
  if (loading) {
    return <>{skeleton}</>;
  }

  if (error) {
    const errText =
      typeof error === 'string'
        ? error
        : error?.message || 'Unable to load records right now.';
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center text-center py-10 px-4 bg-surface border border-hairline rounded-tracker-lg"
      >
        <div className="w-10 h-10 rounded-full bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)] flex items-center justify-center mb-2.5">
          <AlertCircle size={18} />
        </div>
        <p className="text-sm font-semibold text-ink">{errText}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-tracker-md border border-hairline bg-surface-1 hover:bg-surface-2 text-xs font-semibold text-ink cursor-pointer"
          >
            <RefreshCw size={13} />
            Retry
          </button>
        )}
      </div>
    );
  }

  if (isEmpty) {
    if (emptyView) return <>{emptyView}</>;
    return (
      <div className="text-center py-12 px-4 bg-surface">
        <div className="w-11 h-11 rounded-xl bg-surface-1 border border-hairline flex items-center justify-center mx-auto mb-2.5 text-ink-subtle">
          <Inbox size={18} />
        </div>
        <div className="text-ink text-sm font-semibold mb-0.5">{emptyTitle}</div>
        <div className="text-ink-muted text-xs">{emptyDescription}</div>
      </div>
    );
  }

  return <>{children}</>;
}
