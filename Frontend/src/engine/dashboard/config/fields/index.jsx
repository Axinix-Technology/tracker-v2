/**
 * Dashboard Engine — Config Fields (§2.6)
 *
 * Form field components for the self-generating property panel,
 * filtered dynamically by licensed tenant modules.
 */
import React from 'react';
import { DATA_SOURCES } from '../../data/DataEngine';
import { useModuleAccess } from '../../../../hooks/useModuleAccess';

export function TextField({ field, value, onChange }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-[var(--tracker-ink-muted)]">
        {field.label}
      </label>
      <input
        type="text"
        value={value || ''}
        placeholder={field.placeholder || ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full text-xs px-3 py-2 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink)] focus:outline-none focus:border-[var(--brand-solid)]"
      />
    </div>
  );
}

export function NumberField({ field, value, onChange }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-[var(--tracker-ink-muted)]">
        {field.label}
      </label>
      <input
        type="number"
        value={value ?? field.defaultValue ?? ''}
        placeholder={field.placeholder || ''}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full text-xs px-3 py-2 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink)] focus:outline-none focus:border-[var(--brand-solid)]"
      />
    </div>
  );
}

export function SelectField({ field, value, onChange }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-[var(--tracker-ink-muted)]">
        {field.label}
      </label>
      <select
        value={value || field.defaultValue || ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full text-xs px-3 py-2 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink)] focus:outline-none focus:border-[var(--brand-solid)] cursor-pointer"
      >
        {(field.options || []).map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function MetricPicker({ field, value, onChange }) {
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const sources = Object.entries(DATA_SOURCES)
    .filter(([, meta]) => !isHydrated || meta.module === 'core' || isModuleEnabled(meta.module))
    .map(([key, meta]) => ({
      value: key,
      label: meta.label,
    }));

  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-[var(--tracker-ink-muted)]">
        {field.label}
      </label>
      <select
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full text-xs px-3 py-2 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink)] focus:outline-none focus:border-[var(--brand-solid)] cursor-pointer"
      >
        <option value="">Select Data Source...</option>
        {sources.map((src) => (
          <option key={src.value} value={src.value}>
            {src.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ActionsSelector({ field, value = [], onChange }) {
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const selected = Array.isArray(value) ? value : [];

  const available = [
    { id: 'punch', label: 'Check In / Out (Attendance)', module: 'attendance' },
    { id: 'view_attendance', label: 'Attendance Register', module: 'attendance' },
    { id: 'create_task', label: 'Create Task', module: 'tasks' },
    { id: 'my_tasks', label: 'My Tasks', module: 'tasks' },
    { id: 'create_ticket', label: 'Create Ticket', module: 'tickets' },
    { id: 'my_tickets', label: 'My Tickets', module: 'tickets' },
  ].filter((a) => !isHydrated || a.module === 'core' || isModuleEnabled(a.module));

  const handleToggle = (id) => {
    const next = selected.includes(id)
      ? selected.filter((item) => item !== id)
      : [...selected, id];
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-semibold text-[var(--tracker-ink-muted)]">
        {field.label}
      </label>
      <div className="space-y-1.5 bg-[var(--tracker-surface-1)] p-2.5 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)]">
        {available.map((act) => (
          <label
            key={act.id}
            className="flex items-center gap-2 text-xs text-[var(--tracker-ink)] cursor-pointer hover:text-[var(--brand-solid)] select-none"
          >
            <input
              type="checkbox"
              checked={selected.includes(act.id)}
              onChange={() => handleToggle(act.id)}
              className="rounded border-[var(--tracker-border)] text-[var(--brand-solid)] focus:ring-[var(--brand-solid)]"
            />
            <span>{act.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
