/**
 * Dashboard Engine — Goal Widget (§2.1 Registry Widget #10)
 *
 * Progress-toward-target gauge: shift arc, payroll completion, goal tracking.
 * The "instrument" widget — communicates progress at a glance.
 *
 * Config shape:
 *   variant: "shift-arc" | "gauge" | "progress"
 */
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { registerWidget } from '../registry/widgetRegistry';
import { WIDGET_CATEGORIES } from '../registry/widgetManifest';

/** 240-degree arc SVG — matches existing V2ShiftArc geometry */
function ShiftArcView({ data }) {
  if (!data || typeof data !== 'object') return null;

  const {
    displayState = 'not_started',
    progress = 0,
    workedMinutes = 0,
    remainingMinutes,
    checkIn,
    checkOut,
    expectedEnd,
  } = data;

  const size = 120;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const maxArcAngle = 240;
  const fullCircumference = 2 * Math.PI * radius;
  const arcLength = (maxArcAngle / 360) * fullCircumference;
  const validPct = Math.min(Math.max(progress ?? 0, 0), 100);
  const filledLength = (validPct / 100) * arcLength;

  // Color by state
  const colorMap = {
    not_started: 'var(--dsh-neutral)',
    active: 'var(--att-primary-500, #12747C)',
    on_break: 'var(--dsh-warning)',
    overtime: 'var(--dsh-warning)',
    completed: 'var(--dsh-positive)',
    issue: 'var(--dsh-negative)',
  };
  const strokeColor = colorMap[displayState] || colorMap.not_started;

  // Format time
  const formatTime = (iso) => {
    if (!iso) return '';
    return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  const hours = Math.floor(workedMinutes / 60);
  const mins = workedMinutes % 60;

  const stateLabels = {
    not_started: 'Not Started',
    active: 'Working',
    on_break: 'On Break',
    overtime: 'Overtime',
    completed: 'Completed',
  };

  return (
    <div className="flex flex-col items-center gap-2">
      {/* Arc */}
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="transform rotate-[150deg]">
          {/* Track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--tracker-surface-2)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${fullCircumference - arcLength}`}
            strokeLinecap="round"
          />
          {/* Progress */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${filledLength} ${fullCircumference}`}
            strokeDashoffset={0}
            strokeLinecap="round"
            style={{ transition: 'stroke-dasharray 0.6s ease, stroke 0.3s ease' }}
          />
        </svg>

        {/* Center text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="dsh-figure dsh-figure--lg text-[var(--tracker-ink)]">
            {hours}h {mins}m
          </span>
          <span className="text-[10px] font-semibold" style={{ color: strokeColor }}>
            {stateLabels[displayState] || displayState}
          </span>
        </div>
      </div>

      {/* Time row */}
      <div className="flex items-center justify-center gap-4 text-[11px] text-[var(--tracker-ink-subtle)]">
        {checkIn && (
          <span>In: <strong className="text-[var(--tracker-ink-muted)]">{formatTime(checkIn)}</strong></span>
        )}
        {checkOut ? (
          <span>Out: <strong className="text-[var(--tracker-ink-muted)]">{formatTime(checkOut)}</strong></span>
        ) : expectedEnd ? (
          <span>ETA: <strong className="text-[var(--tracker-ink-muted)]">{formatTime(expectedEnd)}</strong></span>
        ) : null}
      </div>

      {/* Remaining */}
      {remainingMinutes != null && remainingMinutes > 0 && displayState === 'active' && (
        <p className="text-[11px] text-[var(--tracker-ink-subtle)]">
          {Math.floor(remainingMinutes / 60)}h {remainingMinutes % 60}m remaining
        </p>
      )}
    </div>
  );
}

/** 2026 Hero Shift Timeline Bar — horizontal worked/remaining strip */
function ShiftTimelineView({ data }) {
  const navigate = useNavigate();
  if (!data || typeof data !== 'object') return null;

  const {
    displayState = 'not_started',
    progress = 0,
    workedMinutes = 0,
    remainingMinutes = 480,
    checkIn,
    expectedEnd,
    missingPunch,
  } = data;

  const formatTime = (iso) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  };
  const fmtHrs = (m) => `${Math.floor(m / 60)}h ${m % 60}m`;
  const validPct = Math.min(Math.max(progress ?? 0, 0), 100);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="rounded-xl bg-[#0B2B2E] text-white px-5 py-4 border border-white/10 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium text-teal-200/80">
              {displayState === 'active'
                ? "You're checked in. Worked today"
                : displayState === 'completed'
                ? 'Shift completed. Total worked today'
                : 'Not checked in yet today'}
            </p>
            <div className="text-2xl font-extrabold tracking-tight tabular-nums mt-0.5">
              {fmtHrs(workedMinutes)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs">
            <div>
              <div className="text-[10.5px] text-teal-200/70">Checked in</div>
              <div className="font-bold tabular-nums">{formatTime(checkIn)}</div>
            </div>
            <div>
              <div className="text-[10.5px] text-teal-200/70">Leave after</div>
              <div className="font-bold tabular-nums">{formatTime(expectedEnd)}</div>
            </div>
            <div>
              <div className="text-[10.5px] text-teal-200/70">Remaining</div>
              <div className="font-bold tabular-nums">{fmtHrs(remainingMinutes)}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/attendance')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#F4C152] text-[#0B2B2E] hover:brightness-105 transition-all cursor-pointer"
          >
            <span>{displayState === 'active' ? 'Check out' : 'Check in'}</span>
            <ArrowRight size={13} />
          </button>
        </div>

        <div className="mt-3.5 space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#F4C152] transition-all duration-500"
              style={{ width: `${validPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-teal-200/70 tabular-nums">
            <span>{checkIn ? formatTime(checkIn) : 'Start'}</span>
            <span>{validPct}% of 8h shift</span>
            <span>{expectedEnd ? formatTime(expectedEnd) : 'End'}</span>
          </div>
        </div>
      </div>

      {missingPunch?.date && (
        <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <AlertTriangle size={14} className="text-amber-600 flex-shrink-0" />
            <span>
              <strong>{missingPunch.date}</strong> has no check-out. Regularize it so your month is complete.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/attendance/regularization')}
            className="px-2.5 py-1 rounded-md bg-[#0B2B2E] text-white text-[11px] font-semibold hover:opacity-90 flex-shrink-0 cursor-pointer"
          >
            Fix {missingPunch.date.slice(5)}
          </button>
        </div>
      )}
    </div>
  );
}

/** Simple gauge — generic progress-toward-target */
function GaugeView({ data, config }) {
  const value = typeof data === 'number' ? data : data?.value ?? 0;
  const target = config?.target || 100;
  const pct = Math.min(Math.round((value / target) * 100), 100);

  return (
    <div className="flex flex-col items-center gap-2">
      <span className="dsh-figure dsh-figure--hero text-[var(--tracker-ink)]">{pct}%</span>
      <div className="w-full h-2 rounded-full bg-[var(--tracker-surface-2)] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{
            width: `${pct}%`,
            backgroundColor: pct >= 80 ? 'var(--dsh-positive)' : pct >= 50 ? 'var(--dsh-warning)' : 'var(--dsh-negative)',
          }}
        />
      </div>
      <span className="text-[11px] text-[var(--tracker-ink-subtle)]">
        {value} / {target}
      </span>
    </div>
  );
}

function GoalWidget({ config, data }) {
  const { variant = 'shift-arc' } = config;

  switch (variant) {
    case 'shift-timeline':
      return <ShiftTimelineView data={data} />;
    case 'shift-arc':
      return <ShiftArcView data={data} />;
    case 'gauge':
    case 'progress':
      return <GaugeView data={data} config={config} />;
    default:
      return <ShiftArcView data={data} />;
  }
}

// Self-register
const manifest = {
  id: 'goal',
  name: 'Goal Widget',
  icon: 'Target',
  category: WIDGET_CATEGORIES.METRICS,
  configurable: true,
  supportedDataTypes: ['object', 'number'],
  sizeConstraints: { minW: 3, maxW: 6, minH: 3, maxH: 5, defaultW: 4, defaultH: 4 },
  configSchema: [
    { type: 'textbox', name: 'title', label: 'Title' },
    { type: 'metricPicker', name: 'dataSource', label: 'Data source' },
    { type: 'select', name: 'variant', label: 'Display style', options: [
      { value: 'shift-arc', label: 'Shift Arc' },
      { value: 'gauge', label: 'Gauge' },
      { value: 'progress', label: 'Progress Bar' },
    ]},
  ],
  defaultConfig: { variant: 'shift-arc' },
};

registerWidget('goal', GoalWidget, manifest);
export default GoalWidget;
