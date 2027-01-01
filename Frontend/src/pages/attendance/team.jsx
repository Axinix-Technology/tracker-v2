import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@providers/AuthProvider";
import axiosInstance from "@api/axiosInstance";
import ProfileImage from "@components/Common/ProfileImage";
import MemberDayDrawer from "@components/Attendance/MemberDayDrawer";
import SearchableDropdown from "@components/Common/SearchableDropdown";
import { usePermissions } from "../../hooks/usePermissions";
import { useCapability } from "../../hooks/useCapability";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import { usePendingApprovals } from "@hooks/usePendingApprovals";
import {
  TEAM_PRIORITY_ORDER,
  toYmd,
  getYesterdayYmd,
  formatTime12,
  extractEntityId,
  isOrgWideAttendanceViewer,
  filterTeamEmployeesForViewer,
  resolveEmployeeShift,
  formatShiftWindow,
  isEmployeeWeekOff,
  resolveEmployeePolicy,
  resolveHolidayForEmployee,
  classifyTeamMemberPresence,
  formatSyncAge,
  isNudgeSnoozed,
  snoozeNudge,
} from "../../utils/teamTodayHelpers";
import "../../styles/attendanceTheme.css";
import {
  Users,
  Clock,
  CheckSquare,
  Search,
  RefreshCw,
  Calendar,
  Check,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Moon,
  CalendarOff,
  HelpCircle,
  ChevronRight,
  BellOff,
  X,
} from "lucide-react";

const STATUS_BADGE_META = {
  "Missed Shift": {
    icon: AlertTriangle,
    bg: "var(--att-error-bg)",
    color: "var(--att-error)",
  },
  Late: {
    icon: Clock,
    bg: "var(--att-warning-bg)",
    color: "var(--att-warning)",
  },
  "Not Punched Yet": {
    icon: Clock,
    bg: "var(--att-elevated)",
    color: "var(--att-ink-muted)",
  },
  "Status Unavailable": {
    icon: HelpCircle,
    bg: "var(--att-warning-bg)",
    color: "var(--att-warning)",
  },
  "Active Overnight": {
    icon: Moon,
    bg: "var(--att-primary-50)",
    color: "var(--att-primary-600)",
  },
  "Starts Later": {
    icon: Clock,
    bg: "var(--att-elevated)",
    color: "var(--att-ink-muted)",
  },
  "On Leave": {
    icon: CalendarOff,
    bg: "var(--att-elevated)",
    color: "var(--att-ink)",
  },
  "Checked In": {
    icon: CheckCircle2,
    bg: "var(--att-success-bg)",
    color: "var(--att-primary-600)",
  },
  "Completed Shift": {
    icon: CheckCircle2,
    bg: "var(--att-elevated)",
    color: "var(--att-ink-muted)",
  },
  "Holiday / Week Off": {
    icon: CalendarOff,
    bg: "var(--att-elevated)",
    color: "var(--att-ink-muted)",
  },
};

const VALID_STATUS_FILTERS = new Set(["exceptions", "all", "On Leave", "Checked In"]);

const resolveLabel = (val, fallback = "Unassigned") => {
  if (!val) return fallback;
  if (typeof val === "string") return val.trim() || fallback;
  if (typeof val === "object") {
    return String(val.name || val.title || val.label || fallback).trim() || fallback;
  }
  return String(val);
};

export default function TeamAttendancePage() {
  const { user, loading: authLoading } = useAuth();
  const { can, isSuperAdmin } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");

  const canViewTeam = Boolean(
    isSuperAdmin ||
    hasAnyCapability(["team_attendance:view", "attendance:team:view"]) ||
    can("read", "team_attendance")
  );

  const isOrgWideViewer = useMemo(
    () => isOrgWideAttendanceViewer({ isSuperAdmin, can, hasAnyCapability }),
    [isSuperAdmin, can, hasAnyCapability]
  );

  const canViewApprovals = Boolean(
    isSuperAdmin ||
    hasAnyCapability([
      "pending_approvals:view",
      "attendance_approvals:view",
      "pending_approvals:approve",
    ]) ||
    can("read", "pending_approvals") ||
    can("approve", "leaves") ||
    can("approve", "regularizations") ||
    can("approve", "wfh_requests") ||
    can("approve", "comp_off_requests") ||
    can("update", "leaves") ||
    can("update", "regularizations")
  );

  const canViewShiftRoster = Boolean(
    isSuperAdmin ||
    hasAnyCapability(["shift_roster:view", "shifts:view"]) ||
    can("read", "shifts") ||
    can("read", "shift_assignments")
  );

  const {
    pendingApprovals,
    hasMore: approvalsHasMore,
    error: approvalsError,
    actionBusy: approvalActionBusy,
    fetchPendingApprovals,
    resolveApproval,
  } = usePendingApprovals(isAttendanceLicensed && canViewApprovals);

  // URL-backed filters
  const urlStatus = searchParams.get("status");
  const statusFilter = VALID_STATUS_FILTERS.has(urlStatus) ? urlStatus : "exceptions";
  const deptFilter = searchParams.get("dept") || "all";
  const shiftFilter = searchParams.get("shift") || "all";
  const search = searchParams.get("q") || "";

  const updateFilterParam = useCallback(
    (key, value, defaultValue = "all") => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!value || value === defaultValue) next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const [teamPresence, setTeamPresence] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [feedWarnings, setFeedWarnings] = useState([]);
  const [truncated, setTruncated] = useState(false);
  const [todayHoliday, setTodayHoliday] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [syncTick, setSyncTick] = useState(0);
  const [selectedMemberId, setSelectedMemberId] = useState(null);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const [nudgeSnoozed, setNudgeSnoozed] = useState(() => isNudgeSnoozed(user?.id));

  const searchRef = useRef(null);
  const fetchSeqRef = useRef(0);
  const lastFocusedMemberIdRef = useRef(null);

  useEffect(() => {
    setNudgeSnoozed(isNudgeSnoozed(user?.id));
  }, [user?.id]);

  // Keyboard shortcut: Ctrl/Cmd + K focuses search
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Periodic tick to keep "Last synced Xm ago" accurate
  useEffect(() => {
    const timer = setInterval(() => setSyncTick((t) => t + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  const fetchTeamPresence = useCallback(async () => {
    if (!isAttendanceLicensed || !canViewTeam || authLoading || !user?.id) return;
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setFetchError("");
    setFeedWarnings([]);

    try {
      const now = new Date();
      const todayStr = toYmd(now);
      const yesterdayStr = getYesterdayYmd(now);

      const warnings = [];
      const empFilter = isOrgWideViewer
        ? { is_active: true }
        : { is_active: true, reporting_manager: user.id };

      const [
        empRes,
        todayAttRes,
        yesterdayAttRes,
        holRes,
        assignRes,
        shiftsRes,
        polRes,
        polAssignRes,
        approvedLeaveRes,
        approvedWfhRes,
      ] = await Promise.all([
        axiosInstance.post("/populate/read/employees", {
          limit: 500,
          filter: empFilter,
          populateFields: {
            basicInfo: ["first_name", "last_name", "profile_image"],
            professionalInfo: ["designation", "department", "reporting_manager"],
          },
        }),
        axiosInstance
          .post("/populate/read/attendances", {
            limit: 500,
            filter: { date: todayStr },
          })
          .catch(() => {
            warnings.push("attendance");
            return null;
          }),
        axiosInstance
          .post("/populate/read/attendances", {
            limit: 500,
            filter: { date: yesterdayStr },
          })
          .catch(() => null),
        axiosInstance
          .post("/populate/read/holidays", {
            limit: 20,
            filter: { date: todayStr },
          })
          .catch(() => {
            warnings.push("holidays");
            return null;
          }),
        axiosInstance
          .post("/populate/read/shift_assignments", {
            limit: 500,
            filter: { is_active: true },
          })
          .catch(() => {
            warnings.push("shifts");
            return null;
          }),
        axiosInstance
          .post("/populate/read/shifts", {
            limit: 100,
            filter: { is_active: true },
          })
          .catch(() => null),
        axiosInstance
          .post("/populate/read/attendance_policies", {
            limit: 50,
            filter: { status: 1 },
          })
          .catch(() => null),
        axiosInstance
          .post("/populate/read/policy_assignments", {
            limit: 500,
            filter: { is_active: true },
          })
          .catch(() => null),
        axiosInstance
          .post("/populate/read/leaves", {
            limit: 500,
            filter: { status: "Approved" },
          })
          .catch(() => null),
        axiosInstance
          .post("/populate/read/wfh_requests", {
            limit: 500,
            filter: { status: "Approved" },
          })
          .catch(() => null),
      ]);

      if (seq !== fetchSeqRef.current) return;

      const allEmployees = empRes.data?.data || [];
      setTruncated(allEmployees.length >= 500);
      const scopedEmployees = filterTeamEmployeesForViewer(
        allEmployees,
        user?.id,
        isOrgWideViewer
      );

      const holidaysList = holRes ? holRes.data?.data || [] : [];
      const orgWideHoliday =
        holidaysList.find(
          (h) =>
            !extractEntityId(h.branch ?? h.branch_id) &&
            (!Array.isArray(h.applicable_branches) || h.applicable_branches.length === 0)
        ) || null;
      setTodayHoliday(orgWideHoliday);
      setFeedWarnings(warnings);

      const todayAttMap = new Map();
      (todayAttRes?.data?.data || []).forEach((a) => {
        const eid = extractEntityId(a.employee_id ?? a.employeeId_id ?? a.employeeId ?? a.employee);
        if (eid) todayAttMap.set(eid, a);
      });

      const yesterdayAttMap = new Map();
      (yesterdayAttRes?.data?.data || []).forEach((a) => {
        const eid = extractEntityId(a.employee_id ?? a.employeeId_id ?? a.employeeId ?? a.employee);
        if (eid) yesterdayAttMap.set(eid, a);
      });

      const shiftsMap = new Map();
      (shiftsRes?.data?.data || []).forEach((s) => {
        const sid = extractEntityId(s);
        if (sid) shiftsMap.set(sid, s);
      });

      const policiesList = polRes?.data?.data || [];
      const policiesMap = new Map();
      policiesList.forEach((p) => {
        const pid = extractEntityId(p);
        if (pid) policiesMap.set(pid, p);
      });
      const defaultPolicy = policiesList[0] || null;
      const policyAssignments = polAssignRes?.data?.data || [];

      const approvedLeaveSet = new Set();
      (approvedLeaveRes?.data?.data || []).forEach((l) => {
        const start = String(l.startDate ?? l.start_date ?? "").slice(0, 10);
        const end = String(l.endDate ?? l.end_date ?? start).slice(0, 10);
        if (start && todayStr >= start && todayStr <= end) {
          const eid = extractEntityId(
            l.employeeId ?? l.employeeId_id ?? l.employee_id ?? l.employee
          );
          if (eid) approvedLeaveSet.add(eid);
        }
      });

      const approvedWfhSet = new Set();
      (approvedWfhRes?.data?.data || []).forEach((w) => {
        const start = String(w.startDate ?? w.start_date ?? "").slice(0, 10);
        const end = String(w.endDate ?? w.end_date ?? start).slice(0, 10);
        if (start && todayStr >= start && todayStr <= end) {
          const eid = extractEntityId(
            w.employeeId ?? w.employeeId_id ?? w.employee_id ?? w.employee
          );
          if (eid) approvedWfhSet.add(eid);
        }
      });

      const shiftAssignments = assignRes?.data?.data || [];
      const feedsDegraded = warnings.length > 0;

      const merged = scopedEmployees
        .map((emp) => {
          const eid = extractEntityId(emp);
          const shift = resolveEmployeeShift(eid, shiftAssignments, shiftsMap, todayStr);
          const empPolicy = resolveEmployeePolicy(
            eid,
            policyAssignments,
            policiesMap,
            defaultPolicy,
            todayStr
          );
          const empHoliday = resolveHolidayForEmployee(emp, holidaysList);
          const isWeekOff = isEmployeeWeekOff(now, empPolicy);
          const classification = classifyTeamMemberPresence({
            todayAttendance: todayAttMap.get(eid),
            yesterdayAttendance: yesterdayAttMap.get(eid),
            approvedLeave: approvedLeaveSet.has(eid),
            approvedWfh: approvedWfhSet.has(eid),
            shift,
            holiday: empHoliday,
            isWeekOff,
            feedsDegraded,
            now,
          });

          return {
            id: eid,
            firstName: emp.basicInfo?.first_name || emp.basicInfo?.firstName || emp.first_name || "Employee",
            lastName: emp.basicInfo?.last_name || emp.basicInfo?.lastName || emp.last_name || "",
            profileImage: emp.basicInfo?.profile_image || emp.basicInfo?.profileImage,
            designation: resolveLabel(
              emp.designation || emp.professionalInfo?.designation,
              "Unassigned"
            ),
            department: resolveLabel(
              emp.department || emp.professionalInfo?.department,
              "Unassigned"
            ),
            shift,
            shiftLabel: shift ? shift.name || "Assigned Shift" : "No shift assigned",
            ...classification,
            firstName: emp.basicInfo?.firstName || emp.first_name || "Employee",
            lastName: emp.basicInfo?.lastName || emp.last_name || "",
            profileImage: emp.profile_image || emp.basicInfo?.profileImage,
            designation: resolveLabel(emp.designation || emp.professionalInfo?.designation, "Unassigned"),
            department: resolveLabel(emp.department || emp.professionalInfo?.department, "Unassigned"),
            status,
            checkIn: ci || null,
            checkOut: co || null,
          };
        })
        .sort(
          (a, b) =>
            (TEAM_PRIORITY_ORDER[a.status] ?? 99) - (TEAM_PRIORITY_ORDER[b.status] ?? 99)
        );

      setTeamPresence(merged);
      setLastSyncedAt(Date.now());
    } catch {
      if (seq !== fetchSeqRef.current) return;
      setFetchError(
        "Unable to load team presence right now. Check your connection and try again."
      );
      setTeamPresence([]);
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  }, [isAttendanceLicensed, canViewTeam, authLoading, user?.id, isOrgWideViewer]);

  useEffect(() => {
    if (!authLoading && isAttendanceLicensed && canViewTeam) {
      fetchTeamPresence();
      if (canViewApprovals) fetchPendingApprovals();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [
    authLoading,
    isAttendanceLicensed,
    canViewTeam,
    canViewApprovals,
    fetchTeamPresence,
    fetchPendingApprovals,
  ]);

  // Auto-refresh on tab focus when data is older than 2 minutes
  useEffect(() => {
    const onFocus = () => {
      if (
        !document.hidden &&
        lastSyncedAt &&
        Date.now() - lastSyncedAt > 120000 &&
        canViewTeam
      ) {
        fetchTeamPresence();
        if (canViewApprovals) fetchPendingApprovals();
      }
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [lastSyncedAt, canViewTeam, canViewApprovals, fetchTeamPresence, fetchPendingApprovals]);

  // Map pending approvals by employee ID so rows and drawer stay in sync
  const pendingByEmployee = useMemo(() => {
    const map = new Map();
    (pendingApprovals || []).forEach((req) => {
      const eid = extractEntityId(req.employeeId ?? req.employeeId_id ?? req.employee);
      if (!eid) return;
      if (!map.has(eid)) map.set(eid, []);
      map.get(eid).push(req);
    });
    return map;
  }, [pendingApprovals]);

  const teamPendingCount = useMemo(() => {
    if (isOrgWideViewer) return pendingApprovals.length;
    const teamIds = new Set(teamPresence.map((m) => m.id));
    return pendingApprovals.filter((req) =>
      teamIds.has(extractEntityId(req.employeeId ?? req.employee))
    ).length;
  }, [pendingApprovals, teamPresence, isOrgWideViewer]);

  const departments = useMemo(
    () => ["all", ...Array.from(new Set(teamPresence.map((p) => p.department).filter(Boolean)))],
    [teamPresence]
  );

  const shifts = useMemo(
    () => ["all", ...Array.from(new Set(teamPresence.map((p) => p.shiftLabel).filter(Boolean)))],
    [teamPresence]
  );

  const counts = useMemo(() => {
    const exceptions = teamPresence.filter((p) => p.isException).length;
    const onLeave = teamPresence.filter((p) => p.status === "On Leave").length;
    const checkedIn = teamPresence.filter(
      (p) =>
        p.status === "Checked In" ||
        p.status === "Completed Shift" ||
        p.status === "Active Overnight"
    ).length;
    const offDuty = teamPresence.filter((p) => p.status === "Holiday / Week Off").length;
    return {
      total: teamPresence.length,
      exceptions,
      onLeave,
      checkedIn,
      offDuty,
    };
  }, [teamPresence]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teamPresence.filter((m) => {
      if (statusFilter === "exceptions" && !m.isException) return false;
      if (statusFilter === "On Leave" && m.status !== "On Leave") return false;
      if (
        statusFilter === "Checked In" &&
        m.status !== "Checked In" &&
        m.status !== "Completed Shift" &&
        m.status !== "Active Overnight"
      ) {
        return false;
      }
      if (deptFilter !== "all" && m.department !== deptFilter) return false;
      if (shiftFilter !== "all" && m.shiftLabel !== shiftFilter) return false;
      if (
        q &&
        !`${m.firstName} ${m.lastName} ${m.designation} ${m.department} ${m.shiftLabel} ${m.status}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [teamPresence, statusFilter, deptFilter, shiftFilter, search]);

  const selectedMember = useMemo(
    () => teamPresence.find((m) => m.id === selectedMemberId) || null,
    [teamPresence, selectedMemberId]
  );

  const syncLabel = useMemo(
    () => formatSyncAge(lastSyncedAt),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lastSyncedAt, syncTick]
  );

  if (!authLoading && (!isAttendanceLicensed || !canViewTeam)) {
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
              : "Team Presence Access Restricted"}
          </h1>
          <p className="text-[13px] leading-[1.45] text-ink-muted max-w-[65ch] mx-auto">
            {!isAttendanceLicensed
              ? "Your current workspace subscription does not include the Attendance module. Contact your administrator to enable it."
              : "Your role is scoped to personal attendance. Use My Attendance to record punches and review your schedule."}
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

  const allTeamOff =
    teamPresence.length > 0 && counts.offDuty === teamPresence.length && counts.checkedIn === 0;

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="h-full flex flex-col gap-3 overflow-y-auto bg-canvas text-ink p-3 sm:p-4"
    >
      {/* Header & Navigation */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-hairline pb-3">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-[11px] leading-[1.35] font-semibold uppercase tracking-wider text-ink-muted">
              Manager Operations
            </p>
            <span className="text-[11px] leading-[1.35] px-1.5 py-0.5 rounded border border-hairline bg-surface text-ink-muted">
              {isOrgWideViewer ? "Organisation Scope" : "Direct Reports"}
            </span>
          </div>
          <h1 className="text-[20px] leading-[1.25] font-semibold text-ink flex items-center gap-2 tracking-tight mt-0.5">
            <Users size={19} style={{ color: "var(--att-primary-600)" }} aria-hidden="true" />
            Team Today
          </h1>
        </div>

        <nav aria-label="Attendance navigation" className="lmx-tab-bar flex flex-wrap items-center gap-1 p-1 rounded-xl">
          <button type="button" onClick={() => navigate("/attendance")} className="lmx-tab cursor-pointer">
            <Clock size={14} aria-hidden="true" />
            <span>My Attendance</span>
          </button>
          <button type="button" aria-current="page" className="lmx-tab lmx-tab-active cursor-pointer">
            <Users size={14} aria-hidden="true" />
            <span>Team Today ({counts.total})</span>
          </button>
          {canViewApprovals && (
            <button
              type="button"
              onClick={() => navigate("/attendance/pending-approvals")}
              className="lmx-tab cursor-pointer"
            >
              <CheckSquare size={14} aria-hidden="true" />
              <span>Approvals</span>
              {pendingApprovals.length > 0 && (
                <span
                  className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] leading-[1.2] font-bold"
                  style={{ background: "var(--att-primary-50)", color: "var(--att-primary-600)" }}
                >
                  {pendingApprovals.length}
                  {approvalsHasMore ? "+" : ""}
                </span>
              )}
            </button>
          )}
          {canViewShiftRoster && (
            <button
              type="button"
              onClick={() => navigate("/attendance/shift-roster")}
              className="lmx-tab cursor-pointer"
            >
              <Calendar size={14} aria-hidden="true" />
              <span>Shift Roster</span>
            </button>
          )}
        </nav>
      </header>

      {/* Pending Approvals Nudge (Dismissible / Snoozable) */}
      {canViewApprovals && approvalsError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-surface px-3 py-2 text-[12px] leading-[1.35]"
        >
          <span className="text-ink-muted">
            Couldn&apos;t load pending approvals.
          </span>
          {todayHoliday && (
            <div className="rounded-lg border border-hairline bg-surface px-3 py-2 text-xs text-ink-muted">
              Today is a configured holiday: <strong className="text-ink">{todayHoliday.name}</strong>. Unpunched team members are marked as Holiday rather than Absent.
            </div>
          )}

          {truncated && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-ink">
              Showing the first 500 active employees. Use department filter or search to narrow results.
            </div>
          )}

          {/* Exception-First Filter Chips (Checkmark + 2px Border for Obvious Selection) */}
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter team by status">
            {[
              { id: "exceptions", label: `Needs Attention (${counts.exceptions})`, col: "var(--att-error)" },
              { id: "all", label: `All Direct Reports (${counts.total})`, col: "var(--att-primary-600)" },
              { id: "On Leave", label: `On Leave (${counts.onLeave})`, col: "var(--att-info)" },
              { id: "Checked In", label: `Checked In (${counts.checkedIn})`, col: "var(--att-success)" },
            ].map((chip) => {
              const selected = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id)}
                  aria-pressed={selected}
                  className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    background: selected ? "var(--module-hr-light)" : "var(--att-surface)",
                    color: selected ? "var(--module-hr)" : "var(--att-ink-muted)",
                    border: selected ? "2px solid var(--module-hr)" : "1px solid var(--att-border)",
                  }}
                >
                  {selected && <Check size={12} aria-hidden="true" />}
                  <span>{chip.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search & Department Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[220px] max-w-md">
              <label htmlFor="team-search" className="block text-[11px] font-semibold text-ink-muted mb-1">
                Search Team Members
              </label>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" aria-hidden="true" />
                <input
                  id="team-search"
                  ref={searchRef}
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, role, or department"
                  className="att-tx w-full pl-9 pr-12 py-1.5 text-xs rounded-lg border border-hairline bg-surface text-ink outline-none"
                />
                <kbd className="hidden sm:inline-block absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono rounded border border-hairline bg-surface-1 text-ink-muted pointer-events-none">
                  ⌘K
                </kbd>
              </div>
            </div>

            <div className="flex items-end gap-2">
              <div className="w-44">
                <label htmlFor="team-dept" className="block text-[11px] font-semibold text-ink-muted mb-1">
                  Department
                </label>
                <SearchableDropdown
                  id="team-dept"
                  size="sm"
                  ariaLabel="Department"
                  options={departments.map((d) => ({
                    value: d,
                    label: d === "all" ? "All Departments" : d,
                  }))}
                  value={deptFilter}
                  onChange={setDeptFilter}
                  placeholder="All Departments"
                  searchPlaceholder="Search departments..."
                />
              </div>
              <button
                type="button"
                onClick={fetchPendingApprovals}
                className="att-tx font-semibold underline cursor-pointer"
                style={{ color: "var(--att-primary-600)" }}
              >
                Retry
              </button>
            </div>
      )}

            {canViewApprovals &&
              !approvalsError &&
              teamPendingCount > 0 &&
              !nudgeDismissed &&
              !nudgeSnoozed && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-surface px-3 py-2"
                >
                  <div className="flex items-center gap-2 text-[13px] leading-[1.45]">
                    <CheckSquare size={15} style={{ color: "var(--att-primary-600)" }} aria-hidden="true" />
                    <span>
                      <strong className="font-semibold text-ink">
                        {teamPendingCount} pending {teamPendingCount === 1 ? "request" : "requests"}
                      </strong>{" "}
                      <span className="text-ink-muted">waiting for your decision. Click a member row or open the queue.</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[12px] leading-[1.35]">
                    <button
                      type="button"
                      onClick={() => navigate("/attendance/pending-approvals")}
                      className="att-tx att-press px-2.5 py-1 rounded-md font-semibold cursor-pointer"
                      style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                    >
                      Review Queue
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        snoozeNudge(user?.id, "today");
                        setNudgeSnoozed(true);
                      }}
                      className="att-tx px-2 py-1 rounded-md border border-hairline text-ink-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BellOff size={12} aria-hidden="true" />
                      Snooze Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        snoozeNudge(user?.id, "3days");
                        setNudgeSnoozed(true);
                      }}
                      className="att-tx px-2 py-1 rounded-md border border-hairline text-ink-muted hover:text-ink cursor-pointer"
                    >
                      3 days
                    </button>
                    <button
                      type="button"
                      aria-label="Dismiss pending approvals reminder"
                      onClick={() => setNudgeDismissed(true)}
                      className="att-tx p-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

            {/* Degraded Feed Warning */}
            {feedWarnings.length > 0 && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-surface px-3 py-2 text-[12px] leading-[1.35]"
              >
                <span className="text-ink">
                  Some attendance data ({feedWarnings.join(", ")}) could not be verified. Affected members show as{" "}
                  <strong>Status Unavailable</strong> instead of Missed Shift.
                </span>
                <button
                  type="button"
                  onClick={fetchTeamPresence}
                  className="att-tx font-semibold underline cursor-pointer"
                  style={{ color: "var(--att-primary-600)" }}
                >
                  Retry
                </button>
              </div>
            )}

            {/* Holiday / Non-Working Day Strip */}
            {(todayHoliday || allTeamOff) && (
              <div className="rounded-lg border border-hairline bg-surface px-3 py-2 text-[13px] leading-[1.45] text-ink-muted">
                Today is{" "}
                <strong className="text-ink">
                  {todayHoliday ? todayHoliday.name : "a scheduled weekly off"}
                </strong>
                . Unpunched team members are marked as Holiday / Week Off ({counts.checkedIn} checked in).
              </div>
            )}

            {truncated && (
              <div className="rounded-lg border border-hairline bg-surface px-3 py-2 text-[12px] leading-[1.35] text-ink-muted">
                Showing the first 500 active employees. Use Department, Shift, or Search to narrow results.
              </div>
            )}

            {/* Unified Operational Sheet (60% Surface, Zero Island Cards) */}
            <main
              className="rounded-xl border border-hairline bg-surface overflow-hidden flex flex-col"
              style={{ boxShadow: "var(--att-shadow-sm)" }}
            >
              {/* Primary Focus Bar + Fixed-Order Summary Pills */}
              <div className="px-4 py-3 bg-surface-1 border-b border-hairline flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div aria-live="polite">
                  <p className="text-[14px] leading-[1.45] font-semibold text-ink">
                    {loading && teamPresence.length === 0
                      ? "Checking team attendance…"
                      : fetchError
                        ? "Unable to load team presence"
                        : counts.total === 0
                          ? "No direct reports assigned to your team"
                          : counts.exceptions > 0
                            ? `${counts.exceptions} ${counts.exceptions === 1 ? "member needs" : "members need"} attention today`
                            : `All ${counts.total} team members are accounted for`}
                  </p>
                  <p className="text-[12px] leading-[1.35] text-ink-muted mt-0.5">
                    Click any row to inspect shift times, punches, or approve requests.
                  </p>
                </div>

                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="Filter team by attendance status"
                >
                  {[
                    { id: "exceptions", label: `Needs Attention (${counts.exceptions})` },
                    { id: "all", label: `All Team (${counts.total})` },
                    { id: "On Leave", label: `On Leave (${counts.onLeave})` },
                    { id: "Checked In", label: `Checked In (${counts.checkedIn})` },
                  ].map((chip) => {
                    const selected = statusFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => updateFilterParam("status", chip.id, "exceptions")}
                        aria-pressed={selected}
                        className="att-tx att-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] leading-[1.35] font-semibold cursor-pointer"
                        style={{
                          background: selected ? "var(--att-primary-600)" : "var(--att-surface)",
                          color: selected ? "#FFFFFF" : "var(--att-ink-muted)",
                          border: selected
                            ? "1px solid var(--att-primary-600)"
                            : "1px solid var(--att-border)",
                        }}
                      >
                        {selected && <Check size={12} aria-hidden="true" />}
                        <span>{chip.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Search, Department, Shift & Sync Controls */}
              <div className="px-4 py-2.5 border-b border-hairline flex flex-wrap items-end justify-between gap-3">
                <div className="flex-1 min-w-[220px] max-w-sm">
                  <label
                    htmlFor="team-search"
                    className="block text-[11px] leading-[1.35] font-semibold text-ink-muted mb-1"
                  >
                    Search team
                  </label>
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="team-search"
                      ref={searchRef}
                      type="search"
                      value={search}
                      onChange={(e) => updateFilterParam("q", e.target.value, "")}
                      placeholder="Search by name, role, shift, or status"
                      className="att-tx w-full pl-9 pr-12 py-1.5 text-[13px] leading-[1.45] rounded-lg border border-hairline bg-surface text-ink outline-none"
                    />
                    <kbd className="hidden sm:inline-block absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] leading-[1.2] font-mono rounded border border-hairline bg-surface-1 text-ink-muted pointer-events-none">
                      ⌘K
                    </kbd>
                  </div>
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label
                      htmlFor="team-dept"
                      className="block text-[11px] leading-[1.35] font-semibold text-ink-muted mb-1"
                    >
                      Department
                    </label>
                    <select
                      id="team-dept"
                      value={deptFilter}
                      onChange={(e) => updateFilterParam("dept", e.target.value, "all")}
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
                    <label
                      htmlFor="team-shift"
                      className="block text-[11px] leading-[1.35] font-semibold text-ink-muted mb-1"
                    >
                      Shift
                    </label>
                    <select
                      id="team-shift"
                      value={shiftFilter}
                      onChange={(e) => updateFilterParam("shift", e.target.value, "all")}
                      className="px-2.5 py-1.5 text-[12px] leading-[1.35] rounded-lg border border-hairline bg-surface text-ink cursor-pointer"
                    >
                      {shifts.map((s) => (
                        <option key={s} value={s}>
                          {s === "all" ? "All Shifts" : s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] leading-[1.35] text-ink-muted hidden sm:inline">
                      Synced {syncLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        fetchTeamPresence();
                        if (canViewApprovals) fetchPendingApprovals();
                      }}
                      disabled={loading}
                      aria-label="Refresh team presence"
                      title={`Last synced ${syncLabel}. Click to refresh.`}
                      className="att-tx att-press p-2 rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Table / States */}
              {loading && teamPresence.length === 0 ? (
                <div className="py-10 text-center text-[13px] leading-[1.45] text-ink-muted">
                  Loading team attendance…
                </div>
              ) : fetchError ? (
                <div className="py-10 px-4 text-center space-y-2">
                  <p className="text-[14px] leading-[1.45] font-semibold" style={{ color: "var(--att-error)" }}>
                    Team Presence Unavailable
                  </p>
                  <p className="text-[13px] leading-[1.45] text-ink-muted max-w-[65ch] mx-auto">
                    {fetchError}
                  </p>
                  <button
                    type="button"
                    onClick={fetchTeamPresence}
                    className="att-tx att-press mt-1 px-3 py-1.5 rounded-lg text-[12px] leading-[1.35] font-semibold cursor-pointer"
                    style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                  >
                    Retry
                  </button>
                </div>
              ) : counts.total === 0 ? (
                <div className="py-10 px-4 text-center space-y-2">
                  <p className="text-[14px] leading-[1.45] font-semibold text-ink">
                    No team members assigned yet
                  </p>
                  <p className="text-[13px] leading-[1.45] text-ink-muted max-w-[65ch] mx-auto">
                    Employees assigned to you as their reporting manager will appear here automatically.
                  </p>
                  {canViewShiftRoster && (
                    <button
                      type="button"
                      onClick={() => navigate("/attendance/shift-roster")}
                      className="att-tx att-press mt-1 px-3 py-1.5 rounded-lg text-[12px] leading-[1.35] font-semibold cursor-pointer"
                      style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                    >
                      Open Shift Roster
                    </button>
                  )}
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2">
                  <p className="text-[14px] leading-[1.45] font-semibold text-ink">
                    {statusFilter === "exceptions" && counts.exceptions === 0 && !search && deptFilter === "all" && shiftFilter === "all"
                      ? "Everyone on your team is accounted for"
                      : "No team members match your current filters"}
                  </p>
                  <p className="text-[13px] leading-[1.45] text-ink-muted max-w-[65ch] mx-auto">
                    {statusFilter === "exceptions" && counts.exceptions === 0 && !search && deptFilter === "all" && shiftFilter === "all"
                      ? "No missed shifts or late punches right now. Switch to All Team to inspect everyone's times."
                      : "Reset your search, department, shift, or status filter to view all team members."}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchParams({}, { replace: true });
                      if (statusFilter === "exceptions" && counts.exceptions === 0) {
                        updateFilterParam("status", "all", "exceptions");
                      }
                    }}
                    className="att-tx att-press mt-1 px-3 py-1.5 rounded-lg text-[12px] leading-[1.35] font-semibold cursor-pointer"
                    style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                  >
                    {statusFilter === "exceptions" && counts.exceptions === 0
                      ? `Show All Team (${counts.total})`
                      : "Reset Filters"}
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse" aria-label="Team attendance today">
                    <thead>
                      <tr className="border-b border-hairline bg-surface-1 text-[11px] leading-[1.35] font-semibold uppercase tracking-wider text-ink-muted">
                        <th scope="col" className="px-4 py-2">Employee</th>
                        <th scope="col" className="px-3 py-2 hidden md:table-cell">Shift</th>
                        <th scope="col" className="px-3 py-2">Status</th>
                        <th scope="col" className="px-3 py-2 text-right">Clock In</th>
                        <th scope="col" className="px-3 py-2 text-right hidden sm:table-cell">Clock Out</th>
                        <th scope="col" className="px-4 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {filtered.map((m) => {
                        const badge = STATUS_BADGE_META[m.status] || STATUS_BADGE_META["Not Punched Yet"];
                        const BadgeIcon = badge.icon;
                        const memberReqs = pendingByEmployee.get(m.id) || [];

                        return (
                          <tr
                            key={m.id}
                            data-member-row-id={m.id}
                            tabIndex={0}
                            role="button"
                            aria-label={`Inspect ${m.firstName} ${m.lastName}, ${m.status}${memberReqs.length > 0 ? `, ${memberReqs.length} pending request` : ""
                              }`}
                            onClick={() => {
                              lastFocusedMemberIdRef.current = m.id;
                              setSelectedMemberId(m.id);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                lastFocusedMemberIdRef.current = m.id;
                                setSelectedMemberId(m.id);
                              }
                            }}
                            className="att-tx hover:bg-surface-1/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] cursor-pointer"
                          >
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <ProfileImage
                                  profileImage={m.profileImage}
                                  firstName={m.firstName}
                                  lastName={m.lastName}
                                  px={30}
                                />
                                <div className="min-w-0">
                                  <p className="text-[13px] leading-[1.45] font-semibold text-ink truncate">
                                    {m.firstName} {m.lastName}
                                  </p>
                                  <p className="text-[11px] leading-[1.35] text-ink-muted truncate">
                                    {m.designation} · {m.department}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="px-3 py-2.5 hidden md:table-cell text-[12px] leading-[1.35] text-ink-muted">
                              {formatShiftWindow(m.shift)}
                            </td>

                            <td className="px-3 py-2.5">
                              <div className="flex flex-col items-start gap-0.5">
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] leading-[1.35] font-semibold"
                                  style={{ background: badge.bg, color: badge.color }}
                                >
                                  <BadgeIcon size={12} aria-hidden="true" />
                                  {m.status}
                                </span>
                                <span className="text-[11px] leading-[1.35] text-ink-muted">
                                  {m.statusDetail}
                                </span>
                              </div>
                            </td>

                            <td className="px-3 py-2.5 text-right text-[12px] leading-[1.35] font-mono tabular-nums text-ink">
                              {m.checkIn ? formatTime12(m.checkIn) : "—"}
                            </td>

                            <td className="px-3 py-2.5 text-right hidden sm:table-cell text-[12px] leading-[1.35] font-mono tabular-nums text-ink">
                              {m.checkOut ? formatTime12(m.checkOut) : "—"}
                            </td>

                            <td className="px-4 py-2.5 text-right">
                              <span className="inline-flex items-center gap-1 text-[12px] leading-[1.35] font-semibold text-ink-muted">
                                {memberReqs.length > 0 && (
                                  <span
                                    className="px-1.5 py-0.5 rounded text-[10px] leading-[1.2] font-bold"
                                    style={{
                                      background: "var(--att-primary-50)",
                                      color: "var(--att-primary-600)",
                                    }}
                                  >
                                    {memberReqs.length} pending
                                  </span>
                                )}
                                <ChevronRight size={14} aria-hidden="true" />
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </main>

            {/* Member Day Drawer */}
            <MemberDayDrawer
              member={selectedMember}
              memberRequests={selectedMember ? pendingByEmployee.get(selectedMember.id) || [] : []}
              canApprove={canViewApprovals}
              actionBusy={approvalActionBusy}
              onResolveApproval={async (reqItem, status, comment) => {
                const ok = await resolveApproval(reqItem, status, comment);
                if (ok) fetchTeamPresence();
                return ok;
              }}
              onClose={() => {
                setSelectedMemberId(null);
                const targetId = lastFocusedMemberIdRef.current;
                requestAnimationFrame(() => {
                  if (targetId) {
                    document.querySelector(`tr[data-member-row-id="${CSS.escape(String(targetId))}"]`)?.focus();
                  }
                });
              }}
            />
          </div>
          );
}
