/**
 * Dashboard Engine — Status Widget (§2.1 Registry Widget #6)
 *
 * Multi-bar status breakdown — attendance pulse, team grid, leave balance.
 * Variant-driven display.
 *
 * Config shape:
 *   variant: "pulse-bar" | "team-grid" | "leave-balance"
 */
import React from 'react';
import { registerWidget } from '../registry/widgetRegistry';
import { WIDGET_CATEGORIES } from '../registry/widgetManifest';
import ProfileImage from '../../../components/Common/ProfileImage';

/** Workforce Pulse Bar — horizontal breakdown */
function PulseBarView({ data }) {
  if (!data || typeof data !== 'object') return null;

  const { total = 0, present = 0, leave = 0, wfh = 0, late = 0, unchecked = 0, lop = 0, attendanceRate = 0 } = data;

  const segments = [
    { key: 'present', label: 'Present', value: present, color: '#10b981', bg: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300' },
    { key: 'wfh', label: 'WFH', value: wfh, color: '#3b82f6', bg: 'bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300' },
    { key: 'late', label: 'Late', value: late, color: '#f59e0b', bg: 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300' },
    { key: 'leave', label: 'Leave', value: leave, color: '#8b5cf6', bg: 'bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300' },
    { key: 'unchecked', label: 'Unchecked', value: unchecked, color: '#64748b', bg: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300' },
    { key: 'lop', label: 'LOP', value: lop, color: '#ef4444', bg: 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300' },
  ].filter(s => s.value > 0);

  const rateColor = attendanceRate >= 85 ? '#10b981' : attendanceRate >= 70 ? '#f59e0b' : '#ef4444';

  return (
    <div className="flex flex-col gap-3.5 pt-1">
      {/* Attendance rate hero */}
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <span className="dsh-figure dsh-figure--hero" style={{ color: rateColor }}>
            {attendanceRate}%
          </span>
          <span className="text-xs font-bold text-[var(--tracker-ink-subtle,#64748b)]">
            Attendance Rate
          </span>
        </div>

        <div className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700/50">
          {total} Total Employees
        </div>
      </div>

      {/* Segmented bar */}
      <div className="flex h-3 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800/60 p-0.5 shadow-inner">
        {segments.map(seg => (
          <div
            key={seg.key}
            className="h-full rounded-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
            style={{
              width: total > 0 ? `${(seg.value / total) * 100}%` : '0%',
              backgroundColor: seg.color,
            }}
            title={`${seg.label}: ${seg.value}`}
          />
        ))}
      </div>

      {/* Legend chips */}
      <div className="flex flex-wrap gap-2 pt-0.5">
        {segments.map(seg => (
          <div
            key={seg.key}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${seg.bg} border border-black/5 dark:border-white/5 shadow-2xs`}
          >
            <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: seg.color }} />
            <span>{seg.label}</span>
            <span className="font-black ml-0.5">{seg.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Team Grid — avatar status grid */
function TeamGridView({ data }) {
  const members = Array.isArray(data) ? data : [];
  if (members.length === 0) return null;

  const statusColors = {
    Present: 'var(--dsh-positive)',
    'Check-In': 'var(--dsh-positive)',
    'Work From Home': 'var(--dsh-info)',
    'Late Entry': 'var(--dsh-warning)',
    Leave: 'var(--tracker-ink-subtle)',
    LOP: 'var(--dsh-negative)',
    Absent: 'var(--dsh-negative)',
    Unchecked: 'var(--dsh-neutral)',
    'Check-Out': 'var(--dsh-positive)',
  };

  return (
    <div className="flex flex-col gap-1">
      {members.map((member, i) => (
        <div
          key={member.employeeId || i}
          className="flex items-center gap-2.5 py-1.5 px-1 rounded-[var(--tracker-radius-sm)] hover:bg-[var(--tracker-surface-1)] transition-colors"
        >
          {/* Avatar via Common/ProfileImage */}
          <div className="relative flex-shrink-0">
            <ProfileImage
              profileImage={member.profileImage}
              name={member.name}
              size="sm"
            />
            {/* Status dot */}
            <span
              className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--dsh-widget-bg)]"
              style={{ backgroundColor: statusColors[member.status] || statusColors.Unchecked }}
            />
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-[12px] font-medium text-[var(--tracker-ink)] truncate">{member.name}</p>
          </div>

          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0"
            style={{
              color: statusColors[member.status] || statusColors.Unchecked,
              backgroundColor: 'var(--tracker-surface-1)',
            }}
          >
            {member.status}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Leave Balance — days left to take per leave type */
function LeaveBalanceView({ data }) {
  const balances = Array.isArray(data) ? data : [];
  if (balances.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {balances.map((item, i) => {
        const available = Number(item.available || 0);
        const used = Number(item.usedThisYear || 0);
        const total = available + used;
        const pct = total > 0 ? Math.round((available / total) * 100) : 0;

        return (
          <div key={item.leaveTypeId || i} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-[var(--tracker-ink)] truncate">
                {item.leaveType}
              </span>
              <span className="text-[12px] font-bold text-[var(--att-primary-500,var(--dsh-positive))] tabular-nums flex-shrink-0">
                {available} {available === 1 ? 'day' : 'days'} left
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--tracker-surface-2)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  backgroundColor: pct > 50 ? 'var(--att-primary-500, var(--dsh-positive))' : pct > 20 ? 'var(--dsh-warning)' : 'var(--dsh-negative)',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[10.5px] text-[var(--tracker-ink-subtle)]">
              <span>{used} used of {total}</span>
              <span>{pct}% available</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Month at a glance — compact 7-col calendar with daily attendance status */
function MonthCalendarView({ data }) {
  if (!data || !Array.isArray(data.days)) return null;
  const { firstDow = 0, days = [], summary = {} } = data;
  const blanks = Array.from({ length: firstDow });

  const pillClass = {
    present: 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/50',
    late: 'bg-amber-50 dark:bg-amber-950/35 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/50',
    missing: 'bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-800/50',
    holiday: 'bg-teal-50 dark:bg-teal-950/35 text-teal-700 dark:text-teal-300 border-teal-200/70 dark:border-teal-800/50',
    today: 'bg-surface border-[var(--att-primary-500,#12747C)] text-[var(--tracker-ink)] ring-1 ring-[var(--att-primary-500,#12747C)]',
    off: 'bg-[var(--tracker-surface-1)] text-[var(--tracker-ink-subtle)] border-transparent',
    absent: 'bg-[var(--tracker-surface-1)] text-[var(--tracker-ink-subtle)] border-[var(--tracker-border)]',
    upcoming: 'bg-transparent text-[var(--tracker-ink-subtle)] border-transparent opacity-60',
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[var(--tracker-ink-subtle)]">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {blanks.map((_, i) => <div key={`b-${i}`} />)}
        {days.map((d) => (
          <div
            key={d.date}
            className={`rounded-md border px-1 py-1 text-center leading-tight ${pillClass[d.status] || pillClass.upcoming}`}
          >
            <div className="text-[11px] font-bold tabular-nums">{d.day}</div>
            <div className="text-[9px] truncate">{d.label || '—'}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[var(--tracker-border)] text-[11px] text-[var(--tracker-ink-subtle)]">
        <span><strong className="text-[var(--tracker-ink)]">{summary.onTime || 0}</strong> on time</span>
        <span><strong className="text-[var(--tracker-ink)]">{summary.late || 0}</strong> late</span>
        <span><strong className="text-[var(--tracker-ink)]">{summary.missing || 0}</strong> missing punch</span>
        <span><strong className="text-[var(--tracker-ink)]">{summary.holiday || 0}</strong> holiday</span>
      </div>
    </div>
  );
}

/** Weekly Hours — Mon–Fri horizontal progress bars */
function WeeklyHoursView({ data }) {
  if (!data || !Array.isArray(data.days)) return null;
  const { totalMinutes = 0, targetMinutes = 2400, remainingMinutes = 2400, days = [] } = data;
  const fmtHrs = (m) => (m > 0 ? `${Math.floor(m / 60)}h ${m % 60}m` : '0h');

  return (
    <div className="flex flex-col justify-between h-full gap-3">
      <div className="text-xs font-semibold text-[var(--tracker-ink)]">
        This week: <span className="text-[var(--att-primary-500,#12747C)]">{fmtHrs(totalMinutes)}</span> of {Math.round(targetMinutes / 60)}h
      </div>
      <div className="space-y-2.5">
        {days.map((d) => {
          const pct = Math.min(100, Math.round((d.minutes / 480) * 100));
          return (
            <div key={d.label} className="grid grid-cols-[34px_1fr_52px] items-center gap-2.5 text-xs">
              <span className="font-medium text-[var(--tracker-ink-subtle)]">{d.label}</span>
              <div className="h-2 rounded-full bg-[var(--tracker-surface-2)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--att-primary-500,#12747C)] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-right font-semibold tabular-nums text-[var(--tracker-ink)]">
                {fmtHrs(d.minutes)}
              </span>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-[var(--tracker-ink-subtle)] pt-1 border-t border-[var(--tracker-border)]">
        {fmtHrs(remainingMinutes)} left to reach your weekly hours.
      </p>
    </div>
  );
}

/** Time Off + Next Holiday — employee-first summary */
function TimeOffView({ data }) {
  if (!data || typeof data !== 'object') return null;
  const balances = Array.isArray(data.balances) ? data.balances : [];
  const primary = balances[0];
  const nextHol = data.nextHoliday;

  return (
    <div className="flex flex-col justify-between h-full gap-3">
      {primary ? (
        <div>
          <div className="text-2xl font-extrabold tracking-tight text-[var(--tracker-ink)] tabular-nums">
            {primary.available} {primary.available === 1 ? 'day' : 'days'}
          </div>
          <p className="text-xs text-[var(--tracker-ink-subtle)] mt-0.5">
            {primary.leaveType} available, {primary.usedThisYear} of {primary.available + primary.usedThisYear} used
          </p>
        </div>
      ) : (
        <p className="text-xs text-[var(--tracker-ink-subtle)]">No leave quota configured yet</p>
      )}
      <div className="pt-2.5 border-t border-[var(--tracker-border)]">
        <div className="text-[11px] font-semibold text-[var(--tracker-ink)]">Next holiday</div>
        <p className="text-xs text-[var(--tracker-ink-subtle)] mt-0.5">
          {nextHol ? `${nextHol.name} · ${nextHol.date}` : 'None scheduled yet'}
        </p>
      </div>
    </div>
  );
}

/**
 * @param {Object} props
 * @param {Object} props.config
 * @param {*} props.data
 */
function StatusWidget({ config, data }) {
  const { variant = 'pulse-bar' } = config;

  switch (variant) {
    case 'pulse-bar':
      return <PulseBarView data={data} />;
    case 'team-grid':
      return <TeamGridView data={data} />;
    case 'leave-balance':
      return <LeaveBalanceView data={data} />;
    case 'month-calendar':
      return <MonthCalendarView data={data} />;
    case 'weekly-hours':
      return <WeeklyHoursView data={data} />;
    case 'time-off':
      return <TimeOffView data={data} />;
    default:
      return <PulseBarView data={data} />;
  }
}

// Self-register
const manifest = {
  id: 'status',
  name: 'Status Widget',
  icon: 'Activity',
  category: WIDGET_CATEGORIES.STATUS,
  configurable: true,
  supportedDataTypes: ['object', 'array'],
  sizeConstraints: { minW: 3, maxW: 12, minH: 2, maxH: 6, defaultW: 4, defaultH: 3 },
  configSchema: [
    { type: 'textbox', name: 'title', label: 'Title' },
    { type: 'metricPicker', name: 'dataSource', label: 'Data source' },
    { type: 'select', name: 'variant', label: 'Display style', options: [
      { value: 'pulse-bar', label: 'Pulse Bar' },
      { value: 'team-grid', label: 'Team Grid' },
      { value: 'leave-balance', label: 'Leave Balance' },
    ]},
  ],
  defaultConfig: { variant: 'pulse-bar' },
};

registerWidget('status', StatusWidget, manifest);
export default StatusWidget;
