import { useEffect, useState, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { computeAttendanceRate } from "@utils/attendanceHelpers";
import { useAuth } from "@context/authProvider";
import axiosInstance from "../../api/axiosInstance.js";
import { getUserFriendlyError } from "../../utils/formatters.js";
import MonthNavigator from "@components/Common/MonthNavigator";
import SlidingTabs from "@components/Common/SlidingTabs";
import {
  buildMatrixSummaryForEmployees,
  buildReportsCsv,
  fmtHM,
  formatReportNumber,
  getDaysInMonth,
  getLocalDateStr,
  isMonthLockedByPolicy,
  isPolicyWeekOff,
  normalizeDateKey,
  normalizeId,
} from "../../utils/attendanceReportsHelpers.js";
import "../../styles/attendanceTheme.css";
import {
  BarChart3,
  Clock,
  Download,
  FileSpreadsheet,
  Printer,
  Search,
  CalendarOff,
  LogIn,
  LogOut,
  MapPin,
  X,
  ArrowUpRight,
} from "lucide-react";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const VIEW_TABS = [
  { id: "matrix", label: "Monthly Matrix", icon: FileSpreadsheet },
  { id: "late", label: "Late & Early Exit", icon: Clock },
  { id: "overtime", label: "Overtime", icon: BarChart3 },
  { id: "leave", label: "Leave & Absence", icon: CalendarOff },
];

const fmtTime = (d) => {
  if (!d) return "-";
  const s = String(d).trim();
  if (/^\d{2}:\d{2}(:\d{2})?/.test(s) && !s.includes("T")) {
    return new Date(`1970-01-01T${s.slice(0, 8)}`).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }
  const dt = new Date(s);
  return isNaN(dt.getTime())
    ? s
    : dt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
};

const getCellVisualStyle = (code) => {
  switch (code) {
    case "P":
    case "WH":
      return {
        background: "var(--att-primary-50)",
        color: "var(--att-primary-600)",
        borderColor: "color-mix(in srgb, var(--att-primary-600) 28%, transparent)",
      };
    case "L":
    case "E":
    case "H":
      return {
        background: "color-mix(in srgb, var(--att-warning) 14%, transparent)",
        color: "var(--att-warning)",
        borderColor: "color-mix(in srgb, var(--att-warning) 35%, transparent)",
      };
    case "A":
    case "LP":
      return {
        background: "color-mix(in srgb, var(--att-error) 12%, transparent)",
        color: "var(--att-error)",
        borderColor: "color-mix(in srgb, var(--att-error) 30%, transparent)",
      };
    case "Lv":
      return {
        background: "color-mix(in srgb, var(--att-primary-600) 12%, transparent)",
        color: "var(--att-primary-600)",
        borderColor: "var(--att-primary-600)",
      };
    case "Ho":
      return {
        background: "color-mix(in srgb, var(--att-text-primary) 8%, transparent)",
        color: "var(--att-text-primary)",
        borderColor: "var(--att-border)",
      };
    case "WO":
      return {
        background: "transparent",
        color: "var(--att-text-muted)",
        borderColor: "transparent",
      };
    default:
      return {
        background: "transparent",
        color: "var(--att-text-muted)",
        borderColor: "transparent",
      };
  }
};

export default function AttendanceReports() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const now = new Date();
  const initialMonth = (() => {
    const m = Number(searchParams.get("month"));
    return Number.isInteger(m) && m >= 0 && m <= 11 ? m : now.getMonth();
  })();
  const initialYear = (() => {
    const y = Number(searchParams.get("year"));
    return Number.isInteger(y) && y >= 2020 && y <= 2100 ? y : now.getFullYear();
  })();

  const [month, setMonth] = useState(initialMonth);
  const [year, setYear] = useState(initialYear);
  const [activeView, setActiveView] = useState(() => {
    const v = searchParams.get("view");
    return VIEW_TABS.some((t) => t.id === v) ? v : "matrix";
  });
  const [branchFilter, setBranchFilter] = useState(() => searchParams.get("branch") || "all");
  const [deptFilter, setDeptFilter] = useState(() => searchParams.get("dept") || "all");
  const [shiftFilter, setShiftFilter] = useState(() => searchParams.get("shift") || "all");
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get("q") || "");

  const [employees, setEmployees] = useState([]);
  const [branches, setBranches] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [shiftAssignments, setShiftAssignments] = useState([]);
  const [attendanceData, setAttendanceData] = useState([]);
  const [attendanceLocks, setAttendanceLocks] = useState([]);
  const [overtimeRequests, setOvertimeRequests] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [weekOffDays, setWeekOffDays] = useState([5, 6]);

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [detailModal, setDetailModal] = useState(null);

  // Keep URL query params synchronized
  useEffect(() => {
    const next = new URLSearchParams();
    next.set("month", String(month));
    next.set("year", String(year));
    next.set("view", activeView);
    if (branchFilter !== "all") next.set("branch", branchFilter);
    if (deptFilter !== "all") next.set("dept", deptFilter);
    if (shiftFilter !== "all") next.set("shift", shiftFilter);
    if (searchQuery.trim()) next.set("q", searchQuery.trim());
    setSearchParams(next, { replace: true });
  }, [month, year, activeView, branchFilter, deptFilter, shiftFilter, searchQuery, setSearchParams]);

  useEffect(() => {
    if (!detailModal) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setDetailModal(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailModal]);

  const daysCount = useMemo(() => getDaysInMonth(month, year), [month, year]);
  const dayNumbers = useMemo(() => Array.from({ length: daysCount }, (_, i) => i + 1), [daysCount]);
  const monthLabel = `${MONTH_NAMES[month]} ${year}`;

  const fetchReportData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setFetchError("");
    try {
      const startDate = getLocalDateStr(year, month, 1);
      const endDate = getLocalDateStr(year, month, daysCount);

      const [
        empRes,
        branchRes,
        shiftRes,
        assignRes,
        attRes,
        lockRes,
        otRes,
        leaveRes,
        policyRes,
        holidayRes,
      ] = await Promise.all([
        axiosInstance
          .post("/populate/read/employees", {
            populate: ["basicInfo", "professionalInfo", "department", "designation", "branch"],
            limit: 500,
            filter: { is_active: true },
          })
          .then((r) => r.data),
        axiosInstance
          .post("/populate/read/branches", { filter: { is_active: true }, limit: 100 })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/shifts", { filter: { is_active: true, status: 1 }, limit: 50 })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/shift_assignments", {
            filter: { is_active: true, status: 1 },
            limit: 2000,
          })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/attendances", {
            filter: { date__gte: startDate, date__lte: endDate },
            limit: 50000,
          })
          .then((r) => r.data),
        axiosInstance
          .post("/populate/read/attendance_locks", {
            filter: { is_active: true, status: 1, start_date__lte: endDate, end_date__gte: startDate },
            limit: 200,
          })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/overtime_requests", {
            filter: { date__gte: startDate, date__lte: endDate },
            limit: 5000,
          })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/leaves", {
            filter: { startDate__lte: endDate, endDate__gte: startDate, status: "Approved" },
            limit: 5000,
          })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/attendance_policies", {
            filter: { status: 1 },
            limit: 10,
          })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/holidays", {
            filter: { date__gte: startDate, date__lte: endDate, status: 1 },
            limit: 100,
          })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
      ]);

      const branchMap = {};
      const branchList = (branchRes?.data || []).map((b) => {
        const id = String(b._id ?? b.id);
        branchMap[id] = b.name;
        return { ...b, _id: id };
      });
      setBranches(branchList);

      const normEmps = (empRes?.data || []).map((emp) => {
        const bId = normalizeId(emp.branch_id ?? emp.branch);
        const bName =
          (typeof emp.branch === "object" ? emp.branch?.name : "") ||
          branchMap[bId] ||
          "";
        return {
          ...emp,
          _id: emp._id ?? emp.id,
          branchId: bId,
          branchName: bName,
          basicInfo: {
            ...(emp.basicInfo || {}),
            firstName:
              emp.basicInfo?.firstName ||
              emp.firstName ||
              emp.first_name ||
              emp.username ||
              emp.email?.split("@")[0] ||
              "Employee",
            lastName: emp.basicInfo?.lastName || emp.lastName || emp.last_name || "",
          },
          professionalInfo: {
            ...(emp.professionalInfo || {}),
            department: emp.department || emp.professionalInfo?.department || null,
            designation: emp.designation || emp.professionalInfo?.designation || null,
          },
        };
      });
      setEmployees(normEmps);

      setShifts(
        (shiftRes?.data || []).map((s) => ({
          ...s,
          _id: String(s._id ?? s.id),
        }))
      );
      setShiftAssignments(shiftRes?.data ? assignRes?.data || [] : []);
      setAttendanceData(
        (attRes?.data || []).map((r) => ({
          ...r,
          _id: r._id ?? r.id,
          checkIn: r.checkIn ?? r.check_in ?? null,
          checkOut: r.checkOut ?? r.check_out ?? null,
          workHours: r.workHours ?? r.work_hours ?? 0,
          overtimeHours: r.overtimeHours ?? r.overtime_hours ?? 0,
          employee: r.employee_id ?? r.employee?._id ?? r.employee?.id ?? r.employee,
        }))
      );
      setAttendanceLocks(lockRes?.data || []);
      setOvertimeRequests(otRes?.data || []);
      setLeaves(leaveRes?.data || []);
      setHolidays(holidayRes?.data || []);

      const pol = (policyRes?.data || [])[0];
      if (pol && Array.isArray(pol.week_off_days)) {
        setWeekOffDays(pol.week_off_days);
      }
    } catch (e) {
      setFetchError(getUserFriendlyError(e, "Unable to load attendance report."));
    } finally {
      setLoading(false);
    }
  }, [user?.id, month, year, daysCount]);

  useEffect(() => {
    fetchReportData();
  }, [fetchReportData]);

  const departments = useMemo(
    () =>
      [
        ...new Set(
          employees.map((e) => e.professionalInfo?.department?.name).filter(Boolean)
        ),
      ].sort(),
    [employees]
  );

  // Map employee -> primary shift IDs active in selected month
  const empShiftSetMap = useMemo(() => {
    const map = {};
    const mStart = getLocalDateStr(year, month, 1);
    const mEnd = getLocalDateStr(year, month, daysCount);
    for (const a of shiftAssignments) {
      const eid = normalizeId(a.employeeId_id ?? a.employeeId);
      const sid = normalizeId(a.shiftId_id ?? a.shiftId);
      const sStart = normalizeDateKey(a.start_date ?? a.startDate);
      const sEnd = normalizeDateKey(a.end_date ?? a.endDate);
      if (!eid || !sid) continue;
      if (sStart && sStart > mEnd) continue;
      if (sEnd && sEnd < mStart) continue;
      if (!map[eid]) map[eid] = new Set();
      map[eid].add(sid);
    }
    return map;
  }, [shiftAssignments, year, month, daysCount]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      const name = `${emp.basicInfo?.firstName || ""} ${emp.basicInfo?.lastName || ""}`.toLowerCase();
      const dept = emp.professionalInfo?.department?.name || "";
      if (branchFilter !== "all" && emp.branchId !== branchFilter) return false;
      if (deptFilter !== "all" && dept !== deptFilter) return false;
      if (shiftFilter !== "all" && !empShiftSetMap[String(emp._id)]?.has(shiftFilter)) return false;
      if (q && !name.includes(q)) return false;
      return true;
    });
  }, [employees, branchFilter, deptFilter, shiftFilter, searchQuery, empShiftSetMap]);

  const empDayMap = useMemo(() => {
    const map = {};
    for (const rec of attendanceData) {
      const eid = String(rec.employee_id ?? rec.employee?._id ?? rec.employee?.id ?? rec.employee ?? "");
      const dk = normalizeDateKey(rec.date);
      if (!eid || !dk) continue;
      if (!map[eid]) map[eid] = {};
      map[eid][dk] = rec;
    }
    return map;
  }, [attendanceData]);

  const holidayMap = useMemo(() => {
    const map = {};
    for (const h of holidays) {
      const dk = normalizeDateKey(h.date);
      if (dk) map[dk] = h;
    }
    return map;
  }, [holidays]);

  const reportRows = useMemo(
    () =>
      buildMatrixSummaryForEmployees({
        employees: filteredEmployees,
        year,
        month,
        daysCount,
        empDayMap,
        holidayMap,
        weekOffDays,
        overtimeRequests,
        leaves,
      }),
    [filteredEmployees, year, month, daysCount, empDayMap, holidayMap, weekOffDays, overtimeRequests, leaves]
  );

  const isLocked = useMemo(
    () => isMonthLockedByPolicy(year, month, attendanceLocks),
    [year, month, attendanceLocks]
  );

  const isFutureMonth = useMemo(() => {
    const today = new Date();
    return year > today.getFullYear() || (year === today.getFullYear() && month > today.getMonth());
  }, [year, month]);

  const kpis = useMemo(() => {
    if (reportRows.length === 0 || isFutureMonth) {
      return {
        attendanceRate: null,
        lateAndEarly: null,
        approvedOT: null,
        unapprovedOT: null,
        leaveAndAbsence: null,
      };
    }
    let totalPresent = 0;
    let totalLateEarly = 0;
    let totalApprovedOT = 0;
    let totalUnapprovedOT = 0;
    let totalLeave = 0;
    let totalAbsent = 0;
    let totalWorkingDays = 0;

    for (let d = 1; d <= daysCount; d++) {
      const dk = getLocalDateStr(year, month, d);
      if (!isPolicyWeekOff(year, month, d, weekOffDays) && !holidayMap[dk]) {
        totalWorkingDays += 1;
      }
    }

    for (const r of reportRows) {
      totalPresent += r.present;
      totalLateEarly += r.late + r.earlyExit;
      totalApprovedOT += r.approvedOT;
      totalUnapprovedOT += r.unapprovedOT;
      totalLeave += r.leave;
      totalAbsent += r.absent;
    }

    const rate = computeAttendanceRate({
      presentCount: totalPresent,
      totalEmployees: reportRows.length * Math.max(totalWorkingDays, 1),
      onApprovedLeaveCount: totalLeave,
    });

    return {
      attendanceRate: rate,
      lateAndEarly: totalLateEarly,
      approvedOT: totalApprovedOT,
      unapprovedOT: totalUnapprovedOT,
      leaveAndAbsence: totalLeave + totalAbsent,
    };
  }, [reportRows, isFutureMonth, daysCount, year, month, weekOffDays, holidayMap]);

  const activeFilterChips = useMemo(() => {
    const chips = [];
    if (branchFilter !== "all") {
      const b = branches.find((item) => item._id === branchFilter);
      chips.push({ key: "branch", label: `Branch: ${b?.name || branchFilter}`, clear: () => setBranchFilter("all") });
    }
    if (deptFilter !== "all") {
      chips.push({ key: "dept", label: `Dept: ${deptFilter}`, clear: () => setDeptFilter("all") });
    }
    if (shiftFilter !== "all") {
      const s = shifts.find((item) => item._id === shiftFilter);
      chips.push({ key: "shift", label: `Shift: ${s?.name || shiftFilter}`, clear: () => setShiftFilter("all") });
    }
    if (searchQuery.trim()) {
      chips.push({ key: "q", label: `Search: "${searchQuery.trim()}"`, clear: () => setSearchQuery("") });
    }
    return chips;
  }, [branchFilter, deptFilter, shiftFilter, searchQuery, branches, shifts]);

  const resetAllFilters = () => {
    setBranchFilter("all");
    setDeptFilter("all");
    setShiftFilter("all");
    setSearchQuery("");
  };

  const activeFiltersSummaryText = activeFilterChips.map((c) => c.label).join(" | ");

  const handleExportCsv = () => {
    if (isExporting || reportRows.length === 0) return;
    setIsExporting(true);
    setExportError("");
    try {
      const csv = buildReportsCsv({
        monthLabel,
        isLocked,
        activeFiltersText: activeFiltersSummaryText,
        dayNumbers,
        rows: reportRows,
      });
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Attendance_Report_${MONTH_NAMES[month]}_${year}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Export failed — please retry.");
    } finally {
      window.setTimeout(() => setIsExporting(false), 300);
    }
  };

  const lateRows = useMemo(
    () =>
      [...reportRows]
        .filter((r) => r.late > 0 || r.earlyExit > 0)
        .sort((a, b) => b.late + b.earlyExit - (a.late + a.earlyExit)),
    [reportRows]
  );

  const overtimeRows = useMemo(
    () =>
      [...reportRows]
        .filter((r) => r.approvedOT > 0 || r.pendingOT > 0 || r.unapprovedOT > 0)
        .sort((a, b) => b.approvedOT + b.unapprovedOT - (a.approvedOT + a.unapprovedOT)),
    [reportRows]
  );

  const leaveRows = useMemo(
    () =>
      [...reportRows]
        .filter((r) => r.leaveDays > 0 || r.absent > 0 || r.sandwichDays > 0)
        .sort((a, b) => b.leaveDays + b.absent - (a.leaveDays + a.absent)),
    [reportRows]
  );

  const todayKey = useMemo(() => normalizeDateKey(new Date().toISOString()), []);

  const teamTodaySummary = useMemo(() => {
    const working = [];
    const onLeave = [];
    const leaveEmpIds = new Set();
    for (const lv of leaves) {
      if (String(lv.status || "").toLowerCase() !== "approved") continue;
      const fromKey = normalizeDateKey(lv.startDate ?? lv.start_date);
      const toKey = normalizeDateKey(lv.endDate ?? lv.end_date) || fromKey;
      if (fromKey && todayKey >= fromKey && todayKey <= toKey) {
        leaveEmpIds.add(normalizeId(lv.employeeId_id ?? lv.employeeId));
      }
    }

    for (const emp of filteredEmployees) {
      const empId = String(emp._id);
      const name = `${emp.basicInfo?.firstName || ""} ${emp.basicInfo?.lastName || ""}`.trim() || emp.email || "Employee";
      const rec = empDayMap[empId]?.[todayKey];
      const st = String(rec?.status || "");
      if (
        leaveEmpIds.has(empId) ||
        st === "Leave" ||
        st === "On Leave" ||
        st === "LOP" ||
        st === "Absent"
      ) {
        onLeave.push(name);
      } else if (
        rec?.checkIn ||
        ["Present", "Check-Out", "Late Entry", "Early check-out", "Early Exit", "Work From Home", "Half Day"].includes(st)
      ) {
        working.push(st === "Work From Home" ? `${name} (WFH)` : name);
      }
    }
    return { working, onLeave };
  }, [filteredEmployees, empDayMap, leaves, todayKey]);

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="h-full flex flex-col gap-3 overflow-y-auto scrollbar-thin bg-canvas text-ink p-2 sm:p-4 print:h-auto print:overflow-visible print:p-0"
    >
      {/* Print-Only Compliance Header */}
      <div className="hidden print:block border-b border-hairline pb-3 mb-2">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold">Attendance Report — {monthLabel}</h1>
          <span className="text-xs font-semibold uppercase">
            {isLocked ? "LOCKED FOR PAYROLL" : `PROVISIONAL (AS OF ${new Date().toLocaleString()})`}
          </span>
        </div>
        <div className="text-xs mt-1">
          Generated: {new Date().toLocaleString()} · Filters: {activeFiltersSummaryText || "All Employees"}
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline-soft pb-2.5 flex-shrink-0 print:hidden">
        <h1 className="text-[19px] font-semibold text-ink flex items-center gap-2 tracking-tight leading-[1.25]">
          <BarChart3 size={18} style={{ color: "var(--att-primary-600)" }} />
          Attendance Reports
        </h1>

        <div className="flex items-center gap-2">
          <MonthNavigator
            month={month}
            year={year}
            onChange={(m, y) => {
              setMonth(m);
              setYear(y);
            }}
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
          >
            <Printer size={13} aria-hidden="true" />
            <span>Print</span>
          </button>
          <button
            type="button"
            disabled={isExporting || reportRows.length === 0}
            onClick={handleExportCsv}
            className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            <Download size={13} aria-hidden="true" />
            <span>{isExporting ? "Exporting…" : "Export CSV"}</span>
          </button>
        </div>
      </div>

      {/* Persistent Filter Bar (Above Report Views) */}
      <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0 print:hidden">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            placeholder="Search employee…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 pr-3 py-1.5 text-xs bg-surface border border-hairline rounded-lg text-ink placeholder:text-ink-muted w-44 outline-none"
          />
        </div>

        <select
          aria-label="Filter by branch"
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-surface border border-hairline rounded-lg text-ink outline-none cursor-pointer"
        >
          <option value="all">All Branches</option>
          {branches.map((b) => (
            <option key={b._id} value={b._id}>
              {b.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-surface border border-hairline rounded-lg text-ink outline-none cursor-pointer"
        >
          <option value="all">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by shift"
          value={shiftFilter}
          onChange={(e) => setShiftFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-surface border border-hairline rounded-lg text-ink outline-none cursor-pointer"
        >
          <option value="all">All Shifts</option>
          {shifts.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name}
            </option>
          ))}
        </select>

        {activeFilterChips.length > 0 && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="text-[11px] font-medium underline text-ink-muted hover:text-ink cursor-pointer"
          >
            Clear filters
          </button>
        )}
      </div>

      {exportError && (
        <div
          role="alert"
          className="rounded-lg border px-3 py-2 text-xs flex items-center justify-between"
          style={{
            borderColor: "var(--att-error)",
            background: "color-mix(in srgb, var(--att-error) 10%, transparent)",
            color: "var(--att-error)",
          }}
        >
          <span>{exportError}</span>
          <button type="button" onClick={handleExportCsv} className="underline font-semibold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Single-Glance Team Today + Period Summary (Unified Sheet, Zero Pills) */}
      {!loading && !fetchError && (
        <div className="rounded-xl border border-hairline bg-surface divide-y divide-hairline-soft flex-shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-hairline-soft">
            <div className="px-4 py-2.5 leading-[1.4]">
              <div className="flex items-center justify-between text-[11px] font-semibold text-ink">
                <span>Working Today</span>
                <span className="tabular-nums" style={{ color: "var(--att-primary-600)" }}>
                  {teamTodaySummary.working.length}
                </span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5 truncate" title={teamTodaySummary.working.join(", ")}>
                {teamTodaySummary.working.length > 0
                  ? teamTodaySummary.working.join(", ")
                  : "No active check-ins yet today"}
              </p>
            </div>
            <div className="px-4 py-2.5 leading-[1.4]">
              <div className="flex items-center justify-between text-[11px] font-semibold text-ink">
                <span>On Leave / Away Today</span>
                <span className="tabular-nums" style={{ color: teamTodaySummary.onLeave.length > 0 ? "var(--att-error)" : "var(--att-text-muted)" }}>
                  {teamTodaySummary.onLeave.length}
                </span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5 truncate" title={teamTodaySummary.onLeave.join(", ")}>
                {teamTodaySummary.onLeave.length > 0
                  ? teamTodaySummary.onLeave.join(", ")
                  : "Everyone scheduled is available"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-hairline-soft bg-surface-1/40 text-xs">
            <div className="px-4 py-2 flex items-center justify-between">
              <span className="text-[11px] text-ink-muted">Attendance Rate</span>
              <span className="font-semibold text-ink tabular-nums">
                {kpis.attendanceRate === null ? "-" : `${kpis.attendanceRate}%`}
              </span>
            </div>
            <div className="px-4 py-2 flex items-center justify-between">
              <span className="text-[11px] text-ink-muted">Late / Early</span>
              <span className="font-semibold text-ink tabular-nums">
                {kpis.lateAndEarly === null ? "-" : kpis.lateAndEarly}
              </span>
            </div>
            <div className="px-4 py-2 flex items-center justify-between">
              <span className="text-[11px] text-ink-muted">Approved / Unapproved OT</span>
              <span className="font-semibold text-ink tabular-nums">
                {kpis.approvedOT === null
                  ? "-"
                  : `${kpis.approvedOT.toFixed(1)}h / ${kpis.unapprovedOT.toFixed(1)}h`}
              </span>
            </div>
            <div className="px-4 py-2 flex items-center justify-between">
              <span className="text-[11px] text-ink-muted">Leave / Absence</span>
              <span className="font-semibold text-ink tabular-nums">
                {kpis.leaveAndAbsence === null ? "-" : kpis.leaveAndAbsence}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Report View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 flex-shrink-0 print:hidden">
        <SlidingTabs
          tabs={VIEW_TABS}
          value={activeView}
          onChange={setActiveView}
          ariaLabel="Attendance report views"
          size="sm"
        />
      </div>

      {/* Body */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center text-xs text-ink-muted py-12">
          Loading attendance report…
        </div>
      ) : fetchError ? (
        <div className="rounded-xl border border-hairline bg-surface py-10 px-4 text-center space-y-2">
          <p className="text-sm font-semibold" style={{ color: "var(--att-error)" }}>
            Attendance Report Unavailable
          </p>
          <p className="text-xs text-ink-muted max-w-[60ch] mx-auto">{fetchError}</p>
          <button
            type="button"
            onClick={fetchReportData}
            className="att-tx att-press px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Retry
          </button>
        </div>
      ) : reportRows.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface py-12 px-4 text-center space-y-2.5">
          <p className="text-sm font-semibold text-ink leading-[1.25]">No matching records</p>
          <p className="text-xs text-ink-muted max-w-[55ch] mx-auto leading-[1.45]">
            {activeFiltersSummaryText
              ? `Active filters (${activeFiltersSummaryText}) matched 0 employees.`
              : `No active employees found for ${monthLabel}.`}
          </p>
          {activeFilterChips.length > 0 && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="att-tx att-press px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : activeView === "matrix" ? (
        <div className="flex-1 min-h-0 flex flex-col rounded-xl border border-hairline bg-surface overflow-hidden print:overflow-visible print:border-0" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <div className="flex-1 overflow-auto print:overflow-visible">
            <table className="w-full border-collapse text-[11px] print:min-w-0" style={{ minWidth: `${390 + daysCount * 34}px` }}>
              <thead className="sticky top-0 z-20 bg-surface-1">
                <tr>
                  <th className="sticky left-0 z-30 bg-surface-1 text-left px-3 py-2.5 font-semibold text-ink border-b border-r border-hairline min-w-[190px]">
                    Employee
                  </th>
                  {dayNumbers.map((day) => {
                    const dk = getLocalDateStr(year, month, day);
                    const isOff = isPolicyWeekOff(year, month, day, weekOffDays);
                    const isHol = Boolean(holidayMap[dk]);
                    const isToday =
                      now.getDate() === day && now.getMonth() === month && now.getFullYear() === year;
                    return (
                      <th
                        key={day}
                        className="px-0 py-2 text-center font-medium border-b border-hairline min-w-[34px] tabular-nums leading-[1.25]"
                        style={
                          isToday
                            ? { background: "var(--att-primary-50)", color: "var(--att-primary-600)", fontWeight: 700 }
                            : isOff || isHol
                              ? { color: "var(--att-text-muted)" }
                              : undefined
                        }
                      >
                        <div className="flex flex-col items-center">
                          <span className="text-[9px] uppercase">
                            {["S", "M", "T", "W", "T", "F", "S"][new Date(year, month, day).getDay()]}
                          </span>
                          <span>{day}</span>
                        </div>
                      </th>
                    );
                  })}
                  <th className="sticky right-[126px] z-30 bg-surface-1 px-2 py-2 text-center font-semibold text-ink border-b border-l border-hairline min-w-[42px]">
                    P
                  </th>
                  <th className="sticky right-[84px] z-30 bg-surface-1 px-2 py-2 text-center font-semibold text-ink border-b border-hairline min-w-[42px]">
                    L
                  </th>
                  <th className="sticky right-[42px] z-30 bg-surface-1 px-2 py-2 text-center font-semibold text-ink border-b border-hairline min-w-[42px]">
                    A
                  </th>
                  <th className="sticky right-0 z-30 bg-surface-1 px-2 py-2 text-center font-semibold text-ink border-b border-hairline min-w-[42px]">
                    OT
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft">
                {reportRows.map((row) => (
                  <tr key={row.empId} className="hover:bg-surface-1/40 transition">
                    <td className="sticky left-0 z-10 bg-surface px-3 py-2 border-r border-hairline-soft">
                      <div className="flex flex-col min-w-0 leading-[1.35]">
                        <span className="font-semibold text-ink truncate max-w-[170px]">{row.name}</span>
                        <span className="text-[10px] text-ink-muted truncate max-w-[170px]">{row.dept}</span>
                      </div>
                    </td>
                    {row.cells.map((cell) => (
                      <td key={cell.day} className="text-center px-0.5 py-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDetailModal({
                              empId: row.empId,
                              empName: row.name,
                              dept: row.dept,
                              dateStr: cell.dateStr,
                              status: cell.statusLabel,
                              record: cell.record,
                            })
                          }
                          title={`${row.name} · ${cell.dateStr} (${cell.statusLabel})`}
                          className="inline-flex items-center justify-center w-[26px] h-[22px] rounded border text-[10px] font-semibold cursor-pointer tabular-nums transition hover:opacity-85"
                          style={getCellVisualStyle(cell.code)}
                        >
                          {cell.code}
                        </button>
                      </td>
                    ))}
                    <td className="sticky right-[126px] z-10 bg-surface text-center px-1.5 py-2 border-l border-hairline-soft font-semibold tabular-nums text-ink">
                      {formatReportNumber(row.present)}
                    </td>
                    <td className="sticky right-[84px] z-10 bg-surface text-center px-1.5 py-2 font-semibold tabular-nums" style={{ color: "var(--att-warning)" }}>
                      {formatReportNumber(row.late)}
                    </td>
                    <td className="sticky right-[42px] z-10 bg-surface text-center px-1.5 py-2 font-semibold tabular-nums" style={{ color: "var(--att-error)" }}>
                      {formatReportNumber(row.absent)}
                    </td>
                    <td className="sticky right-0 z-10 bg-surface text-center px-1.5 py-2 font-semibold tabular-nums text-ink">
                      {formatReportNumber(row.approvedOT, "h")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeView === "late" ? (
        <div className="rounded-xl border border-hairline bg-surface overflow-auto" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <table className="w-full border-collapse text-xs">
            <thead className="bg-surface-1 border-b border-hairline">
              <tr className="text-left text-ink-muted font-semibold">
                <th className="px-4 py-2.5">Employee</th>
                <th className="px-3 py-2.5">Department</th>
                <th className="px-3 py-2.5 text-right">Late Entries</th>
                <th className="px-3 py-2.5 text-right">Early Exits</th>
                <th className="px-3 py-2.5 text-right">Present Days</th>
                <th className="px-3 py-2.5 text-right">Work Hours</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-soft">
              {lateRows.map((r) => (
                <tr key={r.empId} className="hover:bg-surface-1/40 transition">
                  <td className="px-4 py-2.5 font-semibold text-ink">{r.name}</td>
                  <td className="px-3 py-2.5 text-ink-muted">{r.dept}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold" style={{ color: "var(--att-warning)" }}>
                    {formatReportNumber(r.late)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                    {formatReportNumber(r.earlyExit)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                    {formatReportNumber(r.present)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                    {fmtHM(r.workHours)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => navigate(`/attendance/${r.empId}`)}
                      className="text-xs font-semibold hover:underline cursor-pointer"
                      style={{ color: "var(--att-primary-600)" }}
                    >
                      Open Register
                    </button>
                  </td>
                </tr>
              ))}
              {lateRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-xs text-ink-muted">
                    No late entries or early exits in {monthLabel}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : activeView === "overtime" ? (
        <div className="rounded-xl border border-hairline bg-surface overflow-auto" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <table className="w-full border-collapse text-xs">
            <thead className="bg-surface-1 border-b border-hairline">
              <tr className="text-left text-ink-muted font-semibold">
                <th className="px-4 py-2.5">Employee</th>
                <th className="px-3 py-2.5">Department</th>
                <th className="px-3 py-2.5 text-right">Approved OT</th>
                <th className="px-3 py-2.5 text-right">Pending OT</th>
                <th className="px-3 py-2.5 text-right">Unapproved OT</th>
                <th className="px-3 py-2.5 text-right">Total Work Hrs</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-soft">
              {overtimeRows.map((r) => (
                <tr key={r.empId} className="hover:bg-surface-1/40 transition">
                  <td className="px-4 py-2.5 font-semibold text-ink">{r.name}</td>
                  <td className="px-3 py-2.5 text-ink-muted">{r.dept}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold" style={{ color: "var(--att-primary-600)" }}>
                    {formatReportNumber(r.approvedOT, "h")}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums" style={{ color: "var(--att-warning)" }}>
                    {formatReportNumber(r.pendingOT, "h")}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">
                    {formatReportNumber(r.unapprovedOT, "h")}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                    {fmtHM(r.workHours)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => navigate("/attendance/pending-approvals")}
                      className="text-xs font-semibold hover:underline cursor-pointer"
                      style={{ color: "var(--att-primary-600)" }}
                    >
                      Review Approvals
                    </button>
                  </td>
                </tr>
              ))}
              {overtimeRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-xs text-ink-muted">
                    No overtime hours recorded in {monthLabel}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-hairline bg-surface overflow-auto" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <table className="w-full border-collapse text-xs">
            <thead className="bg-surface-1 border-b border-hairline">
              <tr className="text-left text-ink-muted font-semibold">
                <th className="px-4 py-2.5">Employee</th>
                <th className="px-3 py-2.5">Department</th>
                <th className="px-3 py-2.5 text-right">Approved Leave Days</th>
                <th className="px-3 py-2.5 text-right">Sandwich Days</th>
                <th className="px-3 py-2.5 text-right">Absent / LOP Days</th>
                <th className="px-3 py-2.5 text-right">Work Hours</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-soft">
              {leaveRows.map((r) => (
                <tr key={r.empId} className="hover:bg-surface-1/40 transition">
                  <td className="px-4 py-2.5 font-semibold text-ink">{r.name}</td>
                  <td className="px-3 py-2.5 text-ink-muted">{r.dept}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold" style={{ color: "var(--att-primary-600)" }}>
                    {formatReportNumber(r.leaveDays)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums" style={{ color: "var(--att-warning)" }}>
                    {formatReportNumber(r.sandwichDays)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums" style={{ color: "var(--att-error)" }}>
                    {formatReportNumber(r.absent)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                    {fmtHM(r.workHours)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => navigate(`/attendance/${r.empId}`)}
                      className="text-xs font-semibold hover:underline cursor-pointer"
                      style={{ color: "var(--att-primary-600)" }}
                    >
                      Open Register
                    </button>
                  </td>
                </tr>
              ))}
              {leaveRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-xs text-ink-muted">
                    No leave or absence records in {monthLabel}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Per-Day Detail Slide-Over Drawer (Real Viewport Portal) */}
      {detailModal &&
        createPortal(
          <div
            data-module="hr"
            data-attendance-theme="teal"
            role="dialog"
            aria-modal="true"
            aria-label={`Attendance detail for ${detailModal.empName}`}
            className="fixed inset-0 z-[9999] flex justify-end bg-black/45 backdrop-blur-[2px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDetailModal(null);
            }}
          >
            <div className="w-full max-w-md bg-surface h-full flex flex-col border-l border-hairline overflow-y-auto p-5 space-y-4">
              <div className="flex items-start justify-between border-b border-hairline-soft pb-3">
                <div className="leading-[1.35]">
                  <h2 className="text-base font-semibold text-ink leading-[1.25]">
                    {detailModal.empName}
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {detailModal.dateStr} · {detailModal.dept}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailModal(null)}
                  aria-label="Close detail drawer"
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-hairline bg-surface-1 px-3.5 py-2.5 text-xs">
                <span className="text-ink-muted font-medium">Status</span>
                <span className="font-semibold text-ink">{detailModal.status}</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-hairline bg-surface-1 p-3">
                  <div className="text-[10px] uppercase text-ink-muted font-semibold mb-1">Check In</div>
                  <div className="flex items-center gap-1.5 font-semibold text-ink tabular-nums">
                    <LogIn size={13} style={{ color: "var(--att-primary-600)" }} />
                    <span>{fmtTime(detailModal.record?.checkIn)}</span>
                  </div>
                </div>
                <div className="rounded-lg border border-hairline bg-surface-1 p-3">
                  <div className="text-[10px] uppercase text-ink-muted font-semibold mb-1">Check Out</div>
                  <div className="flex items-center gap-1.5 font-semibold text-ink tabular-nums">
                    <LogOut size={13} style={{ color: "var(--att-warning)" }} />
                    <span>{fmtTime(detailModal.record?.checkOut)}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-hairline bg-surface-1 p-3 text-xs flex items-center justify-between">
                <span className="text-ink-muted font-medium">Worked Hours</span>
                <span className="font-semibold text-ink tabular-nums">
                  {detailModal.record?.workHours ? fmtHM(detailModal.record.workHours) : "-"}
                </span>
              </div>

              {detailModal.record?.location && (
                <div className="rounded-lg border border-hairline bg-surface-1 p-3 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 text-[10px] uppercase text-ink-muted font-semibold">
                    <MapPin size={12} />
                    <span>Location</span>
                  </div>
                  <div className="text-ink">
                    {typeof detailModal.record.location === "string"
                      ? detailModal.record.location
                      : detailModal.record.location?.address || "Recorded"}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-hairline-soft flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    const id = detailModal.empId;
                    setDetailModal(null);
                    navigate(`/attendance/${id}`);
                  }}
                  className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  <span>Open Register</span>
                  <ArrowUpRight size={13} />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
