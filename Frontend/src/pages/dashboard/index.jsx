import React from 'react';
import { Calendar, Clock, LayoutGrid, PlusCircle, ShieldAlert } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { MODULES } from '../../constants/uiTokens';
import { usePermissions } from '../../hooks/usePermissions';
import DashboardRenderer from '../../engine/dashboard/DashboardRenderer';
import { useDashboardSchema } from '../../engine/dashboard/hooks/useDashboardSchema';

export default function Dashboard() {
  const navigate = useNavigate();
  const { tenantSlug } = useParams();
  const { can } = usePermissions();
  const { schema, loading, unassigned, dateRange, setDateRange, refresh } = useDashboardSchema();

  const canManageLayout = can('update', 'dashboard_schemas') || can('create', 'dashboard_schemas');

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-center p-8 space-y-3 animate-fade-in" data-attendance-theme="teal" data-module={MODULES.project.id}>
        <div className="w-8 h-8 border-3 border-[var(--tracker-border)] border-t-[var(--att-primary-500,var(--brand-solid))] rounded-full animate-spin" />
        <p className="text-xs text-[var(--tracker-ink-subtle)]">Loading dashboard layout...</p>
      </div>
    );
  }

  const hasWidgets = !unassigned && schema?.widgets && schema.widgets.length > 0;

  return (
    <div className="space-y-3.5 animate-fade-in" data-attendance-theme="teal" data-module={MODULES.project.id}>
      <nav aria-label="Breadcrumb" className="flex items-center justify-between text-[11px] text-[var(--tracker-ink-subtle)]">
        <span className="font-medium text-[var(--tracker-ink)]">Dashboard</span>
      </nav>

      {/* ─── CONTROLS & DATE RANGE TOOLBAR (only when a dashboard is assigned) ─── */}
      {hasWidgets && (
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-hairline-soft">
          {/* Date Presets */}
          <div className="flex items-center gap-1 bg-surface-1 p-1 rounded-tracker-md border border-hairline">
            {[
              { id: 'today', label: 'Today' },
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
            ].map(r => (
              <button
                key={r.id}
                onClick={() => setDateRange({ range: r.id })}
                className={`px-3 py-1 rounded-tracker-sm text-xs font-semibold transition-all cursor-pointer ${
                  dateRange?.range === r.id
                    ? 'bg-surface shadow-xs text-ink font-bold'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {/* Custom Date Range & Refresh */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-ink-muted bg-surface-1 px-2.5 py-1 rounded-tracker-md border border-hairline">
              <Calendar size={13} className="text-ink-subtle" />
              <input
                type="date"
                value={dateRange?.startDate || ''}
                onChange={(e) => setDateRange({ startDate: e.target.value, endDate: dateRange?.endDate, range: 'custom' })}
                className="bg-transparent text-[11.5px] text-ink focus:outline-none w-[115px] cursor-pointer"
                title="Start Date"
              />
              <span className="text-ink-subtle text-[11px]">to</span>
              <input
                type="date"
                value={dateRange?.endDate || ''}
                onChange={(e) => setDateRange({ startDate: dateRange?.startDate, endDate: e.target.value, range: 'custom' })}
                className="bg-transparent text-[11.5px] text-ink focus:outline-none w-[115px] cursor-pointer"
                title="End Date"
              />
            </div>

            <button
              onClick={refresh}
              className="p-1.5 rounded-tracker-md border border-hairline bg-surface hover:bg-surface-1 text-ink-muted hover:text-ink transition-colors cursor-pointer"
              title="Refresh Data"
            >
              <Clock size={14} />
            </button>
          </div>
        </div>
      )}

      {/* ─── DYNAMIC DASHBOARD BUILDER RENDERER ─── */}
      {hasWidgets ? (
        <DashboardRenderer schema={schema} onRetry={refresh} />
      ) : (
        <div className="flex flex-col items-center justify-center p-10 bg-surface rounded-tracker-card border border-hairline text-center space-y-3.5 shadow-xs">
          <div className="p-3 bg-surface-1 rounded-xl text-[var(--att-primary-500,var(--brand-solid))] border border-hairline">
            {unassigned ? <ShieldAlert size={24} /> : <LayoutGrid size={24} />}
          </div>
          <div className="space-y-1 max-w-md">
            <h3 className="text-sm font-semibold text-ink">No Dashboard Assigned</h3>
            <p className="text-xs text-ink-muted leading-relaxed">
              {canManageLayout
                ? 'This role does not have an assigned dashboard yet. Open Dashboard Builder to apply a quick preset or build a custom layout.'
                : 'No dashboard has been assigned to your role yet. Contact your organization administrator to configure your workspace.'}
            </p>
          </div>
          {canManageLayout && (
            <button
              onClick={() => navigate(`/${tenantSlug || 'axinix'}/settings/dashboard-builder`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--att-primary-600,var(--brand-solid))] hover:opacity-90 rounded-tracker-md transition-all shadow-xs cursor-pointer"
            >
              <PlusCircle size={14} />
              Open Dashboard Builder
            </button>
          )}
        </div>
      )}
    </div>
  );
}
