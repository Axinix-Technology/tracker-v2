export const LOW_COVERAGE_THRESHOLD = 0.75; // < 75% available triggers Low coverage cue

export function extractEntityId(val) {
  if (!val) return "";
  if (typeof val === "object") return String(val._id ?? val.id ?? "").trim();
  return String(val).trim();
}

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

export function toYmdFromParts(year, monthZeroIndexed, day) {
  return `${year}-${String(monthZeroIndexed + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function normalizeYmd(raw) {
  if (!raw) return "";
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dt = new Date(s);
  if (Number.isNaN(dt.getTime())) return "";
  return toYmdFromParts(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

export function getMonthGridMeta(monthZeroIndexed, year) {
  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();
  const jsFirstDay = new Date(year, monthZeroIndexed, 1).getDay();
  // Monday-first grid: Mon=0 .. Sun=6
  const leadingEmptyDays = jsFirstDay === 0 ? 6 : jsFirstDay - 1;
  return { daysInMonth, leadingEmptyDays };
}

export function resolveLeaveEmployeeId(leave) {
  return extractEntityId(leave?.employeeId ?? leave?.employeeId_id ?? leave?.employee);
}

export function resolveLeaveTypeInfo(leave, leaveTypesMap) {
  const raw = leave?.leaveTypeId ?? leave?.leaveType ?? leave?.leaveTypeId_id;
  if (raw && typeof raw === "object" && raw.name) {
    return { id: extractEntityId(raw), name: raw.name };
  }
  const id = extractEntityId(raw);
  const found = id && leaveTypesMap?.get(id);
  return { id, name: found?.name || "Leave" };
}

export function resolveEmployeeDisplay(emp) {
  const first =
    emp?.basicInfo?.first_name ||
    emp?.basicInfo?.firstName ||
    emp?.first_name ||
    emp?.firstName ||
    emp?.username ||
    emp?.email?.split("@")[0] ||
    "Employee";
  const last =
    emp?.basicInfo?.last_name ||
    emp?.basicInfo?.lastName ||
    emp?.last_name ||
    emp?.lastName ||
    "";
  const dept =
    emp?.department?.name ||
    emp?.professionalInfo?.department?.name ||
    (typeof emp?.department === "string" ? emp.department : "") ||
    (typeof emp?.professionalInfo?.department === "string" ? emp.professionalInfo.department : "") ||
    "Unassigned";
  const designation =
    emp?.designation?.name ||
    emp?.professionalInfo?.designation?.name ||
    (typeof emp?.designation === "string" ? emp.designation : "") ||
    (typeof emp?.professionalInfo?.designation === "string" ? emp.professionalInfo.designation : "") ||
    "";
  return {
    id: extractEntityId(emp),
    firstName: first,
    lastName: last,
    fullName: `${first} ${last}`.trim(),
    profileImage: emp?.basicInfo?.profile_image || emp?.basicInfo?.profileImage || null,
    department: dept,
    designation,
  };
}

export function getHalfDayTag(leave) {
  const isHalf = Boolean(
    leave?.isHalfDay ?? leave?.is_half_day ?? Number(leave?.totalDays ?? leave?.total_days) === 0.5
  );
  if (!isHalf) return null;
  const session = String(leave?.halfDaySession ?? leave?.half_day_session ?? "").toUpperCase();
  if (session.includes("AM") || session.includes("FIRST") || session.includes("MORNING")) return "AM";
  if (session.includes("PM") || session.includes("SECOND") || session.includes("AFTERNOON")) return "PM";
  return "0.5d";
}

/**
 * Computes day-level coverage, approved/pending lists, and low-coverage flags
 * across all days in a month using timezone-safe YYYY-MM-DD comparisons.
 */
export function buildMonthCoverageMap({
  year,
  month,
  employees,
  leaves,
  holidays,
  currentUserId,
  isOrgWide,
  deptFilter = "all",
  typeFilter = "all",
  statusFilter = "all",
}) {
  const scopedEmployees = filterTeamEmployeesForViewer(employees, currentUserId, isOrgWide);
  const displayEmployees = scopedEmployees
    .map(resolveEmployeeDisplay)
    .filter((e) => deptFilter === "all" || e.department === deptFilter);

  const empMap = new Map(displayEmployees.map((e) => [e.id, e]));
  const totalTeam = displayEmployees.length;

  const { daysInMonth } = getMonthGridMeta(month, year);
  const holidayByDay = new Map();
  (holidays || []).forEach((h) => {
    const ymd = normalizeYmd(h.date);
    if (!ymd) return;
    const [hy, hm, hd] = ymd.split("-").map(Number);
    if (hy === year && hm === month + 1 && !holidayByDay.has(hd)) {
      holidayByDay.set(hd, h);
    }
  });

  const dayMap = new Map();
  for (let d = 1; d <= daysInMonth; d++) {
    const ymd = toYmdFromParts(year, month, d);
    const holiday = holidayByDay.get(d) || null;

    const matchingLeaves = (leaves || []).filter((l) => {
      const start = normalizeYmd(l.startDate ?? l.start_date);
      const end = normalizeYmd(l.endDate ?? l.end_date) || start;
      if (!start || ymd < start || ymd > end) return false;
      const eid = resolveLeaveEmployeeId(l);
      if (!empMap.has(eid)) return false;
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (typeFilter !== "all") {
        const lid = extractEntityId(l.leaveTypeId ?? l.leaveType ?? l.leaveTypeId_id);
        if (lid !== typeFilter) return false;
      }
      return true;
    });

    const approved = matchingLeaves.filter((l) => l.status === "Approved");
    const pending = matchingLeaves.filter((l) => l.status === "Pending");

    const approvedEmpIds = new Set(approved.map(resolveLeaveEmployeeId));
    const pendingEmpIds = new Set(pending.map(resolveLeaveEmployeeId));
    const availableEmployees = displayEmployees.filter((e) => !approvedEmpIds.has(e.id));

    const availableCount = availableEmployees.length;
    const coverageRatio = totalTeam > 0 ? availableCount / totalTeam : 1;
    // Low coverage triggers when team has >= 2 members and either current approved
    // or pending+approved would drop availability below 75% (or >= 1 off on 2-person team)
    const projectedOff = new Set([...approvedEmpIds, ...pendingEmpIds]).size;
    const projectedAvailable = Math.max(0, totalTeam - projectedOff);
    const projectedRatio = totalTeam > 0 ? projectedAvailable / totalTeam : 1;
    const isLowCoverage =
      !holiday &&
      totalTeam > 0 &&
      (coverageRatio < LOW_COVERAGE_THRESHOLD ||
        (pending.length > 0 && projectedRatio < LOW_COVERAGE_THRESHOLD));

    dayMap.set(d, {
      day: d,
      ymd,
      holiday,
      approved,
      pending,
      availableEmployees,
      availableCount,
      totalTeam,
      isLowCoverage,
      hasPending: pending.length > 0,
    });
  }

  return { dayMap, displayEmployees, totalTeam };
}

/**
 * Computes "If approved: X/Y available" capacity preview for a pending leave request on a given day.
 */
export function computeApprovalCapacityDelta(dayCoverage, pendingLeave) {
  if (!dayCoverage) return { nextAvailable: 0, totalTeam: 0, dropsBelowThreshold: false };
  const eid = resolveLeaveEmployeeId(pendingLeave);
  const alreadyApproved = dayCoverage.approved.some((l) => resolveLeaveEmployeeId(l) === eid);
  const nextAvailable = alreadyApproved
    ? dayCoverage.availableCount
    : Math.max(0, dayCoverage.availableCount - 1);
  const ratio = dayCoverage.totalTeam > 0 ? nextAvailable / dayCoverage.totalTeam : 1;
  return {
    nextAvailable,
    totalTeam: dayCoverage.totalTeam,
    dropsBelowThreshold: dayCoverage.totalTeam > 0 && ratio < LOW_COVERAGE_THRESHOLD,
  };
}
