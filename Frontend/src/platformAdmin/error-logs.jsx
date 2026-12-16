import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AlertOctagon, RefreshCw, Search, ChevronRight, Terminal, X, AlertCircle } from 'lucide-react';
import axiosInstance from '@api/axiosInstance';

function normalizeError(err) {
  const raw = err?.response?.data?.message || err?.response?.data?.detail || err?.message;
  if (typeof raw === 'string' && raw.trim()) return raw;
  return 'Failed to connect to Global Control Plane';
}

function redactStackSecrets(stack) {
  if (!stack || typeof stack !== 'string') return '';
  return stack
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis):\/\/[^:\s@]+:[^@\s]+@/gi, '$1://[REDACTED]:[REDACTED]@')
    .replace(/(password|secret|api_key|token)\s*[:=]\s*['"]?[^\s'",}]+['"]?/gi, '$1=[REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[REDACTED_JWT]');
}

export default function ErrorLogsPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchLogs = useCallback(async (query = debouncedSearch) => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;

    setLoading(true);
    setError('');
    try {
      const res = await axiosInstance.get('/admin/metrics/error-logs', {
        params: { search: query, limit: 100 },
        signal: controller.signal,
      });
      if (seq === requestSeqRef.current) {
        setData(res.data || null);
      }
    } catch (err) {
      if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return;
      if (seq === requestSeqRef.current) {
        setError(normalizeError(err));
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [debouncedSearch]);

  useEffect(() => {
    fetchLogs(debouncedSearch);
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [debouncedSearch, fetchLogs]);

  const logs = data?.logs || [];

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--tracker-border)]">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-[var(--tracker-text)] flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-[var(--tracker-danger)]" />
            System Error & Security Incident Monitor
          </h1>
          <p className="text-[12px] text-[var(--tracker-text-muted)] mt-0.5">
            Global Control Plane audit monitor for 500 crashes, 403 policy rejections, and Request Trace IDs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchLogs(debouncedSearch)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--brand-solid)] hover:opacity-90 text-white text-[12px] font-medium rounded-[var(--tracker-radius-md)] transition disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Logs
        </button>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="flex items-center justify-between gap-3 px-3 py-2 border border-[var(--tracker-danger)] bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)] rounded-[var(--tracker-radius-md)] text-[12px]">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchLogs(debouncedSearch)}
            className="px-2.5 py-1 border border-[var(--tracker-danger)] rounded-[var(--tracker-radius-sm)] font-medium hover:opacity-80 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 3-Column Hairline Telemetry Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 border border-[var(--tracker-border)] bg-[var(--tracker-surface)] rounded-[var(--tracker-radius-md)] divide-y md:divide-y-0 md:divide-x divide-[var(--tracker-border)]">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)]">Total System Errors</p>
          <p className="text-[20px] font-semibold tabular-nums text-[var(--tracker-text)] mt-0.5">
            {data?.summary?.totalLogs ?? 0}
          </p>
          <p className="text-[11px] text-[var(--tracker-text-muted)] mt-0.5">Recorded in ErrorLog collection</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)]">403 Policy Rejections</p>
          <p className="text-[20px] font-semibold tabular-nums text-[var(--tracker-warning)] mt-0.5">
            {data?.summary?.policyRejections403 ?? 0}
          </p>
          <p className="text-[11px] text-[var(--tracker-text-muted)] mt-0.5">Strict mode ABAC security blocks</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)]">500 Server Errors</p>
          <p className="text-[20px] font-semibold tabular-nums text-[var(--tracker-danger)] mt-0.5">
            {data?.summary?.serverErrors500 ?? 0}
          </p>
          <p className="text-[11px] text-[var(--tracker-text-muted)] mt-0.5">Unhandled pipeline exceptions</p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--tracker-text-muted)] pointer-events-none" />
        <input
          type="text"
          placeholder="Filter by error message, route, or Request Trace ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="lmx-input w-full !pl-9 text-[12px]"
        />
      </div>

      {/* Dense Error Table */}
      <div className="border border-[var(--tracker-border)] bg-[var(--tracker-surface)] rounded-[var(--tracker-radius-md)] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--tracker-border)] flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-[var(--tracker-text)]">Recent System Error Traps</h2>
          <span className="text-[11px] text-[var(--tracker-text-muted)]">Click row to inspect redacted stack</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] border-collapse">
            <thead className="bg-[var(--tracker-surface-alt)] text-[11px] font-semibold uppercase tracking-wider text-[var(--tracker-text-muted)] border-b border-[var(--tracker-border)]">
              <tr className="h-[36px]">
                <th className="px-3">Timestamp</th>
                <th className="px-3">Trace Request ID</th>
                <th className="px-3">Method / Route</th>
                <th className="px-3">Error Message</th>
                <th className="px-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tracker-border)]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-[var(--tracker-text-muted)]">
                    Loading system error logs...
                  </td>
                </tr>
              ) : !logs.length ? (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-[var(--tracker-text-muted)]">
                    No error logs recorded. System operating cleanly.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr
                    key={l._id || `${l.requestId}-${l.createdAt}`}
                    className="h-[38px] hover:bg-[var(--tracker-surface-alt)] transition cursor-pointer"
                    onClick={() => setSelectedLog(l)}
                  >
                    <td className="px-3 whitespace-nowrap text-[11px] text-[var(--tracker-text-muted)]">
                      {new Date(l.createdAt || Date.now()).toLocaleString()}
                    </td>
                    <td className="px-3 font-mono text-[11px] text-[var(--brand-solid)]">
                      {l.requestId || '-'}
                    </td>
                    <td className="px-3 font-mono text-[11px] text-[var(--tracker-text)]">
                      <span className="px-1.5 py-0.5 rounded-[var(--tracker-radius-sm)] bg-[var(--tracker-surface-alt)] border border-[var(--tracker-border)] font-semibold mr-1.5">
                        {l.method || 'GET'}
                      </span>
                      {l.route || '/'}
                    </td>
                    <td className="px-3">
                      <span className="font-medium text-[var(--tracker-text)] truncate max-w-md block">
                        {l.message}
                      </span>
                    </td>
                    <td className="px-3 text-right">
                      <ChevronRight className="w-4 h-4 text-[var(--tracker-text-muted)] inline" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 560px Right-Anchored Slide-Over Drawer */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-end"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="w-full max-w-[560px] h-full bg-[var(--tracker-surface)]/95 backdrop-blur-md border-l border-[var(--tracker-border)] shadow-[var(--tracker-shadow-raised)] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--tracker-border)]">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--tracker-text)] flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[var(--brand-solid)]" />
                  System Error Inspection
                </h3>
                <p className="text-[11px] text-[var(--tracker-text-muted)] font-mono mt-0.5">
                  Trace ID: {selectedLog.requestId || 'N/A'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-[var(--tracker-radius-sm)] text-[var(--tracker-text-muted)] hover:bg-[var(--tracker-surface-alt)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto flex-1 text-[12px]">
              <div className="p-3 bg-[var(--tracker-surface-alt)] border border-[var(--tracker-border)] rounded-[var(--tracker-radius-md)]">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)] block">
                  HTTP Target Route
                </span>
                <span className="font-mono font-semibold text-[var(--tracker-text)] mt-0.5 block">
                  {selectedLog.method || 'GET'} {selectedLog.route || '/'}
                </span>
              </div>

              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--tracker-text-muted)] block mb-1">
                  Error Message
                </span>
                <div className="p-3 bg-[var(--tracker-danger-light)] border border-[var(--tracker-danger)]/40 rounded-[var(--tracker-radius-md)] text-[var(--tracker-danger)] font-mono text-[11px]">
                  {selectedLog.message}
                </div>
              </div>

              {selectedLog.stack && (
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--tracker-text-muted)] block mb-1">
                    Server Stack Trace (Credentials Redacted)
                  </span>
                  <pre className="p-3 bg-neutral-950 text-neutral-200 rounded-[var(--tracker-radius-md)] text-[11px] font-mono overflow-x-auto whitespace-pre-wrap max-h-[60vh]">
                    {redactStackSecrets(selectedLog.stack)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
