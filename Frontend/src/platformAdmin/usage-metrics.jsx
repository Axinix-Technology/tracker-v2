import React, { useState, useEffect } from 'react';
import { Activity, RefreshCw, AlertCircle } from 'lucide-react';
import axiosInstance from '@api/axiosInstance';

function normalizeError(err) {
  const raw = err?.response?.data?.message || err?.response?.data?.detail || err?.message;
  if (typeof raw === 'string' && raw.trim()) return raw;
  return 'Failed to load usage analytics from Control Plane';
}

export default function UsageMetricsPage() {
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState('');

  const fetchMetrics = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axiosInstance.get('/admin/metrics/usage');
      setMetrics(res.data?.metrics || null);
    } catch (err) {
      setError(normalizeError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, []);

  const tenants = metrics?.tenants || [];

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--tracker-border)]">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-[var(--tracker-text)] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--brand-solid)]" />
            Platform Adoption & Subscription Analytics
          </h1>
          <p className="text-[12px] text-[var(--tracker-text-muted)] mt-0.5">
            Tenant provisioning, active user capacity, license status, and invoice settlement breakdown.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchMetrics}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--brand-solid)] hover:opacity-90 text-white text-[12px] font-medium rounded-[var(--tracker-radius-md)] transition disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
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
            onClick={fetchMetrics}
            className="px-2.5 py-1 border border-[var(--tracker-danger)] rounded-[var(--tracker-radius-sm)] font-medium hover:opacity-80 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4-Column Hairline Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--tracker-border)] bg-[var(--tracker-surface)] rounded-[var(--tracker-radius-md)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--tracker-border)]">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)]">Total Tenants</p>
          <p className="text-[20px] font-semibold tabular-nums text-[var(--tracker-text)] mt-0.5">
            {metrics?.totalTenants ?? 0}
          </p>
          <p className="text-[11px] text-[var(--tracker-text-muted)] mt-0.5 tabular-nums">
            Active {metrics?.activeTenants ?? 0} · Suspended {metrics?.suspendedTenants ?? 0}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)]">Active User Logins</p>
          <p className="text-[20px] font-semibold tabular-nums text-[var(--tracker-success)] mt-0.5">
            {metrics?.activeUsers ?? 0}
          </p>
          <p className="text-[11px] text-[var(--tracker-text-muted)] mt-0.5 tabular-nums">
            Max Capacity {metrics?.totalCapacityUsers ?? 0} seats
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)]">Valid Licenses</p>
          <p className="text-[20px] font-semibold tabular-nums text-[var(--tracker-text)] mt-0.5">
            {metrics?.licenseBreakdown?.Valid ?? 0}
          </p>
          <p className="text-[11px] text-[var(--tracker-warning)] mt-0.5 tabular-nums">
            Grace {metrics?.licenseBreakdown?.GracePeriod ?? 0} · Expired {metrics?.licenseBreakdown?.Expired ?? 0}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)]">Paid Invoices</p>
          <p className="text-[20px] font-semibold tabular-nums text-[var(--brand-solid)] mt-0.5">
            {metrics?.paymentStatusBreakdown?.Paid ?? 0}
          </p>
          <p className="text-[11px] text-[var(--tracker-danger)] mt-0.5 tabular-nums">
            Unpaid {metrics?.paymentStatusBreakdown?.Unpaid ?? 0} · Past Due {metrics?.paymentStatusBreakdown?.PastDue ?? 0}
          </p>
        </div>
      </div>

      {/* 3-Column Hairline Breakdown Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 border border-[var(--tracker-border)] bg-[var(--tracker-surface)] rounded-[var(--tracker-radius-md)] divide-y md:divide-y-0 md:divide-x divide-[var(--tracker-border)]">
        <div className="p-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--tracker-text-muted)] pb-2 border-b border-[var(--tracker-border)]">
            Billing Cycle Distribution
          </h2>
          <table className="w-full text-[12px] mt-1">
            <tbody className="divide-y divide-[var(--tracker-border)]">
              <tr className="h-[34px]">
                <td className="text-[var(--tracker-text)]">Annual (1-Year)</td>
                <td className="text-right font-mono font-semibold tabular-nums text-[var(--tracker-text)]">
                  {metrics?.billingCycleBreakdown?.Annual ?? 0}
                </td>
              </tr>
              <tr className="h-[34px]">
                <td className="text-[var(--tracker-text)]">Monthly (1-Month)</td>
                <td className="text-right font-mono font-semibold tabular-nums text-[var(--tracker-text)]">
                  {metrics?.billingCycleBreakdown?.Monthly ?? 0}
                </td>
              </tr>
              <tr className="h-[34px]">
                <td className="text-[var(--tracker-text)]">Lifetime / Custom</td>
                <td className="text-right font-mono font-semibold tabular-nums text-[var(--tracker-text)]">
                  {metrics?.billingCycleBreakdown?.Lifetime ?? 0}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="p-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--tracker-text-muted)] pb-2 border-b border-[var(--tracker-border)]">
            Payment Status Breakdown
          </h2>
          <table className="w-full text-[12px] mt-1">
            <tbody className="divide-y divide-[var(--tracker-border)]">
              <tr className="h-[34px]">
                <td className="text-[var(--tracker-success)] font-medium">Paid (Active)</td>
                <td className="text-right font-mono font-semibold tabular-nums text-[var(--tracker-success)]">
                  {metrics?.paymentStatusBreakdown?.Paid ?? 0}
                </td>
              </tr>
              <tr className="h-[34px]">
                <td className="text-[var(--tracker-warning)] font-medium">Past Due (Warning)</td>
                <td className="text-right font-mono font-semibold tabular-nums text-[var(--tracker-warning)]">
                  {metrics?.paymentStatusBreakdown?.PastDue ?? 0}
                </td>
              </tr>
              <tr className="h-[34px]">
                <td className="text-[var(--tracker-danger)] font-medium">Unpaid (Suspended)</td>
                <td className="text-right font-mono font-semibold tabular-nums text-[var(--tracker-danger)]">
                  {metrics?.paymentStatusBreakdown?.Unpaid ?? 0}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="p-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--tracker-text-muted)] pb-2 border-b border-[var(--tracker-border)]">
            License Expiration & Grace
          </h2>
          <table className="w-full text-[12px] mt-1">
            <tbody className="divide-y divide-[var(--tracker-border)]">
              <tr className="h-[34px]">
                <td className="text-[var(--tracker-text)]">Valid Active Licenses</td>
                <td className="text-right font-mono font-semibold tabular-nums text-[var(--tracker-success)]">
                  {metrics?.licenseBreakdown?.Valid ?? 0}
                </td>
              </tr>
              <tr className="h-[34px]">
                <td className="text-[var(--tracker-warning)] font-medium">7-Day Grace Period</td>
                <td className="text-right font-mono font-semibold tabular-nums text-[var(--tracker-warning)]">
                  {metrics?.licenseBreakdown?.GracePeriod ?? 0}
                </td>
              </tr>
              <tr className="h-[34px]">
                <td className="text-[var(--tracker-danger)] font-medium">Expired & Locked</td>
                <td className="text-right font-mono font-semibold tabular-nums text-[var(--tracker-danger)]">
                  {metrics?.licenseBreakdown?.Expired ?? 0}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-Tenant Subscription Detailed Table */}
      <div className="border border-[var(--tracker-border)] bg-[var(--tracker-surface)] rounded-[var(--tracker-radius-md)] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--tracker-border)] flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-[var(--tracker-text)]">
            Tenant Subscription & Capacity Breakdown
          </h2>
          <span className="text-[11px] text-[var(--tracker-text-muted)] tabular-nums">
            {tenants.length} tenant{tenants.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] border-collapse">
            <thead className="bg-[var(--tracker-surface-alt)] text-[11px] font-semibold uppercase tracking-wider text-[var(--tracker-text-muted)] border-b border-[var(--tracker-border)]">
              <tr className="h-[36px]">
                <th className="px-3">Tenant Name</th>
                <th className="px-3">Slug</th>
                <th className="px-3">Status</th>
                <th className="px-3">Billing Cycle</th>
                <th className="px-3">License Expiration</th>
                <th className="px-3">Payment Status</th>
                <th className="px-3 text-right">Max Seats</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tracker-border)]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-[var(--tracker-text-muted)]">
                    Loading analytics...
                  </td>
                </tr>
              ) : !tenants.length ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-[var(--tracker-text-muted)]">
                    No tenant data found.
                  </td>
                </tr>
              ) : (
                tenants.map((t) => {
                  const expiryStr = t.licenseExpiredAt ? new Date(t.licenseExpiredAt).toLocaleDateString() : 'No Limit';
                  const statusTone =
                    t.status === 'Active'
                      ? 'bg-[var(--tracker-success-light)] text-[var(--tracker-success)]'
                      : t.status === 'Suspended'
                      ? 'bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]'
                      : 'bg-[var(--tracker-surface-alt)] text-[var(--tracker-text-muted)]';
                  const paymentTone =
                    t.paymentStatus === 'Paid'
                      ? 'bg-[var(--tracker-success-light)] text-[var(--tracker-success)]'
                      : t.paymentStatus === 'Unpaid'
                      ? 'bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]'
                      : 'bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]';

                  return (
                    <tr key={t._id || t.slug} className="h-[38px] hover:bg-[var(--tracker-surface-alt)] transition">
                      <td className="px-3 font-medium text-[var(--tracker-text)]">{t.name}</td>
                      <td className="px-3 font-mono text-[11px] text-[var(--brand-solid)]">{t.slug}</td>
                      <td className="px-3">
                        <span className={`px-2 py-0.5 rounded-[var(--tracker-radius-sm)] text-[11px] font-medium ${statusTone}`}>
                          {t.status}
                        </span>
                      </td>
                      <td className="px-3 text-[var(--tracker-text-muted)]">{t.billingCycle || '-'}</td>
                      <td className="px-3 font-mono text-[11px] text-[var(--tracker-text-muted)]">{expiryStr}</td>
                      <td className="px-3">
                        <span className={`px-2 py-0.5 rounded-[var(--tracker-radius-sm)] text-[11px] font-medium ${paymentTone}`}>
                          {t.paymentStatus || '-'}
                        </span>
                      </td>
                      <td className="px-3 text-right font-mono font-medium tabular-nums text-[var(--tracker-text)]">
                        {t.maxUsers ?? 0}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
