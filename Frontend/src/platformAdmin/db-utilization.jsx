import { useState, useEffect } from 'react';
import { Database, RefreshCw } from 'lucide-react';
import axiosInstance from '@api/axiosInstance';

const normalizeError = (err, fallback) => {
  const raw = err?.response?.data?.error?.message || err?.response?.data?.error || err?.message;
  return typeof raw === 'string' && raw.trim() ? raw : fallback;
};

export default function DbUtilizationPage() {
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState('');

  const fetchMetrics = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axiosInstance.get('/admin/metrics/db-utilization');
      setMetrics(res.data || null);
    } catch (err) {
      setError(normalizeError(err, 'DB utilization service unavailable (endpoint not registered).'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, []);

  const totalTenants = metrics?.summary?.totalTenants ?? 0;
  const totalStorageMB = metrics?.summary?.totalStorageMB ?? 0;
  const activeConns = metrics?.summary?.activeConnections ?? 0;
  const avgStorage = totalTenants > 0 ? (totalStorageMB / totalTenants).toFixed(1) : '0.0';

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-3 text-[var(--tracker-ink)]">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--tracker-border)]">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--tracker-ink)] flex items-center gap-2">
            <Database className="w-5 h-5 text-[var(--brand-solid)]" />
            Database Utilization &amp; Storage Metrics
          </h1>
          <p className="text-[12px] text-[var(--tracker-ink-muted)] mt-0.5">
            Isolated tenant database sizes, active connection pools, and object counts.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchMetrics}
          disabled={loading}
          className="h-[32px] px-3 text-[12px] font-semibold rounded-[var(--tracker-radius-sm)] bg-[var(--brand-solid)] hover:bg-[var(--tracker-btn-primary-hover)] text-white inline-flex items-center gap-1.5 active:scale-[0.98] transition disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Metrics
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-[var(--tracker-radius-md)] border border-[var(--tracker-danger)]/30 bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)] text-[12px] flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchMetrics}
            className="h-[26px] px-2.5 text-[11px] font-semibold rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-danger)]/30 bg-[var(--tracker-surface)]"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 bg-[var(--tracker-surface)] border border-[var(--tracker-border)] rounded-[var(--tracker-radius-md)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--tracker-border)]">
        <div className="px-3.5 py-2.5 flex flex-col gap-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--tracker-ink-subtle)]">
            Active Connection Pools
          </span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[20px] font-bold tabular-nums text-[var(--brand-solid)]">{activeConns}</span>
            <span className="text-[11px] tabular-nums text-[var(--tracker-ink-muted)]">in RAM</span>
          </div>
        </div>

        <div className="px-3.5 py-2.5 flex flex-col gap-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--tracker-ink-subtle)]">
            Total Multi-Tenant Storage
          </span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[20px] font-bold tabular-nums text-[var(--tracker-ink)]">{totalStorageMB} MB</span>
            <span className="text-[11px] tabular-nums text-[var(--tracker-ink-muted)]">{avgStorage} MB avg/tenant</span>
          </div>
        </div>

        <div className="px-3.5 py-2.5 flex flex-col gap-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--tracker-ink-subtle)]">
            Provisioned Databases
          </span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[20px] font-bold tabular-nums text-[var(--tracker-ink)]">{totalTenants}</span>
            <span className="text-[11px] tabular-nums text-[var(--tracker-ink-muted)]">isolated DBs</span>
          </div>
        </div>
      </div>

      <div className="bg-[var(--tracker-surface)] border border-[var(--tracker-border)] rounded-[var(--tracker-radius-md)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="h-[32px] bg-[var(--tracker-surface-1)] border-b border-[var(--tracker-border)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--tracker-ink-subtle)]">
                <th className="px-3 py-1.5 pl-4">Tenant Name</th>
                <th className="px-3 py-1.5">Database Name</th>
                <th className="px-3 py-1.5">Status</th>
                <th className="px-3 py-1.5 text-right">Storage (MB)</th>
                <th className="px-3 py-1.5 pr-4 text-right">Total Objects</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tracker-border-soft)] text-[12px]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[var(--tracker-ink-subtle)]">
                    Loading DB storage metrics...
                  </td>
                </tr>
              ) : !metrics?.tenants?.length ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[var(--tracker-ink-subtle)]">
                    No database metrics available.
                  </td>
                </tr>
              ) : (
                metrics.tenants.map((t) => (
                  <tr key={t.tenantId} className="h-[38px] hover:bg-[var(--tracker-surface-1)] transition-colors">
                    <td className="px-3 py-2 pl-4 font-medium text-[var(--tracker-ink)]">{t.name}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-[var(--brand-solid)]">{t.dbName}</td>
                    <td className="px-3 py-2 text-[var(--tracker-ink-muted)]">{t.status}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">{t.storageMB} MB</td>
                    <td className="px-3 py-2 pr-4 text-right font-mono tabular-nums text-[var(--tracker-ink-muted)]">{t.objects}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
