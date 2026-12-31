/**
 * Pure helper utilities for 3.2.4 Shift Roster:
 * - Date math (YYYY-MM-DD, weekday parity)
 * - FK-normalized assignment resolution
 * - <11h rest-gap collision detection (including Sun -> Mon)
 * - Payroll / past-day lock & approved-leave checks
 * - Contiguous range merging for Copy Previous Week & Fill Mon-Fri
 */

export function toLocalYMD(d) {
  const dt = d instanceof Date ? d : new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDaysYMD(ymd, deltaDays) {
  const [y, m, d] = String(ymd).split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return toLocalYMD(dt);
}

export function normalizeDateKey(val) {
  if (!val) return "";
  if (typeof val === "string") return val.slice(0, 10);
  return toLocalYMD(val);
}

export function normalizeId(val) {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "object") return String(val._id ?? val.id ?? "");
  return String(val);
}

export function timeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== "string") return null;
  const parts = hhmm.trim().split(":");
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

/**
 * Python weekday() parity: Mon=0 .. Sun=6.
 * JS Date.getDay(): Sun=0, Mon=1 .. Sat=6 -> (getDay() + 6) % 7
 */
export function isWeekOffDate(dateObj, weekOffDays = [5, 6]) {
  const pyDay = (dateObj.getDay() + 6) % 7;
  return Array.isArray(weekOffDays) && weekOffDays.includes(pyDay);
}

/**
 * Resolve effective shift assignment for an employee on a given YYYY-MM-DD date.
 */
export function resolveAssignmentForDate(empAssignments = [], dateKey) {
  const matching = empAssignments.filter((a) => {
    if (a.startDateKey && a.startDateKey > dateKey) return false;
    if (a.endDateKey && a.endDateKey < dateKey) return false;
    return true;
  });
  if (matching.length === 0) return null;
  matching.sort((a, b) => {
    const cmp = (b.startDateKey || "").localeCompare(a.startDateKey || "");
    if (cmp !== 0) return cmp;
    return Number(b._id || 0) - Number(a._id || 0);
  });
  return matching[0];
}

/**
 * Compute rest hours between previous day's shift end and current day's shift start.
 * Returns null if either day has no shift or invalid times; otherwise returns numeric hours.
 */
export function computeRestHours(prevShift, currShift) {
  if (!prevShift || !currShift) return null;
  const pStart = timeToMinutes(prevShift.startTime ?? prevShift.start_time);
  const pEnd = timeToMinutes(prevShift.endTime ?? prevShift.end_time);
  const cStart = timeToMinutes(currShift.startTime ?? currShift.start_time);
  if (pStart === null || pEnd === null || cStart === null) return null;

  // Overnight shift ends on the current day (pEnd <= pStart) -> rest = cStart - pEnd
  // Same-day shift ends on the previous day (pEnd > pStart) -> rest = (1440 - pEnd) + cStart
  const restMins = pEnd <= pStart ? cStart - pEnd : 1440 - pEnd + cStart;
  return restMins / 60;
}

/**
 * Check if a date is locked by either past-date policy or an active AttendanceLock.
 */
export function getDateLockReason({
  dateKey,
  todayKey,
  empDeptId,
  attendanceLocks = [],
}) {
  for (const lock of attendanceLocks) {
    if (!lock?.is_active || Number(lock?.status ?? 1) !== 1) continue;
    const lStart = normalizeDateKey(lock.start_date ?? lock.startDate);
    const lEnd = normalizeDateKey(lock.end_date ?? lock.endDate);
    if (!lStart || !lEnd) continue;
    if (dateKey < lStart || dateKey > lEnd) continue;
    const lockDept = normalizeId(lock.department_id ?? lock.department);
    if (!lockDept || (empDeptId && lockDept === String(empDeptId))) {
      return lock.reason ? `Payroll locked: ${lock.reason}` : "Locked by payroll freeze";
    }
  }
  if (dateKey < todayKey) {
    return "Past date (read-only)";
  }
  return "";
}

/**
 * Build a map of "empId:YYYY-MM-DD" -> Leave object for Approved leaves overlapping the week.
 */
export function buildApprovedLeaveMap(leaves = [], weekDateKeys = []) {
  const map = {};
  for (const lv of leaves) {
    const status = String(lv.status || "").toLowerCase();
    if (status !== "approved") continue;
    const empId = normalizeId(lv.employeeId_id ?? lv.employeeId);
    const fromKey = normalizeDateKey(
      lv.startDate ?? lv.start_date ?? lv.fromDate ?? lv.from_date
    );
    const toKey =
      normalizeDateKey(
        lv.endDate ?? lv.end_date ?? lv.toDate ?? lv.to_date
      ) || fromKey;
    if (!empId || !fromKey) continue;
    for (const dk of weekDateKeys) {
      if (dk >= fromKey && dk <= toKey) {
        map[`${empId}:${dk}`] = lv;
      }
    }
  }
  return map;
}

/**
 * Group consecutive dateKeys with the same shiftId into { start_date, end_date, shiftId } ranges.
 */
export function mergeContiguousDayAssignments(dayEntries = []) {
  const sorted = [...dayEntries].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const ranges = [];
  for (const item of sorted) {
    const last = ranges[ranges.length - 1];
    if (
      last &&
      String(last.shiftId) === String(item.shiftId) &&
      addDaysYMD(last.end_date, 1) === item.dateKey
    ) {
      last.end_date = item.dateKey;
    } else {
      ranges.push({
        shiftId: Number(item.shiftId),
        start_date: item.dateKey,
        end_date: item.dateKey,
      });
    }
  }
  return ranges;
}

/**
 * Generate contiguous ShiftAssignment ranges for a rotational pattern across [startDate, startDate + horizonDays - 1].
 * Skips dates locked by AttendanceLock or already covered by existing assignments.
 */
export function buildRotationAssignmentRanges({
  employees = [],
  shiftSequence = [],
  intervalDays = 7,
  startDate,
  horizonDays = 28,
  existingAssignments = [],
  attendanceLocks = [],
  todayKey,
}) {
  if (!startDate || !shiftSequence.length || !employees.length || intervalDays < 1) {
    return [];
  }
  const byEmp = {};
  for (const a of existingAssignments) {
    const eid = normalizeId(a.employeeId);
    if (!eid) continue;
    if (!byEmp[eid]) byEmp[eid] = [];
    byEmp[eid].push(a);
  }

  const payloads = [];
  for (const emp of employees) {
    const empId = normalizeId(emp._id ?? emp.id);
    if (!empId) continue;
    const empAssigns = byEmp[empId] || [];
    const dayEntries = [];

    for (let offset = 0; offset < horizonDays; offset++) {
      const dk = addDaysYMD(startDate, offset);
      if (getDateLockReason({ dateKey: dk, todayKey, empDeptId: emp.deptId, attendanceLocks })) {
        continue;
      }
      if (resolveAssignmentForDate(empAssigns, dk)) {
        continue;
      }
      const cycleIdx = Math.floor(offset / intervalDays) % shiftSequence.length;
      const shiftId = shiftSequence[cycleIdx];
      if (shiftId) {
        dayEntries.push({ dateKey: dk, shiftId });
      }
    }

    const ranges = mergeContiguousDayAssignments(dayEntries);
    for (const r of ranges) {
      payloads.push({
        employeeId: Number(empId),
        shiftId: r.shiftId,
        start_date: r.start_date,
        end_date: r.end_date,
        is_active: true,
        status: 1,
      });
    }
  }
  return payloads;
}
