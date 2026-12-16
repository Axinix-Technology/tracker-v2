import PropTypes from 'prop-types';
import { useModuleAccess } from '../hooks/useModuleAccess';

/**
 * ModuleGuard — Declarative module licensing guard component.
 * Performs conditional rendering:
 * Renders `children` if target `module` is subscribed and tenant subscription is ACTIVE/PAST_DUE.
 * Returns `fallback` (or default upgrade banner) if unsubscribed or suspended.
 */
const MODULE_LABELS = {
  attendance: 'Attendance & Leave',
  payroll: 'Payroll & Compensation',
  hr_recruitment: 'HRMS & Recruitment',
  hr: 'HRMS',
  recruitment: 'Recruitment',
  tasks: 'Tasks & Sprints',
  tickets_internal: 'Internal Helpdesk',
  tickets_external: 'Customer Support Desk',
  tickets_combined: 'Unified Support Desk',
  tickets: 'Support Desk',
  crm_billing: 'CRM & Client Billing',
  crm: 'CRM',
  billing: 'Client Billing',
  assets: 'Asset Management',
  feed: 'Internal Feed',
  contributions: 'Work Contributions',
};

const FEATURE_LABELS = {
  shift_rosters: 'Shift Rosters',
  wfh: 'Work From Home Requests',
  regularization: 'Punch Regularization',
  multi_tier_leave: 'Multi-Tier Leave Approvals',
  attendance_policies: 'Overtime & Attendance Policies',
  comp_off: 'Comp-Off Management',
  holiday_overrides: 'Holiday Overrides',
  short_permissions: 'Monthly Short Permissions',
};

const formatLabel = (key, map) =>
  map[String(key || '').toLowerCase()] ||
  String(key || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export default function ModuleGuard({ module, feature = null, fallback = null, children }) {
  const { isModuleEnabled, isFeatureEnabled, subscriptionStatus, isHydrated } = useModuleAccess();

  if (!isHydrated) {
    return null;
  }

  const enabled = isModuleEnabled(module);
  const featureAllowed = feature ? isFeatureEnabled(module, feature) : true;
  const isSuspended = subscriptionStatus === 'SUSPENDED';

  if (!enabled || !featureAllowed || isSuspended) {
    if (fallback !== null) {
      return fallback;
    }

    const moduleLabel = formatLabel(module, MODULE_LABELS);
    const featureLabel = feature ? formatLabel(feature, FEATURE_LABELS) : '';

    const title = isSuspended
      ? 'Subscription Suspended'
      : !enabled
        ? 'Module Subscription Required'
        : 'Plan Upgrade Required';

    const message = isSuspended
      ? 'Your organization subscription is currently suspended. Contact your administrator to reactivate access.'
      : !enabled
        ? `${moduleLabel} is not included in your current organization plan. Contact your administrator to enable it.`
        : `${featureLabel} requires a higher ${moduleLabel} plan tier. Contact your administrator to upgrade.`;

    return (
      <div
        className="p-4 rounded-[8px] border"
        style={{
          borderColor: 'color-mix(in srgb, var(--tracker-warning) 35%, transparent)',
          backgroundColor: 'var(--tracker-warning-light)',
          color: 'var(--tracker-ink)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <svg
            className="w-4 h-4 shrink-0"
            style={{ color: 'var(--tracker-warning)' }}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <h3 className="text-[13px] font-semibold">{title}</h3>
        </div>
        <p className="mt-1 text-[12px]" style={{ color: 'var(--tracker-ink-muted)' }}>{message}</p>
      </div>
    );
  }

  return <>{children}</>;
}

ModuleGuard.propTypes = {
  module: PropTypes.string.isRequired,
  feature: PropTypes.string,
  fallback: PropTypes.node,
  children: PropTypes.node,
};
