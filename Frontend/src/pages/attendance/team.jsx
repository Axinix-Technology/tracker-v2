import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@providers/AuthProvider";
import axiosInstance from "@api/axiosInstance";
import ProfileImage from "@components/Common/ProfileImage";
import SearchableDropdown from "@components/Common/SearchableDropdown";
import { usePermissions } from "../../hooks/usePermissions";
import { useCapability } from "../../hooks/useCapability";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import { usePendingApprovals } from "@hooks/usePendingApprovals";
import "../../styles/attendanceTheme.css";
import {
  Users, Clock, CheckSquare, Search, RefreshCw, Calendar,
  CheckCircle, XCircle, AlertCircle, Check, ShieldAlert
} from "lucide-react";

const fmt12 = (d) => {
  if (!d) return "—";
  const s = String(d).trim();
  if (/^\d{2}:\d{2}(:\d{2})?/.test(s) && !s.includes("T")) {
    const dt = new Date(`1970-01-01T${s.slice(0, 8)}`);
    return isNaN(dt.getTime())
      ? "—"
      : dt.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        });
  }
  const dt = new Date(s);
  return isNaN(dt.getTime())
    ? "—"
    : dt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
};

const getLocalDateString = (d = new Date()) => {
  const date = new Date(d);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const resolveLabel = (val, fallback = "Unassigned") => {
  if (!val) return fallback;
  if (typeof val === "string") return val.trim() || fallback;
  if (typeof val === "object") return String(val.name || val.title || val.label || fallback).trim() || fallback;
  return String(val);
};

const PRIORITY_ORDER = {
  Absent: 0,
  Late: 1,
  "On Leave": 2,
  "Checked In": 3,
  "Completed Shift": 4,
  Holiday: 5,
};

export default function TeamAttendancePage() {
  const { user, loading: authLoading } = useAuth();
  const { can, isSuperAdmin } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const navigate = useNavigate();

  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");

  const canViewTeam = Boolean(
    isSuperAdmin ||
      hasAnyCapability(["team_attendance:view", "attendance:team:view"]) ||
      can("read", "team_attendance")
  );

  const canViewApprovals = Boolean(
    isSuperAdmin ||
      hasAnyCapability(["pending_approvals:view", "attendance_approvals:view", "pending_approvals:approve"]) ||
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

  const { pendingApprovals, hasMore: approvalsHasMore, fetchPendingApprovals } = usePendingApprovals(
    isAttendanceLicensed && canViewApprovals
  );

  const [teamPresence, setTeamPresence] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [truncated, setTruncated] = useState(false);
  const [todayHoliday, setTodayHoliday] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("exceptions"); // "exceptions" | "all" | "On Leave" | "Checked In"
  const [deptFilter, setDeptFilter] = useState("all");
  const searchRef = useRef(null);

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

  const fetchTeamPresence = useCallback(async () => {
    if (!isAttendanceLicensed || !canViewTeam || authLoading || !user?.id) return;
    setLoading(true);
    setFetchError("");
    try {
      const todayStr = getLocalDateString();
      const [empRes, attRes, holRes] = await Promise.all([
        axiosInstance.post("/populate/read/employees", {
          limit: 500,
          filter: { is_active: true },
          populateFields: {
            basicInfo: ["firstName", "lastName", "profileImage"],
            professionalInfo: ["designation", "department"],
          },
        }),
        axiosInstance.post("/populate/read/attendances", {
          limit: 500,
          filter: { date: todayStr },
        }),
        axiosInstance
          .post("/populate/read/holidays", {
            limit: 10,
            filter: { date: todayStr },
          })
          .catch(() => ({ data: { data: [] } })),
      ]);

      const employees = empRes.data?.data || [];
      setTruncated(employees.length >= 500);
      const holidayRow = (holRes.data?.data || [])[0] || null;
      setTodayHoliday(holidayRow);

      const attMap = new Map();
      (attRes.data?.data || []).forEach((a) => {
        const eid = String(a.employee_id ?? a.employee?._id ?? a.employee?.id ?? a.employee ?? "");
        if (eid) attMap.set(eid, a);
      });

      const merged = employees
        .map((emp) => {
          const eid = String(emp._id || emp.id || "");
          const att = attMap.get(eid);
          const ci = att?.checkIn || att?.check_in;
          const co = att?.checkOut || att?.check_out;
          const rawStatus = att?.status;
          const isLate = Boolean(att?.isLate ?? att?.is_late);

          let status = holidayRow ? "Holiday" : "Absent";
          if (rawStatus === "On Leave" || rawStatus === "Leave") status = "On Leave";
          else if (rawStatus === "WFH" || rawStatus === "Work From Home") status = "Checked In";
          else if (rawStatus === "Half Day" || rawStatus === "Present") status = isLate ? "Late" : "Checked In";
          else if (ci && !co) status = isLate ? "Late" : "Checked In";
          else if (ci && co) status = "Completed Shift";

          return {
            id: eid,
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
        .sort((a, b) => (PRIORITY_ORDER[a.status] ?? 9) - (PRIORITY_ORDER[b.status] ?? 9));

      setTeamPresence(merged);
    } catch {
      setFetchError("Unable to load team presence right now. Check your connection and try again.");
      setTeamPresence([]);
    } finally {
      setLoading(false);
    }
  }, [isAttendanceLicensed, canViewTeam, authLoading, user?.id]);

  useEffect(() => {
    if (!authLoading && isAttendanceLicensed && canViewTeam) {
      fetchTeamPresence();
      if (canViewApprovals) fetchPendingApprovals();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, isAttendanceLicensed, canViewTeam, canViewApprovals, fetchTeamPresence, fetchPendingApprovals]);

  const departments = useMemo(
    () => ["all", ...Array.from(new Set(teamPresence.map((p) => p.department).filter(Boolean)))],
    [teamPresence]
  );

  const counts = useMemo(() => {
    const absent = teamPresence.filter((p) => p.status === "Absent").length;
    const late = teamPresence.filter((p) => p.status === "Late").length;
    const onLeave = teamPresence.filter((p) => p.status === "On Leave").length;
    const checkedIn = teamPresence.filter((p) => p.status === "Checked In" || p.status === "Completed Shift").length;
    return { total: teamPresence.length, exceptions: absent + late, absent, late, onLeave, checkedIn };
  }, [teamPresence]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teamPresence.filter((m) => {
      if (statusFilter === "exceptions" && m.status !== "Absent" && m.status !== "Late") return false;
      if (statusFilter === "On Leave" && m.status !== "On Leave") return false;
      if (statusFilter === "Checked In" && m.status !== "Checked In" && m.status !== "Completed Shift") return false;
      if (deptFilter !== "all" && m.department !== deptFilter) return false;
      if (q && !`${m.firstName} ${m.lastName} ${m.designation} ${m.department}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [teamPresence, statusFilter, deptFilter, search]);

  if (!authLoading && (!isAttendanceLicensed || !canViewTeam)) {
    return (
      <div data-module="hr" data-attendance-theme="teal" className="h-full flex items-center justify-center bg-canvas text-ink p-4">
        <div className="max-w-md rounded-xl border border-hairline bg-surface p-5 text-center space-y-3" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <ShieldAlert size={28} className="mx-auto" style={{ color: "var(--att-warning)" }} />
          <h1 className="text-base font-semibold">
            {!isAttendanceLicensed ? "Attendance Module Not Enabled" : "Team Presence Access Restricted"}
          </h1>
          <p className="text-xs text-ink-muted max-w-[65ch] mx-auto">
            {!isAttendanceLicensed
              ? "Your current workspace subscription does not include the Attendance module. Contact your administrator to enable it."
              : "Your role is scoped to personal attendance. Use My Attendance to record punches and review your schedule."}
          </p>
          <button
            type="button"
            onClick={() => navigate("/attendance")}
            className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Go to My Attendance
          </button>
        </div>
      </div>
    );
  }

  return (
    <div data-module="hr" data-attendance-theme="teal" className="h-full flex flex-col gap-4 overflow-y-auto bg-canvas text-ink p-2 sm:p-4">
      {/* Header + 1-Click Route Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-hairline-soft pb-3">
        <div>
          <p className="lmx-page-eyebrow mb-0">MANAGER OPERATIONS</p>
          <h1 className="text-[19px] font-semibold text-ink flex items-center gap-2 tracking-tight">
            <Users size={19} style={{ color: "var(--module-hr)" }} />
            Team Live Presence
          </h1>
        </div>

        <nav aria-label="Attendance navigation" className="lmx-tab-bar flex items-center gap-1 p-1 rounded-xl">
          <button type="button" onClick={() => navigate("/attendance")} className="lmx-tab cursor-pointer">
            <Clock size={14} aria-hidden="true" />
            <span>My Attendance</span>
          </button>
          <button type="button" aria-current="page" className="lmx-tab lmx-tab-active cursor-pointer">
            <Users size={14} aria-hidden="true" />
            <span>My Team ({counts.total})</span>
          </button>
          {canViewApprovals && (
            <button type="button" onClick={() => navigate("/attendance/pending-approvals")} className="lmx-tab cursor-pointer">
              <CheckSquare size={14} aria-hidden="true" />
              <span>Approvals</span>
              {pendingApprovals.length > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold" style={{ background: "var(--module-hr-light)", color: "var(--module-hr)" }}>
                  {pendingApprovals.length}{approvalsHasMore ? "+" : ""}
                </span>
              )}
            </button>
          )}
          {canViewShiftRoster && (
            <button type="button" onClick={() => navigate("/attendance/shift-roster")} className="lmx-tab cursor-pointer">
              <Calendar size={14} aria-hidden="true" />
              <span>Shift Roster</span>
            </button>
          )}
        </nav>
      </div>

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
            onClick={fetchTeamPresence}
            disabled={loading}
            aria-label="Refresh team presence"
            title="Refresh team presence"
            className="att-tx att-press p-2 rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink-muted hover:text-ink cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Team Table (Exception-First, Zero Raw GPS) */}
      {loading ? (
        <div className="py-12 text-center text-xs text-ink-muted">Loading team presence…</div>
      ) : fetchError ? (
        <div className="rounded-xl border border-hairline bg-surface py-8 px-4 text-center space-y-2">
          <p className="text-sm font-semibold" style={{ color: "var(--att-error)" }}>Team Presence Unavailable</p>
          <p className="text-xs text-ink-muted max-w-[65ch] mx-auto">{fetchError}</p>
          <button
            type="button"
            onClick={fetchTeamPresence}
            className="att-tx att-press mt-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Retry
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hairline bg-surface py-8 px-4 text-center space-y-2">
          <p className="text-sm font-semibold text-ink">
            {statusFilter === "exceptions" && counts.exceptions === 0
              ? "All direct reports are checked in or on approved leave"
              : "No team members match your current filters"}
          </p>
          <p className="text-xs text-ink-muted max-w-[65ch] mx-auto">
            {statusFilter === "exceptions" && counts.exceptions === 0
              ? "Switch to All Direct Reports to inspect everyone's check-in times."
              : "Clear the search input or reset the department/status filter to view all team members."}
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter("all");
              setDeptFilter("all");
              setSearch("");
            }}
            className="att-tx att-press mt-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Show All Direct Reports ({counts.total})
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-hairline bg-surface overflow-hidden divide-y divide-hairline-soft" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <div className="hidden sm:grid grid-cols-[1.5fr_1.2fr_140px_100px_100px] px-4 py-2 bg-surface-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <span>Employee</span>
            <span>Role &amp; Department</span>
            <span>Status</span>
            <span className="text-right">Clock In</span>
            <span className="text-right">Clock Out</span>
          </div>
          {filtered.map((m, idx) => (
            <div
              key={m.id || idx}
              className="grid grid-cols-1 sm:grid-cols-[1.5fr_1.2fr_140px_100px_100px] items-center gap-2 px-4 py-2.5 hover:bg-surface-1/60"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ProfileImage profileImage={m.profileImage} firstName={m.firstName} lastName={m.lastName} px={30} />
                <span className="text-[13px] font-semibold text-ink truncate">{m.firstName} {m.lastName}</span>
              </div>
              <span className="text-xs text-ink-muted truncate">{m.designation} · {m.department}</span>
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      background:
                        m.status === "Absent"
                          ? "var(--att-error)"
                          : m.status === "Late"
                          ? "var(--att-warning)"
                          : m.status === "Checked In" || m.status === "Completed Shift"
                          ? "var(--att-primary-600)"
                          : "var(--att-border-strong)",
                    }}
                    aria-hidden="true"
                  />
                  {m.status}
                </span>
              </div>
              <div className="flex sm:contents items-center gap-4 text-xs font-mono tabular-nums text-ink">
                <span className="sm:text-right"><span className="sm:hidden text-ink-muted mr-1">In:</span>{m.checkIn ? fmt12(m.checkIn) : "—"}</span>
                <span className="sm:text-right"><span className="sm:hidden text-ink-muted mr-1">Out:</span>{m.checkOut ? fmt12(m.checkOut) : "—"}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
