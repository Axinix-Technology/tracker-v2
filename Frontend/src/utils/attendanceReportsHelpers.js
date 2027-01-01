/**
 * Pure helper utilities for 3.1.13 / 3.2.5 Attendance & Team Reports.
 */

export function normalizeId(val) {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "object") return String(val._id ?? val.id ?? "");
  return String(val);
}

export function normalizeDateKey(val) {
  if (!val) return "";
  return String(val).slice(0, 10);
}

export function getLocalDateStr(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function getDaysInMonth(m, y) {
  return new Date(y, m + 1, 0).getDate();
}

export function isPolicyWeekOff(year, month, day, weekOffDays = [5, 6]) {
  const dt = new Date(year, month, day);
  const pyDay = (dt.getDay() + 6) % 7;
  return Array.isArray(weekOffDays) && weekOffDays.includes(pyDay);
}

/**
 * Commercial Rule §12:
 * - NULL / undefined -> "-"
 * - Actual numeric 0 -> "" (blank)
 */
export function formatReportNumber(val, suffix = "") {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "-";
  const num = Number(val);
  if (num === 0) return "";
  const formatted = Number.isInteger(num) ? String(num) : num.toFixed(1);
  return suffix ? `${formatted}${suffix}` : formatted;
}

export function fmtHM(hrs) {
  if (hrs === null || hrs === undefined || Number.isNaN(Number(hrs))) return "-";
  const num = Number(hrs);
  if (num === 0) return "";
  const totalMinutes = Math.round(num * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export function isMonthLockedByPolicy(year, month, attendanceLocks = []) {
  const days = getDaysInMonth(month, year);
  const monthStart = getLocalDateStr(year, month, 1);
  const monthEnd = getLocalDateStr(year, month, days);
  return attendanceLocks.some((lock) => {
    if (!lock?.is_active || Number(lock?.status ?? 1) !== 1) return false;
    const lStart = normalizeDateKey(lock.start_date ?? lock.startDate);
    const lEnd = normalizeDateKey(lock.end_date ?? lock.endDate);
    if (!lStart || !lEnd) return false;
    return lStart <= monthStart && lEnd >= monthEnd;
  });
}

export function buildMatrixSummaryForEmployees({
  employees = [],
  year,
  month,
  daysCount,
  empDayMap = {},
  holidayMap = {},
  weekOffDays = [5, 6],
  overtimeRequests = [],
  leaves = [],
}) {
  const todayStr = normalizeDateKey(new Date().toISOString());

  // Aggregate overtime requests per employee for the month
  const otByEmp = {};
  for (const ot of overtimeRequests) {
    const eid = normalizeId(ot.employeeId_id ?? ot.employeeId);
    if (!eid) continue;
    if (!otByEmp[eid]) otByEmp[eid] = { approved: 0, pending: 0, rejected: 0 };
    const hrs = Number(ot.overtime_hours ?? ot.overtimeHours ?? 0) || 0;
    const st = String(ot.status || "Pending").toLowerCase();
    if (st === "approved") otByEmp[eid].approved += hrs;
    else if (st === "pending") otByEmp[eid].pending += hrs;
    else if (st === "rejected") otByEmp[eid].rejected += hrs;
  }

  // Aggregate approved leaves & sandwich days per employee
  const leaveByEmp = {};
  for (const lv of leaves) {
    const st = String(lv.status || "").toLowerCase();
    if (st !== "approved") continue;
    const eid = normalizeId(lv.employeeId_id ?? lv.employeeId);
    if (!eid) continue;
    if (!leaveByEmp[eid]) leaveByEmp[eid] = { days: 0, sandwichDays: 0, count: 0 };
    leaveByEmp[eid].days += Number(lv.totalDays ?? lv.total_days ?? 0) || 0;
    leaveByEmp[eid].sandwichDays += Number(lv.sandwichDays ?? lv.sandwich_days ?? 0) || 0;
    leaveByEmp[eid].count += 1;
  }

  return employees.map((emp) => {
    const empId = String(emp._id);
    const name =
      `${emp.basicInfo?.firstName || ""} ${emp.basicInfo?.lastName || ""}`.trim() ||
      emp.email ||
      "Employee";
    const dept = emp.professionalInfo?.department?.name || "General";
    const branchName = emp.branchName || "";

    let present = 0;
    let late = 0;
    let earlyExit = 0;
    let absent = 0;
    let leave = 0;
    let wfh = 0;
    let workHours = 0;
    let recordOvertime = 0;

    const cells = [];

    for (let day = 1; day <= daysCount; day++) {
      const dateStr = getLocalDateStr(year, month, day);
      const rec = empDayMap[empId]?.[dateStr] || null;
      const isOff = isPolicyWeekOff(year, month, day, weekOffDays);
      const holiday = holidayMap[dateStr] || null;
      const isFuture = dateStr > todayStr;

      let code = "·";
      let statusLabel = "Upcoming";

      if (rec) {
        const st = rec.status || "Present";
        statusLabel = st;
        if (st === "Present" || st === "Check-Out") {
          code = "P";
          present += 1;
        } else if (st === "Work From Home") {
          code = "WH";
          present += 1;
          wfh += 1;
        } else if (st === "Late Entry") {
          code = "L";
          present += 1;
          late += 1;
        } else if (st === "Early check-out" || st === "Early Exit") {
          code = "E";
          present += 1;
          earlyExit += 1;
        } else if (st === "Half Day") {
          code = "H";
          present += 0.5;
          absent += 0.5;
        } else if (st === "Absent" || st === "Unchecked") {
          code = "A";
          absent += 1;
        } else if (st === "Leave" || st === "On Leave" || st === "LOP") {
          code = st === "LOP" ? "LP" : "Lv";
          leave += 1;
        } else if (st === "Holiday") {
          code = "Ho";
        } else if (st === "Week Off") {
          code = "WO";
        }
        if (rec.workHours) workHours += Number(rec.workHours) || 0;
        if (rec.overtimeHours || rec.overtime_hours) {
          recordOvertime += Number(rec.overtimeHours ?? rec.overtime_hours) || 0;
        }
      } else if (holiday) {
        code = "Ho";
        statusLabel = holiday.name || "Holiday";
      } else if (isOff) {
        code = "WO";
        statusLabel = "Week Off";
      } else if (!isFuture) {
        code = "A";
        statusLabel = "Absent";
        absent += 1;
      }

      cells.push({
        day,
        dateStr,
        code,
        statusLabel,
        record: rec,
        isOff,
        isHoliday: Boolean(holiday),
        isFuture,
      });
    }

    const otStats = otByEmp[empId] || { approved: 0, pending: 0, rejected: 0 };
    const lvStats = leaveByEmp[empId] || { days: 0, sandwichDays: 0, count: 0 };
    const unapprovedOT = Math.max(0, recordOvertime - otStats.approved);

    return {
      emp,
      empId,
      name,
      dept,
      branchName,
      present,
      late,
      earlyExit,
      absent,
      leave,
      wfh,
      workHours,
      approvedOT: otStats.approved,
      pendingOT: otStats.pending,
      unapprovedOT,
      leaveDays: lvStats.days || leave,
      sandwichDays: lvStats.sandwichDays,
      cells,
    };
  });
}

function escapeCsvCell(val) {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildReportsCsv({
  monthLabel,
  isLocked,
  activeFiltersText,
  dayNumbers,
  rows,
}) {
  const stamp = new Date().toLocaleString();
  const statusLine = isLocked ? `LOCKED (${monthLabel})` : `PROVISIONAL (AS OF ${stamp})`;
  const metaRows = [
    ["Attendance Report", monthLabel, statusLine],
    ["Active Filters", activeFiltersText || "None"],
    [],
  ];
  const headers = [
    "Employee",
    "Department",
    "Branch",
    ...dayNumbers.map((d) => String(d)),
    "Present",
    "Late",
    "Early Exit",
    "Absent",
    "Leave",
    "Sandwich Days",
    "Approved OT (h)",
    "Unapproved OT (h)",
    "Work Hrs",
  ];
  const dataRows = rows.map((r) => [
    r.name,
    r.dept,
    r.branchName || "-",
    ...r.cells.map((c) => c.code),
    r.present || "",
    r.late || "",
    r.earlyExit || "",
    r.absent || "",
    r.leave || "",
    r.sandwichDays || "",
    r.approvedOT ? r.approvedOT.toFixed(1) : "",
    r.unapprovedOT ? r.unapprovedOT.toFixed(1) : "",
    r.workHours ? r.workHours.toFixed(1) : "",
  ]);

  return [...metaRows, headers, ...dataRows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\n");
}
