import React from 'react';
import { Calendar, Clock, LayoutGrid, PlusCircle, ShieldAlert } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { MODULES } from '../../constants/uiTokens';
import { useAuth } from '../../context/authProvider';
import { usePermissions } from '../../hooks/usePermissions';
import { useModuleAccess } from '../../hooks/useModuleAccess';
import DashboardRenderer from '../../engine/dashboard/DashboardRenderer';
import { useDashboardSchema } from '../../engine/dashboard/hooks/useDashboardSchema';
import SlidingTabs from '../../components/Common/SlidingTabs';
import PageLoader from '../../components/Common/PageLoader';

export default function Dashboard() {
  const navigate = useNavigate();
  const { tenantSlug } = useParams();
  const { user } = useAuth();
  const { can } = usePermissions();
  const { isModuleEnabled } = useModuleAccess();
  const { schema, loading, unassigned, dateRange, setDateRange, refresh } = useDashboardSchema();

  const canManageLayout = can('update', 'dashboard_schemas') || can('create', 'dashboard_schemas');
  const hr = new Date().getHours();
  const greeting = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = user?.first_name || user?.name?.split(' ')[0] || user?.username || '';
  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center" data-attendance-theme="teal" data-module={MODULES.project.id}>
        <PageLoader />
      </div>
    );
  }

  const hasWidgets = !unassigned && schema?.widgets && schema.widgets.length > 0;

  return (
    <div className="space-y-3.5 animate-fade-in" data-attendance-theme="teal" data-module={MODULES.project.id}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[var(--tracker-ink)]">
            {greeting}{firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="text-xs text-[var(--tracker-ink-subtle)]">{todayLabel}</p>
        </div>

        {isModuleEnabled('attendance') && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/${tenantSlug || 'axinix'}/attendance/leaves`)}
              className="px-3 py-1.5 rounded-lg border border-[var(--tracker-border)] bg-[var(--tracker-surface)] hover:bg-[var(--tracker-surface-1)] text-xs font-semibold text-[var(--tracker-ink)] transition-colors cursor-pointer"
            >
              Request leave
            </button>
            <button
              type="button"
              onClick={() => navigate(`/${tenantSlug || 'axinix'}/attendance/regularization`)}
              className="px-3 py-1.5 rounded-lg border border-[var(--tracker-border)] bg-[var(--tracker-surface)] hover:bg-[var(--tracker-surface-1)] text-xs font-semibold text-[var(--tracker-ink)] transition-colors cursor-pointer"
            >
              Regularize a day
            </button>
          </div>
        )}
      </div>

      {/* ─── CONTROLS & DATE RANGE TOOLBAR (only when a dashboard is assigned) ─── */}
      {hasWidgets && (
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-hairline-soft">
          {/* Date Presets */}
          <SlidingTabs
            tabs={[
              { id: 'today', label: 'Today' },
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
            ]}
            value={dateRange?.range || '7d'}
            onChange={(id) => setDateRange({ range: id })}
            size="xs"
            ariaLabel="Dashboard date range"
          />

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
