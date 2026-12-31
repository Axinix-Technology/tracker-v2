import axiosInstance from '../../../api/axiosInstance';

const toLocalYMD = (dt = new Date()) => {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const addDaysYMD = (ymd, delta) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return toLocalYMD(new Date(y, m - 1, d + delta));
};

const resolveDateWindow = ({ range = '7d', startDate, endDate } = {}) => {
  const today = toLocalYMD();
  if (range === 'today') return { start: today, end: today, today };
  if (range === '30d') return { start: addDaysYMD(today, -29), end: today, today };
  if (range === 'custom' && startDate && endDate) {
    return { start: startDate, end: endDate, today };
  }
  return { start: addDaysYMD(today, -6), end: today, today };
};

const toId = (v) => (v && typeof v === 'object' ? v.id ?? v._id : v);

/**
 * Aggregates live dashboard stats from Django Populate API,
 * scoped strictly to licensed tenant modules and active date range.
 */
export async function fetchDashboardStats({
  userId,
  enabledModules = null, // Set<string> or null (all)
  can = null, // permission checker (action, model) => boolean
  activeSources = null, // Set<string> of dataSources on the assigned dashboard
  range = '7d',
  startDate,
  endDate,
} = {}) {
  const isEnabled = (mod) => !enabledModules || enabledModules.has(mod);
  const canRead = (model) => (typeof can === 'function' ? can('read', model) : true);
  const needsPrefix = (prefixes) => {
    if (!activeSources || activeSources.size === 0) return true;
    for (const src of activeSources) {
      if (prefixes.some((p) => src === p || src.startsWith(p))) return true;
    }
    return false;
  };

  const { start, end, today } = resolveDateWindow({ range, startDate, endDate });
  const errors = {};

  const safeRead = async (model, body, modKey) => {
    if (!canRead(model)) {
      return { data: [], count: 0, _forbidden: true };
    }
    try {
      const res = await axiosInstance.post(`/populate/read/${model}`, body);
      return res?.data || { data: [], count: 0 };
    } catch (err) {
      if (err?.response?.status !== 403 && modKey && !errors[modKey]) {
        errors[modKey] = 'Unable to load module metrics';
      }
      return { data: [], count: 0, _failed: true };
    }
  };

  const attEnabled = isEnabled('attendance') && needsPrefix(['pulse', 'stats.pendingApprovals', 'stats.workforceHealth', 'stats.attendanceIssues', 'stats.payrollStatus', 'trends.attendance', 'actionCenter', 'teamGrid', 'employee.attendance', 'employee.leaveBalance']);
  const tasksEnabled = isEnabled('tasks') && needsPrefix(['stats.overdueTasks', 'employee.tasks', 'trends.tasks']);
  const ticketsEnabled = isEnabled('tickets') && needsPrefix(['stats.openTickets', 'trends.tickets']);
  const usersNeeded = needsPrefix(['pulse', 'stats.workforceHealth', 'teamGrid', 'celebrations']);

  const [
    usersRes,
    attTodayRes,
    attRangeRes,
    leavesPendingRes,
    leavesApprovedRes,
    regsPendingRes,
    locksRes,
    tasksRes,
    ticketsRes,
  ] = await Promise.all([
    usersNeeded
      ? safeRead('users', { filter: { status: 1, is_active: true }, limit: 500 }, 'core')
      : Promise.resolve({ data: [], count: 0 }),
    attEnabled
      ? safeRead('attendances', { filter: { date: today }, limit: 500 }, 'attendance')
      : Promise.resolve({ data: [], count: 0 }),
    attEnabled
      ? safeRead('attendances', { filter: { date__gte: start, date__lte: end }, limit: 1000 }, 'attendance')
      : Promise.resolve({ data: [], count: 0 }),
    attEnabled
      ? safeRead('leaves', { filter: { status: 'Pending' }, limit: 200 }, 'attendance')
      : Promise.resolve({ data: [], count: 0 }),
    attEnabled
      ? safeRead('leaves', { filter: { status: 'Approved', startDate__lte: today, endDate__gte: today }, limit: 200 }, 'attendance')
      : Promise.resolve({ data: [], count: 0 }),
    attEnabled
      ? safeRead('regularizations', { filter: { status: 'Pending' }, limit: 200 }, 'attendance')
      : Promise.resolve({ data: [], count: 0 }),
    attEnabled
      ? safeRead('attendance_locks', { filter: { status: 1, is_active: true }, limit: 100 }, 'attendance')
      : Promise.resolve({ data: [], count: 0 }),
    tasksEnabled
      ? safeRead('tasks', { limit: 300 }, 'tasks')
      : Promise.resolve({ data: [], count: 0 }),
    ticketsEnabled
      ? safeRead('tickets', { limit: 300 }, 'tickets')
      : Promise.resolve({ data: [], count: 0 }),
  ]);

  const users = usersRes.data || [];
  const totalEmployees = usersRes.count || users.length;
  const attToday = attTodayRes.data || [];
  const attRange = attRangeRes.data || [];
  const pendingLeaves = leavesPendingRes.data || [];
  const approvedTodayLeaves = leavesApprovedRes.data || [];
  const pendingRegs = regsPendingRes.data || [];
  const locks = locksRes.data || [];
  const tasks = tasksRes.data || [];
  const tickets = ticketsRes.data || [];

  // Attendance Pulse (Today)
  const presentCount = attToday.filter((a) => Boolean(a.checkIn || a.check_in || a.status === 'Present')).length;
  const lateCount = attToday.filter((a) => Boolean(a.isLate || a.is_late)).length;
  const wfhCount = attToday.filter((a) => (a.workMode || a.work_mode || a.status || '').toLowerCase().includes('wfh') || a.status === 'Work From Home').length;
  const leaveCount = approvedTodayLeaves.length;
  const missingPunchCount = attRange.filter((a) => Boolean((a.checkIn || a.check_in_at) && !(a.checkOut || a.check_out_at))).length;
  const attendanceRate = totalEmployees > 0 ? Math.round((presentCount / totalEmployees) * 100) : 0;
  const onTimeRate = presentCount > 0 ? Math.round(((presentCount - lateCount) / presentCount) * 100) : 100;
  const workforceHealth = totalEmployees > 0 ? Math.round((attendanceRate * 0.7) + (onTimeRate * 0.3)) : 0;

  const isTodayLocked = locks.some((lk) => {
    const s = String(lk.start_date || '').slice(0, 10);
    const e = String(lk.end_date || '').slice(0, 10);
    return lk.is_locked !== false && s && e && today >= s && today <= e;
  });

  // Attendance Trends across [start..end]
  const dayBuckets = {};
  attRange.forEach((a) => {
    const d = String(a.date || '').slice(0, 10);
    if (!d) return;
    if (!dayBuckets[d]) dayBuckets[d] = { date: d, present: 0, late: 0 };
    if (a.checkIn || a.check_in || a.status === 'Present') dayBuckets[d].present += 1;
    if (a.isLate || a.is_late) dayBuckets[d].late += 1;
  });
  const attendanceTrends = Object.values(dayBuckets)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((b) => ({
      label: b.date.slice(5),
      value: totalEmployees > 0 ? Math.round((b.present / totalEmployees) * 100) : 0,
      present: b.present,
      late: b.late,
    }));

  // Tasks & Tickets
  const now = Date.now();
  const overdueTasks = tasks.filter((t) => {
    const due = t.dueDate || t.due_date;
    const st = String(t.task_status || (typeof t.status === 'string' ? t.status : '')).toLowerCase();
    return due && new Date(due).getTime() < now && !['done', 'completed', 'closed'].includes(st);
  }).length;

  const openTicketsList = tickets.filter((t) => {
    const st = String(t.ticket_status || (typeof t.status === 'string' ? t.status : 'open')).toLowerCase();
    return !['resolved', 'closed'].includes(st);
  });
  const criticalTickets = openTicketsList.filter((t) =>
    ['critical', 'urgent', 'high'].includes((t.priority || '').toLowerCase())
  ).length;

  // Employee Context
  const myAttendance = userId
    ? attToday.find((a) => String(toId(a.employee ?? a.user)) === String(userId)) || null
    : null;

  const myTasks = userId
    ? tasks.filter((t) => {
        const assignees = t.assignedTo || t.assigned_to || t.assignee;
        if (Array.isArray(assignees)) {
          return assignees.some((u) => String(toId(u)) === String(userId));
        }
        return String(toId(assignees)) === String(userId);
      })
    : tasks.slice(0, 10);

  const actionCenter = [
    ...pendingLeaves.slice(0, 8).map((lv) => ({
      id: `lv-${lv._id || lv.id}`,
      sourceModel: 'leaves',
      sourceId: lv._id || lv.id,
      title: lv.leaveName || lv.leaveType?.name || 'Leave Request',
      subtitle: `${lv.employeeName || lv.user?.username || 'Employee'} · ${lv.reason || 'Pending approval'}`,
      status: lv.status || 'Pending',
    })),
    ...pendingRegs.slice(0, 6).map((rg) => ({
      id: `reg-${rg._id || rg.id}`,
      sourceModel: 'regularizations',
      sourceId: rg._id || rg.id,
      title: 'Punch Regularization',
      subtitle: `${rg.employeeName || 'Employee'} · ${String(rg.date || '').slice(0, 10)}`,
      status: rg.status || 'Pending',
    })),
  ].slice(0, 10);

  return {
    _errors: errors,
    pulse: {
      total: totalEmployees,
      attendanceRate,
      present: presentCount,
      leave: leaveCount,
      wfh: wfhCount,
      late: lateCount,
      unchecked: Math.max(0, totalEmployees - presentCount - leaveCount - wfhCount),
    },
    stats: {
      pendingApprovals: { value: (leavesPendingRes.count || pendingLeaves.length) + (regsPendingRes.count || pendingRegs.length) },
      workforceHealth: { value: workforceHealth },
      attendanceIssues: { value: missingPunchCount + lateCount },
      payrollStatus: { value: isTodayLocked ? 'Locked' : 'Unlocked' },
      overdueTasks: { value: overdueTasks },
      openTickets: { value: openTicketsList.length },
      criticalTickets: { value: criticalTickets },
    },
    trends: {
      attendance: attendanceTrends,
      tasks: [],
      tickets: [],
    },
    employee: {
      attendance: myAttendance,
      tasks: myTasks,
      leaveBalance: null,
    },
    actionCenter,
    teamGrid: attToday.slice(0, 20),
    celebrations: [],
    alerts: [],
  };
}
