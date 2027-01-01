/**
 * Dashboard Engine — Visualization Widget (§2.1 Registry Widget #3)
 *
 * 2026-Grade Recharts-powered multi-series visualization:
 * - Area Chart (gradient fills, smooth spline curves)
 * - Bar Chart (multi-metric & stacked bars)
 * - Line Chart (dual & multi-series tracking)
 * - Donut / Pie Chart (custom center labels & badges)
 */
import React from 'react';
import { registerWidget } from '../registry/widgetRegistry';
import { WIDGET_CATEGORIES } from '../registry/widgetManifest';
import { SvgCartesianChart, SvgDonutChart } from '@components/Common/LightweightCharts';

const SERIES_PALETTE = {
  created: { color: 'var(--tracker-info, #0ea5e9)', label: 'Created' },
  inProgress: { color: 'var(--tracker-warning, #f59e0b)', label: 'In Progress' },
  resolved: { color: 'var(--tracker-success, #10b981)', label: 'Resolved' },
  closed: { color: 'var(--tracker-ink-muted, #64748b)', label: 'Closed' },
  completed: { color: 'var(--tracker-success, #10b981)', label: 'Completed' },
  overdue: { color: 'var(--tracker-danger, #ef4444)', label: 'Overdue' },
  present: { color: 'var(--tracker-success, #10b981)', label: 'Present' },
  wfh: { color: 'var(--brand-teal, #14b8a6)', label: 'WFH' },
  late: { color: 'var(--tracker-warning, #f59e0b)', label: 'Late' },
  leave: { color: 'var(--module-hr, #8b5cf6)', label: 'Leave' },
  attendanceRate: { color: 'var(--att-primary-500, var(--brand-solid, #12747C))', label: 'Attendance %' },
  value: { color: 'var(--att-primary-500, var(--brand-solid, #12747C))', label: 'Value' },
};

const DEFAULT_COLORS = ['#12747C', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#0C5A61', '#14b8a6'];

function AreaChartView({ data, xKey = 'label', seriesKeys = [] }) {
  return <SvgCartesianChart data={data} xKey={xKey} seriesKeys={seriesKeys} seriesPalette={SERIES_PALETTE} mode="area" height={180} />;
}

function BarChartView({ data, xKey = 'label', seriesKeys = [] }) {
  return <SvgCartesianChart data={data} xKey={xKey} seriesKeys={seriesKeys} seriesPalette={SERIES_PALETTE} mode="bar" height={180} />;
}

function LineChartView({ data, xKey = 'label', seriesKeys = [] }) {
  return <SvgCartesianChart data={data} xKey={xKey} seriesKeys={seriesKeys} seriesPalette={SERIES_PALETTE} mode="line" height={180} />;
}

function DonutChartView({ data, xKey = 'label', yKey = 'value' }) {
  return <SvgDonutChart data={data} xKey={xKey} yKey={yKey} colors={DEFAULT_COLORS} size={156} />;
}

function VisualizationWidget({ config, data }) {
  const { chartType = 'area', xKey = 'label', yKey, series } = config;
  const items = Array.isArray(data) ? data : (Array.isArray(data?.payload) ? data.payload : []);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[140px] text-center text-xs text-[var(--tracker-ink-subtle)] space-y-1.5 p-4 border border-dashed border-[var(--tracker-border)] rounded-[var(--tracker-radius-md)] bg-[var(--tracker-surface-1)]">
        <p className="font-medium text-[var(--tracker-ink)]">No trend data available</p>
        <p className="text-[11px]">No activity recorded for this metric within the selected date range</p>
      </div>
    );
  }

  const sample = items[0] || {};
  // Safe X-Axis resolution: use config.xKey if present on sample, otherwise fallback to 'label' or 'date'
  const effectiveXKey = (xKey && sample[xKey] !== undefined)
    ? xKey
    : (sample['label'] !== undefined ? 'label' : (sample['date'] !== undefined ? 'date' : Object.keys(sample)[0] || 'label'));

  // Auto-detect series keys if not explicitly provided
  let seriesKeys = series;
  if (!seriesKeys || seriesKeys.length === 0) {
    const candidateKeys = ['created', 'inProgress', 'resolved', 'closed', 'completed', 'overdue', 'present', 'wfh', 'late', 'leave', 'attendanceRate', 'value'];
    seriesKeys = candidateKeys.filter(k => k in sample);
    if (seriesKeys.length === 0 && yKey && sample[yKey] !== undefined) seriesKeys = [yKey];
    if (seriesKeys.length === 0) {
      // Pick all numeric keys that aren't the x-axis key
      seriesKeys = Object.keys(sample).filter(k => k !== effectiveXKey && typeof sample[k] === 'number');
    }
    if (seriesKeys.length === 0) seriesKeys = ['value'];
  }

  return (
    <div className="w-full h-full min-h-[150px] pt-1">
      {chartType === 'area' && <AreaChartView data={items} xKey={effectiveXKey} seriesKeys={seriesKeys} />}
      {chartType === 'bar' && <BarChartView data={items} xKey={effectiveXKey} seriesKeys={seriesKeys} />}
      {chartType === 'line' && <LineChartView data={items} xKey={effectiveXKey} seriesKeys={seriesKeys} />}
      {chartType === 'donut' && <DonutChartView data={items} xKey={effectiveXKey} yKey={seriesKeys[0] || yKey || 'value'} />}
    </div>
  );
}

const manifest = {
  id: 'visualization',
  name: 'Visualization Widget',
  icon: 'PieChart',
  category: WIDGET_CATEGORIES.VISUALIZATIONS,
  configurable: true,
  supportedDataTypes: ['array'],
  sizeConstraints: { minW: 3, maxW: 12, minH: 3, maxH: 6, defaultW: 6, defaultH: 4 },
  configSchema: [
    { type: 'textbox', name: 'title', label: 'Title' },
    { type: 'metricPicker', name: 'dataSource', label: 'Data source (e.g. stats.ticketTrends, stats.taskTrends, stats.attendanceTrends)' },
    { type: 'select', name: 'chartType', label: 'Chart Type', options: [
      { value: 'area', label: 'Area Chart (Smooth Gradients)' },
      { value: 'bar', label: 'Bar Chart (Multi-Metric)' },
      { value: 'line', label: 'Line Chart (Spline Curves)' },
      { value: 'donut', label: 'Donut Chart (Proportions)' },
    ]},
    { type: 'textbox', name: 'xKey', label: 'X Axis Key (Default: label)', defaultValue: 'label' },
  ],
  defaultConfig: { chartType: 'area', xKey: 'label' },
};

registerWidget('visualization', VisualizationWidget, manifest);
export default VisualizationWidget;
