import { parsePolicyWeekOffDays } from "./attendanceHelpers";

export const TEAM_PRIORITY_ORDER = {
  "Missed Shift": 0,
  Late: 1,
  "Not Punched Yet": 2,
  "Status Unavailable": 3,
  "Active Overnight": 4,
  "Starts Later": 5,
  "On Leave": 6,
  "Checked In": 7,
  "Completed Shift": 8,
  "Holiday / Week Off": 9,
};

export function toYmd(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function getYesterdayYmd(date = new Date()) {
  const d = new Date(date);
  d.setDate(d.getDate() - 1);
  return toYmd(d);
}

export function formatTime12(raw) {
  if (!raw) return "—";
  const s = String(raw).trim();
  if (/^\d{2}:\d{2}(:\d{2})?/.test(s) && !s.includes("T")) {
    const dt = new Date(`1970-01-01T${s.slice(0, 8)}`);
    return Number.isNaN(dt.getTime())
      ? "—"
      : dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime())
    ? "—"
    : dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}

export function parseTimeToMinutes(rawTime) {
  if (!rawTime) return null;
  const s = String(rawTime).trim();
  const match = s.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function extractEntityId(val) {
  if (!val) return "";
  if (typeof val === "object") return String(val._id ?? val.id ?? "").trim();
  return String(val).trim();
}

/**
 * Determines whether the current user has org-wide HR/Admin attendance scope
 * vs. reporting-line Manager scope.
 */
export function isOrgWideAttendanceViewer({ isSuperAdmin, can, hasAnyCapability }) {
  if (isSuperAdmin) return true;
  if (
    typeof hasAnyCapability === "function" &&
    hasAnyCapability([
      "attendance:all",
      "hr_dashboard:view",
      "attendance_lock:manage",
      "attendance:org:view",
    ])
  ) {
    return true;
  }
  if (typeof can === "function" && (can("manage", "attendance") || can("manage", "attendance_locks"))) {
    return true;
  }
  return false;
}

/**
 * Scopes employees to direct reports for Team Leads / Managers while keeping
 * full active roster for org-wide HR / SuperAdmin viewers.
 */
export function filterTeamEmployeesForViewer(employees, currentUserId, isOrgWide) {
  if (!Array.isArray(employees)) return [];
  if (isOrgWide) return employees;
  const me = String(currentUserId || "").trim();
  if (!me) return [];
  return employees.filter((emp) => {
    const managerId =
      extractEntityId(emp.reportingManager) ||
      extractEntityId(emp.reporting_manager_id) ||
      extractEntityId(emp.reporting_manager) ||
      extractEntityId(emp.professionalInfo?.reportingManager) ||
      extractEntityId(emp.professionalInfo?.reporting_manager_id) ||
      extractEntityId(emp.professionalInfo?.reporting_manager);
    return managerId === me;
  });
}

/**
 * Resolves the active Shift object for an employee on a target YYYY-MM-DD date.
 */
export function resolveEmployeeShift(employeeId, shiftAssignments, shiftsMap, targetYmd) {
  const eid = String(employeeId || "").trim();
  if (!eid || !Array.isArray(shiftAssignments)) return null;

  const matching = shiftAssignments.filter((sa) => {
    if (sa.is_active === false || sa.isActive === false) return false;
    const saEmpId = extractEntityId(
      sa.employeeId ?? sa.employeeId_id ?? sa.employee_id ?? sa.employee
    );
    if (saEmpId !== eid) return false;
    const start = String(sa.start_date ?? sa.startDate ?? "").slice(0, 10);
    const end = String(sa.end_date ?? sa.endDate ?? "").slice(0, 10);
    if (start && targetYmd < start) return false;
    if (end && targetYmd > end) return false;
    return true;
  });

  if (matching.length === 0) return null;
  // Prefer the most recently started assignment
  matching.sort((a, b) => {
    const sa = String(a.start_date ?? a.startDate ?? "");
    const sb = String(b.start_date ?? b.startDate ?? "");
    return sb.localeCompare(sa);
  });

  const chosen = matching[0];
  const rawShift = chosen.shiftId ?? chosen.shiftId_id ?? chosen.shift_id ?? chosen.shift;
  if (rawShift && typeof rawShift === "object" && (rawShift.start_time || rawShift.startTime)) {
    return rawShift;
  }
  const shiftId = extractEntityId(rawShift);
  return (shiftId && shiftsMap?.get(shiftId)) || null;
}

export function isShiftOvernight(shift) {
  if (!shift) return false;
  const startMins = parseTimeToMinutes(shift.start_time ?? shift.startTime);
  const endMins = parseTimeToMinutes(shift.end_time ?? shift.endTime);
  if (startMins === null || endMins === null) return false;
  return endMins <= startMins;
}

export function formatShiftWindow(shift) {
  if (!shift) return "No shift assigned";
  const name = shift.name || "Assigned Shift";
  const start = formatTime12(shift.start_time ?? shift.startTime);
  const end = formatTime12(shift.end_time ?? shift.endTime);
  const overnight = isShiftOvernight(shift);
  return `${name} · ${start} – ${end}${overnight ? " (+1d)" : ""}`;
}

export function isEmployeeWeekOff(nowDate, policy) {
  const dayIdx = new Date(nowDate).getDay();
  const weekOffs = parsePolicyWeekOffDays(policy?.week_off_days ?? policy?.weekOffDays);
  return weekOffs.has(dayIdx);
}

/**
 * Resolves the active AttendancePolicy for an employee on a target YYYY-MM-DD date,
 * falling back to the org default policy when no individual assignment exists.
 */
export function resolveEmployeePolicy(employeeId, policyAssignments, policiesMap, defaultPolicy, targetYmd) {
  const eid = String(employeeId || "").trim();
  if (!eid || !Array.isArray(policyAssignments) || policyAssignments.length === 0) {
    return defaultPolicy || null;
  }
  const matching = policyAssignments.filter((pa) => {
    if (pa.is_active === false || pa.isActive === false) return false;
    const paEmpId = extractEntityId(
      pa.employeeId ?? pa.employeeId_id ?? pa.employee_id ?? pa.employee
    );
    if (paEmpId !== eid) return false;
    const start = String(pa.effective_from ?? pa.start_date ?? "").slice(0, 10);
    const end = String(pa.effective_to ?? pa.end_date ?? "").slice(0, 10);
    if (start && targetYmd < start) return false;
    if (end && targetYmd > end) return false;
    return true;
  });
  if (matching.length === 0) return defaultPolicy || null;
  const rawPol =
    matching[0].policyId ?? matching[0].policyId_id ?? matching[0].policy_id ?? matching[0].policy;
  if (rawPol && typeof rawPol === "object" && (rawPol.week_off_days || rawPol.weekOffDays)) {
    return rawPol;
  }
  const polId = extractEntityId(rawPol);
  return (polId && policiesMap?.get(polId)) || defaultPolicy || null;
}

/**
 * Resolves whether a holiday applies to an employee (org-wide or matching branch).
 */
export function resolveHolidayForEmployee(employee, holidays) {
  if (!Array.isArray(holidays) || holidays.length === 0) return null;
  const empBranchId = extractEntityId(
    employee?.branch ?? employee?.branch_id ?? employee?.professionalInfo?.branch
  );
  for (const h of holidays) {
    const hBranchId = extractEntityId(h.branch ?? h.branch_id);
    const multiBranches = Array.isArray(h.applicable_branches)
      ? h.applicable_branches.map((b) => extractEntityId(b)).filter(Boolean)
      : [];
    if (!hBranchId && multiBranches.length === 0) return h; // Org-wide holiday
    if (empBranchId && (hBranchId === empBranchId || multiBranches.includes(empBranchId))) {
      return h;
    }
  }
  return null;
}

/**
 * Classifies a single team member's presence for Team Today without fabricating
 * "Absent" during pre-shift, overnight, holiday/week-off, or degraded feeds.
 */
export function classifyTeamMemberPresence({
  todayAttendance,
  yesterdayAttendance,
  approvedLeave = null,
  approvedWfh = null,
  shift,
  holiday,
  isWeekOff = false,
  feedsDegraded = false,
  now = new Date(),
}) {
  const ci = todayAttendance?.checkIn || todayAttendance?.check_in || null;
  const co = todayAttendance?.checkOut || todayAttendance?.check_out || null;
  const rawStatus = todayAttendance?.status || "";
  const isLate = Boolean(todayAttendance?.isLate ?? todayAttendance?.is_late);

  // 1. Explicit Leave (attendance row OR approved leave fallback)
  if (rawStatus === "On Leave" || rawStatus === "Leave" || approvedLeave) {
    return {
      status: "On Leave",
      statusDetail: "Approved leave today",
      isException: false,
      checkIn: null,
      checkOut: null,
    };
  }

  // 2. Today's active or completed punch (or approved WFH)
  if (rawStatus === "WFH" || rawStatus === "Work From Home" || (approvedWfh && !ci)) {
    return {
      status: "Checked In",
      statusDetail: ci ? "Working from home" : "Approved WFH today",
      isException: false,
      checkIn: ci,
      checkOut: co,
    };
  }

  if (ci && !co) {
    return {
      status: isLate ? "Late" : "Checked In",
      statusDetail: isLate ? "Punched in after grace period" : "Currently on shift",
      isException: isLate,
      checkIn: ci,
      checkOut: null,
    };
  }

  if (ci && co) {
    return {
      status: "Completed Shift",
      statusDetail: "Punched out for the day",
      isException: false,
      checkIn: ci,
      checkOut: co,
    };
  }

  if (rawStatus === "Half Day" || rawStatus === "Present") {
    return {
      status: isLate ? "Late" : "Checked In",
      statusDetail: rawStatus,
      isException: isLate,
      checkIn: ci,
      checkOut: co,
    };
  }

  // 3. Yesterday's active overnight shift (18h lookback)
  const yCi = yesterdayAttendance?.checkIn || yesterdayAttendance?.check_in || null;
  const yCo = yesterdayAttendance?.checkOut || yesterdayAttendance?.check_out || null;
  if (yCi && !yCo && isShiftOvernight(shift)) {
    return {
      status: "Active Overnight",
      statusDetail: "Active from yesterday's overnight shift",
      isException: false,
      checkIn: yCi,
      checkOut: null,
    };
  }

  // 4. Holiday or Week Off (only if no punch exists)
  if (holiday || isWeekOff) {
    return {
      status: "Holiday / Week Off",
      statusDetail: holiday ? `Holiday: ${holiday.name}` : "Scheduled weekly off",
      isException: false,
      checkIn: null,
      checkOut: null,
    };
  }

  // 5. Degraded feed protection: never fabricate Missed Shift / Absent
  if (feedsDegraded) {
    return {
      status: "Status Unavailable",
      statusDetail: "Attendance or holiday data could not be verified",
      isException: false,
      checkIn: null,
      checkOut: null,
    };
  }

  // 6. Shift-aware pre-shift vs grace vs missed shift (including post-midnight overnight tail)
  if (shift) {
    const startMins = parseTimeToMinutes(shift.start_time ?? shift.startTime);
    const endMins = parseTimeToMinutes(shift.end_time ?? shift.endTime);
    const graceMins = Number(shift.grace_period_mins ?? shift.gracePeriodMins ?? 15) || 0;
    const nowMins = now.getHours() * 60 + now.getMinutes();

    if (startMins !== null) {
      const overnight = endMins !== null && endMins <= startMins;
      if (overnight && endMins !== null && nowMins < endMins) {
        // Currently in 00:00..end_time window of yesterday's overnight shift with no punch
        return {
          status: "Missed Shift",
          statusDetail: `No punch for overnight shift (started ${formatTime12(shift.start_time ?? shift.startTime)})`,
          isException: true,
          checkIn: null,
          checkOut: null,
        };
      }
      if (nowMins < startMins) {
        return {
          status: "Starts Later",
          statusDetail: `Starts at ${formatTime12(shift.start_time ?? shift.startTime)}`,
          isException: false,
          checkIn: null,
          checkOut: null,
        };
      }
      if (nowMins <= startMins + graceMins) {
        return {
          status: "Not Punched Yet",
          statusDetail: `Within ${graceMins}m grace window`,
          isException: false,
          checkIn: null,
          checkOut: null,
        };
      }
    }
  }

  // 7. Past shift start + grace with no punch, leave, or holiday
  return {
    status: "Missed Shift",
    statusDetail: shift
      ? `No punch after ${formatTime12(shift.start_time ?? shift.startTime)} grace`
      : "No punch recorded today",
    isException: true,
    checkIn: null,
    checkOut: null,
  };
}

export function formatSyncAge(lastSyncedAt, now = Date.now()) {
  if (!lastSyncedAt) return "Not synced yet";
  const diffSec = Math.max(0, Math.floor((now - Number(lastSyncedAt)) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}

export function getSnoozeStorageKey(userId) {
  return `unio_team_today_approvals_snooze_${userId || "anon"}`;
}

export function isNudgeSnoozed(userId, now = Date.now()) {
  try {
    const raw = localStorage.getItem(getSnoozeStorageKey(userId));
    if (!raw) return false;
    const until = Number(raw);
    return Number.isFinite(until) && until > now;
  } catch {
    return false;
  }
}

export function snoozeNudge(userId, mode = "today", now = new Date()) {
  const target = new Date(now);
  if (mode === "3days") {
    target.setDate(target.getDate() + 3);
    target.setHours(23, 59, 59, 999);
  } else {
    target.setHours(23, 59, 59, 999);
  }
  try {
    localStorage.setItem(getSnoozeStorageKey(userId), String(target.getTime()));
  } catch {
    // ignore storage failures
  }
  return target.getTime();
}
