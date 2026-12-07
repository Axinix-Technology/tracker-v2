import axiosInstance from '../../../api/axiosInstance';

/**
 * Aggregates live dashboard stats from the Django Populate API
 * so all RBAC, tenant isolation, and module entitlements are enforced automatically.
 */
export async function fetchDashboardStats({ userId } = {}) {
  const safeRead = (model, body = {}) =>
    axiosInstance
      .post(`/populate/read/${model}`, body)
      .then((r) => r?.data || { data: [], count: 0 })
      .catch(() => ({ data: [], count: 0 }));

  const todayStr = new Date().toISOString().split('T')[0];

  const [usersRes, attendanceRes, leavesRes, tasksRes, ticketsRes] = await Promise.all([
    safeRead('users', { filter: { status: 1, is_active: true }, limit: 100 }),
    safeRead('attendances', { filter: { date: todayStr }, limit: 100 }),
    safeRead('leaves', { filter: { status: 'Pending' }, limit: 50 }),
    safeRead('tasks', { limit: 100 }),
    safeRead('tickets', { limit: 100 }),
  ]);

  const users = usersRes.data || [];
  const totalEmployees = usersRes.count || users.length;
  const attendances = attendanceRes.data || [];
  const pendingLeaves = leavesRes.data || [];
  const tasks = tasksRes.data || [];
  const tickets = ticketsRes.data || [];

  const presentCount = attendances.filter((a) => Boolean(a.checkIn || a.check_in)).length;
  const lateCount = attendances.filter((a) => Boolean(a.isLate || a.is_late)).length;
  const wfhCount = attendances.filter((a) => (a.workMode || a.work_mode || '').toLowerCase() === 'wfh').length;
  const attendanceRate = totalEmployees > 0 ? Math.round((presentCount / totalEmployees) * 100) : 0;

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

  const myAttendance = userId
    ? attendances.find((a) => String(a.user?._id || a.user?.id || a.user) === String(userId)) || null
    : null;
  const myTasks = userId
    ? tasks.filter((t) => {
        const assignees = t.assignedTo || t.assigned_to || t.assignee;
        if (Array.isArray(assignees)) {
          return assignees.some((u) => String(u?._id || u?.id || u) === String(userId));
        }
        return String(assignees?._id || assignees?.id || assignees) === String(userId);
      })
    : tasks.slice(0, 10);

  const actionCenter = pendingLeaves.slice(0, 10).map((lv) => ({
    id: lv._id || lv.id,
    sourceModel: 'leaves',
    sourceId: lv._id || lv.id,
    title: lv.leaveType?.name || lv.leave_type?.name || 'Leave Request',
    subtitle: `${lv.user?.firstName || lv.user?.username || 'Employee'} · ${lv.reason || 'Pending approval'}`,
    status: lv.status || 'Pending',
  }));

  return {
    pulse: {
      total: totalEmployees,
      attendanceRate,
      present: presentCount,
      leave: 0,
      wfh: wfhCount,
      late: lateCount,
      unchecked: Math.max(0, totalEmployees - presentCount),
    },
    stats: {
      pendingApprovals: { value: leavesRes.count || pendingLeaves.length },
      overdueTasks: { value: overdueTasks },
      openTickets: { value: openTicketsList.length },
      criticalTickets: { value: criticalTickets },
      attendanceIssues: { value: lateCount },
    },
    employee: {
      attendance: myAttendance,
      tasks: myTasks,
      leaveBalance: [],
    },
    actionCenter,
    trends: {
      tickets: [],
      tasks: [],
      attendance: [],
    },
    teamGrid: users.slice(0, 12),
    celebrations: [],
    alerts: [],
  };
}
