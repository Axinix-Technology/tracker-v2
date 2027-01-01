import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@providers/AuthProvider";
import axiosInstance from "@api/axiosInstance";
import toast from "react-hot-toast";
import DayCoverageDrawer from "@components/Attendance/DayCoverageDrawer";
import { usePermissions } from "../../../hooks/usePermissions";
import { useCapability } from "../../../hooks/useCapability";
import { useModuleAccess } from "../../../hooks/useModuleAccess";
import {
  extractEntityId,
  isOrgWideAttendanceViewer,
  getMonthGridMeta,
  buildMonthCoverageMap,
  toYmdFromParts,
} from "../../../utils/teamCalendarHelpers";
import "../../../styles/attendanceTheme.css";
import {
  Calendar,
  Clock,
  Users,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ShieldAlert,
  AlertTriangle,
  Filter,
} from "lucide-react";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function TeamCalendarPage() {
  const { user, loading: authLoading } = useAuth();
  const { can, isSuperAdmin } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");

  const canViewCalendar = Boolean(
    isSuperAdmin ||
      hasAnyCapability([
        "team_attendance:view",
        "attendance:team:view",
        "leave_calendar:view",
      ]) ||
      can("read", "team_attendance") ||
      can("read", "leaves")
  );

  const isOrgWideViewer = useMemo(
    () => isOrgWideAttendanceViewer({ isSuperAdmin, can, hasAnyCapability }),
    [isSuperAdmin, can, hasAnyCapability]
  );

  const canApprove = Boolean(
    isSuperAdmin ||
      hasAnyCapability([
        "pending_approvals:approve",
        "attendance_approvals:view",
      ]) ||
      can("approve", "leaves") ||
      can("update", "leaves")
  );

  const canViewShiftRoster = Boolean(
    isSuperAdmin ||
      hasAnyCapability(["shift_roster:view", "shifts:view"]) ||
      can("read", "shifts") ||
      can("read", "shift_assignments")
  );

  const now = useMemo(() => new Date(), []);
  const rawMonth = searchParams.get("month");
  const rawYear = searchParams.get("year");
  const monthParam = rawMonth !== null && rawMonth !== "" ? Number(rawMonth) : NaN;
  const yearParam = rawYear !== null && rawYear !== "" ? Number(rawYear) : NaN;
  const month =
    Number.isInteger(monthParam) && monthParam >= 0 && monthParam <= 11
      ? monthParam
      : now.getMonth();
  const year =
    Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100
      ? yearParam
      : now.getFullYear();

  const deptFilter = searchParams.get("dept") || "all";
  const typeFilter = searchParams.get("type") || "all";
  const statusFilter = searchParams.get("status") || "all";
  const focusOnly = searchParams.get("focus") === "1";

  const updateParam = useCallback(
    (key, value, defaultValue = "all") => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!value || value === defaultValue) next.delete(key);
          else next.set(key, String(value));
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const setMonthYear = useCallback(
    (nextMonth, nextYear) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("month", String(nextMonth));
          next.set("year", String(nextYear));
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const [employees, setEmployees] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [feedWarnings, setFeedWarnings] = useState([]);
  const [selectedDay, setSelectedDay] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);

  const fetchSeqRef = useRef(0);
  const lastFocusedDayRef = useRef(null);

  const { daysInMonth, leadingEmptyDays } = useMemo(
    () => getMonthGridMeta(month, year),
    [month, year]
  );

  const fetchCalendarData = useCallback(async () => {
    if (!isAttendanceLicensed || !canViewCalendar || authLoading || !user?.id) return;
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setFetchError("");
    setFeedWarnings([]);

    try {
      const startDate = toYmdFromParts(year, month, 1);
      const endDate = toYmdFromParts(year, month, daysInMonth);
      const warnings = [];

      const empFilter = isOrgWideViewer
        ? { is_active: true }
        : { is_active: true, reporting_manager: user.id };

      const [empRes, leaveRes, holRes, typeRes] = await Promise.all([
        axiosInstance.post("/populate/read/employees", {
          limit: 500,
          filter: empFilter,
          populateFields: {
            basicInfo: ["first_name", "last_name", "profile_image"],
            professionalInfo: ["designation", "department", "reporting_manager"],
          },
        }),
        axiosInstance
          .post("/populate/read/leaves", {
            filter: {
              startDate__lte: endDate,
              endDate__gte: startDate,
              status__in: ["Approved", "Pending"],
            },
            populate: ["employeeId", "leaveTypeId"],
            limit: 2000,
          })
          .catch(() => {
            warnings.push("leaves");
            return null;
          }),
        axiosInstance
          .post("/populate/read/holidays", {
            filter: { date__gte: startDate, date__lte: endDate },
            limit: 100,
          })
          .catch(() => {
            warnings.push("holidays");
            return null;
          }),
        axiosInstance
          .post("/populate/read/leave_types", { limit: 100 })
          .catch(() => null),
      ]);

      if (seq !== fetchSeqRef.current) return;

      setEmployees(empRes.data?.data || []);
      setLeaves(leaveRes?.data?.data || []);
      setHolidays(holRes?.data?.data || []);
      setLeaveTypes(typeRes?.data?.data || []);
      setFeedWarnings(warnings);
    } catch {
      if (seq !== fetchSeqRef.current) return;
      setFetchError("Unable to load team calendar right now. Check your connection and try again.");
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  }, [isAttendanceLicensed, canViewCalendar, authLoading, user?.id, isOrgWideViewer, year, month, daysInMonth]);

  useEffect(() => {
    if (!authLoading && isAttendanceLicensed && canViewCalendar) {
      fetchCalendarData();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, isAttendanceLicensed, canViewCalendar, fetchCalendarData]);

  const { dayMap, displayEmployees, totalTeam } = useMemo(
    () =>
      buildMonthCoverageMap({
        year,
        month,
        employees,
        leaves,
        holidays,
        currentUserId: user?.id,
        isOrgWide: isOrgWideViewer,
        deptFilter,
        typeFilter,
        statusFilter,
      }),
    [year, month, employees, leaves, holidays, user?.id, isOrgWideViewer, deptFilter, typeFilter, statusFilter]
  );

  const employeesMap = useMemo(
    () => new Map(displayEmployees.map((e) => [e.id, e])),
    [displayEmployees]
  );

  const leaveTypesMap = useMemo(() => {
    const map = new Map();
    (leaveTypes || []).forEach((lt) => {
      const id = extractEntityId(lt);
      if (id) map.set(id, lt);
    });
    return map;
  }, [leaveTypes]);

  const departments = useMemo(() => {
    const set = new Set();
    employees.forEach((e) => {
      const d =
        e?.department?.name ||
        e?.professionalInfo?.department?.name ||
        (typeof e?.department === "string" ? e.department : "") ||
        "Unassigned";
      if (d) set.add(d);
    });
    return ["all", ...Array.from(set)];
  }, [employees]);

  const summary = useMemo(() => {
    let lowCoverageDays = 0;
    let pendingDays = 0;
    let totalMatchingLeaves = 0;
    dayMap.forEach((cell) => {
      if (cell.isLowCoverage) lowCoverageDays += 1;
      if (cell.hasPending) pendingDays += 1;
      totalMatchingLeaves += cell.approved.length + cell.pending.length;
    });
    return { lowCoverageDays, pendingDays, totalMatchingLeaves };
  }, [dayMap]);

  const handleResolveApproval = useCallback(
    async (leave, nextStatus, comment = "") => {
      if (actionBusy) return false;
      setActionBusy(true);
      try {
        const lid = leave._id || leave.id;
        await axiosInstance.put(`/populate/update/leaves/${lid}`, {
          status: nextStatus,
          approverComment:
            comment ||
            (nextStatus === "Approved" ? "Approved from Team Calendar" : "Rejected from Team Calendar"),
        });
        toast.success(`Leave request ${nextStatus.toLowerCase()}`);
        await fetchCalendarData();
        return true;
      } catch (err) {
        const code = err?.response?.status;
        if (code === 423) {
          toast.error("This attendance period is locked for payroll and cannot be modified.");
        } else {
          toast.error(
            err?.response?.data?.error?.message ||
              err?.response?.data?.message ||
              "Unable to update leave request."
          );
        }
        await fetchCalendarData();
        return false;
      } finally {
        setActionBusy(false);
      }
    },
    [actionBusy, fetchCalendarData]
  );

  if (!authLoading && (!isAttendanceLicensed || !canViewCalendar)) {
    return (
      <div
        data-module="hr"
        data-attendance-theme="teal"
        className="h-full flex items-center justify-center bg-canvas text-ink p-4"
      >
        <div
          className="max-w-md rounded-xl border border-hairline bg-surface p-5 text-center space-y-3"
          style={{ boxShadow: "var(--att-shadow-sm)" }}
        >
          <ShieldAlert size={28} className="mx-auto" style={{ color: "var(--att-warning)" }} />
          <h1 className="text-[16px] leading-[1.25] font-semibold">
            {!isAttendanceLicensed
              ? "Attendance Module Not Enabled"
              : "Team Calendar Access Restricted"}
          </h1>
          <p className="text-[13px] leading-[1.45] text-ink-muted max-w-[65ch] mx-auto">
            {!isAttendanceLicensed
              ? "Your current workspace subscription does not include the Attendance module."
              : "Your role does not have permission to view team leave availability."}
          </p>
          <button
            type="button"
            onClick={() => navigate("/attendance")}
            className="att-tx att-press px-4 py-2 rounded-lg text-[12px] leading-[1.35] font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Go to My Attendance
          </button>
        </div>
      </div>
    );
  }

  const todayYmd = toYmdFromParts(now.getFullYear(), now.getMonth(), now.getDate());
  const selectedCoverage = selectedDay ? dayMap.get(selectedDay) || null : null;
  const hasActiveFilter =
    deptFilter !== "all" || typeFilter !== "all" || statusFilter !== "all" || focusOnly;

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="h-full flex flex-col gap-3 overflow-y-auto bg-canvas text-ink p-3 sm:p-4"
    >
      {/* Header — Clean & Minimal */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-hairline pb-3">
        <h1 className="text-[20px] leading-[1.25] font-semibold text-ink flex items-center gap-2 tracking-tight">
          <Calendar size={19} style={{ color: "var(--att-primary-600)" }} aria-hidden="true" />
          Team Calendar
        </h1>

        <nav aria-label="Related attendance views" className="flex items-center gap-4 text-[12px] leading-[1.35] font-medium text-ink-muted">
          <button
            type="button"
            onClick={() => navigate("/attendance/team")}
            className="att-tx hover:text-ink underline-offset-4 hover:underline cursor-pointer inline-flex items-center gap-1"
          >
            <Users size={13} aria-hidden="true" />
            Team Today
          </button>
          {canApprove && (
            <button
              type="button"
              onClick={() => navigate("/attendance/pending-approvals")}
              className="att-tx hover:text-ink underline-offset-4 hover:underline cursor-pointer inline-flex items-center gap-1"
            >
              <CheckSquare size={13} aria-hidden="true" />
              Pending Approvals
            </button>
          )}
          {canViewShiftRoster && (
            <button
              type="button"
              onClick={() => navigate("/attendance/shift-roster")}
              className="att-tx hover:text-ink underline-offset-4 hover:underline cursor-pointer inline-flex items-center gap-1"
            >
              <Clock size={13} aria-hidden="true" />
              Shift Roster
            </button>
          )}
        </nav>
      </header>

      {/* Degraded Feed Warning */}
      {feedWarnings.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-surface px-3 py-2 text-[12px] leading-[1.35]"
        >
          <span className="text-ink">
            Some calendar data ({feedWarnings.join(", ")}) could not be loaded. Availability counts may be incomplete.
          </span>
          <button
            type="button"
            onClick={fetchCalendarData}
            className="att-tx font-semibold underline cursor-pointer"
            style={{ color: "var(--att-primary-600)" }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Unified Operational Sheet */}
      <main
        className="rounded-xl border border-hairline bg-surface overflow-hidden flex flex-col"
        style={{ boxShadow: "var(--att-shadow-sm)" }}
      >
        {/* Primary Focus Bar + Month Navigator */}
        <div className="px-4 py-3 bg-surface-1 border-b border-hairline flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div aria-live="polite">
            <p className="text-[14px] leading-[1.45] font-semibold text-ink">
              {loading && employees.length === 0
                ? "Loading…"
                : fetchError
                ? "Unable to load calendar"
                : totalTeam === 0
                ? "No team members"
                : summary.lowCoverageDays > 0 || summary.pendingDays > 0
                ? `${summary.pendingDays} pending · ${summary.lowCoverageDays} low coverage`
                : `All clear · ${totalTeam} ${totalTeam === 1 ? "member" : "members"}`}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (month === 0) setMonthYear(11, year - 1);
                else setMonthYear(month - 1, year);
              }}
              aria-label="Previous month"
              className="att-tx p-1.5 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer"
            >
              <ChevronLeft size={15} aria-hidden="true" />
            </button>
            <span className="min-w-[130px] text-center text-[13px] leading-[1.35] font-semibold text-ink tabular-nums">
              {MONTH_NAMES[month]} {year}
            </span>
            <button
              type="button"
              onClick={() => {
                if (month === 11) setMonthYear(0, year + 1);
                else setMonthYear(month + 1, year);
              }}
              aria-label="Next month"
              className="att-tx p-1.5 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer"
            >
              <ChevronRight size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setMonthYear(now.getMonth(), now.getFullYear())}
              className="att-tx px-2.5 py-1.5 rounded-lg border border-hairline bg-surface text-[12px] leading-[1.35] font-semibold text-ink-muted hover:text-ink cursor-pointer"
            >
              Today
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="px-4 py-2.5 border-b border-hairline flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={focusOnly}
              onClick={() => updateParam("focus", focusOnly ? "" : "1", "")}
              className="att-tx att-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] leading-[1.35] font-semibold cursor-pointer"
              style={{
                background: focusOnly ? "var(--att-primary-600)" : "var(--att-surface)",
                color: focusOnly ? "#FFFFFF" : "var(--att-ink-muted)",
                border: focusOnly
                  ? "1px solid var(--att-primary-600)"
                  : "1px solid var(--att-border)",
              }}
            >
              <Filter size={12} aria-hidden="true" />
              Needs Review
            </button>

            {hasActiveFilter && summary.totalMatchingLeaves === 0 && totalTeam > 0 && !loading && (
              <span className="text-[12px] leading-[1.35] text-ink-muted">
                0 leaves match filters ·{" "}
                <button
                  type="button"
                  onClick={() => setSearchParams({ month: String(month), year: String(year) }, { replace: true })}
                  className="underline font-semibold cursor-pointer"
                  style={{ color: "var(--att-primary-600)" }}
                >
                  Clear filters
                </button>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="cal-dept" className="block text-[11px] leading-[1.35] font-semibold text-ink-muted mb-1">
                Department
              </label>
              <select
                id="cal-dept"
                value={deptFilter}
                onChange={(e) => updateParam("dept", e.target.value, "all")}
                className="px-2.5 py-1.5 text-[12px] leading-[1.35] rounded-lg border border-hairline bg-surface text-ink cursor-pointer"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d === "all" ? "All Departments" : d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cal-type" className="block text-[11px] leading-[1.35] font-semibold text-ink-muted mb-1">
                Leave Type
              </label>
              <select
                id="cal-type"
                value={typeFilter}
                onChange={(e) => updateParam("type", e.target.value, "all")}
                className="px-2.5 py-1.5 text-[12px] leading-[1.35] rounded-lg border border-hairline bg-surface text-ink cursor-pointer"
              >
                <option value="all">All Leave Types</option>
                {leaveTypes.map((lt) => {
                  const id = extractEntityId(lt);
                  return (
                    <option key={id} value={id}>
                      {lt.name}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label htmlFor="cal-status" className="block text-[11px] leading-[1.35] font-semibold text-ink-muted mb-1">
                Status
              </label>
              <select
                id="cal-status"
                value={statusFilter}
                onChange={(e) => updateParam("status", e.target.value, "all")}
                className="px-2.5 py-1.5 text-[12px] leading-[1.35] rounded-lg border border-hairline bg-surface text-ink cursor-pointer"
              >
                <option value="all">Approved &amp; Pending</option>
                <option value="Approved">Approved Only</option>
                <option value="Pending">Pending Only</option>
              </select>
            </div>

            <button
              type="button"
              onClick={fetchCalendarData}
              disabled={loading}
              aria-label="Refresh team calendar"
              className="att-tx att-press p-2 rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Grid Body */}
        {loading && employees.length === 0 ? (
          <div className="py-12 text-center text-[13px] leading-[1.45] text-ink-muted">
            Loading team calendar…
          </div>
        ) : fetchError ? (
          <div className="py-10 px-4 text-center space-y-2">
            <p className="text-[14px] leading-[1.45] font-semibold" style={{ color: "var(--att-error)" }}>
              Team Calendar Unavailable
            </p>
            <p className="text-[13px] leading-[1.45] text-ink-muted max-w-[65ch] mx-auto">
              {fetchError}
            </p>
            <button
              type="button"
              onClick={fetchCalendarData}
              className="att-tx att-press mt-1 px-3 py-1.5 rounded-lg text-[12px] leading-[1.35] font-semibold cursor-pointer"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              Retry
            </button>
          </div>
        ) : totalTeam === 0 ? (
          <div className="py-10 px-4 text-center space-y-2">
            <p className="text-[14px] leading-[1.45] font-semibold text-ink">
              No team members in scope
            </p>
            <p className="text-[13px] leading-[1.45] text-ink-muted max-w-[65ch] mx-auto">
              Assign direct reports or clear department filters to inspect team availability.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {/* Day Headers */}
            <div className="grid grid-cols-7 border-b border-hairline bg-surface-1 min-w-[560px]">
              {DAY_HEADERS.map((d) => (
                <div
                  key={d}
                  className="py-2 text-center text-[11px] leading-[1.35] font-semibold uppercase tracking-wider text-ink-muted"
                >
                  {d}
                </div>
              ))}
            </div>

            {/* 7-Col Fixed-Height 3-Row Cells */}
            <div className="grid grid-cols-7 auto-rows-[76px] sm:auto-rows-[92px] min-w-[560px]">
              {Array.from({ length: leadingEmptyDays }).map((_, i) => (
                <div
                  key={`empty-${i}`}
                  className="border-b border-r border-hairline bg-surface-1/30"
                  aria-hidden="true"
                />
              ))}

              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const cell = dayMap.get(day);
                const isToday = cell?.ymd === todayYmd;
                const isSelected = selectedDay === day;
                const dimmed = focusOnly && !cell?.hasPending && !cell?.isLowCoverage;

                return (
                  <button
                    key={day}
                    type="button"
                    data-cal-day={day}
                    onClick={() => {
                      lastFocusedDayRef.current = day;
                      setSelectedDay(day);
                    }}
                    title={`Available: ${cell?.availableCount ?? 0}/${cell?.totalTeam ?? 0} · Pending: ${cell?.pending.length ?? 0}`}
                    aria-label={`${day} ${MONTH_NAMES[month]} ${year}, Available ${cell?.availableCount ?? 0} of ${cell?.totalTeam ?? 0}, ${cell?.approved.length ?? 0} approved, ${cell?.pending.length ?? 0} pending${cell?.holiday ? `, Holiday ${cell.holiday.name}` : ""}`}
                    className={`att-tx p-1.5 sm:p-2 border-b border-r border-hairline text-left flex flex-col justify-between cursor-pointer transition-opacity hover:bg-surface-1/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] ${
                      dimmed ? "opacity-35" : "opacity-100"
                    } ${isSelected ? "bg-surface-1 ring-2 ring-inset ring-[var(--att-primary-600)]" : ""}`}
                  >
                    {/* Row 1: Date # + Low coverage dot */}
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span
                        className={`text-[12px] leading-[1.35] font-mono tabular-nums font-semibold ${
                          isToday
                            ? "px-1.5 py-0.2 rounded-full text-white"
                            : "text-ink"
                        }`}
                        style={isToday ? { background: "var(--att-primary-600)" } : undefined}
                      >
                        {day}
                      </span>
                      {cell?.isLowCoverage && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[10px] leading-[1.2] font-semibold"
                          style={{ color: "var(--att-warning)" }}
                          title="Low coverage"
                        >
                          <AlertTriangle size={11} aria-hidden="true" />
                        </span>
                      )}
                    </div>

                    {/* Row 2: Truncated Holiday strip */}
                    <div className="h-[16px] w-full overflow-hidden">
                      {cell?.holiday && (
                        <p className="text-[11px] leading-[1.35] font-medium text-ink-muted truncate">
                          {cell.holiday.name || "Holiday"}
                        </p>
                      )}
                    </div>

                    {/* Row 3: Daily Availability + Capped Leave Pills */}
                    <div className="flex items-center justify-between gap-1 overflow-hidden max-h-[22px]">
                      <div className="flex items-center gap-1 overflow-hidden">
                        {cell?.approved.length > 0 && (
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] leading-[1.2] font-mono tabular-nums font-semibold"
                            style={{
                              background: "var(--att-primary-600)",
                              color: "#FFFFFF",
                            }}
                          >
                            {cell.approved.length} Off
                          </span>
                        )}
                        {cell?.pending.length > 0 && (
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] leading-[1.2] font-mono tabular-nums font-semibold border border-dashed"
                            style={{
                              background: "var(--att-warning-bg)",
                              color: "var(--att-warning)",
                              borderColor: "var(--att-warning)",
                            }}
                          >
                            {cell.pending.length} Pend
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] leading-[1.2] font-mono tabular-nums text-ink-muted shrink-0">
                        {cell?.holiday
                          ? "Holiday"
                          : `${cell?.availableCount ?? 0}/${cell?.totalTeam ?? 0}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Day Coverage Drawer */}
      <DayCoverageDrawer
        dayCoverage={selectedCoverage}
        formattedDate={
          selectedDay ? `${selectedDay} ${MONTH_NAMES[month]} ${year}` : ""
        }
        employeesMap={employeesMap}
        leaveTypesMap={leaveTypesMap}
        canApprove={canApprove}
        actionBusy={actionBusy}
        hasPrevDay={selectedDay !== null && selectedDay > 1}
        hasNextDay={selectedDay !== null && selectedDay < daysInMonth}
        onPrevDay={() => setSelectedDay((d) => (d && d > 1 ? d - 1 : d))}
        onNextDay={() => setSelectedDay((d) => (d && d < daysInMonth ? d + 1 : d))}
        onResolveApproval={handleResolveApproval}
        onClose={() => {
          setSelectedDay(null);
          const dayToFocus = lastFocusedDayRef.current;
          requestAnimationFrame(() => {
            if (dayToFocus) {
              document.querySelector(`button[data-cal-day="${dayToFocus}"]`)?.focus();
            }
          });
        }}
      />
    </div>
  );
}
