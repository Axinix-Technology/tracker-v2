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

  const attEnabled = isEnabled('attendance') && needsPrefix(['pulse', 'stats.pendingApprovals', 'stats.workforceHealth', 'stats.attendanceIssues', 'stats.payrollStatus', 'trends.attendance', 'actionCenter', 'teamGrid', 'employee.attendance', 'employee.leaveBalance', 'employee.monthCalendar', 'employee.weekHours', 'employee.requests', 'employee.timeOff', 'celebrations']);
  const tasksEnabled = isEnabled('tasks') && needsPrefix(['stats.overdueTasks', 'employee.tasks', 'trends.tasks']);
  const ticketsEnabled = isEnabled('tickets') && needsPrefix(['stats.openTickets', 'stats.criticalTickets', 'trends.tickets']);
  const usersNeeded = needsPrefix(['pulse', 'stats.workforceHealth', 'teamGrid', 'celebrations', 'employee.attendance']);
  const needsMonthAtt = attEnabled && needsPrefix(['employee.monthCalendar', 'employee.weekHours', 'employee.attendance']);
  const monthStart = `${today.slice(0, 8)}01`;

  const [
    usersRes,
    attTodayRes,
    attRangeRes,
    leavesPendingRes,
    leavesApprovedRes,
    regsPendingRes,
    locksRes,
    leaveTypesRes,
    leaveTxRes,
    holidaysRes,
    myMonthAttRes,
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
    attEnabled && needsPrefix(['employee.leaveBalance', 'employee.timeOff'])
      ? safeRead('leave_types', { filter: { status: 1 }, limit: 50 }, 'attendance')
      : Promise.resolve({ data: [], count: 0 }),
    attEnabled && needsPrefix(['employee.leaveBalance', 'employee.timeOff'])
      ? safeRead('leave_transactions', { limit: 200 }, 'attendance')
      : Promise.resolve({ data: [], count: 0 }),
    attEnabled && needsPrefix(['celebrations', 'employee.timeOff', 'employee.monthCalendar'])
      ? safeRead('holidays', { filter: { status: 1 }, limit: 100 }, 'attendance')
      : Promise.resolve({ data: [], count: 0 }),
    needsMonthAtt && userId
      ? safeRead('attendances', { filter: { employee: userId, date__gte: monthStart, date__lte: today }, limit: 60 }, 'attendance')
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
  const leaveTypesRaw = leaveTypesRes.data || [];
  const leaveTxRaw = leaveTxRes.data || [];
  const holidaysRaw = holidaysRes.data || [];
  const myMonthAtt = myMonthAttRes.data || [];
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

  // Employee Context (ShiftArcView, LeaveBalanceView, Tasks)
  const normalizeAttTime = (rawTime, dateStr) => {
    if (!rawTime) return null;
    const s = String(rawTime).trim();
    if (s.includes('T') || s.includes(' ')) {
      const dt = new Date(s);
      if (!isNaN(dt.getTime())) return dt.toISOString();
    }
    const baseDate = String(dateStr || today).slice(0, 10);
    const dt = new Date(`${baseDate}T${s}`);
    return isNaN(dt.getTime()) ? null : dt.toISOString();
  };

  const myUser = users.find((u) => String(toId(u)) === String(userId));
  const myEmpId = toId(myUser?.employee || myUser?.employee_id) || userId;
  const myAttendance = userId
    ? attToday.find((a) => {
        const emp = String(toId(a.employee_id ?? a.employee ?? a.user));
        return emp === String(userId) || emp === String(myEmpId);
      }) || null
    : null;

  const checkInIso = normalizeAttTime(
    myAttendance?.checkIn || myAttendance?.check_in || myAttendance?.check_in_at,
    myAttendance?.date || today
  );
  const checkOutIso = normalizeAttTime(
    myAttendance?.checkOut || myAttendance?.check_out || myAttendance?.check_out_at,
    myAttendance?.date || today
  );
  const workedMinutes = checkInIso
    ? Math.max(0, Math.round(((checkOutIso ? new Date(checkOutIso).getTime() : Date.now()) - new Date(checkInIso).getTime()) / 60000))
    : 0;
  const expectedMinutes = 480;
  const expectedEndIso = checkInIso
    ? new Date(new Date(checkInIso).getTime() + expectedMinutes * 60000).toISOString()
    : null;
  const unclosedPrev = myMonthAtt
    .filter((a) => String(a.date || '').slice(0, 10) < today && (a.checkIn || a.check_in) && !(a.checkOut || a.check_out))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0] || null;
  const shiftArcPayload = {
    displayState: checkOutIso ? 'completed' : checkInIso ? 'active' : 'not_started',
    progress: Math.min(100, Math.round((workedMinutes / expectedMinutes) * 100)),
    workedMinutes,
    expectedMinutes,
    remainingMinutes: Math.max(0, expectedMinutes - workedMinutes),
    checkIn: checkInIso,
    checkOut: checkOutIso,
    expectedEnd: expectedEndIso,
    missingPunch: unclosedPrev ? { date: String(unclosedPrev.date || '').slice(0, 10) } : null,
  };

  // Month at a glance & Weekly hours
  const [yr, mo] = today.split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const monthAttMap = new Map();
  myMonthAtt.forEach((a) => monthAttMap.set(String(a.date || '').slice(0, 10), a));
  const holidayMap = new Map();
  holidaysRaw.forEach((h) => holidayMap.set(String(h.date || '').slice(0, 10), h));

  let onTimeCnt = 0;
  let lateCnt = 0;
  let missingCnt = 0;
  let holidayCnt = 0;
  const monthDays = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const ymd = `${yr}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dow = new Date(yr, mo - 1, d).getDay();
    const rec = monthAttMap.get(ymd);
    const hol = holidayMap.get(ymd);
    let status = 'upcoming';
    let label = '';
    if (ymd === today) {
      status = rec?.checkIn || rec?.check_in ? 'present' : 'today';
      label = rec?.checkIn || rec?.check_in ? 'On time' : 'Today';
    } else if (hol) {
      status = 'holiday';
      label = 'Holiday';
      holidayCnt += 1;
    } else if (rec) {
      if ((rec.checkIn || rec.check_in) && !(rec.checkOut || rec.check_out)) {
        status = 'missing';
        label = 'No out';
        missingCnt += 1;
      } else if (rec.isLate || rec.is_late) {
        status = 'late';
        label = 'Late';
        lateCnt += 1;
      } else {
        status = 'present';
        label = 'On time';
        onTimeCnt += 1;
      }
    } else if (dow === 0 || dow === 6) {
      status = 'off';
      label = 'Off';
    } else if (ymd < today) {
      status = 'absent';
      label = 'Absent';
    }
    monthDays.push({ day: d, date: ymd, dow, status, label });
  }
  const monthCalendar = {
    monthName: new Date(yr, mo - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    firstDow: (new Date(yr, mo - 1, 1).getDay() + 6) % 7, // Mon = 0
    days: monthDays,
    summary: { onTime: onTimeCnt, late: lateCnt, missing: missingCnt, holiday: holidayCnt },
  };

  // This Week Mon-Fri hours
  const todayDt = new Date(yr, mo - 1, Number(today.slice(8, 10)));
  const monOffset = (todayDt.getDay() + 6) % 7;
  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((lbl, idx) => {
    const dt = new Date(todayDt);
    dt.setDate(todayDt.getDate() - monOffset + idx);
    const ymd = toLocalYMD(dt);
    const rec = monthAttMap.get(ymd);
    let mins = 0;
    if (rec) {
      if (Number(rec.workHours || rec.work_hours) > 0) {
        mins = Math.round(Number(rec.workHours || rec.work_hours) * 60);
      } else if (rec.checkIn || rec.check_in) {
        const ci = normalizeAttTime(rec.checkIn || rec.check_in, ymd);
        const co = normalizeAttTime(rec.checkOut || rec.check_out, ymd);
        if (ci) {
          mins = Math.max(0, Math.round(((co ? new Date(co).getTime() : (ymd === today ? Date.now() : new Date(ci).getTime())) - new Date(ci).getTime()) / 60000));
        }
      }
    }
    return { label: lbl, date: ymd, minutes: mins };
  });
  const totalWeekMinutes = weekDays.reduce((s, d) => s + d.minutes, 0);
  const weekHours = {
    totalMinutes: totalWeekMinutes,
    targetMinutes: 2400,
    remainingMinutes: Math.max(0, 2400 - totalWeekMinutes),
    days: weekDays,
  };

  const myRequests = [
    ...pendingLeaves
      .filter((lv) => !userId || String(toId(lv.employee_id ?? lv.employee ?? lv.user)) === String(userId))
      .slice(0, 4)
      .map((lv) => ({
        id: `mylv-${lv.id || lv._id}`,
        title: `${lv.leaveName || lv.leaveType?.name || 'Leave'}, ${String(lv.startDate || lv.start_date || '').slice(0, 10)}`,
        subtitle: lv.reason || 'Leave request',
        status: lv.status || 'Pending',
      })),
    ...pendingRegs
      .filter((rg) => !userId || String(toId(rg.employee_id ?? rg.employee ?? rg.user)) === String(userId))
      .slice(0, 4)
      .map((rg) => ({
        id: `myrg-${rg.id || rg._id}`,
        title: `Regularization, ${String(rg.date || '').slice(0, 10)}`,
        subtitle: rg.reason || 'Missed punch',
        status: rg.status || 'Pending',
      })),
  ].slice(0, 5);

  const myTasksRaw = userId
    ? tasks.filter((t) => {
        const assignees = t.assignedTo || t.assigned_to || t.assignee;
        if (Array.isArray(assignees)) {
          return assignees.some((u) => {
            const id = String(toId(u));
            return id === String(userId) || id === String(myEmpId);
          });
        }
        const id = String(toId(assignees));
        return id === String(userId) || id === String(myEmpId);
      })
    : [];
  const myTasks = myTasksRaw.length > 0 ? myTasksRaw : tasks.slice(0, 6);

  const usedByType = new Map();
  leaveTxRaw.forEach((tx) => {
    const emp = String(toId(tx.employee_id ?? tx.employee ?? tx.user));
    if (userId && emp && emp !== String(userId) && emp !== String(myEmpId)) return;
    const ltId = String(toId(tx.leave_type ?? tx.leaveType));
    const txType = String(tx.transaction_type || tx.type || '').toUpperCase();
    const days = Number(tx.days ?? tx.amount ?? 0);
    if (txType === 'DEBIT' || txType === 'USED' || txType === 'LEAVE_TAKEN') {
      usedByType.set(ltId, (usedByType.get(ltId) || 0) + Math.abs(days));
    }
  });
  const leaveBalanceItems = leaveTypesRaw.slice(0, 6).map((lt, idx) => {
    const ltId = String(toId(lt) ?? idx);
    const quota = Number(lt.annual_quota ?? lt.default_days ?? lt.max_days ?? 12);
    const used = usedByType.get(ltId) || 0;
    return {
      leaveTypeId: ltId,
      leaveType: lt.name || lt.code || 'Leave',
      available: Math.max(0, quota - used),
      usedThisYear: used,
    };
  });

  // Team Grid (StatusWidget -> TeamGridView)
  const attByEmp = new Map();
  attToday.forEach((a) => attByEmp.set(String(toId(a.employee_id ?? a.employee ?? a.user)), a));
  const leaveEmpSet = new Set(approvedTodayLeaves.map((lv) => String(toId(lv.employee_id ?? lv.employee ?? lv.user))));
  const teamGrid = users.slice(0, 12).map((u) => {
    const uid = String(toId(u));
    const empId = String(toId(u.employee || u.employee_id) || uid);
    const rec = attByEmp.get(empId) || attByEmp.get(uid);
    let status = 'Unchecked';
    if (rec) {
      if (rec.isLate || rec.is_late) status = 'Late Entry';
      else if ((rec.workMode || rec.work_mode || '').toLowerCase().includes('wfh')) status = 'Work From Home';
      else if (rec.checkOut || rec.check_out) status = 'Check-Out';
      else if (rec.checkIn || rec.check_in) status = 'Present';
    } else if (leaveEmpSet.has(empId) || leaveEmpSet.has(uid)) {
      status = 'Leave';
    }
    const fullName = [u.first_name, u.last_name].filter(Boolean).join(' ').trim() || u.name || u.username || u.email || 'Employee';
    return {
      employeeId: empId,
      name: fullName,
      status,
      profileImage: u.profile_image || u.avatar || null,
    };
  });

  // Celebrations & Upcoming Holidays
  const upcomingHolidays = holidaysRaw
    .filter((h) => String(h.date || '').slice(0, 10) >= today)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .slice(0, 5)
    .map((h) => ({
      id: `hol-${h.id || h._id}`,
      type: 'holiday',
      name: h.name || h.title || 'Holiday',
      date: String(h.date || '').slice(0, 10),
      subtitle: h.holiday_type || 'Company Holiday',
    }));

  // Ticket & Task Trends
  const ticketBuckets = {};
  tickets.forEach((t) => {
    const d = String(t.created_at || t.createdAt || today).slice(0, 10);
    if (!ticketBuckets[d]) ticketBuckets[d] = { label: d.slice(5), value: 0 };
    ticketBuckets[d].value += 1;
  });
  const ticketTrends = Object.values(ticketBuckets).sort((a, b) => a.label.localeCompare(b.label)).slice(-14);

  const taskBuckets = {};
  tasks.forEach((t) => {
    const d = String(t.created_at || t.createdAt || today).slice(0, 10);
    if (!taskBuckets[d]) taskBuckets[d] = { label: d.slice(5), value: 0 };
    taskBuckets[d].value += 1;
  });
  const taskTrends = Object.values(taskBuckets).sort((a, b) => a.label.localeCompare(b.label)).slice(-14);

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
      pendingApprovals: {
        value: (leavesPendingRes.count || pendingLeaves.length) + (regsPendingRes.count || pendingRegs.length),
        subtitle: `${leavesPendingRes.count || pendingLeaves.length} leave · ${regsPendingRes.count || pendingRegs.length} punch`,
      },
      workforceHealth: {
        value: workforceHealth,
        subtitle: `${presentCount}/${totalEmployees} present today`,
      },
      attendanceIssues: {
        value: missingPunchCount + lateCount,
        subtitle: `${lateCount} late · ${missingPunchCount} open punch`,
      },
      payrollStatus: {
        value: isTodayLocked ? 'Locked' : 'Unlocked',
        subtitle: isTodayLocked ? 'Attendance period locked' : 'Open for attendance updates',
      },
      overdueTasks: {
        value: overdueTasks,
        subtitle: `${tasks.length} total active tasks`,
      },
      openTickets: {
        value: openTicketsList.length,
        subtitle: `${criticalTickets} high/critical priority`,
      },
      criticalTickets: {
        value: criticalTickets,
        subtitle: `${openTicketsList.length} open tickets total`,
      },
    },
    trends: {
      attendance: attendanceTrends,
      tasks: taskTrends,
      tickets: ticketTrends,
    },
    employee: {
      attendance: shiftArcPayload,
      tasks: myTasks,
      leaveBalance: leaveBalanceItems,
      monthCalendar,
      weekHours,
      requests: myRequests,
      timeOff: {
        balances: leaveBalanceItems,
        nextHoliday: upcomingHolidays[0] || null,
      },
    },
    actionCenter,
    teamGrid,
    celebrations: upcomingHolidays,
    alerts: [],
  };
}
