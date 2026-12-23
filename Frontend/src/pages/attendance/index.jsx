import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import "../../styles/attendanceTheme.css";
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
import { useModuleAccess } from "../../hooks/useModuleAccess";

const AttendancePage = () => {
  const { user, loading: authLoading } = useAuth();
  const { can, isSuperAdmin } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const { read, create, update } = useGenericAPI();
  const navigate = useNavigate();

  // Active Control Center Tab: "my" | "team" | "approvals"
  const [activeTab, setActiveTab] = useState("my");
  const [tabDir, setTabDir] = useState("forward");
  const tabOrder = ["my", "team", "approvals"];
  const tabBarRef = useRef(null);
  const tabBtnRefs = useRef({});
  const [sliderStyle, setSliderStyle] = useState({ width: 0, x: 0, ready: false });

  const switchTab = (nextTab) => {
    if (nextTab === activeTab) return;
    setTabDir(tabOrder.indexOf(nextTab) >= tabOrder.indexOf(activeTab) ? "forward" : "backward");
    setActiveTab(nextTab);
  };

  // Dynamic capability resolution via Central CBAC Gateway
  const canPunchIn = can('create', 'attendances');
  const canPunchOut = can('update', 'attendances');

  const canViewTeam = Boolean(
    isSuperAdmin ||
    hasAnyCapability(['team_attendance:view', 'attendance:team:view']) ||
    can('read', 'team_attendance')
  );

  const canViewApprovals = Boolean(
    isSuperAdmin ||
    hasAnyCapability(['pending_approvals:view', 'attendance_approvals:view', 'pending_approvals:approve']) ||
    can('read', 'pending_approvals') ||
    can('approve', 'leaves') ||
    can('approve', 'regularizations') ||
    can('approve', 'wfh_requests') ||
    can('approve', 'comp_off_requests')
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

  const { isModuleEnabled, isFeatureEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");
  const canRegularize = isFeatureEnabled("attendance", "regularization");
  const scrollContainerRef = useRef(null);
  const savedScrollTopRef = useRef(0);
  const [detailDate, setDetailDate]     = useState(null);

  const openDayDetails = (d) => {
    if (scrollContainerRef.current) {
      savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
    }
    setDetailDate(d);
  };

  const closeDayDetails = () => {
    setDetailDate(null);
    requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = savedScrollTopRef.current;
      }
    });
  };

  // ── Team Presence States ──
  const [teamPresence, setTeamPresence] = useState([]);
  const [teamLoading, setTeamLoading]   = useState(false);
  const [teamSearch, setTeamSearch]     = useState("");
  const [deptFilter, setDeptFilter]     = useState("all");
  const teamSearchRef                   = useRef(null);

  useEffect(() => {
    const updateSlider = () => {
      const btn = tabBtnRefs.current[activeTab];
      if (!btn) return;
      setSliderStyle({ width: btn.offsetWidth, x: btn.offsetLeft, ready: true });
    };
    const raf = requestAnimationFrame(updateSlider);
    const ro = typeof ResizeObserver !== "undefined" && tabBarRef.current
      ? new ResizeObserver(updateSlider)
      : null;
    if (ro && tabBarRef.current) ro.observe(tabBarRef.current);
    window.addEventListener("resize", updateSlider);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("resize", updateSlider);
    };
  }, [activeTab, pageLoading, teamPresence.length]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && activeTab === "team") {
        e.preventDefault();
        teamSearchRef.current?.focus();
      }
      if (e.key === "Escape" && detailDate) {
        closeDayDetails();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTab, detailDate]);

  // ── Approvals Queue States ──
  const [selectedApproval, setSelectedApproval] = useState(null);
  const [targetHours, setTargetHours] = useState(DEFAULT_TARGET_HOURS);
  const TARGET = targetHours;

  useEffect(() => {
    if (authLoading || !user?.id) return;
    axiosInstance.post('/populate/read/attendance_policies', { limit: 1, filter: { status: 1 } })
      .then((res) => {
        const pol = res.data?.data?.[0];
        if (pol?.full_day_threshold_hours) setTargetHours(Number(pol.full_day_threshold_hours));
      })
      .catch(() => {});
  }, [authLoading, user?.id]);

  const {
    pendingApprovals,
    loading: approvalsLoading,
    actionBusy: approvalActionBusy,
    fetchPendingApprovals,
    resolveApproval,
  } = usePendingApprovals(canViewApprovals);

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

  useEffect(() => {
    if (!user?.id || authLoading) return;
    fetchAll();
  }, [user?.id, authLoading, fetchAll]);

  useEffect(() => {
    if (!user?.id || authLoading || !canViewApprovals) return;
    fetchPendingApprovals();
  }, [user?.id, authLoading, canViewApprovals, fetchPendingApprovals]);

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
    if (r && (r.status === "On Leave" || r.status === "Leave")) return "leave";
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

  if (!authLoading && !isAttendanceLicensed) return (
    <div data-module="hr" data-attendance-theme="teal" className="h-full flex items-center justify-center bg-canvas text-ink p-4">
      <div className="max-w-md rounded-xl border border-hairline bg-surface p-5 text-center space-y-2" style={{ boxShadow: "var(--att-shadow-sm)" }}>
        <AlertCircle size={28} className="mx-auto" style={{ color: "var(--att-warning)" }} />
        <h1 className="text-base font-semibold">Attendance Module Not Enabled</h1>
        <p className="text-xs text-ink-muted max-w-[65ch] mx-auto">
          Your current workspace subscription does not include the Attendance module. Contact your administrator to enable it.
        </p>
      </div>
    </div>
  );

  if (pageLoading) return (
    <div className="flex items-center justify-center h-full bg-canvas text-ink py-20">
      <div className="h-8 w-8 border-4 border-hairline border-t-[var(--module-hr)] rounded-full animate-spin" />
    </div>
  );

  const detailRecord = detailDate ? getDayRec(detailDate) : null;

  return (
    <div ref={scrollContainerRef} data-module="hr" data-attendance-theme="teal" className="h-full flex flex-col gap-4 overflow-y-auto bg-canvas text-ink p-1 sm:p-2 pb-20 sm:pb-2">
      
      {/* ─── CONTROL CENTER HEADER & ROUTE-LINKED ROLE SWITCHER ─── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-hairline-soft pb-3">
        <div>
          <p className="lmx-page-eyebrow mb-0">HUMAN RESOURCES</p>
          <h1 className="text-[19px] font-semibold text-ink flex items-center gap-2 tracking-tight">
            <Clock size={19} className="text-[var(--module-hr)]" />
            My Attendance
          </h1>
        </div>

        {(canViewTeam || canViewApprovals) && (
          <div ref={tabBarRef} data-slider-ready={sliderStyle.ready ? "true" : "false"} className="lmx-tab-bar" role="navigation" aria-label="Attendance views">
            {sliderStyle.ready && (
              <span
                aria-hidden="true"
                className="lmx-tab-slider"
                style={{ width: `${sliderStyle.width}px`, transform: `translateX(${sliderStyle.x}px)` }}
              />
            )}
            <button
              ref={(el) => { tabBtnRefs.current.my = el; }}
              aria-current="page"
              onClick={() => navigate("/attendance")}
              aria-label="My Attendance"
              title="My Attendance"
              className="lmx-tab lmx-tab-active"
            >
              <Clock size={14} aria-hidden="true" />
              <span>My Attendance</span>
            </button>

            {canViewTeam && (
              <button
                ref={(el) => { tabBtnRefs.current.team = el; }}
                onClick={() => navigate("/attendance/team")}
                aria-label="My Team Presence"
                title="My Team Presence"
                className="lmx-tab"
              >
                <Users size={14} aria-hidden="true" />
                <span className="hidden sm:inline">My Team</span>
              </button>
            )}

            {canViewApprovals && (
              <button
                ref={(el) => { tabBtnRefs.current.approvals = el; }}
                onClick={() => navigate("/attendance/pending-approvals")}
                aria-label={`Approvals Queue${pendingApprovals.length > 0 ? ` (${pendingApprovals.length})` : ""}`}
                title="Approvals Queue"
                className="lmx-tab"
              >
                <CheckSquare size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Approvals</span>
                {pendingApprovals.length > 0 && (
                  <span
                    className="ml-0.5 sm:ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold att-tx"
                    style={{ background: "var(--tracker-danger-light)", color: "var(--tracker-danger)" }}
                  >
                    {pendingApprovals.length}
                  </span>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          EMPLOYEE SELF-SERVICE WORKSPACE (Asymmetric 12-Col Layout: 4 + 8)
          ══════════════════════════════════════════════════════════════════ */}
      {activeTab === "my" && (() => {
        const absentExceptions = activeDaysList.filter((d) => dayStatus(d) === "absent" && !isToday(d));
        const liveSeconds = Math.floor(activeHours * 3600);
        const liveTimer = `${String(Math.floor(liveSeconds / 3600)).padStart(2, "0")}:${String(Math.floor((liveSeconds % 3600) / 60)).padStart(2, "0")}:${String(liveSeconds % 60).padStart(2, "0")}`;
        const todayPunches = todayRec?.punches || [];

        return (
        <div key="tab-my" className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* ─── LEFT 4-COL STICKY COMMAND RAIL ─── */}
          <aside className="lg:col-span-4 space-y-3 lg:sticky lg:top-2">
            {/* 1. Live Shift Card (or 1-line Biometric Sync Bar) */}
            {!canPunchIn && !canPunchOut ? (
              <div className="rounded-xl border border-hairline bg-surface p-3.5 space-y-2" style={{ boxShadow: "var(--att-shadow-sm)" }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-ink-muted">Today&apos;s Sync</span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${hasIn ? 'bg-[var(--tracker-success-light)] text-[var(--tracker-success)]' : 'bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]'}`}>
                    {hasIn ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                    {hasIn ? `In ${fmt12(todayRec.checkIn)}` : "No Synced Punch"}
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xl font-bold font-mono tabular-nums text-ink">{fmtHM(activeHours)}</span>
                  <span className="text-[11px] font-mono text-ink-muted">Biometric Policy</span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-hairline bg-surface p-4 space-y-3.5" style={{ boxShadow: "var(--att-shadow-sm)" }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider" style={{ color: "var(--module-hr)" }}>
                    Today&apos;s Shift · {TARGET}h Target
                  </span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${hasIn ? 'bg-[var(--tracker-success-light)] text-[var(--tracker-success)]' : 'bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]'}`}>
                    {hasIn ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                    {hasIn ? (isCurrentlyCheckedIn ? "On Shift" : "Checked Out") : "Not Checked In"}
                  </span>
                </div>

                {/* Live Shift Timer & Target Progress */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-2xl font-bold font-mono tabular-nums tracking-tight text-ink">
                      {hasIn ? liveTimer : "00:00:00"}
                    </span>
                    <span className="text-xs font-mono font-semibold tabular-nums text-ink-muted">
                      {Math.round(pct)}% of {TARGET}h
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-surface-1 overflow-hidden">
                    <div
                      className="h-full rounded-full att-tx"
                      style={{ width: `${pct}%`, background: pct >= 100 ? "var(--att-success)" : "var(--att-primary-500)" }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-ink-muted pt-0.5">
                    <span>In: <strong className="text-ink">{hasIn ? fmt12(todayRec.checkIn) : "--:--"}</strong></span>
                    <span>Out: <strong className="text-ink">{hasOut ? fmt12(todayRec.checkOut) : "--:--"}</strong></span>
                  </div>
                </div>

                {/* Primary Thumb-Memory CTA */}
                <div className="pt-1">
                  {!hasIn ? (
                    <button
                      onClick={handleCheckIn}
                      disabled={actionBusy}
                      className="att-tx att-press w-full justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                      style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                    >
                      {actionBusy ? <Loader2 size={15} className="animate-spin" /> : <LogIn size={15} />}
                      Clock In
                    </button>
                  ) : isCurrentlyCheckedIn ? (
                    <button
                      onClick={handleCheckOut}
                      disabled={actionBusy}
                      className="att-tx att-press w-full justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                      style={{ background: "var(--att-cta-bg)", color: "var(--att-cta-ink)" }}
                    >
                      {actionBusy ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />}
                      Clock Out
                    </button>
                  ) : (
                    <button
                      onClick={handleCheckIn}
                      disabled={actionBusy}
                      className="att-tx att-press w-full justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                      style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                    >
                      {actionBusy ? <Loader2 size={15} className="animate-spin" /> : <LogIn size={15} />}
                      Clock In Again
                    </button>
                  )}
                </div>

                {/* Inline Today's Punch Sessions */}
                {todayPunches.length > 0 && (
                  <div className="pt-2.5 border-t border-hairline-soft space-y-1.5">
                    <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-ink-muted">
                      Today&apos;s Punches ({todayPunches.length})
                    </div>
                    <div className="space-y-1">
                      {todayPunches.map((p, idx) => (
                        <div key={idx} className="flex items-center justify-between text-[11px] font-mono tabular-nums px-2 py-1 rounded-md bg-surface-1">
                          <span className="text-ink-muted">#{idx + 1}</span>
                          <span className="text-ink font-medium">
                            {fmt12(p.checkIn)} → {p.checkOut ? fmt12(p.checkOut) : "Active"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. Actionable Exceptions Queue (Surfaces missed/absent days immediately) */}
            <div className="rounded-xl border border-hairline bg-surface p-3.5 space-y-2.5" style={{ boxShadow: "var(--att-shadow-sm)" }}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-ink-muted">
                  Needs Attention
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10.5px] font-bold"
                  style={
                    absentExceptions.length > 0
                      ? { background: "var(--att-warning-bg)", color: "var(--att-warning)" }
                      : { background: "var(--att-success-bg)", color: "var(--att-success)" }
                  }
                >
                  {absentExceptions.length > 0 ? `${absentExceptions.length} Exceptions` : "All Clear"}
                </span>
              </div>

              {absentExceptions.length === 0 ? (
                <p className="text-xs text-ink-muted max-w-[65ch]">
                  ✓ All past workdays in this period have recorded punches or approved leave.
                </p>
              ) : (
                <div className="divide-y divide-hairline-soft">
                  {absentExceptions.slice(0, 4).map((d, idx) => (
                    <div key={idx} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-ink">
                          {d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
                        </div>
                        <div className="text-[11px] text-ink-muted">No punch recorded</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openDayDetails(d)}
                        className="att-tx att-press px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer"
                        style={{ background: "var(--module-hr-light)", color: "var(--module-hr)" }}
                      >
                        Regularize
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* ─── RIGHT 8-COL SCHEDULE & LEDGER WORKSPACE ─── */}
          <div className="lg:col-span-8 space-y-3">
            {/* Compact Period Summary + View Controls */}
            {viewType !== "daywise" && (
              <div className="rounded-xl border border-hairline bg-surface px-4 py-3 grid grid-cols-3 divide-x divide-hairline-soft" style={{ boxShadow: "var(--att-shadow-sm)" }}>
                <div className="pr-3">
                  <div className="text-[10.5px] font-mono uppercase text-ink-muted">Present</div>
                  <div className="text-base sm:text-lg font-bold tabular-nums text-ink mt-0.5">
                    {presentDays} <span className="text-xs font-normal text-ink-muted">/ {workDaysPassed}d</span>
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-[10.5px] font-mono uppercase text-ink-muted">Logged</div>
                  <div className="text-base sm:text-lg font-bold tabular-nums text-ink mt-0.5">{fmtHM(totalHrs)}</div>
                </div>
                <div className="pl-3">
                  <div className="flex items-center justify-between text-[10.5px] font-mono uppercase text-ink-muted">
                    <span>Compliance</span>
                    <span style={{ color: attendRate >= 80 ? "var(--att-success)" : "var(--att-warning)" }}>{attendRate}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-surface-1 overflow-hidden mt-2">
                    <div className="h-full rounded-full att-tx" style={{ width: `${Math.min(attendRate, 100)}%`, background: "var(--att-primary-500)" }} />
                  </div>
                </div>
              </div>
            )}

            {/* Ledger Header & View Switcher */}
            <div className="rounded-xl border border-hairline bg-surface p-3 sm:p-4 space-y-3" style={{ boxShadow: "var(--att-shadow-sm)" }}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-hairline-soft">
                <div className="flex items-center gap-2">
                  <CalendarDays size={16} className="text-[var(--module-hr)]" />
                  <h2 className="text-[15px] font-semibold text-ink">
                    {viewType === "monthly" ? monthNameLabel : viewType === "weekly" ? weekLabel() : dayLabel()}
                  </h2>
                </div>

                {/* View Selector & Navigators */}
                <div className="flex items-center gap-2 flex-wrap">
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
                        onClick={() => openDayDetails(d)}
                        className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-[var(--module-hr-light)] text-[var(--module-hr)] hover:opacity-85 rounded-lg cursor-pointer"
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
                        <span className="text-xs font-bold" style={{ color: hrs >= TARGET ? "var(--att-success)" : "var(--att-ink-muted)" }}>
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
                              <span className="font-semibold" style={{ color: "var(--att-success)" }}>{fmt12(p.checkIn)}</span>
                              <span className="text-ink-subtle">➔</span>
                              <span className={p.checkOut ? "font-semibold" : "font-extrabold"} style={{ color: p.checkOut ? "var(--att-warning)" : "var(--att-success)" }}>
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
                          style={{ color: "var(--module-hr)" }}
                        >
                          Open in Maps
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ── Weekly Ledger (Structured Surface Table) ── */}
            {viewType === "weekly" && (
              <div key={`wk-${weekOffset}`} className="att-view-enter rounded-xl border border-hairline bg-surface overflow-hidden divide-y divide-hairline-soft" style={{ boxShadow: "var(--att-shadow-sm)" }}>
                <div className="hidden sm:grid grid-cols-[150px_130px_1fr_1fr_100px_110px] px-4 py-2 bg-surface-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <span>Day</span>
                  <span>Status</span>
                  <span>Clock In</span>
                  <span>Clock Out</span>
                  <span>Duration</span>
                  <span className="text-right">Action</span>
                </div>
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
                      onClick={() => openDayDetails(d)}
                      className={`att-tx w-full text-left grid grid-cols-1 sm:grid-cols-[150px_130px_1fr_1fr_100px_110px] items-center gap-2 px-4 py-2.5 cursor-pointer hover:bg-surface-1/70 active:scale-[0.995] ${tod ? "bg-[var(--module-hr-light)]/50 border-l-2 border-l-[var(--module-hr)]" : ""}`}
                    >
                      <div className="flex items-center justify-between sm:justify-start gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-semibold text-ink w-8">{DAY_LABELS[d.getDay()]}</span>
                          <span className="text-[12px] text-ink-muted">{d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                          {tod && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold" style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}>Today</span>
                          )}
                        </div>
                        <span className={`sm:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${sty.bg}`}>
                          {st === "present" ? <CheckCircle size={11} /> : st === "absent" ? <XCircle size={11} /> : st === "leave" ? <AlertCircle size={11} /> : <Clock size={11} />}
                          {sty.label}
                        </span>
                      </div>

                      <div className="hidden sm:block">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${sty.bg}`}>
                          {st === "present" ? <CheckCircle size={11} /> : st === "absent" ? <XCircle size={11} /> : st === "leave" ? <AlertCircle size={11} /> : <Clock size={11} />}
                          {sty.label}
                        </span>
                      </div>

                      <div className="flex sm:contents items-center justify-between gap-3 text-xs font-mono tabular-nums text-ink">
                        <div>
                          <span className="sm:hidden text-ink-muted mr-1">In:</span>
                          {rec?.checkIn ? fmt12(rec.checkIn) : <span className="text-ink-muted">—</span>}
                        </div>
                        <div>
                          <span className="sm:hidden text-ink-muted mr-1">Out:</span>
                          {rec?.checkOut ? fmt12(rec.checkOut) : <span className="text-ink-muted">—</span>}
                        </div>
                        <div className="font-semibold">
                          {hrs != null ? fmtHM(hrs) : <span className="text-ink-muted">—</span>}
                        </div>
                      </div>

                      <div className="hidden sm:flex items-center justify-end gap-1 text-xs font-semibold" style={{ color: "var(--module-hr)" }}>
                        <span>{st === "absent" ? "Regularize" : "Details"}</span>
                        <ChevronRight size={13} />
                      </div>
                    </button>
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
                      <div key={lbl} style={idx >= 5 ? { color: "var(--att-error)" } : undefined}>{lbl}</div>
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
                          onClick={() => openDayDetails(d)}
                          className={`min-h-[84px] p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                            tod ? "bg-[var(--module-hr-light)]/50 ring-1 ring-inset ring-[var(--module-hr)]/40" : "hover:bg-surface-1/60"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className={`text-xs font-semibold tabular-nums ${
                              tod ? "inline-flex items-center justify-center w-5 h-5 rounded-full text-white" : "text-ink"
                            }`} style={tod ? { background: "var(--att-primary-600)" } : undefined}>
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
        </div>
        );
      })()}

      {/* ─── SLIDE-OVER DETAIL & REGULARIZATION DRAWER (Anti-Popup Law) ─── */}
      {detailDate && (
        <DayDetailsDrawer 
          date={detailDate}
          record={detailRecord}
          targetHours={TARGET}
          currentUserId={user?.id}
          canRegularize={canRegularize}
          onClose={closeDayDetails}
          onRegularizationSubmitted={() => {
            fetchAll();
            if (canViewApprovals) fetchPendingApprovals();
          }}
        />
      )}

      {/* Mobile Sticky Thumb-Zone Primary Action Bar (Same spot for thumb memory) */}
      {(canPunchIn || canPunchOut) && (
        <div className="sm:hidden fixed bottom-0 inset-x-0 z-30 border-t border-hairline bg-surface/95 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-3" style={{ boxShadow: "0 -4px 16px rgba(15,27,29,0.08)" }}>
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase text-ink-muted">Today&apos;s Shift</div>
            <div className="text-xs font-bold tabular-nums text-ink truncate">
              {hasIn ? `${fmtHM(activeHours)} logged` : "Not checked in"}
            </div>
          </div>
          {!hasIn || !isCurrentlyCheckedIn ? (
            canPunchIn && (
              <button
                type="button"
                onClick={handleCheckIn}
                disabled={actionBusy}
                className="att-tx att-press inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
              >
                {actionBusy ? <Loader2 size={14} className="animate-spin" /> : <LogIn size={14} />}
                {hasIn ? "Clock In Again" : "Clock In"}
              </button>
            )
          ) : (
            canPunchOut && (
              <button
                type="button"
                onClick={handleCheckOut}
                disabled={actionBusy}
                className="att-tx att-press inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{ background: "var(--att-cta-bg)", color: "var(--att-cta-ink)" }}
              >
                {actionBusy ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} />}
                Clock Out
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
};

/* ══════════════════════════════════════════════════════════════════
   SLIDE-OVER DRAWER / MOBILE BOTTOM SHEET WITH 2-STEP REGULARIZATION
   ══════════════════════════════════════════════════════════════════ */
function DayDetailsDrawer({ date, record, targetHours = DEFAULT_TARGET_HOURS, currentUserId, canRegularize = true, onClose, onRegularizationSubmitted }) {
  const TARGET = targetHours;
  if (!date) return null;
  const isWeekendDay = isWeekend(date);
  const status = record ? record.status : isWeekendDay ? "Weekend" : "Absent";
  const punches = record?.punches || [];

  // Multi-step inline regularization state
  const [showRegForm, setShowRegForm] = useState(false);
  const [regStep, setRegStep]         = useState(1); // 1 = Adjust Times, 2 = Reason & Confirm
  const [reqCheckIn, setReqCheckIn]   = useState("");
  const [reqCheckOut, setReqCheckOut] = useState("");
  const [reason, setReason]           = useState("");
  const [isSubmittingReg, setIsSubmittingReg] = useState(false);

  const attRecordId = record?._id || record?.id;
  const timeOrderInvalid = Boolean(reqCheckIn && reqCheckOut && reqCheckOut <= reqCheckIn);
  const step1Invalid = !reqCheckIn || !reqCheckOut || timeOrderInvalid;
  const reasonInvalid = reason.trim().length < 10;

  const startDt = parseAttTime(record?.checkIn, record?.date || date);
  const endDt = record?.checkOut ? parseAttTime(record.checkOut, record?.date || date) : new Date();
  const hrs = record?.workHours != null && Number(record.workHours) > 0
    ? Number(record.workHours)
    : startDt && endDt
      ? Math.max(0, (endDt - startDt) / 3600000)
      : 0;

  const handleCreateRegularization = async (e) => {
    e.preventDefault();
    if (step1Invalid || reasonInvalid) return;
    setIsSubmittingReg(true);
    try {
      const targetDateStr = getLocalDateString(date);
      await axiosInstance.post('/populate/create/regularizations', {
        ...(attRecordId ? { attendanceId: attRecordId } : {}),
        employeeId: currentUserId,
        requestDate: targetDateStr,
        originalCheckIn: record?.checkIn || null,
        originalCheckOut: record?.checkOut || null,
        requestedCheckIn: `${reqCheckIn}:00`,
        requestedCheckOut: `${reqCheckOut}:00`,
        reason: reason.trim(),
        status: "Pending"
      });
      toast.success("Regularization request submitted for manager approval.");
      setShowRegForm(false);
      setRegStep(1);
      if (onRegularizationSubmitted) onRegularizationSubmitted();
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.error || "Unable to submit regularization. Verify times and try again.");
    } finally {
      setIsSubmittingReg(false);
    }
  };

  return createPortal(
    <div data-attendance-theme="teal" className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-center sm:justify-end bg-black/40 backdrop-blur-xs att-backdrop-in h-dvh w-screen">
      <div className="absolute inset-0" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Attendance day details" className="relative w-full sm:max-w-md bg-surface max-h-[88dvh] sm:h-dvh rounded-t-2xl sm:rounded-none flex flex-col p-4 att-drawer-in overflow-y-auto border-t sm:border-t-0 sm:border-l border-hairline" style={{ boxShadow: "var(--att-shadow-drawer)" }}>
        
        {/* Drawer Header */}
        <div className="flex items-center justify-between pb-4 border-b border-hairline">
          <div>
            <h3 className="text-[17px] font-semibold text-ink">
              {new Date(date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">Attendance Ledger &amp; Shift Details</p>
          </div>
          <button onClick={onClose} aria-label="Close attendance detail drawer" className="att-tx p-1.5 hover:bg-surface-1 rounded-lg text-ink-muted hover:text-ink cursor-pointer">
            <X size={18} aria-hidden="true" />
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
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md" style={{ color: "var(--att-success)", background: "var(--att-success-bg)" }}>
                Goal Met ✓
              </span>
            )}
          </div>
        </div>

        {/* Inline Self-Service Regularization (Only for workdays / missed punch days) */}
        {status === "Leave" ? (
          <div className="my-2 p-3 rounded-xl flex items-center gap-2 text-xs border" style={{ background: "var(--att-warning-bg)", borderColor: "var(--att-warning)", color: "var(--att-warning)" }}>
            <span className="h-2 w-2 rounded-full shrink-0" style={{ background: "var(--att-warning)" }} />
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
            {!canRegularize ? (
              <div className="text-xs text-ink-muted">
                <p className="font-semibold text-ink">Punch Regularization Unavailable</p>
                <p className="mt-0.5 max-w-[65ch]">Your current workspace plan does not include self-service regularization. Contact HR to adjust this day&apos;s punch.</p>
              </div>
            ) : !showRegForm ? (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-ink">Need an adjustment?</p>
                  <p className="text-[11px] text-ink-subtle max-w-[65ch]">Missed punch or incorrect hours logged.</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setShowRegForm(true); setRegStep(1); }}
                  className="att-tx att-press px-2.5 py-1 text-xs font-semibold rounded-lg hover:opacity-90 cursor-pointer shrink-0"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  Request Regularization
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateRegularization} className="space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-hairline-soft">
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase" style={{ color: "var(--module-hr)" }}>
                      Step {regStep} of 2
                    </span>
                    <span className="text-xs font-bold text-ink ml-2">
                      {regStep === 1 ? "Adjust Punch Times" : "Reason & Confirm"}
                    </span>
                  </div>
                  <button type="button" onClick={() => { setShowRegForm(false); setRegStep(1); }} className="text-xs text-ink-subtle hover:text-ink cursor-pointer">Cancel</button>
                </div>

                {regStep === 1 ? (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="reg-in" className="text-[11px] font-semibold text-ink block mb-1">
                          Clock-In Time <span style={{ color: "var(--att-error)" }}>*</span>
                        </label>
                        <input
                          id="reg-in"
                          type="time"
                          value={reqCheckIn}
                          onChange={e => setReqCheckIn(e.target.value)}
                          className="w-full px-2 py-1.5 text-xs rounded border border-hairline bg-surface text-ink outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="reg-out" className="text-[11px] font-semibold text-ink block mb-1">
                          Clock-Out Time <span style={{ color: "var(--att-error)" }}>*</span>
                        </label>
                        <input
                          id="reg-out"
                          type="time"
                          value={reqCheckOut}
                          onChange={e => setReqCheckOut(e.target.value)}
                          className="w-full px-2 py-1.5 text-xs rounded border border-hairline bg-surface text-ink outline-none"
                        />
                      </div>
                    </div>
                    {timeOrderInvalid && (
                      <p className="text-[11px]" style={{ color: "var(--att-error)" }}>
                        Enter a clock-out time that is after your clock-in time.
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={step1Invalid}
                      onClick={() => setRegStep(2)}
                      className="att-tx att-press w-full py-1.5 rounded-lg text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                    >
                      Continue to Step 2
                    </button>
                    {step1Invalid && !timeOrderInvalid && (
                      <p className="text-[11px] text-ink-muted">
                        Enter both Clock-In and Clock-Out times to continue to Step 2.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div>
                      <label htmlFor="reg-reason" className="text-[11px] font-semibold text-ink block mb-1">
                        Reason for Regularization <span style={{ color: "var(--att-error)" }}>*</span>
                      </label>
                      <textarea
                        id="reg-reason"
                        rows={2}
                        required
                        value={reason}
                        onChange={e => setReason(e.target.value)}
                        placeholder="Explain why the punch was missed or needs adjustment (min 10 characters)"
                        className="w-full p-2 text-xs rounded border border-hairline bg-surface text-ink outline-none"
                      />
                      {reasonInvalid && reason.length > 0 && (
                        <p className="text-[11px] mt-1" style={{ color: "var(--att-error)" }}>
                          Enter at least 10 characters explaining the missed or incorrect punch.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setRegStep(1)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-hairline bg-surface text-ink cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingReg || reasonInvalid}
                        className="att-tx att-press flex-1 py-1.5 rounded-lg text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1 cursor-pointer"
                        style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                      >
                        {isSubmittingReg ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                        Submit Request
                      </button>
                    </div>
                    {reasonInvalid && (
                      <p className="text-[11px] text-ink-muted">
                        Submit is disabled until you enter at least 10 characters above.
                      </p>
                    )}
                  </>
                )}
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
            <div className="text-center py-4 text-ink-subtle text-xs max-w-[65ch] mx-auto">
              {record?.checkIn
                ? "Single check-in/out session recorded for this shift."
                : "No punch logs recorded for this date. Use Request Regularization above if you worked this day."}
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