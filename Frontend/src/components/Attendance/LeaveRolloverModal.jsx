import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { RefreshCw, X } from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { getUserFriendlyError } from "../../utils/formatters";

export default function LeaveRolloverModal({ open, onClose }) {
  const currentYear = new Date().getFullYear();
  const [fromYear, setFromYear] = useState(currentYear - 1);
  const [running, setRunning] = useState(false);
  const [preview, setPreview] = useState(null);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState("");

  const toYear = Number(fromYear) + 1;

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await axiosInstance.post("/populate/read/leave_rollover", {
        limit: 10,
        sort: { created_at: -1 },
      });
      setHistory(res.data?.data || []);
    } catch {
      setHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setPreview(null);
    setError("");
    fetchHistory();
  }, [open]);

  if (!open) return null;

  const runRollover = async (dryRun) => {
    setRunning(true);
    setError("");
    try {
      const res = await axiosInstance.post("/populate/create/leave_rollover", {
        from_year: Number(fromYear),
        to_year: toYear,
        dry_run: dryRun,
      });
      const result = res.data?.data || {};
      setPreview(result);
      if (!dryRun) {
        toast.success(
          `Rollover applied: ${result.total_days_carried ?? 0} days carried forward to ${toYear}`
        );
      }
      await fetchHistory();
    } catch (err) {
      setError(getUserFriendlyError(err, "Unable to run year-end rollover."));
    } finally {
      setRunning(false);
    }
  };

  const rows = Array.isArray(preview?.preview_rows) ? preview.preview_rows : [];

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-rollover-title"
      data-attendance-theme="teal"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl bg-surface border border-hairline shadow-xl overflow-hidden text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
          <div>
            <h2 id="leave-rollover-title" className="text-[15px] leading-[22px] font-semibold text-ink">
              Year-End Leave Carry-Forward Rollover
            </h2>
            <p className="text-[11px] leading-[16px] text-ink-muted">
              Preview unused balances and credit carry-forward days into {toYear}. Duplicate runs are skipped automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rollover modal"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto text-xs leading-[18px]">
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

          <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-hairline">
            <div className="flex items-center gap-3">
              <div>
                <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                  Closing Leave Year
                </label>
                <select
                  value={fromYear}
                  onChange={(e) => {
                    setFromYear(Number(e.target.value));
                    setPreview(null);
                  }}
                  className="px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
                >
                  {[currentYear - 2, currentYear - 1, currentYear].map((yr) => (
                    <option key={yr} value={yr}>
                      {yr} → {yr + 1}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={running}
                onClick={() => runRollover(true)}
                className="px-3.5 py-2 rounded-lg border border-hairline bg-surface text-xs font-medium text-ink hover:bg-surface-1 cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <RefreshCw size={13} className={running ? "animate-spin" : ""} />
                Preview Rollover
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => runRollover(false)}
                className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
              >
                {running ? "Processing…" : `Apply Rollover to ${toYear}`}
              </button>
            </div>
          </div>

          {preview && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-lg border border-hairline bg-canvas">
                  <div className="text-[11px] leading-[16px] text-ink-muted">Employees Affected</div>
                  <div className="text-[16px] leading-[22px] font-semibold tabular-nums text-ink mt-0.5">
                    {preview.employees_processed ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-hairline bg-canvas">
                  <div className="text-[11px] leading-[16px] text-ink-muted">Days Carried Forward</div>
                  <div
                    className="text-[16px] leading-[22px] font-semibold tabular-nums mt-0.5"
                    style={{ color: "var(--att-primary-600)" }}
                  >
                    {preview.total_days_carried ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-hairline bg-canvas">
                  <div className="text-[11px] leading-[16px] text-ink-muted">Days Lapsed</div>
                  <div className="text-[16px] leading-[22px] font-semibold tabular-nums text-ink mt-0.5">
                    {preview.total_days_lapsed ?? 0}
                  </div>
                </div>
              </div>

              {rows.length === 0 ? (
                <div className="py-6 text-center text-ink-muted border border-hairline rounded-lg bg-canvas">
                  No eligible unused leave balances left to roll over for {fromYear} → {toYear}.
                </div>
              ) : (
                <div className="border border-hairline rounded-lg overflow-hidden">
                  <div className="max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-xs leading-[18px]">
                      <thead className="bg-surface-1 border-b border-hairline text-[11px] font-semibold text-ink-muted uppercase">
                        <tr>
                          <th className="px-3 py-2">Employee</th>
                          <th className="px-3 py-2">Leave Type</th>
                          <th className="px-3 py-2 text-right">Remaining</th>
                          <th className="px-3 py-2 text-right">Carried</th>
                          <th className="px-3 py-2 text-right">Lapsed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline-soft">
                        {rows.map((r, idx) => (
                          <tr key={`${r.employee_id}-${r.leave_type_id}-${idx}`}>
                            <td className="px-3 py-2 font-medium text-ink">{r.employee_name}</td>
                            <td className="px-3 py-2 text-ink-muted">{r.leave_type_name}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{r.remaining_days}</td>
                            <td
                              className="px-3 py-2 text-right tabular-nums font-semibold"
                              style={{ color: "var(--att-primary-600)" }}
                            >
                              {r.carried_days}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-ink-muted">{r.lapsed_days}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="pt-2">
            <h3 className="text-[11px] leading-[16px] font-semibold text-ink-muted uppercase tracking-wider mb-2">
              Recent Rollover Runs
            </h3>
            {loadingHistory ? (
              <div className="text-ink-muted py-3">Loading history…</div>
            ) : history.length === 0 ? (
              <div className="text-ink-muted py-3">No rollover runs recorded yet.</div>
            ) : (
              <div className="border border-hairline rounded-lg divide-y divide-hairline-soft">
                {history.slice(0, 5).map((run) => (
                  <div key={run.id} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-medium text-ink">
                        {run.from_year} → {run.to_year}
                      </span>
                      <span className="ml-2 text-[11px] px-1.5 py-0.5 rounded border border-hairline text-ink-muted">
                        {run.dry_run ? "Preview" : "Applied"}
                      </span>
                    </div>
                    <div className="text-ink-muted tabular-nums">
                      {run.employees_processed} emp · {run.total_days_carried}d carried · {run.total_days_lapsed}d lapsed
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
