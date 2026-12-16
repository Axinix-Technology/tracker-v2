import { useEffect, useState, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@providers/AuthProvider";
import { useNavigate } from "react-router-dom";
import { useGenericAPI } from "@hooks/useGenericAPI";
import { usePendingApprovals } from "@hooks/usePendingApprovals";
import axiosInstance from "@api/axiosInstance";
import toast from "react-hot-toast";
import ProfileImage from "@components/Common/ProfileImage";
import { getBrowserLocation } from "@utils/geolocation";
import { buildCheckInPayload, shouldRenderDayMetricsGrid } from "@utils/attendanceHelpers";
import {
  LogIn, LogOut, CheckCircle, XCircle,
  Clock, TrendingUp, Zap, ChevronLeft, ChevronRight, Plus, MapPin,
  Users, CheckSquare, Search, SlidersHorizontal, ArrowRight,
  ShieldCheck, AlertCircle, CalendarDays, Check, X, FileText,
  Activity, ExternalLink, RefreshCw, Send, Loader2
} from "lucide-react";

/* ════════════════════════════════
   HELPERS & DATE UTILITIES
   ════════════════════════════════ */
const fmt12 = (d) => {
  if (!d) return "—";
  const s = String(d).trim();
  if (/^\d{2}:\d{2}(:\d{2})?/.test(s) && !s.includes("T")) {
    return new Date(`1970-01-01T${s.slice(0, 8)}`).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
  }
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? s : dt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
};

const parseAttTime = (timeVal, dateVal) => {
  if (!timeVal) return null;
  const s = String(timeVal).trim();
  if (/^\d{2}:\d{2}(:\d{2})?/.test(s) && !s.includes("T")) {
    const day = dateVal ? String(dateVal).slice(0, 10) : getLocalDateString();
    const dt = new Date(`${day}T${s.slice(0, 8)}`);
    return isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? null : dt;
};

const fmtHM = (hrs) => {
  if (hrs == null || isNaN(hrs)) return "—";
  const totalMinutes = Math.round(Number(hrs) * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}H:${String(m).padStart(2, "0")}M`;
};

const getWeekDays = (offset = 0) => {
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1) + offset * 7);
  monday.setHours(0, 0, 0, 0);
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
};

const getDaysInMonth = (month, year) => {
  const date = new Date(year, month, 1);
  const days = [];
  while (date.getMonth() === month) {
    days.push(new Date(date));
    date.setDate(date.getDate() + 1);
  }
  return days;
};

const getLocalDateString = (d = new Date()) => {
  const date = new Date(d);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const isSameDay = (a, b) => {
  if (!a || !b) return false;
  const aStr = typeof a === "string" ? a.split("T")[0] : getLocalDateString(a);
  const bStr = typeof b === "string" ? b.split("T")[0] : getLocalDateString(b);
  return aStr === bStr;
};

const isToday = (d) => isSameDay(d, new Date());
const isFuture = (d) => new Date(d) > new Date() && !isToday(d);
const isWeekend = (d) => [0, 6].includes(new Date(d).getDay());

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DEFAULT_TARGET_HOURS = 8;

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

/* ════════════════════════════════
   CIRCULAR PROGRESS RING
   ════════════════════════════════ */
const Ring = ({ pct, size = 52, sw = 5, color }) => {
  const r = (size - sw) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)", flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={sw} className="text-hairline-soft" />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke={color} strokeWidth={sw}
        strokeDasharray={c} strokeDashoffset={c - (Math.min(pct, 100) / 100) * c}
        strokeLinecap="round"
        style={{ transition: "stroke-dashoffset .8s cubic-bezier(.4,0,.2,1)" }}
      />
    </svg>
  );
};

/* ════════════════════════════════
   MAIN ATTENDANCE HUB
   ════════════════════════════════ */
import { usePermissions } from "../../hooks/usePermissions";
import { useCapability } from "../../hooks/useCapability";

const AttendancePage = () => {
  const { user, loading: authLoading } = useAuth();
  const { can, isSuperAdmin } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const { read, create, update } = useGenericAPI();
  const navigate = useNavigate();

  // Active Control Center Tab: "my" | "team" | "approvals"
  const [activeTab, setActiveTab] = useState("my");

  // Dynamic capability resolution via Central CBAC Gateway
  const canPunchIn = can('create', 'attendances');
  const canPunchOut = can('update', 'attendances');

  const canViewTeam = Boolean(
    isSuperAdmin ||
    hasAnyCapability(['team_attendance:view', 'attendance:team:view']) ||
    can('read', 'team_attendance') ||
    user?.isManager === true ||
    user?.departmentHead === true ||
    user?.subordinatesCount > 0
  );

  const canViewApprovals = Boolean(
    isSuperAdmin ||
    hasAnyCapability(['pending_approvals:view', 'attendance_approvals:view', 'pending_approvals:approve']) ||
    can('read', 'pending_approvals') ||
    user?.isManager === true ||
    user?.departmentHead === true
  );

  // ── My Attendance States ──
  const [todayRec, setTodayRec]         = useState(null);
  const [records, setRecords]           = useState([]);
  const [pageLoading, setPageLoading]   = useState(true);
  const [actionBusy, setActionBusy]     = useState(false);
  const [now, setNow]                   = useState(new Date());

  // View settings states: Daywise is the default primary UX
  const [viewType, setViewType]         = useState("weekly"); // "daywise" | "weekly" | "monthly"
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth()); // 0-11
  const [selectedYear, setSelectedYear]   = useState(new Date().getFullYear());
  const [weekOffset, setWeekOffset]     = useState(0);
  const [selectedDayOffset, setSelectedDayOffset] = useState(0);

  // Drawer state for day details & self-service regularization
  const [detailDate, setDetailDate]     = useState(null);

  // ── Team Presence States ──
  const [teamPresence, setTeamPresence] = useState([]);
  const [teamLoading, setTeamLoading]   = useState(false);
  const [teamSearch, setTeamSearch]     = useState("");
  const [deptFilter, setDeptFilter]     = useState("all");

  // ── Approvals Queue States ──
  const [selectedApproval, setSelectedApproval] = useState(null);
  const [targetHours, setTargetHours] = useState(DEFAULT_TARGET_HOURS);
  const TARGET = targetHours;

  useEffect(() => {
    axiosInstance.post('/populate/read/attendance_policies', { limit: 1, filter: { status: 1 } })
      .then((res) => {
        const pol = res.data?.data?.[0];
        if (pol?.full_day_threshold_hours) setTargetHours(Number(pol.full_day_threshold_hours));
      })
      .catch(() => {});
  }, []);

  const {
    pendingApprovals,
    loading: approvalsLoading,
    actionBusy: approvalActionBusy,
    fetchPendingApprovals,
    resolveApproval,
  } = usePendingApprovals(canViewTeam);

  /* Clock ticking */
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  /* Active hours calculator */
  const activeHours = useMemo(() => {
    if (!todayRec?.checkIn) return 0;
    if (todayRec.punches && todayRec.punches.length > 0) {
      let totalMs = 0;
      todayRec.punches.forEach(p => {
        const start = parseAttTime(p.checkIn, todayRec.date);
        const end = p.checkOut ? parseAttTime(p.checkOut, todayRec.date) : now;
        if (start && end) totalMs += Math.max(0, end - start);
      });
      return totalMs / 3_600_000;
    }
    const start = parseAttTime(todayRec.checkIn, todayRec.date);
    const end = todayRec.checkOut ? parseAttTime(todayRec.checkOut, todayRec.date) : now;
    if (!start || !end) return 0;
    return Math.max(0, (end - start) / 3_600_000);
  }, [todayRec, now]);

  // Determine active view days list
  const activeDaysList = useMemo(() => {
    if (viewType === "monthly") {
      return getDaysInMonth(selectedMonth, selectedYear);
    } else if (viewType === "weekly") {
      return getWeekDays(weekOffset);
    } else {
      const targetDay = new Date();
      targetDay.setDate(targetDay.getDate() + selectedDayOffset);
      return [targetDay];
    }
  }, [viewType, selectedMonth, selectedYear, weekOffset, selectedDayOffset]);

const normalizeAttendance = (r) => {
  if (!r) return null;
  return {
    ...r,
    _id: r._id ?? r.id,
    id: r.id ?? r._id,
    checkIn: r.checkIn ?? r.check_in ?? null,
    checkOut: r.checkOut ?? r.check_out ?? null,
    workHours: r.workHours ?? r.work_hours ?? 0,
    overtimeHours: r.overtimeHours ?? r.overtime_hours ?? 0,
    employee: r.employee ?? r.employee_id ?? null,
    employeeId: r.employee_id ?? r.employee?._id ?? r.employee?.id ?? r.employee ?? null,
  };
};

/* Fetch today's personal record (only needed when viewing a past/future range without today) */
  const fetchTodayRecord = useCallback(async () => {
    if (!user?.id) return;
    try {
      const todayStr = getLocalDateString();
      const res = await axiosInstance.post('/populate/read/attendances', {
        filter: {
          employee: user.id,
          date: todayStr,
        },
        limit: 1,
      });
      const recs = (res?.data?.data || []).map(normalizeAttendance);
      setTodayRec(recs.length > 0 ? recs[0] : null);
    } catch (e) {
      console.error(e);
    }
  }, [user?.id]);

  /* Fetch range records for personal calendar (and derive todayRec when today is in range) */
  const fetchAll = useCallback(async () => {
    if (!user?.id) return;
    try {
      const days = activeDaysList;
      const startLocalDate = getLocalDateString(days[0]);
      const endLocalDate = getLocalDateString(days[days.length - 1]);
      const todayStr = getLocalDateString();

      const res = await axiosInstance.post('/populate/read/attendances', {
        filter: {
          employee: user.id,
          date__gte: startLocalDate,
          date__lte: endLocalDate,
        },
      });
      const list = (res?.data?.data || []).map(normalizeAttendance);
      setRecords(list);

      if (todayStr >= startLocalDate && todayStr <= endLocalDate) {
        const match = list.find((r) => String(r.date || '').slice(0, 10) === todayStr) || null;
        setTodayRec(match);
      } else {
        fetchTodayRecord();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setPageLoading(false);
    }
  }, [user?.id, activeDaysList, fetchTodayRecord]);

  /* Fetch Team Live Presence */
  const fetchTeamPresence = useCallback(async () => {
    if (!canViewTeam) return;
    try {
      setTeamLoading(true);
      const todayStr = getLocalDateString();
      const [attRes, empRes] = await Promise.all([
        axiosInstance.post('/populate/read/attendances', {
          filter: {
            date: todayStr,
          },
          populateFields: {
            employee: 'first_name,last_name,username,email'
          },
          limit: 500
        }),
        axiosInstance.post('/populate/read/employees', {
          populate: ['basicInfo', 'professionalInfo', 'department', 'designation'],
          filter: { is_active: true },
          limit: 500
        })
      ]);

      const attendances = (attRes.data?.data || []).map(normalizeAttendance);
      const allEmployees = empRes.data?.data || [];

      const attMap = {};
      attendances.forEach(a => {
        const empId = a.employeeId || a.employee?._id || a.employee?.id || a.employee;
        if (empId) attMap[String(empId)] = a;
      });

      const presenceList = allEmployees.map(emp => {
        const empId = emp._id ?? emp.id;
        const att = attMap[String(empId)];
        const hasIn = Boolean(att?.checkIn);
        const hasOut = Boolean(att?.checkOut);
        const isOnline = hasIn && !hasOut;
        const isLeave = att?.status === 'Leave';

        let status = 'Absent';
        if (isLeave) status = 'On Leave';
        else if (isOnline) status = 'Checked In';
        else if (hasIn && hasOut) status = 'Completed Shift';

        const firstName = emp.basicInfo?.firstName || emp.firstName || emp.first_name || emp.username || emp.email?.split('@')[0] || 'Employee';
        const lastName = emp.basicInfo?.lastName || emp.lastName || emp.last_name || '';
        const profileImage = emp.basicInfo?.profileImage || emp.profileImage || emp.profile_image || null;

        return {
          _id: emp._id,
          employee: emp,
          firstName,
          lastName,
          profileImage,
          attendance: att,
          status,
          checkIn: att?.checkIn,
          checkOut: att?.checkOut,
          workHours: att?.workHours,
          department: emp.department?.name || emp.professionalInfo?.department?.name || emp.professionalInfo?.department || 'General',
          designation: emp.designation?.title || emp.designation?.name || emp.professionalInfo?.designation?.title || emp.professionalInfo?.designation || 'Staff'
        };
      });

      setTeamPresence(presenceList);
    } catch (e) {
      console.error('Failed to fetch team presence', e);
    } finally {
      setTeamLoading(false);
    }
  }, [canViewTeam]);

  useEffect(() => {
    if (!user?.id || authLoading) return;
    fetchAll();
  }, [user?.id, authLoading, fetchAll]);

  useEffect(() => {
    if (!user?.id || authLoading || !canViewTeam) return;
    fetchTeamPresence();
    fetchPendingApprovals();
  }, [user?.id, authLoading, canViewTeam, fetchTeamPresence, fetchPendingApprovals]);

  /* Check in handler */
  const handleCheckIn = async () => {
    if (!user || actionBusy) return;
    setActionBusy(true);
    try {
      const locRes = await getBrowserLocation().catch(() => ({ status: 'DENIED', location: null }));
      const todayStr = getLocalDateString();
      const checkInBody = buildCheckInPayload({
        employee: user.id,
        date: todayStr,
        status: "Present",
        locRes,
      });
      let existingId = todayRec?._id || todayRec?.id;

      if (!existingId) {
        const lookup = await axiosInstance.post('/populate/read/attendances', {
          filter: { employee: user.id, date: todayStr },
          limit: 1,
        });
        const found = lookup?.data?.data?.[0];
        existingId = found?._id || found?.id || null;
      }

      if (existingId) {
        await update('attendances', existingId, {
          punchAction: checkInBody.punchAction,
          status: checkInBody.status,
          ...(checkInBody.location ? { location: checkInBody.location } : {}),
        }, "Checked in!");
      } else {
        await create('attendances', checkInBody, "Checked in!");
      }
      await fetchTodayRecord();
      await fetchAll();
      if (canViewTeam) fetchTeamPresence();
    } catch (e) {
      console.error(e);
    } finally {
      setActionBusy(false);
    }
  };

  /* Check out handler */
  const handleCheckOut = async () => {
    if (!todayRec || actionBusy) return;
    setActionBusy(true);
    try {
      const locRes = await getBrowserLocation().catch(() => ({ location: null }));
      const loc = locRes?.location || {};

      await update('attendances', todayRec._id || todayRec.id, {
        punchAction: "check_out",
        ...(loc?.latitude != null ? { location: loc } : {}),
      }, "Checked out!");
      await fetchTodayRecord();
      await fetchAll();
      if (canViewTeam) fetchTeamPresence();
    } catch (e) {
      console.error(e);
    } finally {
      setActionBusy(false);
    }
  };

  /* Handle Quick Approval / Rejection */
  const handleQuickApproval = async (reqItem, status, comment = "") => {
    const ok = await resolveApproval(reqItem, status, comment);
    if (ok) setSelectedApproval(null);
  };

  /* Stats calculation for personal view */
  const presentDays = useMemo(() => {
    return records.filter((r) => r.status === "Present" || r.checkIn).length;
  }, [records]);

  const totalHrs = useMemo(() => {
    return records.reduce((acc, r) => {
      if (!r.checkIn) return acc;
      if (isSameDay(r.date, new Date())) {
        if (r.punches && r.punches.length > 0) {
          let totalMs = 0;
          r.punches.forEach(p => {
            const start = parseAttTime(p.checkIn, r.date);
            const end = p.checkOut ? parseAttTime(p.checkOut, r.date) : new Date();
            if (start && end) totalMs += Math.max(0, end - start);
          });
          return acc + totalMs / 3_600_000;
        }
        const start = parseAttTime(r.checkIn, r.date);
        const end = r.checkOut ? parseAttTime(r.checkOut, r.date) : new Date();
        return acc + (start && end ? Math.max(0, (end - start) / 3_600_000) : 0);
      }
      if (typeof r.workHours === 'number') return acc + r.workHours;
      const start = parseAttTime(r.checkIn, r.date);
      const end = r.checkOut ? parseAttTime(r.checkOut, r.date) : start;
      return acc + (start && end ? Math.max(0, (end - start) / 3_600_000) : 0);
    }, 0);
  }, [records]);

  const workDaysPassed = useMemo(() => {
    return activeDaysList.filter((d) => !isFuture(d) && !isWeekend(d)).length;
  }, [activeDaysList]);

  const attendRate = workDaysPassed > 0 ? Math.round((presentDays / workDaysPassed) * 100) : 0;

  const getDayRec = (d) => records.find((r) => isSameDay(r.date, d));

  const getDayHrs = (d) => {
    const r = getDayRec(d);
    if (!r?.checkIn) return null;
    if (isToday(d)) {
      if (r.punches && r.punches.length > 0) {
        let totalMs = 0;
        r.punches.forEach(p => {
          const start = parseAttTime(p.checkIn, r.date);
          const end = p.checkOut ? parseAttTime(p.checkOut, r.date) : new Date();
          if (start && end) totalMs += Math.max(0, end - start);
        });
        return totalMs / 3_600_000;
      }
      const start = parseAttTime(r.checkIn, r.date);
      const end = r.checkOut ? parseAttTime(r.checkOut, r.date) : new Date();
      return start && end ? Math.max(0, (end - start) / 3_600_000) : 0;
    }
    if (typeof r.workHours === 'number') return r.workHours;
    const start = parseAttTime(r.checkIn, r.date);
    const end = r.checkOut ? parseAttTime(r.checkOut, r.date) : start;
    return start && end ? Math.max(0, (end - start) / 3_600_000) : 0;
  };

  const dayStatus = (d) => {
    const r = getDayRec(d);
    if (r && r.status === "Leave") return "leave";
    if (isFuture(d))  return "future";
    if (isWeekend(d)) return "weekend";
    if (!r)            return "absent";
    if (r.checkIn)    return "present";
    return "absent";
  };

  const STATUS = {
    present: { bg: "bg-[var(--tracker-success-light)] text-[var(--tracker-success)]", label: "Present" },
    absent:  { bg: "bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]", label: "Absent" },
    leave:   { bg: "bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]", label: "Leave" },
    weekend: { bg: "bg-surface-2 text-ink-muted", label: "Weekend" },
    future:  { bg: "bg-transparent text-ink-subtle border border-dashed border-hairline", label: "Upcoming" },
  };

  const isCurrentlyCheckedIn = Boolean(
    todayRec &&
    todayRec.checkIn &&
    (todayRec.punches && todayRec.punches.length > 0
      ? !todayRec.punches[todayRec.punches.length - 1].checkOut
      : !todayRec.checkOut)
  );

  const hasIn  = Boolean(todayRec?.checkIn);
  const hasOut = Boolean(todayRec?.checkOut);
  const pct    = Math.min((activeHours / TARGET) * 100, 100);
  const ringColor = pct >= 100 ? "var(--tracker-success)" : pct >= 60 ? "var(--module-hr)" : "var(--tracker-ink-subtle)";

  /* Date formatting labels */
  const monthNameLabel = `${MONTH_NAMES[selectedMonth]} ${selectedYear}`;
  
  const weekLabel = () => {
    const days = getWeekDays(weekOffset);
    const mon = days[0];
    const sat = days[5];
    return `${mon.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${sat.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  };

  const dayLabel = () => {
    const targetDay = new Date();
    targetDay.setDate(targetDay.getDate() + selectedDayOffset);
    return targetDay.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  };

  // ── Team Presence Filtered List ──
  const departments = useMemo(() => {
    const depts = new Set(teamPresence.map(p => p.department).filter(Boolean));
    return ["all", ...Array.from(depts)];
  }, [teamPresence]);

  const filteredTeamPresence = useMemo(() => {
    return teamPresence.filter(p => {
      const matchesSearch = !teamSearch || 
        `${p.firstName || ""} ${p.lastName || ""}`.toLowerCase().includes(teamSearch.toLowerCase()) ||
        p.designation.toLowerCase().includes(teamSearch.toLowerCase());
      const matchesDept = deptFilter === "all" || p.department === deptFilter;
      return matchesSearch && matchesDept;
    });
  }, [teamPresence, teamSearch, deptFilter]);

  const checkedInCount = teamPresence.filter(p => p.status === 'Checked In').length;
  const onLeaveCount = teamPresence.filter(p => p.status === 'On Leave').length;
  const absentCount = teamPresence.filter(p => p.status === 'Absent').length;

  if (pageLoading) return (
    <div className="flex items-center justify-center h-full bg-canvas text-ink py-20">
      <div className="h-8 w-8 border-4 border-hairline border-t-[var(--module-hr)] rounded-full animate-spin" />
    </div>
  );

  const detailRecord = detailDate ? getDayRec(detailDate) : null;

  return (
    <div data-module="hr" className="h-full flex flex-col gap-4 overflow-y-auto bg-canvas text-ink p-1 sm:p-2">
      
      {/* ─── CONTROL CENTER HEADER & SEGMENTED TABS ─── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-hairline-soft pb-3">
        <div>
          <p className="lmx-page-eyebrow mb-0">HUMAN RESOURCES</p>
          <h1 className="text-[19px] font-semibold text-ink flex items-center gap-2 tracking-tight">
            <Clock size={19} className="text-[var(--module-hr)]" />
            Attendance Control Center
          </h1>
        </div>

        {/* Tab Navigation (Context-Aware Persona Routing) */}
        <div className="lmx-tab-bar">
          <button
            onClick={() => setActiveTab("my")}
            className={`lmx-tab ${activeTab === "my" ? "lmx-tab-active" : ""}`}
          >
            <Clock size={13} />
            My Attendance
          </button>

          {canViewTeam && (
            <button
              onClick={() => setActiveTab("team")}
              className={`lmx-tab ${activeTab === "team" ? "lmx-tab-active" : ""}`}
            >
              <Users size={13} />
              Team Live Presence
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-[var(--module-hr-light)] text-[var(--module-hr)] font-bold">
                {teamPresence.length}
              </span>
            </button>
          )}

          {canViewApprovals && (
            <button
              onClick={() => setActiveTab("approvals")}
              className={`lmx-tab ${activeTab === "approvals" ? "lmx-tab-active" : ""}`}
            >
              <CheckSquare size={13} />
              Approvals Queue
              {pendingApprovals.length > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)] font-bold">
                  {pendingApprovals.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          TAB 1: MY ATTENDANCE (Individual Employee Self-Service)
          ══════════════════════════════════════════════════════════════════ */}
      {activeTab === "my" && (
        <div className="space-y-5">
          {/* ─── TODAY LIVE PUNCH BAR (Unified Canvas) ─── */}
          <div className="pb-5 border-b border-hairline-soft">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <Clock className="h-4.5 w-4.5 text-[var(--module-hr)]" />
                <span className="text-[15px] font-semibold text-ink leading-tight">Today</span>
                {isCurrentlyCheckedIn && (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                )}
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${hasIn ? 'bg-[var(--tracker-success-light)] text-[var(--tracker-success)]' : 'bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]'}`}>
                  {hasIn ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                  {hasIn ? "Present" : "Not Checked In"}
                </span>
              </div>
              {todayRec?.punches?.length > 0 && (
                <span className="text-[11px] text-ink-subtle font-medium">
                  {todayRec.punches.length} punch {todayRec.punches.length === 1 ? "session" : "sessions"} logged
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-6 sm:gap-8">
                {/* Check In */}
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-surface-1 flex items-center justify-center text-emerald-600 dark:text-emerald-400 border border-hairline-soft">
                    <LogIn className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11.5px] text-ink-subtle mb-0.5 font-medium">Check In</p>
                    <p className={`text-[15px] font-semibold tabular-nums leading-none ${hasIn ? 'text-ink' : 'text-ink-subtle'}`}>
                      {hasIn ? fmt12(todayRec.checkIn) : "--:--"}
                    </p>
                  </div>
                </div>

                {/* Check Out */}
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-surface-1 flex items-center justify-center text-amber-600 dark:text-amber-400 border border-hairline-soft">
                    <LogOut className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11.5px] text-ink-subtle mb-0.5 font-medium">Check Out</p>
                    <p className={`text-[15px] font-semibold tabular-nums leading-none ${hasOut ? 'text-ink' : 'text-ink-subtle'}`}>
                      {hasOut ? fmt12(todayRec.checkOut) : "--:--"}
                    </p>
                  </div>
                </div>

                {/* Hours Ring */}
                <div className="flex items-center gap-3">
                  <div className="relative inline-flex items-center justify-center">
                    <Ring pct={pct} size={44} sw={4} color={ringColor} />
                    <span className="absolute text-[11px] font-bold text-ink">
                      {Math.floor(activeHours)}H
                    </span>
                  </div>
                  <div>
                    <p className="text-[11.5px] text-ink-subtle mb-0.5 font-medium">Active Logged</p>
                    <p className="text-[15px] font-semibold text-ink leading-none">{fmtHM(activeHours)}</p>
                  </div>
                </div>
              </div>

              {/* Check-In / Check-Out Action Button (ABAC Gated) */}
              <div className="flex items-center gap-2">
                {!hasIn ? (
                  canPunchIn ? (
                    <button
                      onClick={handleCheckIn}
                      disabled={actionBusy}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      {actionBusy ? <Loader2 size={15} className="animate-spin" /> : <LogIn size={15} />}
                      Clock In
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-surface-2 text-ink-muted">
                      Clock-in managed by Admin
                    </span>
                  )
                ) : isCurrentlyCheckedIn ? (
                  canPunchOut ? (
                    <button
                      onClick={handleCheckOut}
                      disabled={actionBusy}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13px] font-semibold bg-amber-600 hover:bg-amber-700 text-white transition-all shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      {actionBusy ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />}
                      Clock Out
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-surface-2 text-ink-muted">
                      Shift in progress
                    </span>
                  )
                ) : canPunchIn ? (
                  <button
                    onClick={handleCheckIn}
                    disabled={actionBusy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {actionBusy ? <Loader2 size={15} className="animate-spin" /> : <LogIn size={15} />}
                    Clock In Again
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-surface-2 text-ink-muted">
                    <CheckCircle size={13} className="text-emerald-500" /> Shift Completed
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* ─── INLINE PERIOD SUMMARY STRIP (Shown for Weekly/Monthly; omitted in Daywise to avoid repeating Today) ─── */}
          {viewType !== "daywise" && (
            <div className="grid grid-cols-3 divide-x divide-hairline-soft border-b border-hairline-soft pb-4">
              <div className="pr-4">
                <p className="text-[11px] font-medium text-ink-subtle">
                  {viewType === "monthly" ? "Days Present (Month)" : "Days Present (Week)"}
                </p>
                <p className="text-[18px] font-bold text-ink tabular-nums mt-0.5">{presentDays} / {workDaysPassed} d</p>
              </div>
              <div className="px-4">
                <p className="text-[11px] font-medium text-ink-subtle">
                  {viewType === "monthly" ? "Monthly Logged Hours" : "Weekly Logged Hours"}
                </p>
                <p className="text-[18px] font-bold text-ink tabular-nums mt-0.5">{fmtHM(totalHrs)}</p>
              </div>
              <div className="pl-4">
                <p className="text-[11px] font-medium text-ink-subtle">
                  {viewType === "monthly" ? "Monthly Attendance Rate" : "Weekly Attendance Rate"}
                </p>
                <p className="text-[18px] font-bold text-ink tabular-nums mt-0.5">{attendRate}%</p>
              </div>
            </div>
          )}

          {/* ─── ATTENDANCE LEDGER & CALENDAR (Unified Canvas) ─── */}
          <div className="pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-hairline-soft">
              <div className="flex items-center gap-2">
                <CalendarDays size={16} className="text-[var(--module-hr)]" />
                <h2 className="text-[15px] font-semibold text-ink">
                  {viewType === "monthly" ? monthNameLabel : viewType === "weekly" ? weekLabel() : dayLabel()}
                </h2>
              </div>

              {/* View Selector & Navigators */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* View Selector & Navigators: Daywise first & default, Weekly second, Monthly third */}
                <div className="inline-flex rounded-lg border border-hairline p-0.5 bg-surface-1">
                  {[
                    { id: "daywise", label: "Daywise" },
                    { id: "weekly", label: "Weekly" },
                    { id: "monthly", label: "Monthly" }
                  ].map(v => (
                    <button
                      key={v.id}
                      onClick={() => setViewType(v.id)}
                      className={`px-3 py-1 rounded-md text-[11.5px] font-medium transition-all cursor-pointer ${viewType === v.id ? "bg-surface text-ink shadow-xs font-semibold" : "text-ink-muted hover:text-ink"}`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>

                {/* Date Navigator Controls */}
                <div className="flex items-center gap-1">
                  {viewType === "daywise" && (
                    <>
                      <button
                        onClick={() => setSelectedDayOffset(d => d - 1)}
                        className="p-1 rounded-md border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
                        title="Previous Day"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      {selectedDayOffset !== 0 && (
                        <button
                          onClick={() => setSelectedDayOffset(0)}
                          className="px-2 py-0.5 text-[11px] font-semibold text-[var(--module-hr)] hover:bg-[var(--module-hr-light)] rounded-md transition-colors cursor-pointer"
                        >
                          Today
                        </button>
                      )}
                      <button
                        onClick={() => setSelectedDayOffset(d => d + 1)}
                        disabled={selectedDayOffset >= 0}
                        className="p-1 rounded-md border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Next Day"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </>
                  )}

                  {viewType === "weekly" && (
                    <>
                      <button
                        onClick={() => setWeekOffset(w => w - 1)}
                        className="p-1 rounded-md border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
                        title="Previous Week"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      {weekOffset !== 0 && (
                        <button
                          onClick={() => setWeekOffset(0)}
                          className="px-2 py-0.5 text-[11px] font-semibold text-[var(--module-hr)] hover:bg-[var(--module-hr-light)] rounded-md transition-colors cursor-pointer"
                        >
                          This Week
                        </button>
                      )}
                      <button
                        onClick={() => setWeekOffset(w => w + 1)}
                        disabled={weekOffset >= 0}
                        className="p-1 rounded-md border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Next Week"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </>
                  )}

                  {viewType === "monthly" && (
                    <>
                      <button
                        onClick={() => setSelectedMonth(m => m === 0 ? 11 : m - 1)}
                        className="p-1 rounded-md border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
                        title="Previous Month"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        onClick={() => setSelectedMonth(m => m === 11 ? 0 : m + 1)}
                        className="p-1 rounded-md border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
                        title="Next Month"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* ── Daywise Dedicated Breakdown Card ── */}
            {viewType === "daywise" && (() => {
              const d = activeDaysList[0] || new Date();
              const rec = getDayRec(d);
              const hrs = getDayHrs(d);
              const st = dayStatus(d);
              const sty = STATUS[st] || STATUS.absent;
              const punches = rec?.punches || [];

              return (
                <div className="space-y-4 pt-1 animate-in fade-in duration-150">
                  {/* Day Summary Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-1 p-4 rounded-xl border border-hairline-soft">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-surface flex items-center justify-center font-bold text-ink border border-hairline shadow-xs">
                        {DAY_LABELS[d.getDay()]}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-ink">
                          {d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                        </h3>
                        <p className="text-xs text-ink-subtle">
                          {isToday(d) ? "Today's Active Attendance Record" : "Historical Attendance Record"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${sty.bg}`}>
                        {sty.label}
                      </span>
                      <button
                        onClick={() => setDetailDate(d)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-[var(--module-hr-light)] text-[var(--module-hr)] hover:bg-[var(--module-hr)] hover:text-white rounded-lg transition-colors cursor-pointer"
                      >
                        <FileText size={12} />
                        {st === "leave" || st === "weekend" || st === "holiday" ? "View Details" : "Details & Regularize"}
                      </button>
                    </div>
                  </div>

                  {/* Day Key Metrics Grid (hidden when viewing Today to avoid repeating the Today & KPI cards) */}
                  {shouldRenderDayMetricsGrid(isToday(d)) && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-surface-1 p-3 rounded-xl border border-hairline-soft">
                      <span className="text-[11px] font-semibold text-ink-subtle uppercase block mb-0.5">Clock In</span>
                      <span className="text-sm font-bold text-ink tabular-nums">
                        {rec?.checkIn ? fmt12(rec.checkIn) : "--:--"}
                      </span>
                    </div>
                    <div className="bg-surface-1 p-3 rounded-xl border border-hairline-soft">
                      <span className="text-[11px] font-semibold text-ink-subtle uppercase block mb-0.5">Clock Out</span>
                      <span className="text-sm font-bold text-ink tabular-nums">
                        {rec?.checkOut ? fmt12(rec.checkOut) : "--:--"}
                      </span>
                    </div>
                    <div className="bg-surface-1 p-3 rounded-xl border border-hairline-soft">
                      <span className="text-[11px] font-semibold text-ink-subtle uppercase block mb-0.5">Work Hours</span>
                      <span className="text-sm font-bold text-ink tabular-nums">
                        {hrs != null ? fmtHM(hrs) : "—"}
                      </span>
                    </div>
                    <div className="bg-surface-1 p-3 rounded-xl border border-hairline-soft flex items-center justify-between">
                      <div>
                        <span className="text-[11px] font-semibold text-ink-subtle uppercase block mb-0.5">Target ({TARGET}h)</span>
                        <span className={`text-xs font-bold ${hrs >= TARGET ? "text-emerald-600" : "text-ink-muted"}`}>
                          {hrs >= TARGET ? "Goal Met ✓" : `${Math.round(((hrs || 0) / TARGET) * 100)}%`}
                        </span>
                      </div>
                    </div>
                  </div>
                  )}

                  {/* Punch Sessions Stream */}
                  <div className="bg-surface-1 p-4 rounded-xl border border-hairline-soft space-y-3">
                    <h4 className="text-xs font-bold text-ink uppercase tracking-wide flex items-center gap-1.5 pb-1 border-b border-hairline-soft">
                      <Clock size={13} className="text-[var(--module-hr)]" />
                      Punch Sessions ({punches.length > 0 ? punches.length : rec?.checkIn ? 1 : 0})
                    </h4>

                    {punches.length === 0 ? (
                      <div className="text-center py-4 text-ink-subtle text-xs">
                        {rec?.checkIn ? "Single punch session recorded for this day." : "No punches logged for this date."}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {punches.map((p, idx) => (
                          <div key={idx} className="bg-surface p-2.5 rounded-lg border border-hairline flex items-center justify-between text-xs shadow-2xs">
                            <span className="font-bold text-ink-subtle">Session #{idx + 1}</span>
                            <div className="flex items-center gap-2 tabular-nums">
                              <span className="text-emerald-600 font-semibold">{fmt12(p.checkIn)}</span>
                              <span className="text-ink-subtle">➔</span>
                              <span className={p.checkOut ? "text-amber-600 font-semibold" : "text-emerald-600 font-extrabold"}>
                                {p.checkOut ? fmt12(p.checkOut) : "Active"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Coordinate Telemetry Strip (If Available) */}
                  {rec?.location?.latitude && rec?.location?.longitude && (
                    <div className="py-2.5 border-t border-hairline-soft flex items-center justify-between gap-3 text-xs">
                      <span className="flex items-center gap-1.5 font-medium text-ink">
                        <MapPin size={13} className="text-[var(--module-hr)]" />
                        Punch Coordinates
                      </span>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-ink-muted tabular-nums">
                          {rec.location.latitude.toFixed(4)}, {rec.location.longitude.toFixed(4)}
                        </span>
                        <a
                          href={`https://maps.google.com/?q=${rec.location.latitude},${rec.location.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-semibold hover:underline"
                          style={{ color: "var(--brand-solid, #6c3de8)" }}
                        >
                          Open in Maps
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ── Weekly Ledger (List) ── */}
            {viewType === "weekly" && (
              <div className="divide-y divide-hairline-soft">
                {activeDaysList.map((d, i) => {
                  const rec = getDayRec(d);
                  const hrs = getDayHrs(d);
                  const st = dayStatus(d);
                  const sty = STATUS[st] || STATUS.absent;
                  const tod = isToday(d);

                  return (
                    <div
                      key={i}
                      onClick={() => setDetailDate(d)}
                      className={`flex items-center justify-between p-3 rounded-xl transition-all cursor-pointer ${tod ? "bg-surface-1 border border-hairline-soft font-semibold" : "hover:bg-surface-1/50"}`}
                    >
                      <div className="flex items-center gap-3 min-w-[120px]">
                        <span className="text-[13px] font-bold text-ink w-8">{DAY_LABELS[d.getDay()]}</span>
                        <span className="text-[12px] text-ink-subtle">{d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${sty.bg}`}>
                          {sty.label}
                        </span>
                      </div>

                      <div className="hidden sm:flex items-center gap-4 text-xs tabular-nums text-ink">
                        <div>In: <span className="font-semibold">{rec?.checkIn ? fmt12(rec.checkIn) : "--:--"}</span></div>
                        <div>Out: <span className="font-semibold">{rec?.checkOut ? fmt12(rec.checkOut) : "--:--"}</span></div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold tabular-nums text-ink">{hrs != null ? fmtHM(hrs) : "—"}</span>
                        <ChevronRight size={14} className="text-ink-subtle" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ── Monthly Calendar Grid (Mon-Sun) ── */}
            {viewType === "monthly" && (() => {
              const firstDay = activeDaysList[0];
              const leadingBlanks = firstDay ? (firstDay.getDay() + 6) % 7 : 0;
              return (
                <div className="border border-hairline rounded-xl overflow-hidden">
                  <div className="grid grid-cols-7 bg-surface-1 border-b border-hairline-soft text-[11px] font-semibold text-ink-subtle text-center py-2">
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((lbl, idx) => (
                      <div key={lbl} className={idx >= 5 ? "text-rose-500/80" : ""}>{lbl}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 divide-x divide-y divide-hairline-soft">
                    {Array.from({ length: leadingBlanks }).map((_, idx) => (
                      <div key={`blank-${idx}`} className="min-h-[84px] bg-surface-1/30" />
                    ))}
                    {activeDaysList.map((d, i) => {
                      const rec = getDayRec(d);
                      const hrs = getDayHrs(d);
                      const st = dayStatus(d);
                      const sty = STATUS[st] || STATUS.absent;
                      const tod = isToday(d);

                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setDetailDate(d)}
                          className={`min-h-[84px] p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                            tod ? "bg-[var(--module-hr-light)]/50 ring-1 ring-inset ring-[var(--module-hr)]/40" : "hover:bg-surface-1/60"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className={`text-xs font-semibold tabular-nums ${
                              tod ? "inline-flex items-center justify-center w-5 h-5 rounded-full bg-[var(--module-hr)] text-white" : "text-ink"
                            }`}>
                              {d.getDate()}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold leading-none ${sty.bg}`}>
                              {sty.label}
                            </span>
                          </div>
                          <div className="text-[10.5px] tabular-nums text-ink-subtle mt-1 space-y-0.5">
                            {rec?.checkIn && (
                              <div className="truncate text-ink font-medium">{fmt12(rec.checkIn)}</div>
                            )}
                            {hrs != null && (
                              <div className="font-semibold text-ink-muted">{fmtHM(hrs)}</div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          TAB 2: TEAM REAL-TIME PRESENCE (Manager/Admin Control Center)
          ══════════════════════════════════════════════════════════════════ */}
      {activeTab === "team" && canViewTeam && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Team Summary Strip (Unified Canvas, Hairline Divided) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-hairline-soft border-b border-hairline-soft pb-3">
            <div className="pr-4">
              <p className="text-[11px] font-medium text-ink-subtle uppercase">Total Team</p>
              <p className="text-[18px] font-bold text-ink tabular-nums mt-0.5">{teamPresence.length}</p>
            </div>

            <div className="px-4">
              <p className="text-[11px] font-medium text-emerald-600 uppercase flex items-center gap-1.5">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                Checked In
              </p>
              <p className="text-[18px] font-bold text-emerald-600 tabular-nums mt-0.5">{checkedInCount}</p>
            </div>

            <div className="px-4">
              <p className="text-[11px] font-medium text-amber-600 uppercase">On Leave</p>
              <p className="text-[18px] font-bold text-amber-600 tabular-nums mt-0.5">{onLeaveCount}</p>
            </div>

            <div className="pl-4">
              <p className="text-[11px] font-medium text-red-600 uppercase">Absent / Not In</p>
              <p className="text-[18px] font-bold text-red-600 tabular-nums mt-0.5">{absentCount}</p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-hairline-soft">
            <div className="relative flex-1 min-w-[220px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
              <input
                type="text"
                value={teamSearch}
                onChange={e => setTeamSearch(e.target.value)}
                placeholder="Search team members by name or title…"
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-hairline bg-surface-1 text-ink outline-none focus:border-[var(--module-hr)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={deptFilter}
                onChange={e => setDeptFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-hairline bg-surface text-ink cursor-pointer outline-none"
              >
                {departments.map(d => (
                  <option key={d} value={d}>{d === "all" ? "All Departments" : d}</option>
                ))}
              </select>

              <button
                onClick={fetchTeamPresence}
                disabled={teamLoading}
                className="p-1.5 rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink-muted hover:text-ink cursor-pointer"
                title="Refresh team presence"
              >
                <RefreshCw size={13} className={teamLoading ? "animate-spin" : ""} />
              </button>
            </div>
          </div>

          {/* Team Members Unified List */}
          <div className="border border-hairline rounded-xl overflow-hidden divide-y divide-hairline-soft">
            <div className="hidden sm:grid grid-cols-[1.6fr_1.2fr_120px_90px_90px] px-4 py-2 bg-surface-1 text-[11px] font-semibold text-ink-subtle uppercase tracking-wider">
              <span>Employee</span>
              <span>Role & Department</span>
              <span>Status</span>
              <span className="text-right">In</span>
              <span className="text-right">Out</span>
            </div>
            {filteredTeamPresence.map(member => (
              <div
                key={member._id}
                className="grid grid-cols-1 sm:grid-cols-[1.6fr_1.2fr_120px_90px_90px] items-center gap-2 px-4 py-2.5 hover:bg-surface-1/50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ProfileImage
                    profileImage={member.profileImage}
                    firstName={member.firstName}
                    lastName={member.lastName}
                    px={30}
                  />
                  <span className="text-[13px] font-semibold text-ink truncate">
                    {member.firstName} {member.lastName}
                  </span>
                </div>

                <span className="text-xs text-ink-muted truncate">
                  {member.designation} · {member.department}
                </span>

                <div>
                  <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold inline-block ${
                    member.status === "Checked In" ? "bg-[var(--tracker-success-light)] text-[var(--tracker-success)]" :
                    member.status === "On Leave" ? "bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]" :
                    member.status === "Completed Shift" ? "bg-surface-2 text-ink-muted" :
                    "bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]"
                  }`}>
                    {member.status}
                  </span>
                </div>

                <span className="text-xs font-medium tabular-nums text-ink sm:text-right">
                  {member.checkIn ? fmt12(member.checkIn) : "—"}
                </span>

                <span className="text-xs font-medium tabular-nums text-ink sm:text-right">
                  {member.checkOut ? fmt12(member.checkOut) : "—"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          TAB 3: APPROVALS & REGULARIZATIONS (Anti-Popup Inline Queue)
          ══════════════════════════════════════════════════════════════════ */}
      {activeTab === "approvals" && canViewTeam && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between bg-surface p-4 rounded-xl border border-hairline shadow-xs">
            <div>
              <h2 className="text-[15px] font-semibold text-ink">Pending Regularizations & Leave Requests</h2>
              <p className="text-xs text-ink-muted mt-0.5">Review, verify, and resolve staff attendance exceptions in real-time.</p>
            </div>
            <button
              onClick={fetchPendingApprovals}
              disabled={approvalsLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-hairline rounded-lg bg-surface text-ink hover:bg-surface-1 cursor-pointer"
            >
              <RefreshCw size={12} className={approvalsLoading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          {pendingApprovals.length === 0 ? (
            <div className="bg-surface rounded-2xl border border-dashed border-hairline p-12 text-center">
              <ShieldCheck size={36} className="mx-auto text-emerald-500 mb-2 opacity-80" />
              <p className="text-sm font-semibold text-ink">No Pending Requests</p>
              <p className="text-xs text-ink-subtle mt-1">All regularization and leave requests have been resolved.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingApprovals.map(reqItem => {
                const emp = reqItem.employeeId;
                const empName = (
                  emp?.basicInfo
                    ? `${emp.basicInfo.firstName || ""} ${emp.basicInfo.lastName || ""}`.trim()
                    : `${emp?.first_name || ""} ${emp?.last_name || ""}`.trim()
                ) || reqItem.employeeName || emp?.username || emp?.email || "Employee";
                const isReg = reqItem.requestType === "Regularization";

                return (
                  <div
                    key={reqItem._id || reqItem.id}
                    className="bg-surface rounded-xl border border-hairline p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs hover:border-[var(--module-hr)] transition-all"
                  >
                    <div className="flex items-start gap-3">
                      <ProfileImage
                        profileImage={emp?.basicInfo?.profileImage}
                        firstName={emp?.basicInfo?.firstName || emp?.first_name || empName}
                        lastName={emp?.basicInfo?.lastName || emp?.last_name}
                        px={36}
                      />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[13px] font-bold text-ink">{empName}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${isReg ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300" : "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"}`}>
                            {reqItem.requestType}
                          </span>
                          {!isReg && reqItem.leaveName && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-surface-subtle text-ink-muted border border-hairline">
                              {reqItem.leaveName}
                            </span>
                          )}
                          {!isReg && reqItem.totalDays != null && (
                            <span className="text-[11px] font-medium text-ink-muted">
                              {reqItem.totalDays} {reqItem.totalDays === 1 ? "day" : "days"}
                            </span>
                          )}
                          {!isReg && reqItem.availableBalance != null && (
                            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                              Balance: {reqItem.availableBalance}d
                            </span>
                          )}
                        </div>
                        <p className="text-[11.5px] text-ink-subtle mt-0.5">
                          Date: <strong className="text-ink">{new Date(reqItem.requestDate || reqItem.startDate).toLocaleDateString()}</strong>
                          {!isReg && reqItem.endDate && reqItem.endDate !== reqItem.startDate && (
                            <> – <strong className="text-ink">{new Date(reqItem.endDate).toLocaleDateString()}</strong></>
                          )}
                          {reqItem.reason && ` · Reason: "${reqItem.reason}"`}
                        </p>
                        {isReg && (
                          <p className="text-[11px] text-ink-muted mt-1 font-medium">
                            Requested Times: In: <span className="font-semibold text-emerald-600">{fmt12(reqItem.requestedCheckIn)}</span> · Out: <span className="font-semibold text-amber-600">{fmt12(reqItem.requestedCheckOut)}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Quick Approve / Reject Actions */}
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        onClick={() => handleQuickApproval(reqItem, "Approved")}
                        disabled={approvalActionBusy}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
                      >
                        <Check size={12} />
                        Approve
                      </button>
                      <button
                        onClick={() => handleQuickApproval(reqItem, "Rejected")}
                        disabled={approvalActionBusy}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400 hover:bg-red-100 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <X size={12} />
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── SLIDE-OVER DETAIL & REGULARIZATION DRAWER (Anti-Popup Law) ─── */}
      {detailDate && (
        <DayDetailsDrawer 
          date={detailDate}
          record={detailRecord}
          targetHours={TARGET}
          currentUserId={user?.id}
          onClose={() => setDetailDate(null)}
          onRegularizationSubmitted={() => {
            fetchAll();
            if (canViewTeam) fetchPendingApprovals();
          }}
        />
      )}
    </div>
  );
};

/* ══════════════════════════════════════════════════════════════════
   SLIDE-OVER DRAWER WITH INLINE REGULARIZATION (Zero Popup Law)
   ══════════════════════════════════════════════════════════════════ */
function DayDetailsDrawer({ date, record, targetHours = DEFAULT_TARGET_HOURS, currentUserId, onClose, onRegularizationSubmitted }) {
  const TARGET = targetHours;
  if (!date) return null;
  const isWeekendDay = isWeekend(date);
  const status = record ? record.status : isWeekendDay ? "Weekend" : "Absent";
  const punches = record?.punches || [];
  
  // Inline regularization state
  const [showRegForm, setShowRegForm] = useState(false);
  const [reqCheckIn, setReqCheckIn]   = useState("");
  const [reqCheckOut, setReqCheckOut] = useState("");
  const [reason, setReason]           = useState("");
  const [isSubmittingReg, setIsSubmittingReg] = useState(false);

  const startDt = parseAttTime(record?.checkIn, record?.date || date);
  const endDt = record?.checkOut ? parseAttTime(record.checkOut, record?.date || date) : new Date();
  const hrs = record?.workHours != null && Number(record.workHours) > 0
    ? Number(record.workHours)
    : startDt && endDt
      ? Math.max(0, (endDt - startDt) / 3600000)
      : 0;

  const handleCreateRegularization = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.error("Please provide a reason for regularization");
      return;
    }
    setIsSubmittingReg(true);
    try {
      const targetDateStr = getLocalDateString(date);
      await axiosInstance.post('/populate/create/regularizations', {
        employeeId: currentUserId,
        requestDate: targetDateStr,
        originalCheckIn: record?.checkIn || null,
        originalCheckOut: record?.checkOut || null,
        requestedCheckIn: reqCheckIn ? `${targetDateStr}T${reqCheckIn}:00.000Z` : null,
        requestedCheckOut: reqCheckOut ? `${targetDateStr}T${reqCheckOut}:00.000Z` : null,
        reason: reason.trim(),
        status: "Pending"
      });
      toast.success("Regularization request submitted!");
      setShowRegForm(false);
      if (onRegularizationSubmitted) onRegularizationSubmitted();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || "Failed to submit regularization");
    } finally {
      setIsSubmittingReg(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs transition-opacity h-dvh w-screen">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative w-full max-w-md bg-surface h-dvh shadow-2xl flex flex-col p-6 animate-slide-in overflow-y-auto border-l border-hairline">
        
        {/* Drawer Header */}
        <div className="flex items-center justify-between pb-4 border-b border-hairline">
          <div>
            <h3 className="text-[17px] font-semibold text-ink">
              {new Date(date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">Attendance Ledger & Geotag Details</p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-surface-1 rounded-lg text-ink-muted hover:text-ink cursor-pointer">
            <X size={18} />
          </button>
        </div>

        {/* Status Section */}
        <div className="py-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-subtle uppercase">Attendance Status</span>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
              status === "Present" ? "bg-[var(--tracker-success-light)] text-[var(--tracker-success)]" :
              status === "Leave" ? "bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]" :
              status === "Weekend" ? "bg-surface-2 text-ink-muted" :
              "bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]"
            }`}>
              {status}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-surface-1 p-3 rounded-xl border border-hairline-soft">
              <span className="text-[10.5px] font-semibold text-ink-subtle uppercase block mb-0.5">Clock In</span>
              <span className="text-sm font-bold text-ink tabular-nums">
                {record?.checkIn ? fmt12(record.checkIn) : "—"}
              </span>
            </div>
            <div className="bg-surface-1 p-3 rounded-xl border border-hairline-soft">
              <span className="text-[10.5px] font-semibold text-ink-subtle uppercase block mb-0.5">Clock Out</span>
              <span className="text-sm font-bold text-ink tabular-nums">
                {record?.checkOut ? fmt12(record.checkOut) : "—"}
              </span>
            </div>
          </div>

          <div className="bg-surface-1 p-3 rounded-xl border border-hairline-soft flex items-center justify-between">
            <div>
              <span className="text-[10.5px] font-semibold text-ink-subtle uppercase block mb-0.5">Effective Work Hours</span>
              <span className="text-sm font-bold text-ink tabular-nums">
                {record?.checkIn ? fmtHM(hrs) : "—"}
              </span>
            </div>
            {hrs >= TARGET && (
              <span className="text-[11px] text-emerald-600 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md">
                Goal Met ✓
              </span>
            )}
          </div>
        </div>

        {/* Inline Self-Service Regularization (Only for workdays / missed punch days) */}
        {status === "Leave" ? (
          <div className="my-2 p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
            <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
            <span>Approved Leave Record • No regularization required for authorized time off.</span>
          </div>
        ) : status === "Weekend" ? (
          <div className="my-2 p-3 bg-surface-1 border border-hairline-soft rounded-xl flex items-center gap-2 text-xs text-ink-subtle">
            <span className="h-2 w-2 rounded-full bg-ink-subtle shrink-0" />
            <span>Scheduled Non-Working Weekend • Regularization not applicable.</span>
          </div>
        ) : status === "Holiday" ? (
          <div className="my-2 p-3 bg-surface-1 border border-hairline-soft rounded-xl flex items-center gap-2 text-xs text-ink-subtle">
            <span className="h-2 w-2 rounded-full bg-ink-subtle shrink-0" />
            <span>Official Holiday • Regularization not applicable.</span>
          </div>
        ) : (
          <div className="my-2 p-3 bg-surface-1 rounded-xl border border-hairline-soft">
            {!showRegForm ? (
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-ink">Need an adjustment?</p>
                  <p className="text-[11px] text-ink-subtle">Missed punch or incorrect hours logged.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRegForm(true)}
                  className="px-2.5 py-1 text-xs font-semibold bg-[var(--module-hr)] text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Request Regularization
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateRegularization} className="space-y-2.5 animate-in fade-in duration-150">
                <div className="flex items-center justify-between pb-1 border-b border-hairline-soft">
                  <span className="text-xs font-bold text-ink">Regularization Request</span>
                  <button type="button" onClick={() => setShowRegForm(false)} className="text-xs text-ink-subtle hover:text-ink">Cancel</button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-ink-subtle uppercase block mb-0.5">Req In Time</label>
                    <input
                      type="time"
                      value={reqCheckIn}
                      onChange={e => setReqCheckIn(e.target.value)}
                      className="w-full px-2 py-1 text-xs rounded border border-hairline bg-surface text-ink outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-ink-subtle uppercase block mb-0.5">Req Out Time</label>
                    <input
                      type="time"
                      value={reqCheckOut}
                      onChange={e => setReqCheckOut(e.target.value)}
                      className="w-full px-2 py-1 text-xs rounded border border-hairline bg-surface text-ink outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-ink-subtle uppercase block mb-0.5">Reason</label>
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    placeholder="Reason for regularization..."
                    className="w-full p-1.5 text-xs rounded border border-hairline bg-surface text-ink outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSubmittingReg}
                  className="w-full py-1.5 rounded-lg text-xs font-bold bg-[var(--module-hr)] text-white hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-1 cursor-pointer"
                >
                  {isSubmittingReg ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                  Submit Request
                </button>
              </form>
            )}
          </div>
        )}

        {/* Punch Logs Timeline */}
        <div className="flex-1 space-y-3 mt-2">
          <h4 className="text-xs font-bold text-ink uppercase tracking-wide flex items-center gap-1.5 pb-1 border-b border-hairline-soft">
            <Clock size={13} className="text-[var(--module-hr)]" />
            Punch History
          </h4>

          {punches.length === 0 ? (
            <div className="text-center py-4 text-ink-subtle text-xs">
              {record?.checkIn ? "Single check-in/out session recorded." : "No punch logs for this date."}
            </div>
          ) : (
            <div className="relative border-l border-hairline ml-3 pl-4 space-y-3">
              {punches.map((p, index) => (
                <div key={index} className="relative text-xs">
                  <span className="absolute -left-[21px] top-1 flex h-2.5 w-2.5 rounded-full bg-[var(--module-hr)]" />
                  <span className="text-[11px] font-semibold text-ink-subtle">Session #{index + 1}</span>
                  <div className="grid grid-cols-2 gap-2 mt-0.5 text-ink-muted">
                    <div>In: <strong className="text-ink">{fmt12(p.checkIn)}</strong></div>
                    <div>Out: <strong className="text-ink">{p.checkOut ? fmt12(p.checkOut) : "Active"}</strong></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Coordinate Telemetry Strip */}
        {record?.location?.latitude && record?.location?.longitude && (
          <div className="mt-auto pt-3 border-t border-hairline flex items-center justify-between gap-2 text-[11px] text-ink-subtle font-medium">
            <span className="flex items-center gap-1"><MapPin size={11} /> Punch Coordinates</span>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums">{record.location.latitude.toFixed(4)}, {record.location.longitude.toFixed(4)}</span>
              <a
                href={`https://maps.google.com/?q=${record.location.latitude},${record.location.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="font-semibold hover:underline"
                style={{ color: "var(--brand-solid, #6c3de8)" }}
              >
                Open in Maps
              </a>
            </div>
          </div>
        )}

      </div>
    </div>,
    document.body
  );
}

/* ── Metric Stat Card ── */
const StatCard = ({ icon: Icon, value, label }) => (
  <div className="bg-surface rounded-xl border border-hairline p-3.5 flex items-center gap-3 shadow-xs">
    <div className="h-9 w-9 rounded-lg bg-[var(--module-hr-light)] flex items-center justify-center flex-shrink-0 text-[var(--module-hr)]">
      <Icon size={18} />
    </div>
    <div>
      <p className="text-[16px] font-bold text-ink leading-tight tabular-nums">{value}</p>
      <p className="text-[11px] text-ink-muted mt-0.5">{label}</p>
    </div>
  </div>
);

export default AttendancePage;