/**
 * Dashboard Engine — Schema-Driven Property Panel (§2.6)
 *
 * Self-generates property editing fields based on the selected widget manifest's `configSchema`.
 * Provides live updates to the widget descriptor.
 */
import React from 'react';
import { getWidget } from '../registry/widgetRegistry';
import { TextField, NumberField, SelectField, MetricPicker, ActionsSelector } from './fields/index';
import { useModuleAccess } from '../../../hooks/useModuleAccess';
import { Trash2, Move, ArrowLeft, ArrowUp, ArrowDown, Copy, Palette, Link2 } from 'lucide-react';

const SEMANTIC_SWATCHES = [
  { id: 'auto', label: 'Auto', dot: 'bg-gradient-to-tr from-[var(--brand-solid)] to-[var(--dsh-positive)]' },
  { id: 'neutral', label: 'Neutral', dot: 'bg-[var(--tracker-ink-subtle)]' },
  { id: 'positive', label: 'Positive', dot: 'bg-[var(--dsh-positive)]' },
  { id: 'warning', label: 'Warning', dot: 'bg-[var(--dsh-warning)]' },
  { id: 'negative', label: 'Negative', dot: 'bg-[var(--dsh-negative)]' },
  { id: 'info', label: 'Info', dot: 'bg-[var(--dsh-info)]' },
];

const WIDTH_PRESETS = [
  { w: 3, label: '3 col' },
  { w: 4, label: '4 col' },
  { w: 6, label: '6 col' },
  { w: 8, label: '8 col' },
  { w: 12, label: '12 col' },
];

const NAVIGATION_ROUTES = [
  { route: '', label: 'Default (Auto by Data Source)', module: 'core' },
  { route: '/attendance/check-in', label: 'Attendance Check-In', module: 'attendance' },
  { route: '/attendance/approvals', label: 'Attendance Pending Approvals', module: 'attendance' },
  { route: '/attendance/calendar', label: 'Attendance Calendar', module: 'attendance' },
  { route: '/attendance/reports', label: 'Attendance Reports', module: 'attendance' },
  { route: '/attendance/shift-roster', label: 'Shift Roster', module: 'attendance' },
  { route: '/attendance/monthly-summary', label: 'Monthly Summary & Lock', module: 'attendance' },
  { route: '/tasks', label: 'Tasks Workspace', module: 'tasks' },
  { route: '/tickets', label: 'Support Tickets', module: 'tickets' },
  { route: '/crm/leads', label: 'CRM Leads', module: 'crm' },
  { route: '/payroll', label: 'Payroll Runs', module: 'payroll' },
  { route: '/assets', label: 'Asset Inventory', module: 'assets' },
  { route: '/master-data/employees', label: 'Employee Directory', module: 'core' },
];

export default function ConfigPanel({ widget, onChange, onDelete, onMove, onDuplicate, onClose }) {
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  if (!widget) {
    return (
      <div className="p-5 text-center text-xs text-[var(--tracker-ink-subtle)] flex flex-col items-center gap-2">
        <Move size={24} strokeWidth={1.5} />
        <p>Select a widget on the canvas to edit its properties</p>
      </div>
    );
  }

  const entry = getWidget(widget.type);
  const manifest = entry?.manifest;
  const configSchema = manifest?.configSchema || [];

  const handleConfigChange = (name, val) => {
    onChange({
      ...widget,
      config: {
        ...widget.config,
        [name]: val,
      },
    });
  };

  const handleTitleChange = (newTitle) => {
    onChange({
      ...widget,
      title: newTitle,
    });
  };

  const handleLayoutChange = (axis, val) => {
    const minVal = (axis === 'x' || axis === 'y') ? 0 : 1;
    onChange({
      ...widget,
      layout: {
        ...widget.layout,
        [axis]: Math.max(minVal, Number(val) || 0),
      },
    });
  };

  const licensedRoutes = NAVIGATION_ROUTES.filter(
    (item) => !isHydrated || item.module === 'core' || isModuleEnabled(item.module)
  );

  const handleNavigationChange = (route) => {
    const matched = NAVIGATION_ROUTES.find((r) => r.route === route);
    const nextActions = route
      ? [{ label: matched ? `Open ${matched.label}` : 'View Details', action: `navigate:${route}` }]
      : [];
    onChange({
      ...widget,
      config: {
        ...widget.config,
        navigationRoute: route,
      },
      actions: nextActions,
    });
  };

  return (
    <div className="flex flex-col h-full bg-[var(--tracker-surface)] border-l border-[var(--tracker-border)] w-80 flex-shrink-0">
      {/* Panel Header */}
      <div className="flex items-center justify-between p-4 border-b border-[var(--tracker-border)]">
        <div className="flex items-center gap-2">
          {onClose && (
            <button
              onClick={onClose}
              className="p-1 rounded text-[var(--tracker-ink-subtle)] hover:bg-[var(--tracker-surface-1)] md:hidden"
              type="button"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div>
            <h3 className="text-sm font-semibold text-[var(--tracker-ink)]">
              {manifest?.name || 'Widget Properties'}
            </h3>
            <span className="text-[11px] text-[var(--tracker-ink-subtle)] font-mono">
              type: {widget.type}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {onMove && (
            <>
              <button
                onClick={() => onMove(widget.id, -1)}
                className="p-1.5 rounded-[var(--tracker-radius-sm)] text-[var(--tracker-ink-subtle)] hover:text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-1)] transition-colors cursor-pointer"
                title="Move widget up"
                type="button"
              >
                <ArrowUp size={14} />
              </button>
              <button
                onClick={() => onMove(widget.id, 1)}
                className="p-1.5 rounded-[var(--tracker-radius-sm)] text-[var(--tracker-ink-subtle)] hover:text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-1)] transition-colors cursor-pointer"
                title="Move widget down"
                type="button"
              >
                <ArrowDown size={14} />
              </button>
            </>
          )}
          {onDuplicate && (
            <button
              onClick={() => onDuplicate(widget.id)}
              className="p-1.5 rounded-[var(--tracker-radius-sm)] text-[var(--tracker-ink-subtle)] hover:text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-1)] transition-colors cursor-pointer"
              title="Duplicate widget"
              type="button"
            >
              <Copy size={14} />
            </button>
          )}
          <button
            onClick={() => onDelete(widget.id)}
            className="p-1.5 rounded-[var(--tracker-radius-sm)] text-[var(--dsh-negative)] hover:bg-[var(--dsh-negative-light)] transition-colors cursor-pointer"
            title="Delete widget"
            type="button"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {/* Panel Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Title & Empty Label */}
        <div className="space-y-3">
          <TextField
            field={{ label: 'Widget Label / Title', placeholder: 'Enter widget title' }}
            value={widget.title || ''}
            onChange={handleTitleChange}
          />
          <TextField
            field={{ label: 'Empty State Label', placeholder: 'No data in this range' }}
            value={widget.config?.emptyMessage || ''}
            onChange={(val) => handleConfigChange('emptyMessage', val)}
          />
        </div>

        {/* Colour Scheme */}
        <div className="space-y-2.5 pt-2 border-t border-[var(--tracker-border)]">
          <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--tracker-ink-subtle)]">
            <Palette size={12} />
            <span>Colour Scheme</span>
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {SEMANTIC_SWATCHES.map((swatch) => {
              const active = (widget.config?.semanticColor || 'neutral') === swatch.id;
              return (
                <button
                  key={swatch.id}
                  type="button"
                  onClick={() => handleConfigChange('semanticColor', swatch.id)}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--tracker-radius-sm)] border text-[11px] font-medium transition-all cursor-pointer ${
                    active
                      ? 'border-[var(--brand-solid)] bg-[var(--tracker-surface-1)] text-[var(--tracker-ink)] ring-1 ring-[var(--brand-solid)]'
                      : 'border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink-subtle)] hover:text-[var(--tracker-ink)]'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${swatch.dot}`} />
                  <span className="truncate">{swatch.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Layout size & position fields */}
        <div className="space-y-3 pt-2 border-t border-[var(--tracker-border)]">
          <label className="text-xs font-bold uppercase tracking-wider text-[var(--tracker-ink-subtle)]">
            Size & Position (12-Col Grid)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {WIDTH_PRESETS.map((preset) => {
              const minW = manifest?.sizeConstraints?.minW || 1;
              const maxW = manifest?.sizeConstraints?.maxW || 12;
              const disabled = preset.w < minW || preset.w > maxW;
              const active = Number(widget.layout?.w || 3) === preset.w;
              return (
                <button
                  key={preset.w}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleLayoutChange('w', preset.w)}
                  className={`px-2 py-1 rounded-[var(--tracker-radius-sm)] border text-[11px] font-semibold transition-colors ${
                    disabled
                      ? 'opacity-35 cursor-not-allowed border-[var(--tracker-border)] text-[var(--tracker-ink-subtle)]'
                      : active
                      ? 'border-[var(--brand-solid)] bg-[var(--brand-solid)] text-white cursor-pointer'
                      : 'border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-1)] cursor-pointer'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-medium text-[var(--tracker-ink-subtle)]">Column (X: 0-11)</label>
              <input
                type="number"
                min={0}
                max={11}
                value={widget.layout?.x ?? 0}
                onChange={(e) => handleLayoutChange('x', e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink)] focus:outline-none focus:border-[var(--brand-solid)]"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-[var(--tracker-ink-subtle)]">Row (Y: 0+)</label>
              <input
                type="number"
                min={0}
                value={widget.layout?.y ?? 0}
                onChange={(e) => handleLayoutChange('y', e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink)] focus:outline-none focus:border-[var(--brand-solid)]"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-[var(--tracker-ink-subtle)]">Width (Cols)</label>
              <input
                type="number"
                min={manifest?.sizeConstraints?.minW || 1}
                max={manifest?.sizeConstraints?.maxW || 12}
                value={widget.layout?.w || 3}
                onChange={(e) => handleLayoutChange('w', e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink)] focus:outline-none focus:border-[var(--brand-solid)]"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-[var(--tracker-ink-subtle)]">Height (Rows)</label>
              <input
                type="number"
                min={manifest?.sizeConstraints?.minH || 1}
                max={manifest?.sizeConstraints?.maxH || 8}
                value={widget.layout?.h || 2}
                onChange={(e) => handleLayoutChange('h', e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink)] focus:outline-none focus:border-[var(--brand-solid)]"
              />
            </div>
          </div>
        </div>

        {/* Click-to-Navigate Link */}
        <div className="space-y-2.5 pt-2 border-t border-[var(--tracker-border)]">
          <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--tracker-ink-subtle)]">
            <Link2 size={12} />
            <span>Click-to-Navigate Link</span>
          </label>
          <select
            value={
              licensedRoutes.some((r) => r.route === (widget.config?.navigationRoute || ''))
                ? (widget.config?.navigationRoute || '')
                : '__custom__'
            }
            onChange={(e) => {
              if (e.target.value !== '__custom__') {
                handleNavigationChange(e.target.value);
              }
            }}
            className="w-full text-xs px-2.5 py-1.5 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink)] focus:outline-none focus:border-[var(--brand-solid)]"
          >
            {licensedRoutes.map((item) => (
              <option key={item.route || 'default'} value={item.route}>
                {item.label}
              </option>
            ))}
            <option value="__custom__">Custom Route Path...</option>
          </select>
          <TextField
            field={{ label: 'Target Route Path', placeholder: '/attendance/approvals or /tickets?status=Open' }}
            value={widget.config?.navigationRoute || ''}
            onChange={handleNavigationChange}
          />
        </div>

        {/* Schema-generated fields */}
        {configSchema.length > 0 && (
          <div className="space-y-4 pt-2 border-t border-[var(--tracker-border)]">
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--tracker-ink-subtle)]">
              Configuration
            </label>

            {configSchema.map((field) => {
              if (
                field.name === 'title' ||
                field.name === 'semanticColor' ||
                field.name === 'navigationRoute' ||
                field.name === 'emptyMessage'
              ) {
                return null;
              }

              const val = widget.config?.[field.name];

              switch (field.type) {
                case 'metricPicker':
                case 'scopePicker':
                  return (
                    <MetricPicker
                      key={field.name}
                      field={field}
                      value={val}
                      onChange={(v) => handleConfigChange(field.name, v)}
                    />
                  );
                case 'actionsSelector':
                case 'checkboxGroup':
                  return (
                    <ActionsSelector
                      key={field.name}
                      field={field}
                      value={val}
                      onChange={(v) => handleConfigChange(field.name, v)}
                    />
                  );
                case 'select':
                  return (
                    <SelectField
                      key={field.name}
                      field={field}
                      value={val}
                      onChange={(v) => handleConfigChange(field.name, v)}
                    />
                  );
                case 'number':
                  return (
                    <NumberField
                      key={field.name}
                      field={field}
                      value={val}
                      onChange={(v) => handleConfigChange(field.name, v)}
                    />
                  );
                case 'textbox':
                default:
                  return (
                    <TextField
                      key={field.name}
                      field={field}
                      value={val}
                      onChange={(v) => handleConfigChange(field.name, v)}
                    />
                  );
              }
            })}
          </div>
        )}
      </div>
    </div>
  );
}
