/**
 * Dashboard Engine — Data Engine (§2.7)
 *
 * Widgets NEVER call APIs directly. The Data Engine:
 *  1. Collects all dataSource keys from the dashboard schema
 *  2. Maps responses to widget data payloads
 *  3. Tags every data source with its owning module for license gating
 *  4. Sets data.status (loading | ready | empty | error)
 */
import { DATA_STATUS, WIDGET_CATEGORIES } from '../registry/widgetManifest';
import { getWidget } from '../registry/widgetRegistry';

/**
 * Data source registry — single source of truth for paths, labels, and module ownership.
 */
export const DATA_SOURCES = {
  // Attendance & Workforce Pulse
  'pulse': { path: 'pulse', module: 'attendance', label: 'Pulse — Full Attendance Summary' },
  'pulse.total': { path: 'pulse.total', module: 'attendance', label: 'Pulse — Total Active Staff' },
  'pulse.attendanceRate': { path: 'pulse.attendanceRate', module: 'attendance', label: 'Pulse — Attendance Rate %' },
  'pulse.present': { path: 'pulse.present', module: 'attendance', label: 'Pulse — Present Today' },
  'pulse.leave': { path: 'pulse.leave', module: 'attendance', label: 'Pulse — On Leave Today' },
  'pulse.wfh': { path: 'pulse.wfh', module: 'attendance', label: 'Pulse — Work From Home' },
  'pulse.late': { path: 'pulse.late', module: 'attendance', label: 'Pulse — Late Arrivals' },
  'pulse.unchecked': { path: 'pulse.unchecked', module: 'attendance', label: 'Pulse — Missing / Unchecked' },

  // Attendance & HR Stats
  'stats.pendingApprovals': { path: 'stats.pendingApprovals', module: 'attendance', label: 'Stats — Pending Approvals Count' },
  'stats.workforceHealth': { path: 'stats.workforceHealth', module: 'attendance', label: 'Stats — Workforce Health %' },
  'stats.attendanceIssues': { path: 'stats.attendanceIssues', module: 'attendance', label: 'Stats — Attendance Exceptions' },
  'stats.payrollStatus': { path: 'stats.payrollStatus', module: 'attendance', label: 'Stats — Payroll Lock Status' },

  // Tasks
  'stats.overdueTasks': { path: 'stats.overdueTasks', module: 'tasks', label: 'Stats — Overdue Tasks Count' },
  'stats.taskTrends': { path: 'trends.tasks', module: 'tasks', label: 'Trends — Task Velocity' },
  'trends.tasks': { path: 'trends.tasks', module: 'tasks', label: 'Trends — Task Velocity' },
  'employee.tasks': { path: 'employee.tasks', module: 'tasks', label: 'Employee — Assigned Tasks' },

  // Tickets
  'stats.openTickets': { path: 'stats.openTickets', module: 'tickets', label: 'Stats — Open Tickets Count' },
  'stats.criticalTickets': { path: 'stats.criticalTickets', module: 'tickets', label: 'Stats — Critical Tickets Count' },
  'stats.ticketTrends': { path: 'trends.tickets', module: 'tickets', label: 'Trends — Ticket Lifecycle' },
  'trends.tickets': { path: 'trends.tickets', module: 'tickets', label: 'Trends — Ticket Lifecycle' },

  // Attendance Trends & Employee Context
  'stats.attendanceTrends': { path: 'trends.attendance', module: 'attendance', label: 'Trends — Attendance % Over Time' },
  'trends.attendance': { path: 'trends.attendance', module: 'attendance', label: 'Trends — Attendance % Over Time' },
  'employee.attendance': { path: 'employee.attendance', module: 'attendance', label: 'Employee — Shift Attendance' },
  'employee.leaveBalance': { path: 'employee.leaveBalance', module: 'attendance', label: 'Employee — Leave Balance' },
  'employee.monthCalendar': { path: 'employee.monthCalendar', module: 'attendance', label: 'Employee — Month at a Glance' },
  'employee.weekHours': { path: 'employee.weekHours', module: 'attendance', label: 'Employee — Weekly Hours' },
  'employee.requests': { path: 'employee.requests', module: 'attendance', label: 'Employee — My Requests' },
  'employee.timeOff': { path: 'employee.timeOff', module: 'attendance', label: 'Employee — Time Off & Next Holiday' },

  // Payroll
  'stats.payrollCost': { path: 'stats.payrollCost', module: 'payroll', label: 'Stats — Payroll Cost' },
  'stats.financialExposure': { path: 'stats.financialExposure', module: 'payroll', label: 'Stats — Financial Exposure' },

  // Collections & Core Feeds
  'actionCenter': { path: 'actionCenter', module: 'core', label: 'Collections — Action Center Items' },
  'teamGrid': { path: 'teamGrid', module: 'attendance', label: 'Collections — Team Attendance Grid' },
  'celebrations': { path: 'celebrations', module: 'core', label: 'Collections — Celebrations' },
  'alerts': { path: 'alerts', module: 'core', label: 'Collections — Alerts' },
};

export function getDataSourceModule(dataSource) {
  if (!dataSource) return 'core';
  return DATA_SOURCES[dataSource]?.module || 'core';
}

function resolvePath(obj, path) {
  if (!obj || !path) return undefined;
  return path.split('.').reduce((acc, key) => acc?.[key], obj);
}

export function hydrateWidgets(widgets, dashboardData, loading, error) {
  return widgets.map((widget) => {
    const dataSource = widget.config?.dataSource;
    const widgetEntry = getWidget(widget.type);
    const isActionWidget = widgetEntry?.manifest?.category === WIDGET_CATEGORIES.ACTIONS;

    if (loading) {
      return {
        ...widget,
        data: { status: DATA_STATUS.LOADING, payload: null },
      };
    }

    if (error) {
      return {
        ...widget,
        data: { status: DATA_STATUS.ERROR, error, payload: null },
      };
    }

    const srcMod = getDataSourceModule(dataSource);
    const moduleErr = dashboardData?._errors?.[srcMod];
    if (dataSource && moduleErr) {
      return {
        ...widget,
        data: { status: DATA_STATUS.ERROR, error: moduleErr, payload: null },
      };
    }

    if (isActionWidget) {
      const payload = (dataSource && dashboardData)
        ? (resolvePath(dashboardData, DATA_SOURCES[dataSource]?.path || dataSource) || dashboardData.employee?.attendance || {})
        : (dashboardData?.employee?.attendance || {});
      return {
        ...widget,
        data: { status: DATA_STATUS.READY, payload },
      };
    }

    if (!dataSource) {
      const existingData = widget.data;
      if (existingData?.payload !== undefined) return widget;
      return {
        ...widget,
        data: { status: DATA_STATUS.READY, payload: existingData?.payload || {} },
      };
    }

    if (!dashboardData) {
      return {
        ...widget,
        data: { status: DATA_STATUS.EMPTY, payload: null },
      };
    }

    const pathKey = DATA_SOURCES[dataSource]?.path || dataSource;
    const resolved = resolvePath(dashboardData, pathKey);

    let status = DATA_STATUS.READY;
    if (resolved === undefined || resolved === null) {
      status = DATA_STATUS.EMPTY;
    } else if (Array.isArray(resolved) && resolved.length === 0) {
      status = DATA_STATUS.EMPTY;
    }

    return {
      ...widget,
      data: { status, payload: resolved },
    };
  });
}

export function collectDataSources(widgets) {
  const sources = new Set();
  widgets.forEach((w) => {
    if (w.config?.dataSource) sources.add(w.config.dataSource);
  });
  return [...sources];
}
