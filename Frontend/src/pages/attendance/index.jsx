import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import "../../styles/attendanceTheme.css";
import { createPortal } from "react-dom";
import { useAuth } from "@providers/AuthProvider";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useGenericAPI } from "@hooks/useGenericAPI";
import { usePendingApprovals } from "@hooks/usePendingApprovals";
import axiosInstance from "@api/axiosInstance";
import toast from "react-hot-toast";
import ProfileImage from "@components/Common/ProfileImage";
import SearchableDropdown from "@components/Common/SearchableDropdown";
import SlidingTabs from "@components/Common/SlidingTabs";
import MyShiftHolidaysView from "@components/Attendance/MyShiftHolidaysView";
import { getBrowserLocation } from "@utils/geolocation";
import { buildCheckInPayload, parsePolicyWeekOffDays, shouldRenderDayMetricsGrid } from "@utils/attendanceHelpers";
import {
  LogIn, LogOut, CheckCircle, XCircle,
  Clock, TrendingUp, Zap, ChevronLeft, ChevronRight, Plus, MapPin,
  Users, CheckSquare, Search, SlidersHorizontal, ArrowRight,
  ShieldCheck, AlertCircle, CalendarDays, Check, X, FileText,
  Activity, ExternalLink, RefreshCw, Send, Loader2, Lock, AlertTriangle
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

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DEFAULT_TARGET_HOURS = 8;

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

/* ════════════════════════════════
   SPEEDOMETER / ODOMETER ROLLING NUMBER
   ════════════════════════════════ */
const RollingText = ({ value }) => (
  <span className="att-odo" aria-label={value}>
    {String(value).split("").map((ch, idx) => {
      if (/\d/.test(ch)) {
        const d = Number(ch);
        return (
          <span key={`d-${idx}`} className="att-odo-digit" aria-hidden="true">
            <span className="att-odo-reel" style={{ transform: `translateY(-${d * 10}%)` }}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <span key={n}>{n}</span>
              ))}
            </span>
          </span>
        );
      }
      return (
        <span key={`c-${idx}`} aria-hidden="true" className="whitespace-pre">
          {ch}
        </span>
      );
    })}
  </span>
);

const fmtShortHMS = (hrs) => {
  const totalSecs = Math.max(0, Math.floor(Number(hrs || 0) * 3600));
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
};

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

/* ════════════════════════════════
   5-MINUTE IN-MEMORY CACHE (instant back/forth navigation)
   ════════════════════════════════ */
const _ATT_CACHE_TTL_MS = 5 * 60 * 1000;
const _ATT_CACHE = new Map();

const getCachedAttendance = (userId) => {
  if (!userId) return null;
  const entry = _ATT_CACHE.get(String(userId));
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > _ATT_CACHE_TTL_MS) return null;
  return entry;
};

const setCachedAttendance = (userId, patch) => {
  if (!userId) return;
  const key = String(userId);
  const prev = _ATT_CACHE.get(key) || {};
  _ATT_CACHE.set(key, { ...prev, ...patch, updatedAt: Date.now() });
};

const AttendancePage = () => {
  const { user, loading: authLoading } = useAuth();
  const { can, isSuperAdmin } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const { read, create, update } = useGenericAPI();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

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

  // Dynamic capability gates for manager/admin items inside "More" (zero hardcoded role names)
  const canViewShiftRoster = Boolean(
    isSuperAdmin ||
    hasAnyCapability(['shift_roster:view', 'attendance:shifts:manage']) ||
    can('read', 'shift_assignments') ||
    can('update', 'shifts')
  );

  const canManagePolicies = Boolean(
    isSuperAdmin ||
    can('create', 'attendance_policies') ||
    can('update', 'attendance_policies')
  );

  const hasMoreMenuItems = canViewTeam || canViewApprovals || canViewShiftRoster || canManagePolicies;

  // ── My Attendance States (hydrated immediately from 5-min TTL cache when available) ──
  const initialCache = getCachedAttendance(user?.id);
  const [todayRec, setTodayRec] = useState(() => initialCache?.todayRec ?? null);
  const [records, setRecords] = useState(() => initialCache?.records ?? []);
  const [pageLoading, setPageLoading] = useState(() => !initialCache);
  const [actionBusy, setActionBusy] = useState(false);
  const [now, setNow] = useState(new Date());

  // View settings states: Daywise is the default primary UX
  const [viewType, setViewType] = useState("weekly"); // "daywise" | "weekly" | "monthly"
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth()); // 0-11
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDayOffset, setSelectedDayOffset] = useState(0);

  const { isModuleEnabled, isFeatureEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");
  const canRegularize = isFeatureEnabled("attendance", "regularization");
  const canApplyPermission = isFeatureEnabled("attendance", "short_permissions") || isSuperAdmin;
  const scrollContainerRef = useRef(null);
  const savedScrollTopRef = useRef(0);
  const [detailDate, setDetailDate] = useState(null);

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
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamSearch, setTeamSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const teamSearchRef = useRef(null);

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

  const [attendancePolicy, setAttendancePolicy] = useState(null);

  useEffect(() => {
    if (authLoading || !user?.id) return;
    axiosInstance.post('/populate/read/attendance_policies', { limit: 1, filter: { status: 1 } })
      .then((res) => {
        const pol = res.data?.data?.[0];
        if (pol) setAttendancePolicy(pol);
        if (pol?.full_day_threshold_hours) setTargetHours(Number(pol.full_day_threshold_hours));
      })
      .catch(() => { });
  }, [authLoading, user?.id]);

  const {
    pendingApprovals,
    loading: approvalsLoading,
    actionBusy: approvalActionBusy,
    fetchPendingApprovals,
    resolveApproval,
  } = usePendingApprovals(canViewApprovals);

  /* Clock ticking + local geo-fence error message + optimistic confirmation pulse */
  const [geoError, setGeoError] = useState("");
  const [lastFailedAction, setLastFailedAction] = useState(null);
  const [selfieDataUrl, setSelfieDataUrl] = useState("");
  const [confirmPulse, setConfirmPulse] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreMenuRef = useRef(null);
  const [holidayDates, setHolidayDates] = useState(() => new Set());
  const [weekOffDaysSet, setWeekOffDaysSet] = useState(() => new Set([0]));
  const isWeekend = useCallback((d) => weekOffDaysSet.has(new Date(d).getDay()), [weekOffDaysSet]);
  const [selectedStripDate, setSelectedStripDate] = useState(() => {
    const qd = searchParams.get("date");
    if (qd && /^\d{4}-\d{2}-\d{2}$/.test(qd)) {
      const dt = new Date(`${qd}T00:00:00`);
      if (!isNaN(dt.getTime()) && dt <= new Date()) return dt;
    }
    return new Date();
  });
  const [monthRecords, setMonthRecords] = useState([]);
  const [myRegularizations, setMyRegularizations] = useState({});
  const [showMonthlyFlip, setShowMonthlyFlip] = useState(() => searchParams.get("view") === "monthly");
  const [reportMonth, setReportMonth] = useState(() => {
    const qm = Number(searchParams.get("month"));
    return Number.isInteger(qm) && qm >= 0 && qm <= 11 ? qm : new Date().getMonth();
  });
  const [reportYear, setReportYear] = useState(() => {
    const qy = Number(searchParams.get("year"));
    const curY = new Date().getFullYear();
    return Number.isInteger(qy) && qy >= 2020 && qy <= curY ? qy : curY;
  });
  const [reportRecords, setReportRecords] = useState([]);
  const [reportLoading, setReportLoading] = useState(false);
  const reportCacheRef = useRef(new Map());
  const [shiftInfo, setShiftInfo] = useState({ name: null, start: "09:00", end: "18:30", graceMins: 15, label: "09:00 AM - 06:30 PM", unassigned: false });
  const [geoFencePolicy, setGeoFencePolicy] = useState({ enabled: false, strict: false, radius: 200, lat: null, lng: null });
  const [geoStatus, setGeoStatus] = useState("idle"); // idle | checking | inside | outside | blocked
  const [activeLocks, setActiveLocks] = useState([]);
  const [locksFailed, setLocksFailed] = useState(false);
  const [compOffConfirm, setCompOffConfirm] = useState(false);
  const [snoozeTick, setSnoozeTick] = useState(0);
  const [permOpen, setPermOpen] = useState(false);
  const [permBusy, setPermBusy] = useState(false);
  const [permRemainingHrs, setPermRemainingHrs] = useState(null);
  const [permForm, setPermForm] = useState({ type: "LATE_CHECKIN", date: getLocalDateString(), duration_minutes: 30, reason: "" });
  const lastDayRef = useRef(getLocalDateString());
  const tapAnchorRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  /* Guard tab close while an optimistic punch sync is still in flight */
  useEffect(() => {
    if (!actionBusy) return;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [actionBusy]);

  /* Close More menu on outside click or Escape key */
  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [moreOpen]);

  /* Lazy-fetch personal monthly report when flipped (5-min per-month memory cache) */
  useEffect(() => {
    if (!showMonthlyFlip || !user?.id) return;
    const key = `${user.id}-${reportYear}-${reportMonth}`;
    const cached = reportCacheRef.current.get(key);
    if (cached && Date.now() - cached.updatedAt < _ATT_CACHE_TTL_MS) {
      setReportRecords(cached.data);
      return;
    }
    const today = new Date();
    if (reportMonth === today.getMonth() && reportYear === today.getFullYear() && monthRecords.length > 0) {
      setReportRecords(monthRecords);
    }
    setReportLoading(true);
    const first = new Date(reportYear, reportMonth, 1);
    const last = new Date(reportYear, reportMonth + 1, 0);
    axiosInstance.post('/populate/read/attendances', {
      filter: {
        employee: user.id,
        date__gte: getLocalDateString(first),
        date__lte: getLocalDateString(last),
      },
      limit: 50,
    })
      .then((res) => {
        const list = (res?.data?.data || []).map(normalizeAttendance);
        reportCacheRef.current.set(key, { data: list, updatedAt: Date.now() });
        setReportRecords(list);
      })
      .catch(() => { })
      .finally(() => setReportLoading(false));
  }, [showMonthlyFlip, reportMonth, reportYear, user?.id, monthRecords]);

  /* Fetch assigned shift / policy + configured holidays */
  useEffect(() => {
    if (authLoading || !user?.id) return;
    axiosInstance.post('/populate/read/holidays', { limit: 100, filter: { status: 1 } })
      .then((res) => {
        const list = res.data?.data || [];
        setHolidayDates(new Set(list.map((h) => String(h.date || "").slice(0, 10)).filter(Boolean)));
      })
      .catch(() => { });
    axiosInstance.post('/populate/read/attendance_policies', { limit: 1, filter: { status: 1 } })
      .then((res) => {
        const pol = res.data?.data?.[0];
        if (pol?.full_day_threshold_hours) setTargetHours(Number(pol.full_day_threshold_hours));
        if (pol?.grace_period_mins != null) {
          setShiftInfo((prev) => ({ ...prev, graceMins: Number(pol.grace_period_mins) }));
        }
        if (pol) {
          setWeekOffDaysSet(parsePolicyWeekOffDays(pol.week_off_days));
          setGeoFencePolicy({
            enabled: Boolean(pol.geo_fence_enabled),
            strict: Boolean(pol.geo_fence_strict_block),
            radius: Number(pol.geo_fence_radius_meters || 200),
            lat: pol.office_latitude != null ? Number(pol.office_latitude) : null,
            lng: pol.office_longitude != null ? Number(pol.office_longitude) : null,
          });
        }
      })
      .catch(() => { });
    axiosInstance.post('/populate/read/attendance_locks', { limit: 50, filter: { is_active: true } })
      .then((res) => { setActiveLocks(res.data?.data || []); setLocksFailed(false); })
      .catch(() => { setLocksFailed(true); });
    if (canApplyPermission) {
      const nowDt = new Date();
      axiosInstance.post('/populate/read/permission_balances', { limit: 1, filter: { employee: user.id, year: nowDt.getFullYear(), month: nowDt.getMonth() + 1, status: 1 } })
        .then((res) => { const b = res.data?.data?.[0]; if (b?.remaining_hours != null) setPermRemainingHrs(Number(b.remaining_hours)); })
        .catch(() => { });
    }

    axiosInstance.post('/populate/read/shift_assignments', {
      limit: 20,
      filter: { employeeId: user.id, is_active: true, status: 1 },
      populate: ["shiftId"],
    })
      .then((res) => {
        const list = res.data?.data || [];
        const todayStrLocal = getLocalDateString();
        const active = list
          .filter((a) => {
            const st = String(a.start_date || "").slice(0, 10);
            const en = a.end_date ? String(a.end_date).slice(0, 10) : null;
            return st && st <= todayStrLocal && (!en || en >= todayStrLocal);
          })
          .sort((a, b) => String(b.start_date || "").localeCompare(String(a.start_date || "")))[0];
        const sh = active?.shiftId || active?.shift;
        if (sh?.start_time && sh?.end_time) {
          const s = String(sh.start_time).slice(0, 5);
          const e = String(sh.end_time).slice(0, 5);
          setShiftInfo((prev) => ({
            name: sh.name || "Assigned Shift",
            start: s,
            end: e,
            graceMins: sh.grace_period_mins != null ? Number(sh.grace_period_mins) : prev.graceMins,
            label: `${fmt12(s)} - ${fmt12(e)}`,
            unassigned: false,
          }));
        } else {
          setShiftInfo((prev) => ({
            ...prev,
            name: null,
            label: "Unassigned",
            unassigned: true,
          }));
        }
      })
      .catch(() => {
        axiosInstance.post('/populate/read/shifts', { limit: 1, filter: { is_active: true, status: 1 } })
          .then((res) => {
            const sh = res.data?.data?.[0];
            if (sh?.start_time && sh?.end_time) {
              const s = String(sh.start_time).slice(0, 5);
              const e = String(sh.end_time).slice(0, 5);
              setShiftInfo((prev) => ({
                name: sh.name || null,
                start: s,
                end: e,
                graceMins: sh.grace_period_mins != null ? Number(sh.grace_period_mins) : prev.graceMins,
                label: `${fmt12(s)} - ${fmt12(e)}`,
                unassigned: false,
              }));
            }
          })
          .catch(() => { });
      });
  }, [authLoading, user?.id]);

  /* Fetch current month summary (+ trailing 7 days for cross-month rolling strip) */
  const fetchMonthSummary = useCallback(async () => {
    if (!user?.id) return;
    try {
      const today = new Date();
      const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      const sevenAgo = new Date(today);
      sevenAgo.setDate(today.getDate() - 6);
      const rangeStart = sevenAgo < firstOfMonth ? sevenAgo : firstOfMonth;
      const last = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      const res = await axiosInstance.post('/populate/read/attendances', {
        filter: {
          employee: user.id,
          date__gte: getLocalDateString(rangeStart),
          date__lte: getLocalDateString(last),
        },
        limit: 50,
      });
      setMonthRecords((res?.data?.data || []).map(normalizeAttendance));
    } catch {
      /* silent fallback */
    }
  }, [user?.id]);

  const fetchMyRegularizations = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await axiosInstance.post("/populate/read/regularizations", {
        filter: { employeeId: user.id },
        sort: { id: -1 },
        limit: 40,
      });
      const rows = res?.data?.data || [];
      const byDate = {};
      for (const r of rows) {
        const dKey = String(r.requestDate || r.request_date || "").slice(0, 10);
        if (dKey && (!byDate[dKey] || r.status === "Pending")) byDate[dKey] = r;
      }
      setMyRegularizations(byDate);
    } catch {
      /* silent fallback */
    }
  }, [user?.id]);

  /* Active work & break calculators (explicit breaks + biometric IN/OUT gaps >= 60s) */
  const { activeHours, activeBreakMinutes, isOnBreak } = useMemo(() => {
    if (!todayRec?.checkIn) return { activeHours: 0, activeBreakMinutes: 0, isOnBreak: false };
    const punches = todayRec.punches || [];
    if (punches.length > 0) {
      let workMs = 0;
      let breakMs = 0;
      let onBreak = false;
      const workSessions = [];
      const explicitBreaks = [];

      punches.forEach((p) => {
        const start = parseAttTime(p.checkIn, todayRec.date);
        const end = p.checkOut ? parseAttTime(p.checkOut, todayRec.date) : now;
        if (!start || !end) return;
        const anchor = !p.checkOut && p.punchType !== "break" && tapAnchorRef.current?.date === String(todayRec.date || "").slice(0, 10) && Math.abs(start.getTime() - tapAnchorRef.current.tapMs) < 15000
          ? Math.min(start.getTime(), tapAnchorRef.current.tapMs)
          : start.getTime();
        const diff = Math.max(0, end.getTime() - anchor);
        if (p.punchType === "break") {
          breakMs += diff;
          explicitBreaks.push([start.getTime(), end.getTime()]);
          if (!p.checkOut) onBreak = true;
        } else {
          workMs += diff;
          workSessions.push({ start: start.getTime(), end: p.checkOut ? end.getTime() : null });
        }
      });

      workSessions.sort((a, b) => a.start - b.start);
      for (let i = 0; i < workSessions.length - 1; i++) {
        const prevEnd = workSessions[i].end;
        const nextStart = workSessions[i + 1].start;
        if (prevEnd && nextStart > prevEnd) {
          const gapMs = nextStart - prevEnd;
          const covered = explicitBreaks.some(([bs, be]) => bs <= prevEnd + 5000 && be >= nextStart - 5000);
          if (!covered && gapMs >= 60_000) breakMs += gapMs;
        }
      }

      return {
        activeHours: workMs / 3_600_000,
        activeBreakMinutes: breakMs / 60_000,
        isOnBreak: onBreak || Boolean(todayRec.isOnBreak),
      };
    }
    const start = parseAttTime(todayRec.checkIn, todayRec.date);
    const end = todayRec.checkOut ? parseAttTime(todayRec.checkOut, todayRec.date) : now;
    const anchor = start && !todayRec.checkOut && tapAnchorRef.current?.date === String(todayRec.date || "").slice(0, 10) && Math.abs(start.getTime() - tapAnchorRef.current.tapMs) < 15000
      ? Math.min(start.getTime(), tapAnchorRef.current.tapMs)
      : start?.getTime();
    return {
      activeHours: anchor && end ? Math.max(0, (end.getTime() - anchor) / 3_600_000) : 0,
      activeBreakMinutes: Number(todayRec.breakMinutes || 0),
      isOnBreak: Boolean(todayRec.isOnBreak),
    };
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
        const yest = new Date(); yest.setDate(yest.getDate() - 1);
        const yestStr = getLocalDateString(yest);
        const isOvernightShift = shiftInfo.end < shiftInfo.start;
        const match = list.find((r) => String(r.date || '').slice(0, 10) === todayStr) ||
          (isOvernightShift ? list.find((r) => String(r.date || '').slice(0, 10) === yestStr && r.checkIn && !r.checkOut) : null) ||
          null;
        setTodayRec(match);
        setCachedAttendance(user.id, { records: list, todayRec: match });
      } else {
        setCachedAttendance(user.id, { records: list });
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
    fetchMonthSummary();
    fetchMyRegularizations();
    const cached = getCachedAttendance(user.id);
    if (cached) {
      if (cached.records) setRecords(cached.records);
      if (cached.todayRec !== undefined) setTodayRec(cached.todayRec);
      setPageLoading(false);
      // Silent background refresh only if cache is older than 60s
      if (Date.now() - cached.updatedAt < 60_000) return;
    }
    fetchAll();
  }, [user?.id, authLoading, fetchAll, fetchMonthSummary, fetchMyRegularizations]);

  useEffect(() => {
    if (!user?.id || authLoading || !canViewApprovals) return;
    fetchPendingApprovals();
  }, [user?.id, authLoading, canViewApprovals, fetchPendingApprovals]);

  /* Auto-refresh on tab focus or midnight rollover so open tabs never stay stale */
  useEffect(() => {
    if (!user?.id) return;
    const syncIfNeeded = () => {
      if (document.visibilityState === "hidden") return;
      const curDay = getLocalDateString();
      if (curDay !== lastDayRef.current) lastDayRef.current = curDay;
      fetchTodayRecord();
      fetchAll();
      fetchMonthSummary();
    };
    document.addEventListener("visibilitychange", syncIfNeeded);
    const id = setInterval(() => {
      if (getLocalDateString() !== lastDayRef.current) syncIfNeeded();
    }, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", syncIfNeeded);
      clearInterval(id);
    };
  }, [user?.id, fetchTodayRecord, fetchAll, fetchMonthSummary]);

  /* Pre-flight location readiness check before user taps Punch In */
  useEffect(() => {
    if (!user?.id || authLoading || !geoFencePolicy.enabled) return;
    let cancelled = false;
    setGeoStatus("checking");
    const runCheck = async () => {
      try {
        if (navigator?.permissions?.query) {
          const perm = await navigator.permissions.query({ name: "geolocation" });
          if (perm.state === "denied" && !cancelled) { setGeoStatus("blocked"); return; }
        }
      } catch { /* Safari / unsupported */ }
      const res = await getBrowserLocation({ timeout: 2500 }).catch(() => ({ status: "DENIED" }));
      if (cancelled) return;
      if (res.status === "DENIED") { setGeoStatus("blocked"); return; }
      if (!res.location) { setGeoStatus("idle"); return; }
      if (geoFencePolicy.lat != null && geoFencePolicy.lng != null) {
        const toRad = (v) => (v * Math.PI) / 180;
        const dLat = toRad(res.location.latitude - geoFencePolicy.lat);
        const dLon = toRad(res.location.longitude - geoFencePolicy.lng);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(geoFencePolicy.lat)) * Math.cos(toRad(res.location.latitude)) * Math.sin(dLon / 2) ** 2;
        const dist = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        setGeoStatus(dist <= geoFencePolicy.radius ? "inside" : "outside");
      } else {
        setGeoStatus("inside");
      }
    };
    runCheck();
    return () => { cancelled = true; };
  }, [user?.id, authLoading, geoFencePolicy]);

  const extractErrMsg = (e) => {
    const d = e?.response?.data;
    const raw = d?.message || d?.detail || d?.error || d;
    if (typeof raw === "string") return raw;
    if (raw && typeof raw === "object") {
      if (typeof raw.message === "string") return raw.message;
      if (typeof raw.detail === "string") return raw.detail;
      if (raw.details && typeof raw.details === "object") {
        const firstVal = Object.values(raw.details)[0];
        if (Array.isArray(firstVal) && firstVal[0]) return String(firstVal[0]);
        if (typeof firstVal === "string") return firstVal;
      }
    }
    return "";
  };

  /* Optimistic Punch Action Handler — Doherty Threshold (< 16ms UI response, background sync + rollback on rare error) */
  const buildOptimisticRec = (prev, action, nowIso, todayStr) => {
    const base = prev ? { ...prev, punches: [...(prev.punches || [])] } : {
      id: null,
      _id: null,
      employee: user?.id,
      date: todayStr,
      status: "Present",
      checkIn: nowIso,
      checkOut: null,
      workHours: 0,
      breakMinutes: 0,
      isOnBreak: false,
      punches: [],
    };
    const punches = [...(base.punches || [])];
    const closeOpen = () => {
      for (let i = punches.length - 1; i >= 0; i--) {
        if (!punches[i].checkOut) {
          punches[i] = { ...punches[i], checkOut: nowIso };
          break;
        }
      }
    };

    if (action === "check_in") {
      if (!base.checkIn) base.checkIn = nowIso;
      base.checkOut = null;
      base.isOnBreak = false;
      punches.push({ id: `opt-${Date.now()}`, punchType: "work", checkIn: nowIso, checkOut: null });
    } else if (action === "check_out") {
      closeOpen();
      base.checkOut = nowIso;
      base.isOnBreak = false;
    } else if (action === "start_break") {
      closeOpen();
      base.checkOut = null;
      base.isOnBreak = true;
      punches.push({ id: `opt-${Date.now()}`, punchType: "break", checkIn: nowIso, checkOut: null });
    } else if (action === "end_break") {
      closeOpen();
      base.checkOut = null;
      base.isOnBreak = false;
      punches.push({ id: `opt-${Date.now()}`, punchType: "work", checkIn: nowIso, checkOut: null });
    }
    base.punches = punches;
    return base;
  };

  const handlePunchAction = async (action, successLabel) => {
    if (!user || actionBusy) return;
    const prevTodayRec = todayRec;
    const todayStr = getLocalDateString();
    const nowIso = new Date().toISOString();

    // 1. Respond IMMEDIATELY (<16ms): optimistic state + cache update + SVG check-draw pulse
    tapAnchorRef.current = (action === "check_in" || action === "end_break") ? { date: todayStr, tapMs: Date.now() } : null;
    setGeoError("");
    setLastFailedAction(null);
    const optimistic = buildOptimisticRec(prevTodayRec, action, nowIso, todayStr);
    setTodayRec(optimistic);
    setCachedAttendance(user.id, { todayRec: optimistic });
    setConfirmPulse(true);
    setTimeout(() => setConfirmPulse(false), 620);
    setActionBusy(true);

    // 2. Sync with GPS & backend in background; roll back cleanly only on rare rejection/failure
    try {
      const locRes = await getBrowserLocation().catch(() => ({ status: "DENIED", location: null }));
      const loc = locRes?.location || undefined;
      let existingId = prevTodayRec?._id || prevTodayRec?.id;

      if (!existingId && action === "check_in") {
        const lookup = await axiosInstance.post('/populate/read/attendances', {
          filter: { employee: user.id, date: todayStr },
          limit: 1,
        });
        const found = lookup?.data?.data?.[0];
        existingId = found?._id || found?.id || null;
      }

      if (action === "check_in" && !existingId) {
        const checkInBody = buildCheckInPayload({
          employee: user.id,
          date: todayStr,
          status: "Present",
          locRes,
        });
        if (selfieDataUrl) checkInBody.selfie_url = selfieDataUrl;
        await create('attendances', checkInBody, successLabel);
      } else if (existingId) {
        await update('attendances', existingId, {
          punchAction: action,
          ...(loc ? { location: loc } : {}),
          ...(action === "check_in" && selfieDataUrl ? { selfie_url: selfieDataUrl } : {}),
        }, successLabel);
      }
      await fetchTodayRecord();
      await fetchAll();
      await fetchMonthSummary();
    } catch (e) {
      // Revert optimistic UI & cache immediately if server rejected
      tapAnchorRef.current = null;
      setTodayRec(prevTodayRec);
      setCachedAttendance(user.id, { todayRec: prevTodayRec });
      setConfirmPulse(false);
      setLastFailedAction({ action, successLabel });
      const msg = extractErrMsg(e);
      setGeoError(msg || "Could not save punch. Check your connection and try again.");
      console.error(e);
    } finally {
      setActionBusy(false);
    }
  };

  const handleCheckIn = () => handlePunchAction("check_in", "Punched in!");
  const handleCheckOut = () => handlePunchAction("check_out", "Punched out!");
  const handleStartBreak = () => handlePunchAction("start_break", "Break started");
  const handleResumeWork = () => handlePunchAction("end_break", "Welcome back! Work resumed");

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
    if (isFuture(d)) return "future";
    if (isWeekend(d)) return "weekend";
    if (!r) return "absent";
    if (r.checkIn) return "present";
    return "absent";
  };

  const STATUS = {
    present: { bg: "bg-[var(--tracker-success-light)] text-[var(--tracker-success)]", label: "Present" },
    absent: { bg: "bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]", label: "Absent" },
    leave: { bg: "bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]", label: "Leave" },
    weekend: { bg: "bg-surface-2 text-ink-muted", label: "Weekend" },
    future: { bg: "bg-transparent text-ink-subtle border border-dashed border-hairline", label: "Upcoming" },
  };

  const isCurrentlyCheckedIn = Boolean(
    todayRec &&
    todayRec.checkIn &&
    ((todayRec.punches && todayRec.punches.length > 0)
      ? todayRec.punches.some((p) => !p.checkOut)
      : !todayRec.checkOut)
  );

  const hasIn = Boolean(todayRec?.checkIn);
  const hasOut = Boolean(todayRec?.checkOut);
  const pct = Math.min((activeHours / TARGET) * 100, 100);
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
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full w-full bg-canvas text-ink px-4 py-5 sm:px-8 sm:py-6 flex flex-col"
      aria-busy="true"
      aria-label="Loading attendance"
    >
      <div className="max-w-6xl xl:max-w-[1260px] w-full mx-auto lg:my-auto space-y-5">
        {/* Breadcrumb skeleton */}
        <div className="h-3.5 w-44 att-skeleton rounded-full" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Punch Card Skeleton */}
          <div
            className="lg:col-span-5 rounded-3xl p-7 sm:p-9 flex flex-col justify-between min-h-[470px] border border-hairline bg-surface"
            style={{ boxShadow: "var(--att-shadow-sm)" }}
          >
            <div className="space-y-3">
              <div className="h-3.5 w-24 att-skeleton rounded-full" />
              <div className="h-8 w-56 att-skeleton rounded-xl" />
              <div className="h-4 w-72 max-w-full att-skeleton rounded-full" />
            </div>
            <div className="flex flex-col items-center justify-center py-6">
              <div className="h-[176px] w-[176px] rounded-full att-skeleton" />
            </div>
            <div className="flex items-center justify-between pt-2">
              <div className="h-3 w-20 att-skeleton rounded-full" />
              <div className="h-3 w-16 att-skeleton rounded-full" />
              <div className="h-3 w-28 att-skeleton rounded-full" />
            </div>
          </div>

          {/* Right Cards Skeleton */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            <div
              className="rounded-3xl bg-surface border border-hairline p-6 sm:p-7 space-y-5"
              style={{ boxShadow: "var(--att-shadow-sm)" }}
            >
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="flex flex-col items-center gap-2 py-2">
                    <div className="h-3 w-7 att-skeleton rounded-full" />
                    <div className="h-10 w-10 rounded-full att-skeleton" />
                    <div className="h-3 w-5 att-skeleton rounded-full" />
                  </div>
                ))}
              </div>
              <div className="h-3.5 w-60 max-w-full att-skeleton rounded-full" />
            </div>

            <div
              className="rounded-3xl bg-surface border border-hairline p-6 sm:p-7 flex-1 flex flex-col justify-between gap-5"
              style={{ boxShadow: "var(--att-shadow-sm)" }}
            >
              <div className="space-y-4">
                <div className="h-5 w-44 att-skeleton rounded-lg" />
                <div className="grid grid-cols-4 gap-3 pt-1">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="space-y-1.5">
                      <div className="h-3 w-10 att-skeleton rounded-full" />
                      <div className="h-5 w-16 att-skeleton rounded-lg" />
                    </div>
                  ))}
                </div>
              </div>
              <div className="h-12 w-full att-skeleton rounded-2xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const detailRecord = detailDate
    ? records.find((r) => isSameDay(r.date, detailDate)) ||
      reportRecords.find((r) => isSameDay(r.date, detailDate)) ||
      monthRecords.find((r) => isSameDay(r.date, detailDate)) ||
      null
    : null;

  /* ── 4-State Figma Model & Derived Real Data ── */
  const firstName =
    user?.first_name ||
    user?.firstName ||
    user?.basicInfo?.firstName ||
    (user?.name ? String(user.name).split(" ")[0] : "") ||
    "there";

  const todayFormatted = now.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" });
  const greetingPrefix = now.getHours() < 12 ? "Good morning" : now.getHours() < 17 ? "Good afternoon" : "Good evening";

  const shiftStartLabel = fmt12(shiftInfo.start);
  const graceCutoffDt = (() => {
    const [hh, mm] = String(shiftInfo.start || "09:00").split(":").map(Number);
    const dt = new Date();
    dt.setHours(hh || 9, (mm || 0) + (shiftInfo.graceMins || 15), 0, 0);
    return dt;
  })();
  const graceTimeLabel = graceCutoffDt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });

  const shiftEndDt = (() => {
    const [hh, mm] = String(shiftInfo.end || "18:30").split(":").map(Number);
    const dt = new Date();
    dt.setHours(hh || 18, mm || 30, 0, 0);
    return dt;
  })();
  const isMiddayOut = !isCurrentlyCheckedIn && hasIn && activeHours < TARGET * 0.85 && now < shiftEndDt;
  const isStaleOpenSession = isCurrentlyCheckedIn && activeHours > 16;

  const punchState = !hasIn
    ? "before"
    : isOnBreak
      ? "break"
      : isCurrentlyCheckedIn
        ? "working"
        : isMiddayOut
          ? "paused"
          : "done";

  const fmtShortHM = (hrs) => {
    const totalMins = Math.max(0, Math.round(Number(hrs || 0) * 60));
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return `${h}h ${m}m`;
  };

  const fmtBreakTimer = (minsFloat) => {
    const totalMins = Math.max(0, Math.floor(Number(minsFloat || 0)));
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return `${h}h ${String(m).padStart(2, "0")}m`;
  };

  const remainingHrs = Math.max(0, TARGET - activeHours);
  const estimatedEndTime = (() => {
    if (remainingHrs <= 0) return null;
    const end = new Date(now.getTime() + remainingHrs * 3_600_000);
    return end.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  })();

  const nextWorkDayLabel = (() => {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return d.toLocaleDateString("en-US", { weekday: "long" });
  })();

  // Rolling last 7 days ending today (so Monday morning never hides Friday's missed punch)
  const stripDays = (() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      return d;
    });
  })();

  const getStripRec = (d) =>
    records.find((r) => isSameDay(r.date, d)) || monthRecords.find((r) => isSameDay(r.date, d)) || null;

  const joiningDateStr = String(
    user?.joining_date || user?.joiningDate || user?.professionalInfo?.date_of_joining || user?.date_joined || ""
  ).slice(0, 10);

  const getStripStatus = (d) => {
    const dStr = getLocalDateString(d);
    if (joiningDateStr && /^\d{4}-\d{2}-\d{2}$/.test(joiningDateStr) && dStr < joiningDateStr) return "prejoin";
    const r = getStripRec(d);
    if (r && (r.status === "On Leave" || r.status === "Leave")) return "leave";
    if (holidayDates.has(dStr)) return "holiday";
    if (r && r.status === "Half Day") return "half";
    if (isFuture(d)) return "upcoming";
    if (isWeekend(d)) return "weekoff";
    if (myRegularizations[dStr]?.status === "Approved") return "present";
    if (!r || !r.checkIn) return isToday(d) ? "today" : "absent";
    if (r.checkIn && !r.checkOut && !isToday(d)) return "missed_out";
    if (r.workHours > 0 && r.workHours < TARGET / 2 && !isToday(d)) return "half";
    return "present";
  };

  const monthSummary = (() => {
    let present = 0;
    let half = 0;
    let absent = 0;
    const today = new Date();
    const lastDay = today.getDate();
    for (let day = 1; day <= lastDay; day++) {
      const d = new Date(today.getFullYear(), today.getMonth(), day);
      const dStr = getLocalDateString(d);
      if (joiningDateStr && /^\d{4}-\d{2}-\d{2}$/.test(joiningDateStr) && dStr < joiningDateStr) continue;
      if (isWeekend(d) || holidayDates.has(dStr)) continue;
      const r = monthRecords.find((rec) => isSameDay(rec.date, d));
      if (!r || !r.checkIn) {
        if (!isToday(d)) absent += 1;
      } else if (r.status === "Half Day" || (r.workHours > 0 && r.workHours < TARGET / 2 && !isToday(d))) {
        half += 1;
      } else {
        present += 1;
      }
    }
    return { present, half, absent };
  })();

  const selRec = getStripRec(selectedStripDate);
  const selStatus = getStripStatus(selectedStripDate);
  const selStatusLabel = {
    present: "Present",
    half: "Half day",
    absent: "Absent",
    missed_out: "Missing check-out",
    leave: "On leave",
    holiday: "Holiday",
    weekoff: "Week off",
    prejoin: "Before joining",
    today: "Not punched in",
    upcoming: "Upcoming",
  }[selStatus] || "—";

  const selReg = myRegularizations[getLocalDateString(selectedStripDate)] || null;
  const selHasPendingReg = selReg?.status === "Pending";
  const selHasApprovedReg = selReg?.status === "Approved";
  const userDeptId = user?.department_id ?? user?.department?.id ?? user?.department ?? null;
  const isDateLocked = (d) => {
    const dStr = getLocalDateString(d);
    return activeLocks.some((l) => dStr >= String(l.start_date).slice(0, 10) && dStr <= String(l.end_date).slice(0, 10) && (l.department == null || l.department === userDeptId));
  };
  const selIsToday = isToday(selectedStripDate);
  const selIsLocked = isDateLocked(selectedStripDate);
  const selNeedsFix = !selHasPendingReg && !selHasApprovedReg && !selIsToday && !selIsLocked && (selStatus === "half" || selStatus === "absent" || selStatus === "missed_out") && (canRegularize || isSuperAdmin);

  const todayStr = getLocalDateString();
  const todayNonWorking = !hasIn && (holidayDates.has(todayStr) ? "Holiday" : (todayRec?.status === "On Leave" || todayRec?.status === "Leave") ? "Approved Leave" : isWeekend(now) ? "Week-Off" : null);

  /* Unclosed prior-day punch (distinct from active overnight shift) with snooze support */
  const unclosedPriorDay = (() => {
    const match = [...records, ...monthRecords].find((r) => {
      const dStr = String(r.date || "").slice(0, 10);
      if (!dStr || dStr >= todayStr) return false;
      if (todayRec && (r.id === todayRec.id || dStr === String(todayRec.date || "").slice(0, 10))) return false;
      return r.checkIn && !r.checkOut && myRegularizations[dStr]?.status !== "Pending" && !isDateLocked(new Date(`${dStr}T00:00:00`));
    });
    if (!match) return null;
    const dStr = String(match.date).slice(0, 10);
    const until = Number(localStorage.getItem(`att_snooze_${user?.id}_${dStr}`) || 0);
    return until > Date.now() ? null : { dateStr: dStr, dateObj: new Date(`${dStr}T00:00:00`) };
  })();

  const snoozeUnclosed = (hours) => {
    if (!unclosedPriorDay || !user?.id) return;
    localStorage.setItem(`att_snooze_${user.id}_${unclosedPriorDay.dateStr}`, String(Date.now() + hours * 3_600_000));
    setSnoozeTick((t) => t + 1);
  };

  const regStats = Object.values(myRegularizations).reduce((acc, r) => {
    const dKey = String(r?.requestDate || r?.request_date || "").slice(0, 7);
    if (dKey === todayStr.slice(0, 7)) acc.month += 1;
    if (r?.status === "Pending") acc.pending += 1;
    return acc;
  }, { month: 0, pending: 0 });

  /* Attention stepper days for current strip/month (unlocked, non-today, non-pending) */
  const attentionDays = stripDays.filter((d) => {
    if (isToday(d) || isDateLocked(d) || myRegularizations[getLocalDateString(d)]?.status === "Pending") return false;
    const st = getStripStatus(d);
    return st === "missed_out" || st === "half" || st === "absent";
  });
  const attentionIdx = attentionDays.findIndex((d) => isSameDay(d, selectedStripDate));

  // Auto-surface the single highest-priority unresolved day without forcing the user to hunt & click
  const suggestedFixDay = (() => {
    if (selNeedsFix || selHasPendingReg || !(canRegularize || isSuperAdmin)) return null;
    const priority = { missed_out: 1, half: 2, absent: 3 };
    let best = null;
    for (const d of stripDays) {
      if (isToday(d) || isSameDay(d, selectedStripDate)) continue;
      if (myRegularizations[getLocalDateString(d)]?.status === "Pending") continue;
      const st = getStripStatus(d);
      if (priority[st]) {
        if (!best || priority[st] < priority[best.status]) {
          best = { date: d, status: st };
        }
      }
    }
    return best;
  })();

  const pendingStripReg = (() => {
    if (selHasPendingReg) return { date: selectedStripDate, reg: selReg };
    if (suggestedFixDay) return null;
    for (const d of [...stripDays].reverse()) {
      const r = myRegularizations[getLocalDateString(d)];
      if (r?.status === "Pending") return { date: d, reg: r };
    }
    return null;
  })();
  const selBreakMins = selRec ? Math.round(Number(selRec.breakMinutes || (isSameDay(selectedStripDate, now) ? activeBreakMinutes : 0))) : 0;
  const selWorkedHrs = selRec ? (isSameDay(selectedStripDate, now) ? activeHours : Number(selRec.workHours || 0)) : 0;

  const isScheduleTab = searchParams.get("tab") === "schedule";
  const openScheduleTab = () => setSearchParams({ tab: "schedule" });
  const openPunchTab = () => setSearchParams({});

  return (
    <div
      ref={scrollContainerRef}
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full w-full overflow-y-auto att-scroll-spring bg-canvas text-ink px-4 py-4 sm:px-6 sm:py-5 flex flex-col"
    >
      <div className="w-full space-y-4">
        {/* Quiet Breadcrumb + Sub-tab Switcher (3.3.2 & 3.3.7) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-muted">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="hover:text-ink transition-colors cursor-pointer"
            >
              Dashboard
            </button>
            <span className="opacity-50">/</span>
            <span className="hover:text-ink transition-colors">Attendance</span>
            <span className="opacity-50">/</span>
            <span className="font-semibold text-ink">{isScheduleTab ? "My Shift & Holidays" : "Punch In"}</span>
          </nav>

          <SlidingTabs
            tabs={[
              { id: "punch", label: "Punch In" },
              { id: "schedule", label: "My Shift & Holidays" },
            ]}
            value={isScheduleTab ? "schedule" : "punch"}
            onChange={(id) => (id === "schedule" ? openScheduleTab() : openPunchTab())}
            ariaLabel="Attendance view"
            size="xs"
          />
        </div>

        {isScheduleTab ? (
          <MyShiftHolidaysView />
        ) : (
        <>

        {/* Main Two-Column Single-Purpose Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* ─── LEFT: PRIMARY 4-STATE PUNCH FOCUS CARD ─── */}
          <section
            className="lg:col-span-5 rounded-3xl p-7 sm:p-9 flex flex-col justify-between min-h-[470px] border border-hairline"
            style={{ background: "var(--att-punch-card-bg)", boxShadow: "var(--att-shadow-sm)" }}
            aria-label="Daily punch action"
          >
            <div key={punchState} className="space-y-1.5 att-mask-reveal">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-muted">{todayFormatted}</p>
                <button
                  type="button"
                  onClick={openScheduleTab}
                  className="att-tx inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border border-hairline hover:brightness-95 cursor-pointer"
                  style={
                    shiftInfo.unassigned
                      ? { background: "var(--att-elevated)", color: "var(--att-ink-muted)" }
                      : { background: "var(--att-primary-50)", color: "var(--att-primary-600)" }
                  }
                  title="View My Shift & Holidays"
                >
                  <Clock size={11} />
                  <span>
                    {shiftInfo.unassigned
                      ? "Shift: Unassigned"
                      : shiftInfo.name
                        ? `${shiftInfo.name} · ${shiftInfo.label}`
                        : `Shift ${shiftInfo.label}`}
                  </span>
                </button>
              </div>
              {geoFencePolicy.enabled && (punchState === "before" || punchState === "paused") && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold" style={{
                  background: geoStatus === "inside" ? "var(--att-success-bg)" : geoStatus === "blocked" ? "var(--att-error-bg)" : geoStatus === "outside" ? "var(--att-warning-bg)" : "var(--att-elevated)",
                  color: geoStatus === "inside" ? "var(--att-success)" : geoStatus === "blocked" ? "var(--att-error)" : geoStatus === "outside" ? "var(--att-warning)" : "var(--att-ink-muted)",
                }}>
                  <MapPin size={12} />
                  <span>{geoStatus === "inside" ? "Inside Zone" : geoStatus === "checking" ? "Locating…" : geoStatus === "blocked" ? "Location Blocked" : geoStatus === "outside" ? (geoFencePolicy.strict ? "Outside Radius" : "Outside Radius · Remote") : "Location Ready"}</span>
                </div>
              )}
              {punchState === "before" && todayNonWorking && (
                <>
                  <h1 className="text-[28px] sm:text-[31px] leading-[1.15] font-bold tracking-tight text-ink">
                    {todayNonWorking}
                  </h1>
                  <p className="text-[13px] text-ink-muted pt-1">
                    No regular shift scheduled today. Enjoy your day off.
                  </p>
                </>
              )}
              {punchState === "before" && !todayNonWorking && (
                <>
                  <h1 className="text-[28px] sm:text-[31px] leading-[1.15] font-bold tracking-tight text-ink">
                    {greetingPrefix},<br />{firstName}
                  </h1>
                  <p className="text-[13px] text-ink-muted pt-1">
                    {(!shiftInfo.unassigned && !(shiftInfo.end < shiftInfo.start) && `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` > shiftInfo.end)
                      ? `Shift window (${shiftInfo.label}) has ended. Today is marked Absent.`
                      : `Shift starts at ${shiftStartLabel}. Punch in by ${graceTimeLabel} to stay on time.`}
                  </p>
                </>
              )}
              {punchState === "working" && (
                <>
                  <h1 className="text-[28px] sm:text-[31px] leading-[1.15] font-bold tracking-tight text-ink tabular-nums">
                    Working · <RollingText value={fmtShortHMS(activeHours)} />
                  </h1>
                  <p className="text-[13px] text-ink-muted pt-1">
                    {isStaleOpenSession
                      ? "This session has been open over 16 hours. Punch out or request a correction."
                      : remainingHrs > 0 && estimatedEndTime
                        ? `Your day ends at ${estimatedEndTime} (${fmtShortHM(remainingHrs)} left).`
                        : "Target hours complete. Punch out whenever you are ready."}
                  </p>
                </>
              )}
              {punchState === "paused" && (
                <>
                  <h1 className="text-[28px] sm:text-[31px] leading-[1.15] font-bold tracking-tight text-ink tabular-nums">
                    Punched out · {fmtShortHM(activeHours)}
                  </h1>
                  <p className="text-[13px] text-ink-muted pt-1">
                    Stepped out or on lunch? Punch in again when you return — the gap counts as break time.
                  </p>
                </>
              )}
              {punchState === "break" && (
                <>
                  <h1 className="text-[28px] sm:text-[31px] leading-[1.15] font-bold tracking-tight tabular-nums" style={{ color: "var(--att-break-bg)" }}>
                    On a break · {fmtBreakTimer(activeBreakMinutes)}
                  </h1>
                  <p className="text-[13px] text-ink-muted pt-1">
                    Take your time. Your work timer is paused.
                  </p>
                </>
              )}

              {punchState === "done" && (
                <>
                  <h1 className="text-[28px] sm:text-[31px] leading-[1.15] font-bold tracking-tight text-ink tabular-nums">
                    Done. You worked {fmtShortHM(activeHours)}
                  </h1>
                  <p className="text-[13px] text-ink-muted pt-1">
                    Nice work today. See you {nextWorkDayLabel}.
                  </p>
                </>
              )}
            </div>

            {/* Center Primary Circle CTA */}
            <div className="flex flex-col items-center justify-center gap-3.5 py-6">
              {punchState === "before" && todayNonWorking && canPunchIn && (
                <div className="flex flex-col items-center gap-2 text-center">
                  {!compOffConfirm ? (
                    <button
                      type="button"
                      onClick={() => setCompOffConfirm(true)}
                      className="att-tx att-press min-h-[44px] px-5 py-2 rounded-full text-xs font-semibold border border-hairline bg-surface text-ink hover:bg-surface-1 cursor-pointer"
                    >
                      Work Today
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => { setCompOffConfirm(false); handleCheckIn(); }} disabled={actionBusy} className="att-tx att-press min-h-[40px] px-4 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer" style={{ background: "var(--att-primary-500)" }}>
                        Confirm Punch In
                      </button>
                      <button type="button" onClick={() => setCompOffConfirm(false)} className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer">
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
              {punchState === "before" && !todayNonWorking && canPunchIn && (
                (!shiftInfo.unassigned && !(shiftInfo.end < shiftInfo.start) && `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` > shiftInfo.end) ? (
                  <div className="flex flex-col items-center gap-2.5 text-center">
                    <div
                      className="px-4 py-2 rounded-full text-xs font-bold border"
                      style={{ background: "var(--att-error-bg)", color: "var(--att-error)", borderColor: "var(--att-error)" }}
                    >
                      Marked Absent · Shift Ended
                    </div>
                    <p className="text-xs text-ink-muted max-w-[26ch]">
                      Punch-in is closed after {fmt12(shiftInfo.end)}.
                    </p>
                    {(canRegularize || isSuperAdmin) && (
                      <button
                        type="button"
                        onClick={() => navigate(`/attendance/leave-regularization?type=regularization&date=${todayStr}`)}
                        className="att-tx att-press px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                        style={{ background: "var(--att-primary-500)", color: "#FFFFFF" }}
                      >
                        Request Regularize
                      </button>
                    )}
                  </div>
                ) : (
                <div className="flex flex-col items-center gap-2">
                  {attendancePolicy?.require_selfie_on_punch && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-hairline bg-surface-1 text-[11px] font-medium text-ink cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => setSelfieDataUrl(String(reader.result || ""));
                          reader.readAsDataURL(file);
                        }}
                      />
                      <span>{selfieDataUrl ? "Selfie ready" : "Attach selfie *"}</span>
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={handleCheckIn}
                    disabled={actionBusy}
                    className={`att-punch-circle ${confirmPulse ? "att-confirm-pulse" : ""}`}
                    style={{ background: "var(--att-punch-gradient)" }}
                  >
                    <span key={confirmPulse ? "ok" : "idle"} className="att-icon-swap">
                      {confirmPulse ? (
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                          <path className="att-check-path" d="M5 13l4 4L19 7" />
                        </svg>
                      ) : <LogIn size={28} />}
                    </span>
                    <span>Punch in</span>
                  </button>
                </div>
                )
              )}

              {punchState === "working" && canPunchOut && (
                <>
                  <button
                    type="button"
                    onClick={handleCheckOut}
                    disabled={actionBusy}
                    className={`att-punch-circle ${confirmPulse ? "att-confirm-pulse" : ""}`}
                    style={{ background: "var(--att-punch-out-bg)" }}
                  >
                    <span key={confirmPulse ? "ok" : "idle"} className="att-icon-swap">
                      {confirmPulse ? (
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                          <path className="att-check-path" d="M5 13l4 4L19 7" />
                        </svg>
                      ) : <LogOut size={28} />}
                    </span>
                    <span>Punch out</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStartBreak}
                    disabled={actionBusy}
                    className="att-tx att-press min-h-[44px] px-6 py-2 rounded-full text-xs font-semibold border border-hairline bg-surface text-ink hover:bg-surface-1 cursor-pointer disabled:opacity-50"
                  >
                    Start break
                  </button>
                </>
              )}

              {punchState === "break" && canPunchOut && (
                <>
                  <button
                    type="button"
                    onClick={handleResumeWork}
                    disabled={actionBusy}
                    className={`att-punch-circle ${confirmPulse ? "att-confirm-pulse" : ""}`}
                    style={{ background: "var(--att-break-bg)" }}
                  >
                    <span key={confirmPulse ? "ok" : "idle"} className="att-icon-swap">
                      {confirmPulse ? (
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                          <path className="att-check-path" d="M5 13l4 4L19 7" />
                        </svg>
                      ) : <RefreshCw size={26} />}
                    </span>
                    <span>Resume work</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckOut}
                    disabled={actionBusy}
                    className="min-h-[44px] px-4 text-xs font-medium text-ink-muted hover:text-ink underline underline-offset-4 cursor-pointer disabled:opacity-50"
                  >
                    Punch out for the day
                  </button>
                </>
              )}

              {punchState === "paused" && canPunchIn && (
                <>
                  <button
                    type="button"
                    onClick={handleCheckIn}
                    disabled={actionBusy}
                    className="att-punch-circle"
                    style={{ background: "var(--att-punch-gradient)" }}
                  >
                    {actionBusy ? <Loader2 size={28} className="animate-spin" /> : <LogIn size={28} />}
                    <span>Punch in</span>
                  </button>
                  <p className="text-xs text-ink-muted text-center">
                    Last out at {fmt12(todayRec?.checkOut)} · Break {Math.round(activeBreakMinutes)}m
                  </p>
                </>
              )}

              {punchState === "done" && (
                <div className="flex flex-col items-center gap-3 text-center">
                  <div
                    className="h-16 w-16 rounded-full flex items-center justify-center"
                    style={{ background: "var(--att-success-bg)", color: "var(--att-success)" }}
                  >
                    <CheckCircle size={30} />
                  </div>
                  <div className="text-xs text-ink-muted tabular-nums">
                    In {fmt12(todayRec?.checkIn)} · Out {fmt12(todayRec?.checkOut)} · Break {Math.round(activeBreakMinutes)}m
                  </div>
                  {canPunchIn && (
                    <button
                      type="button"
                      onClick={handleCheckIn}
                      disabled={actionBusy}
                      className="text-xs font-semibold underline underline-offset-4 cursor-pointer"
                      style={{ color: "var(--att-primary-500)" }}
                    >
                      Need to work more? Punch in again
                    </button>
                  )}
                </div>
              )}

              {!canPunchIn && !canPunchOut && (
                <p className="text-xs text-ink-muted text-center max-w-[26ch]">
                  Your punches are synced automatically by your organization&apos;s attendance system.
                </p>
              )}
            </div>

            {/* Quiet Sync Status & Geo-Fence / Network Retry Feedback */}
            <div className="space-y-2">
              {actionBusy && (
                <p className="text-[11px] font-medium text-ink-muted flex items-center justify-center gap-1.5" role="status">
                  <Loader2 size={12} className="animate-spin" />
                  <span>Syncing your punch...</span>
                </p>
              )}
              {geoError && (
                <div
                  role="alert"
                  className="rounded-xl px-3.5 py-2.5 text-xs flex items-start justify-between gap-2 border"
                  style={{
                    background: "var(--att-error-bg)",
                    color: "var(--att-error)",
                    borderColor: "var(--att-error)",
                  }}
                >
                  <div className="flex items-start gap-2">
                    <MapPin size={15} className="mt-0.5 flex-shrink-0" />
                    <span>{geoError}</span>
                  </div>
                  {lastFailedAction && (
                    <button
                      type="button"
                      onClick={() => handlePunchAction(lastFailedAction.action, lastFailedAction.successLabel)}
                      className="text-[11px] font-bold underline underline-offset-2 flex-shrink-0 cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}
              {hasIn && (punchState === "working" || punchState === "break") && (
                <div className="flex items-center justify-between text-xs text-ink-muted tabular-nums pt-2 border-t border-hairline/60">
                  <span>In {fmt12(todayRec?.checkIn)}</span>
                  <span>Break {Math.round(activeBreakMinutes)}m</span>
                  <button
                    type="button"
                    onClick={openScheduleTab}
                    className="hover:underline underline-offset-2 cursor-pointer"
                  >
                    {shiftInfo.unassigned ? "Shift Unassigned" : `Shift ${shiftInfo.label}`}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* ─── RIGHT: 3D FLIP STAGE (FRONT: 7-DAY + DETAIL / BACK: PERSONAL MONTHLY REPORT) ─── */}
          <div className="lg:col-span-7 att-flip-stage">
            <div className="att-flip-inner" data-flipped={showMonthlyFlip ? "true" : "false"}>
              {/* FRONT FACE: 7-Day Strip + Selected Day Detail */}
              <div className="att-flip-face att-flip-front flex flex-col gap-5">
            {/* Top Card: 7-Day Strip + Monthly Summary */}
            <section
              className="rounded-3xl bg-surface border border-hairline p-6 sm:p-7 space-y-5"
              style={{ boxShadow: "var(--att-shadow-sm)" }}
              aria-label="This week attendance"
            >
              <div className="grid grid-cols-7 gap-2 text-center">
                {stripDays.map((d, idx) => {
                  const st = getStripStatus(d);
                  const selected = isSameDay(d, selectedStripDate);
                  const tod = isToday(d);

                  const circleStyle =
                    st === "present"
                      ? { background: "var(--att-primary-500)", color: "#FFFFFF" }
                      : st === "half"
                        ? { background: "var(--att-fix-bg)", color: "#FFFFFF" }
                        : st === "missed_out"
                          ? { background: "var(--att-break-bg)", color: "#FFFFFF" }
                          : st === "absent"
                            ? { background: "var(--att-absent-bg)", color: "#FFFFFF" }
                            : st === "leave"
                              ? { background: "var(--att-warning-bg)", color: "var(--att-warning)" }
                              : st === "holiday"
                                ? { background: "var(--att-primary-100)", color: "var(--att-primary-600)" }
                                : tod
                                  ? { background: "var(--att-surface)", color: "var(--att-primary-500)", border: "2px solid var(--att-primary-500)" }
                                  : { background: "var(--att-elevated)", color: "var(--att-ink-muted)" };

                  const labelText = {
                    present: "Present",
                    half: "Half day",
                    missed_out: "No out",
                    absent: "Absent",
                    leave: "Leave",
                    holiday: "Holiday",
                    weekoff: "Week off",
                    prejoin: "—",
                    today: "Today",
                    upcoming: "—",
                  }[st];

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedStripDate(d)}
                      className={`att-tx flex flex-col items-center gap-1.5 rounded-2xl py-2 px-1 cursor-pointer ${selected ? "ring-2 ring-[var(--att-primary-200)] bg-[var(--att-primary-50)]" : "hover:bg-surface-1/70"
                        }`}
                    >
                      <span className="text-[11px] font-medium text-ink-muted">{DAY_LABELS[d.getDay()]}</span>
                      <span
                        className="h-10 w-10 rounded-full flex items-center justify-center text-xs font-bold"
                        style={circleStyle}
                        aria-hidden="true"
                      >
                        {st === "present" ? (
                          <Check size={16} strokeWidth={2.5} />
                        ) : st === "half" ? (
                          <span className="inline-block h-4 w-4 rounded-full border-2 border-current overflow-hidden relative">
                            <span className="absolute inset-y-0 left-0 w-1/2 bg-current" />
                          </span>
                        ) : st === "missed_out" ? (
                          <AlertCircle size={16} strokeWidth={2.3} />
                        ) : st === "absent" ? (
                          <X size={16} strokeWidth={2.5} />
                        ) : st === "today" ? (
                          <span className="h-2 w-2 rounded-full bg-current" />
                        ) : (
                          <span>—</span>
                        )}
                      </span>
                      <span className="text-xs font-bold text-ink tabular-nums">{d.getDate()}</span>
                      <span className="text-[10.5px] font-medium text-ink-muted hidden sm:block">{labelText}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-hairline-soft">
                <p className="text-[12.5px] text-ink-muted">
                  This month:{" "}
                  <strong className="text-ink font-semibold">{monthSummary.present} present</strong>
                  {" · "}
                  <strong className="text-ink font-semibold">{monthSummary.half} half day</strong>
                  {monthSummary.absent > 0 && (
                    <>
                      {" · "}
                      <strong className="font-semibold" style={{ color: "var(--att-error)" }}>
                        {monthSummary.absent} absent
                      </strong>
                    </>
                  )}
                </p>
                {attentionDays.length > 0 && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold" style={{ background: "var(--att-warning-bg)", color: "var(--att-warning)" }}>
                    <AlertTriangle size={12} />
                    <span>{attentionDays.length} need attention</span>
                    <button type="button" onClick={() => setSelectedStripDate(attentionDays[(attentionIdx <= 0 ? attentionDays.length : attentionIdx) - 1])} aria-label="Previous attention day" className="px-1 hover:opacity-75 cursor-pointer">&lt;</button>
                    <span className="tabular-nums">{attentionIdx >= 0 ? attentionIdx + 1 : 1}/{attentionDays.length}</span>
                    <button type="button" onClick={() => setSelectedStripDate(attentionDays[(attentionIdx + 1) % attentionDays.length])} aria-label="Next attention day" className="px-1 hover:opacity-75 cursor-pointer">&gt;</button>
                  </div>
                )}
              </div>
            </section>

            {/* Bottom Card: Selected Day Details + Quiet Mistake Callout */}
            <section
              className="rounded-3xl bg-surface border border-hairline p-6 sm:p-7 flex-1 flex flex-col justify-between gap-5"
              style={{ boxShadow: "var(--att-shadow-sm)" }}
              aria-label="Selected day details"
            >
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-[17px] font-bold text-ink">
                    {selectedStripDate.toLocaleDateString("en-US", { weekday: "short", day: "numeric" })} · {selStatusLabel}
                  </h2>
                  <span className="text-xs text-ink-muted">Select any date for details</span>
                </div>

                <div className="grid grid-cols-4 gap-3 pt-1">
                  <div>
                    <span className="text-[11px] font-medium text-ink-muted block mb-0.5">In</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[15px] font-bold text-ink tabular-nums">
                        {selRec?.checkIn ? fmt12(selRec.checkIn) : "—"}
                      </span>
                      {selRec?.isLate && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                          style={{ background: "var(--att-warning-bg)", color: "var(--att-warning)" }}
                        >
                          Late
                        </span>
                      )}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-ink-muted block mb-0.5">Out</span>
                    <span className="text-[15px] font-bold text-ink tabular-nums">
                      {(() => {
                        const outVal = selRec?.checkOut || (selHasApprovedReg ? selReg?.requestedCheckOut : null);
                        const inVal = selRec?.checkIn || (selHasApprovedReg ? selReg?.requestedCheckIn : null);
                        if (!outVal) return "—";
                        const overnight = inVal && String(outVal).slice(0, 8) < String(inVal).slice(0, 8);
                        return `${fmt12(outVal)}${overnight ? " (+1d)" : ""}`;
                      })()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-ink-muted block mb-0.5">Break</span>
                    <span className="text-[15px] font-bold text-ink tabular-nums">
                      {selBreakMins > 0 ? `${selBreakMins}m` : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-ink-muted block mb-0.5">Worked</span>
                    <span className="text-[15px] font-bold text-ink tabular-nums">
                      {selWorkedHrs > 0 ? fmtShortHM(selWorkedHrs) : "—"}
                    </span>
                  </div>
                </div>
              </div>

              {selIsLocked ? (
                <div className="rounded-2xl px-4 py-3 flex items-center gap-2 text-xs font-medium bg-surface-1 border border-hairline text-ink-muted">
                  <Lock size={14} />
                  <span>Locked for payroll (Read-Only). Regularization is closed for this period.</span>
                </div>
              ) : selIsToday ? (
                <div className="space-y-3">
                  {unclosedPriorDay && (
                    <div className="rounded-2xl px-4 py-3 text-xs border flex flex-col gap-1.5" style={{ background: "var(--att-warning-bg)", borderColor: "var(--att-border)", color: "var(--att-warning)" }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold flex items-center gap-1.5"><AlertTriangle size={13} />Unclosed punch on {unclosedPriorDay.dateObj.toLocaleDateString("en-US", { weekday: "short", day: "numeric" })}</span>
                        {(canRegularize || isSuperAdmin) && (
                          <button type="button" onClick={() => { setSelectedStripDate(unclosedPriorDay.dateObj); openDayDetails(unclosedPriorDay.dateObj); }} className="font-bold underline underline-offset-2 cursor-pointer">
                            Regularize
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] opacity-90">
                        <span>Snooze:</span>
                        <button type="button" onClick={() => snoozeUnclosed(4)} className="underline cursor-pointer">Today</button>
                        <button type="button" onClick={() => snoozeUnclosed(72)} className="underline cursor-pointer">3 days</button>
                        <button type="button" onClick={() => snoozeUnclosed(168)} className="underline cursor-pointer">Next week</button>
                      </div>
                    </div>
                  )}
                  <div className="text-xs text-ink-muted pt-2 border-t border-hairline-soft">
                    In Progress · Provisional. Today&apos;s record finalizes after punch-out.
                  </div>
                </div>
              ) : selHasPendingReg ? (
                <div
                  className="rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 border"
                  style={{ background: "var(--att-warning-bg)", borderColor: "var(--att-border)" }}
                >
                  <p className="text-[13px] font-medium" style={{ color: "var(--att-warning)" }}>
                    Regularization pending approval ({fmt12(selReg.requestedCheckIn)} &rarr; {fmt12(selReg.requestedCheckOut)}).
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(`/attendance/regularizations/${selReg.id ?? selReg._id}`)}
                    className="att-tx att-press px-3.5 py-2 rounded-xl text-xs font-semibold text-white flex-shrink-0 cursor-pointer"
                    style={{ background: "var(--att-primary-500)" }}
                  >
                    Track &rarr;
                  </button>
                </div>
              ) : selNeedsFix ? (
                <div
                  className="rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
                  style={{ background: "var(--att-fix-surface)" }}
                >
                  <p className="text-[13px] font-medium" style={{ color: "var(--att-fix-bg)" }}>
                    {selStatus === "missed_out"
                      ? "Missing check-out for this day. Send a correction to your Manager."
                      : "Was this a mistake? Send a correction to your Manager."}
                  </p>
                  <button
                    type="button"
                    onClick={() => openDayDetails(selectedStripDate)}
                    className="att-tx att-press px-4 py-2 rounded-xl text-xs font-semibold text-white flex-shrink-0 cursor-pointer"
                    style={{ background: "var(--att-fix-bg)" }}
                  >
                    Regularize
                  </button>
                </div>
              ) : suggestedFixDay ? (
                <div
                  className="rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
                  style={{ background: "var(--att-fix-surface)" }}
                >
                  <p className="text-[13px] font-medium" style={{ color: "var(--att-fix-bg)" }}>
                    {suggestedFixDay.date.toLocaleDateString("en-US", { weekday: "short", day: "numeric" })}{" "}
                    {suggestedFixDay.status === "missed_out"
                      ? "is missing a check-out. Send a quick correction?"
                      : suggestedFixDay.status === "half"
                      ? "shows a half day. Was that a mistake?"
                      : "has no punch recorded. Need to fix it?"}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStripDate(suggestedFixDay.date);
                      openDayDetails(suggestedFixDay.date);
                    }}
                    className="att-tx att-press px-4 py-2 rounded-xl text-xs font-semibold text-white flex-shrink-0 cursor-pointer"
                    style={{ background: "var(--att-fix-bg)" }}
                  >
                    Regularize
                  </button>
                </div>
              ) : pendingStripReg ? (
                <div
                  className="rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 border"
                  style={{ background: "var(--att-warning-bg)", borderColor: "var(--att-border)" }}
                >
                  <p className="text-[13px] font-medium" style={{ color: "var(--att-warning)" }}>
                    {pendingStripReg.date.toLocaleDateString("en-US", { weekday: "short", day: "numeric" })} regularization is pending approval.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(`/attendance/regularizations/${pendingStripReg.reg.id ?? pendingStripReg.reg._id}`)}
                    className="att-tx att-press px-3.5 py-2 rounded-xl text-xs font-semibold text-white flex-shrink-0 cursor-pointer"
                    style={{ background: "var(--att-primary-500)" }}
                  >
                    Track &rarr;
                  </button>
                </div>
              ) : (
                <div className="text-xs text-ink-muted pt-2 border-t border-hairline-soft">
                  {selStatus === "present"
                    ? "All good for this day. No action needed."
                    : selStatus === "weekoff"
                      ? "Scheduled week off."
                      : selStatus === "leave"
                        ? "Approved leave recorded for this date."
                        : "Select a past workday to inspect punch details."}
                </div>
              )}
            </section>
              </div>

              {/* BACK FACE: SINGLE BIG PERSONAL MONTHLY REPORT CARD */}
              <section
                className="att-flip-face att-flip-back rounded-3xl bg-surface border border-hairline p-6 sm:p-7 flex flex-col justify-between gap-4"
                style={{ boxShadow: "var(--att-shadow-sm)" }}
                aria-label="My monthly attendance report"
              >
                {(() => {
                  const rDays = getDaysInMonth(reportMonth, reportYear);
                  const leading = rDays[0] ? (rDays[0].getDay() + 6) % 7 : 0;
                  const findRec = (d) =>
                    reportRecords.find((r) => isSameDay(r.date, d)) ||
                    (isToday(d) ? todayRec : null);

                  let rPresent = 0, rHalf = 0, rAbsent = 0, rLeave = 0, rHrs = 0, rBreakMins = 0;
                  rDays.forEach((d) => {
                    const dStr = getLocalDateString(d);
                    if (joiningDateStr && /^\d{4}-\d{2}-\d{2}$/.test(joiningDateStr) && dStr < joiningDateStr) return;
                    const rec = findRec(d);
                    if (rec && (rec.status === "On Leave" || rec.status === "Leave")) { rLeave += 1; return; }
                    if (isFuture(d) || isWeekend(d) || holidayDates.has(dStr)) return;
                    if (!rec || !rec.checkIn) { if (!isToday(d)) rAbsent += 1; return; }
                    if (rec.status === "Half Day" || (rec.workHours > 0 && rec.workHours < TARGET / 2 && !isToday(d))) rHalf += 1;
                    else rPresent += 1;
                    rHrs += isToday(d) ? activeHours : Number(rec.workHours || 0);
                    rBreakMins += isToday(d) ? Math.round(activeBreakMinutes) : Number(rec.breakMinutes || 0);
                  });

                  const canNextMonth = !(reportYear === new Date().getFullYear() && reportMonth === new Date().getMonth());
                  const prevM = () => {
                    if (reportMonth === 0) { setReportMonth(11); setReportYear((y) => y - 1); }
                    else setReportMonth((m) => m - 1);
                  };
                  const nextM = () => {
                    if (!canNextMonth) return;
                    if (reportMonth === 11) { setReportMonth(0); setReportYear((y) => y + 1); }
                    else setReportMonth((m) => m + 1);
                  };

                  return (
                    <>
                      {/* Header */}
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-hairline-soft">
                        <div>
                          <h2 className="text-[17px] font-bold text-ink">
                            {MONTH_NAMES[reportMonth]} {reportYear}
                          </h2>
                          <p className="text-[11.5px] text-ink-muted">Your personal monthly report</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={prevM} aria-label="Previous month" className="h-8 w-8 rounded-full border border-hairline flex items-center justify-center hover:bg-surface-1 cursor-pointer">
                            <ChevronLeft size={15} />
                          </button>
                          <button type="button" onClick={nextM} disabled={!canNextMonth} aria-label="Next month" className="h-8 w-8 rounded-full border border-hairline flex items-center justify-center hover:bg-surface-1 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed">
                            <ChevronRight size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowMonthlyFlip(false)}
                            className="att-tx att-press ml-1 px-3 py-1.5 rounded-xl text-xs font-semibold border border-hairline hover:bg-surface-1 cursor-pointer"
                            style={{ color: "var(--att-primary-600)" }}
                          >
                            Back
                          </button>
                        </div>
                      </div>

                      {/* Payroll Lock / Verification Banner */}
                      {isDateLocked(new Date(reportYear, reportMonth, 1)) ? (
                        <div className="rounded-xl px-3 py-2 text-xs font-medium bg-surface-1 border border-hairline flex items-center gap-2 text-ink-muted">
                          <Lock size={13} />
                          <span>Payroll Locked (Read-Only) for {MONTH_NAMES[reportMonth]} {reportYear}.</span>
                        </div>
                      ) : locksFailed && (
                        <div className="rounded-xl px-3 py-2 text-[11px] bg-surface-1 border border-hairline text-ink-muted">
                          Couldn&apos;t verify period lock status.
                        </div>
                      )}

                      {/* Quiet Summary Strip */}
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                        {[
                          { label: "Present", val: rPresent, color: "var(--att-primary-500)" },
                          { label: "Half day", val: rHalf, color: "var(--att-fix-bg)" },
                          { label: "Absent", val: rAbsent, color: "var(--att-error)" },
                          { label: "Leave", val: rLeave, color: "var(--att-warning)" },
                          { label: "Worked", val: fmtShortHM(rHrs), color: "var(--att-ink)" },
                          { label: "Break", val: `${rBreakMins}m`, color: "var(--att-ink-muted)" },
                        ].map((s) => (
                          <div key={s.label} className="rounded-xl bg-surface-1/70 py-2 px-1">
                            <div className="text-[10px] font-medium text-ink-muted">{s.label}</div>
                            <div className="text-sm font-bold tabular-nums mt-0.5" style={{ color: s.color }}>{s.val}</div>
                          </div>
                        ))}
                      </div>

                      {/* Mon-Sun Monthly Calendar Grid */}
                      {reportLoading ? (
                        <div className="grid grid-cols-7 gap-1.5 py-2">
                          {Array.from({ length: 28 }).map((_, i) => (
                            <div key={i} className="h-9 att-skeleton rounded-lg" />
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-7 gap-1.5 text-center text-[10.5px] font-semibold text-ink-muted">
                            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((lbl) => (
                              <div key={lbl}>{lbl}</div>
                            ))}
                          </div>
                          <div className="grid grid-cols-7 gap-1.5">
                            {Array.from({ length: leading }).map((_, i) => (
                              <div key={`b-${i}`} className="h-9" />
                            ))}
                            {rDays.map((d) => {
                              const dStr = getLocalDateString(d);
                              const rec = findRec(d);
                              const preJoin = joiningDateStr && /^\d{4}-\d{2}-\d{2}$/.test(joiningDateStr) && dStr < joiningDateStr;
                              let st = "upcoming";
                              if (preJoin) st = "prejoin";
                              else if (rec && (rec.status === "On Leave" || rec.status === "Leave")) st = "leave";
                              else if (holidayDates.has(dStr)) st = "holiday";
                              else if (isFuture(d)) st = "upcoming";
                              else if (isWeekend(d)) st = "weekoff";
                              else if (!rec || !rec.checkIn) st = isToday(d) ? "today" : "absent";
                              else if (rec.checkIn && !rec.checkOut && !isToday(d)) st = "missed_out";
                              else if (rec.status === "Half Day" || (rec.workHours > 0 && rec.workHours < TARGET / 2 && !isToday(d))) st = "half";
                              else st = "present";

                              const cellStyle =
                                st === "present" ? { background: "var(--att-primary-500)", color: "#FFFFFF" }
                                  : st === "half" ? { background: "var(--att-fix-bg)", color: "#FFFFFF" }
                                    : st === "missed_out" ? { background: "var(--att-break-bg)", color: "#FFFFFF" }
                                      : st === "absent" ? { background: "var(--att-absent-bg)", color: "#FFFFFF" }
                                        : st === "leave" ? { background: "var(--att-warning-bg)", color: "var(--att-warning)" }
                                          : st === "holiday" ? { background: "var(--att-primary-100)", color: "var(--att-primary-600)" }
                                            : st === "today" ? { border: "2px solid var(--att-primary-500)", color: "var(--att-primary-600)" }
                                              : { background: "var(--att-elevated)", color: "var(--att-ink-muted)" };

                              return (
                                <button
                                  key={dStr}
                                  type="button"
                                  onClick={() => openDayDetails(d)}
                                  title={`${d.toDateString()} · ${st.replace("_", " ")}`}
                                  className="att-tx att-press h-9 rounded-lg text-xs font-bold tabular-nums flex items-center justify-center cursor-pointer hover:brightness-95"
                                  style={cellStyle}
                                >
                                  {d.getDate()}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Compact Legend */}
                      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[10.5px] text-ink-muted pt-2 border-t border-hairline-soft">
                        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--att-primary-500)" }} />Present</span>
                        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--att-fix-bg)" }} />Half day</span>
                        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--att-break-bg)" }} />No out</span>
                        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--att-absent-bg)" }} />Absent</span>
                        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--att-primary-100)" }} />Holiday</span>
                      </div>
                    </>
                  );
                })()}
              </section>
            </div>
          </div>
        </div>

        {/* ─── QUIET CONTEXTUAL NAVIGATION BAR (Never competes with Punch In) ─── */}
        <nav aria-label="Attendance quick links" className="flex flex-wrap items-center justify-end gap-2.5 pt-1 relative">
          <button
            type="button"
            onClick={openScheduleTab}
            className="att-tx att-press inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-surface border border-hairline hover:bg-surface-1 cursor-pointer"
            style={{ color: "var(--att-primary-600)", boxShadow: "var(--att-shadow-sm)" }}
          >
            <Clock size={14} />
            My Shift &amp; Holidays
          </button>

          <button
            type="button"
            onClick={() => setShowMonthlyFlip((v) => !v)}
            className="att-tx att-press inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-hairline hover:brightness-95 cursor-pointer"
            style={{
              backgroundColor: showMonthlyFlip ? "var(--att-primary-500)" : "var(--att-surface)",
              color: showMonthlyFlip ? "#FFFFFF" : "var(--att-primary-600)",
              boxShadow: "var(--att-shadow-sm)",
            }}
          >
            <CalendarDays size={14} />
            {showMonthlyFlip ? "Back to Week" : "Monthly Report"}
          </button>

          <button
            type="button"
            onClick={() => navigate("/attendance/leave-regularization?type=leave")}
            className="att-tx att-press inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-surface border border-hairline hover:bg-surface-1 cursor-pointer"
            style={{ color: "var(--att-primary-600)", boxShadow: "var(--att-shadow-sm)" }}
          >
            <CheckCircle size={14} />
            Request Leave
          </button>

          {(canRegularize || isSuperAdmin) && !selIsLocked && !selIsToday && (
            <button
              type="button"
              onClick={() => navigate(`/attendance/leave-regularization?type=regularization&date=${getLocalDateString(selectedStripDate)}&month=${reportMonth}&year=${reportYear}`)}
              className="att-tx att-press inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-surface border border-hairline hover:bg-surface-1 cursor-pointer"
              style={{ color: "var(--att-primary-600)", boxShadow: "var(--att-shadow-sm)" }}
            >
              <RefreshCw size={14} />
              Request Regularize
            </button>
          )}

          {canApplyPermission && (
            <button
              type="button"
              onClick={() => { setPermForm((p) => ({ ...p, date: todayStr })); setPermOpen(true); }}
              className="att-tx att-press inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-surface border border-hairline hover:bg-surface-1 cursor-pointer"
              style={{ color: "var(--att-primary-600)", boxShadow: "var(--att-shadow-sm)" }}
            >
              <Clock size={14} />
              Apply Permission
            </button>
          )}

          {hasMoreMenuItems && (
          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className="att-tx att-press inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-surface border border-hairline hover:bg-surface-1 cursor-pointer"
              style={{ color: "var(--att-primary-600)", boxShadow: "var(--att-shadow-sm)" }}
              aria-expanded={moreOpen}
            >
              <span>More</span>
              <ChevronRight size={13} className={`transition-transform ${moreOpen ? "rotate-90" : ""}`} />
            </button>

            <div
              data-open={moreOpen ? "true" : "false"}
              aria-hidden={!moreOpen}
              className="att-popover-origin absolute right-0 bottom-full mb-2 w-56 rounded-2xl bg-surface border border-hairline py-1.5 z-40"
              style={{ boxShadow: "var(--att-shadow-drawer)" }}
            >
              {canViewTeam && (
                <button
                  type="button"
                  onClick={() => { setMoreOpen(false); navigate("/attendance/team"); }}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-ink hover:bg-surface-1 flex items-center gap-2 cursor-pointer"
                >
                  <Users size={14} /> My Team Presence
                </button>
              )}
              {canViewApprovals && (
                <button
                  type="button"
                  onClick={() => { setMoreOpen(false); navigate("/attendance/pending-approvals"); }}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-ink hover:bg-surface-1 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-2"><CheckSquare size={14} /> Approvals Queue</span>
                  {pendingApprovals.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold" style={{ background: "var(--att-error-bg)", color: "var(--att-error)" }}>
                      {pendingApprovals.length}
                    </span>
                  )}
                </button>
              )}
              {canViewShiftRoster && (
                <button
                  type="button"
                  onClick={() => { setMoreOpen(false); navigate("/attendance/shift-roster"); }}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-ink hover:bg-surface-1 flex items-center gap-2 cursor-pointer"
                >
                  <Clock size={14} /> Shift Roster
                </button>
              )}
              {canManagePolicies && (
                <button
                  type="button"
                  onClick={() => { setMoreOpen(false); navigate("/attendance/policies"); }}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-ink hover:bg-surface-1 flex items-center gap-2 cursor-pointer"
                >
                  <ShieldCheck size={14} /> Policies &amp; Biometric API
                </button>
              )}
            </div>
          </div>
          )}
        </nav>
        </>
        )}
      </div>

      {/* ─── DAY DETAILS & 2-STEP REGULARIZATION DRAWER ─── */}
      {detailDate && (
        <DayDetailsDrawer
          date={detailDate}
          record={detailRecord}
          targetHours={TARGET}
          currentUserId={user?.id}
          canRegularize={(canRegularize || isSuperAdmin) && !isDateLocked(detailDate) && !isToday(detailDate)}
          isLocked={isDateLocked(detailDate)}
          regStats={regStats}
          holidayDates={holidayDates}
          weekOffDaysSet={weekOffDaysSet}
          joiningDateStr={joiningDateStr}
          onClose={closeDayDetails}
          onRegularizationSubmitted={(createdReg) => {
            if (createdReg) {
              const dKey = String(createdReg.requestDate || createdReg.request_date || getLocalDateString(detailDate)).slice(0, 10);
              setMyRegularizations((prev) => ({ ...prev, [dKey]: createdReg }));
            }
            fetchAll();
            fetchMonthSummary();
            fetchMyRegularizations();
            if (canViewApprovals) fetchPendingApprovals();
          }}
        />
      )}

      {/* ─── QUICK PERMISSION MODAL ─── */}
      {permOpen && createPortal(
        <div data-attendance-theme="teal" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="absolute inset-0" onClick={() => !permBusy && setPermOpen(false)} />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!permForm.reason.trim() || permBusy) return;
              setPermBusy(true);
              try {
                await axiosInstance.post("/populate/create/permission_transactions", {
                  employee: user.id,
                  date: permForm.date,
                  type: permForm.type,
                  duration_minutes: Number(permForm.duration_minutes),
                  reason: permForm.reason.trim(),
                  status: "Pending",
                });
                toast.success("Permission request submitted.");
                setPermOpen(false);
                setPermForm((p) => ({ ...p, reason: "" }));
                if (permRemainingHrs != null) setPermRemainingHrs((h) => Math.max(0, h - Number(permForm.duration_minutes) / 60));
              } catch (err) {
                toast.error(extractErrMsg(err) || "Unable to submit permission request.");
              } finally {
                setPermBusy(false);
              }
            }}
            className="relative w-full max-w-md rounded-2xl bg-surface border border-hairline p-5 space-y-4"
            style={{ boxShadow: "var(--att-shadow-drawer)" }}
          >
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div>
                <h3 className="text-[16px] font-bold text-ink">Apply Short Permission</h3>
                {permRemainingHrs != null && (
                  <p className="text-[11px] text-ink-muted tabular-nums">Remaining this month: {permRemainingHrs.toFixed(1)}h</p>
                )}
              </div>
              <button type="button" onClick={() => setPermOpen(false)} className="h-8 w-8 rounded-full flex items-center justify-center hover:bg-surface-1 cursor-pointer"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="text-xs font-semibold text-ink space-y-1">
                <span>Type *</span>
                <SearchableDropdown
                  value={permForm.type}
                  onChange={(val) => setPermForm((p) => ({ ...p, type: val }))}
                  options={[
                    { value: "LATE_CHECKIN", label: "Late Check-in" },
                    { value: "EARLY_CHECKOUT", label: "Early Check-out" },
                    { value: "PERSONAL_OUTING", label: "Personal Outing" },
                  ]}
                />
              </div>
              <label className="text-xs font-semibold text-ink space-y-1">
                <span>Date *</span>
                <input type="date" required min={todayStr} value={permForm.date} onChange={(e) => setPermForm((p) => ({ ...p, date: e.target.value }))} className="w-full rounded-xl border border-hairline bg-surface-1 px-3 py-2 text-xs text-ink" />
              </label>
            </div>
            <div className="block text-xs font-semibold text-ink space-y-1">
              <span>Duration (minutes) *</span>
              <SearchableDropdown
                value={String(permForm.duration_minutes)}
                onChange={(val) => setPermForm((p) => ({ ...p, duration_minutes: Number(val) }))}
                options={[15, 30, 45, 60, 90, 120].map((m) => ({ value: String(m), label: `${m} mins` }))}
              />
            </div>
            <label className="block text-xs font-semibold text-ink space-y-1">
              <span>Reason *</span>
              <textarea rows={2} required placeholder="Enter reason for short permission" value={permForm.reason} onChange={(e) => setPermForm((p) => ({ ...p, reason: e.target.value }))} className="w-full rounded-xl border border-hairline bg-surface-1 px-3 py-2 text-xs text-ink" />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setPermOpen(false)} className="px-4 py-2 rounded-xl text-xs font-semibold text-ink-muted hover:bg-surface-1 cursor-pointer">Cancel</button>
              <button type="submit" disabled={permBusy || !permForm.reason.trim()} className="att-tx att-press px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50" style={{ background: "var(--att-primary-500)" }}>
                {permBusy ? "Submitting…" : "Submit Permission"}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}
    </div>
  );
};

/* ══════════════════════════════════════════════════════════════════
   SLIDE-OVER DRAWER / MOBILE BOTTOM SHEET WITH 2-STEP REGULARIZATION
   ══════════════════════════════════════════════════════════════════ */
function DayDetailsDrawer({ date, record, targetHours = DEFAULT_TARGET_HOURS, currentUserId, canRegularize = true, isLocked = false, regStats = { month: 0, pending: 0 }, holidayDates, weekOffDaysSet, joiningDateStr = "", onClose, onRegularizationSubmitted }) {
  const TARGET = targetHours;
  const drawerNavigate = useNavigate();
  if (!date) return null;
  const dateStr = getLocalDateString(date);
  const isWeekendDay = (weekOffDaysSet || new Set([0])).has(new Date(date).getDay());
  const isHolidayDay = Boolean(holidayDates?.has?.(dateStr));
  const isPreJoinDay = Boolean(joiningDateStr && /^\d{4}-\d{2}-\d{2}$/.test(joiningDateStr) && dateStr < joiningDateStr);
  const status = record
    ? record.status
    : isPreJoinDay
      ? "Before Joining"
      : isHolidayDay
        ? "Holiday"
        : isWeekendDay
          ? "Weekend"
          : "Absent";
  const punches = record?.punches || [];

  const toTimeInputValue = (rawVal, dateVal) => {
    const dt = parseAttTime(rawVal, dateVal);
    if (!dt) return "";
    return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
  };

  // Multi-step inline regularization state (pre-filled with existing recorded values)
  const [showRegForm, setShowRegForm] = useState(false);
  const [regStep, setRegStep] = useState(1); // 1 = Adjust Times, 2 = Reason, 3 = Confirm
  const [reqCheckIn, setReqCheckIn] = useState(() => toTimeInputValue(record?.checkIn, record?.date || date));
  const [reqCheckOut, setReqCheckOut] = useState(() => toTimeInputValue(record?.checkOut, record?.date || date));
  const [reason, setReason] = useState("");
  const [isSubmittingReg, setIsSubmittingReg] = useState(false);
  const [existingReg, setExistingReg] = useState(null);
  const [loadingReg, setLoadingReg] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef(null);

  const fetchExistingReg = useCallback(async () => {
    if (!date || !currentUserId) {
      setExistingReg(null);
      return;
    }
    setLoadingReg(true);
    try {
      const targetDateStr = getLocalDateString(date);
      const res = await axiosInstance.post("/populate/read/regularizations", {
        filter: { employeeId: currentUserId, requestDate: targetDateStr },
        sort: { id: -1 },
        limit: 1,
      });
      const rows = res?.data?.data || [];
      setExistingReg(rows[0] || null);
    } catch {
      setExistingReg(null);
    } finally {
      setLoadingReg(false);
    }
  }, [date, currentUserId]);

  useEffect(() => {
    setReqCheckIn(toTimeInputValue(record?.checkIn, record?.date || date));
    setReqCheckOut(toTimeInputValue(record?.checkOut, record?.date || date));
    setRegStep(1);
    setShowRegForm(false);
    setReason("");
    fetchExistingReg();
  }, [date, record?.id, record?.checkIn, record?.checkOut, fetchExistingReg]);

  const requestClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    setTimeout(() => onClose(), 250);
  };

  const handleDragStart = (e) => {
    const pt = e.touches ? e.touches[0] : e;
    dragStartRef.current = { x: pt.clientX, y: pt.clientY };
  };

  const handleDragMove = (e) => {
    if (!dragStartRef.current) return;
    const pt = e.touches ? e.touches[0] : e;
    const dx = Math.max(0, pt.clientX - dragStartRef.current.x);
    const dy = Math.max(0, pt.clientY - dragStartRef.current.y);
    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    setDragOffset(isMobile ? { x: 0, y: dy } : { x: dx, y: 0 });
  };

  const handleDragEnd = () => {
    if (!dragStartRef.current) return;
    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    const shouldClose = isMobile ? dragOffset.y > 90 : dragOffset.x > 110;
    dragStartRef.current = null;
    if (shouldClose) {
      requestClose();
    } else {
      setDragOffset({ x: 0, y: 0 });
    }
  };

  const attRecordId = record?._id || record?.id;
  const timeOrderInvalid = Boolean(reqCheckIn && reqCheckOut && reqCheckOut === reqCheckIn);
  const isOvernightReg = Boolean(reqCheckIn && reqCheckOut && reqCheckOut < reqCheckIn);
  const regDurationMins = (() => {
    if (!reqCheckIn || !reqCheckOut || reqCheckIn === reqCheckOut) return 0;
    const [inH, inM] = reqCheckIn.split(":").map(Number);
    const [outH, outM] = reqCheckOut.split(":").map(Number);
    let diff = (outH * 60 + outM) - (inH * 60 + inM);
    if (diff < 0) diff += 24 * 60;
    return diff;
  })();
  const regDurationLabel = (() => {
    if (!regDurationMins) return "";
    const h = Math.floor(regDurationMins / 60);
    const m = regDurationMins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  })();
  const step1Invalid = !reqCheckIn || !reqCheckOut || timeOrderInvalid;
  const reasonInvalid = reason.trim().length < 10;

  const effectiveIn = record?.checkIn || (existingReg?.status === "Approved" ? existingReg?.requestedCheckIn : null);
  const effectiveOut = record?.checkOut || (existingReg?.status === "Approved" ? existingReg?.requestedCheckOut : null);
  const isMissingOut = Boolean(effectiveIn && !effectiveOut && !isToday(date));
  const startDt = parseAttTime(effectiveIn, record?.date || date);
  const endDt = effectiveOut
    ? parseAttTime(effectiveOut, record?.date || date)
    : isToday(date)
      ? new Date()
      : null;
  if (startDt && endDt && endDt < startDt) {
    endDt.setDate(endDt.getDate() + 1);
  }
  const isOvernightRecorded = Boolean(
    record?.checkIn && record?.checkOut && String(record.checkOut).slice(0, 8) < String(record.checkIn).slice(0, 8)
  );
  const hrs = isMissingOut
    ? 0
    : record?.workHours != null && Number(record.workHours) > 0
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
      const origInTime = toTimeInputValue(record?.checkIn, record?.date || date);
      const origOutTime = toTimeInputValue(record?.checkOut, record?.date || date);
      const res = await axiosInstance.post('/populate/create/regularizations', {
        ...(attRecordId ? { attendanceId: attRecordId } : {}),
        employeeId: currentUserId,
        requestDate: targetDateStr,
        originalCheckIn: origInTime ? `${origInTime}:00` : null,
        originalCheckOut: origOutTime ? `${origOutTime}:00` : null,
        requestedCheckIn: `${reqCheckIn}:00`,
        requestedCheckOut: `${reqCheckOut}:00`,
        reason: reason.trim(),
        status: "Pending"
      });
      toast.success("Regularization request submitted for manager approval.");
      setShowRegForm(false);
      setRegStep(1);
      const createdPayload = res?.data?.data || {
        requestDate: targetDateStr,
        requestedCheckIn: `${reqCheckIn}:00`,
        requestedCheckOut: `${reqCheckOut}:00`,
        reason: reason.trim(),
        status: "Pending",
      };
      setExistingReg(createdPayload);
      if (onRegularizationSubmitted) onRegularizationSubmitted(createdPayload);
    } catch (err) {
      const d = err?.response?.data;
      const errObj = d?.error;
      const msg =
        (typeof d?.message === "string" && d.message) ||
        (typeof errObj === "string" && errObj) ||
        (errObj && typeof errObj === "object" && typeof errObj.message === "string" && errObj.message) ||
        "Unable to submit regularization. Verify times and try again.";
      toast.error(msg);
    } finally {
      setIsSubmittingReg(false);
    }
  };

  return createPortal(
    <div
      data-attendance-theme="teal"
      className={`fixed inset-0 z-50 flex items-end sm:items-stretch justify-center sm:justify-end bg-black/40 backdrop-blur-xs h-dvh w-screen transition-opacity duration-200 ${isClosing ? "opacity-0" : "att-backdrop-in opacity-100"}`}
    >
      <div className="absolute inset-0" onClick={requestClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Attendance day details"
        onTouchStart={handleDragStart}
        onTouchMove={handleDragMove}
        onTouchEnd={handleDragEnd}
        className={`relative w-full sm:max-w-md bg-surface max-h-[88dvh] sm:max-h-none sm:h-dvh rounded-t-3xl sm:rounded-none flex flex-col p-5 overflow-y-auto border-t sm:border-t-0 sm:border-l border-hairline ${isClosing ? "att-drawer-out" : "att-drawer-in"}`}
        style={{
          boxShadow: "var(--att-shadow-drawer)",
          ...(dragOffset.x > 0 || dragOffset.y > 0
            ? { transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)`, transition: "none" }
            : {}),
        }}
      >
        {/* Mobile bottom-sheet drag handle */}
        <div className="sm:hidden flex justify-center pb-3 -mt-1">
          <span className="h-1.5 w-10 rounded-full bg-hairline" aria-hidden="true" />
        </div>

        {/* Drawer Header (also supports desktop drag-right to close) */}
        <div
          onMouseDown={handleDragStart}
          onMouseMove={(e) => { if (dragStartRef.current) handleDragMove(e); }}
          onMouseUp={handleDragEnd}
          className="flex items-center justify-between pb-4 border-b border-hairline select-none sm:cursor-grab active:sm:cursor-grabbing"
        >
          <div>
            <h3 className="text-[17px] font-semibold text-ink">
              {new Date(date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">Attendance Ledger &amp; Shift Details</p>
          </div>
          <button onClick={requestClose} aria-label="Close attendance detail drawer" className="att-tx p-1.5 hover:bg-surface-1 rounded-lg text-ink-muted hover:text-ink cursor-pointer">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Status Section */}
        <div className="py-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-subtle uppercase">Attendance Status</span>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
              status === "Present" || status === "Work From Home"
                ? "bg-[var(--tracker-success-light)] text-[var(--tracker-success)]"
                : status === "Leave" || status === "On Leave" || status === "Half Day"
                  ? "bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]"
                  : status === "Weekend" || status === "Holiday" || status === "Before Joining"
                    ? "bg-surface-2 text-ink-muted"
                    : "bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]"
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
                {record?.checkOut ? `${fmt12(record.checkOut)}${isOvernightRecorded ? " (next day)" : ""}` : "—"}
              </span>
            </div>
          </div>

          <div className="bg-surface-1 p-3 rounded-xl border border-hairline-soft flex items-center justify-between">
            <div>
              <span className="text-[10.5px] font-semibold text-ink-subtle uppercase block mb-0.5">Effective Work Hours</span>
              <span className="text-sm font-bold text-ink tabular-nums">
                {record?.checkIn && !isMissingOut ? fmtHM(hrs) : "—"}
              </span>
            </div>
            {isMissingOut ? (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md" style={{ color: "var(--att-warning)", background: "var(--att-warning-bg)" }}>
                Missing check-out
              </span>
            ) : hrs >= TARGET && (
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
                <p className="font-semibold text-ink">{isLocked ? "Locked for Payroll (Read-Only)" : isToday(date) ? "In Progress · Provisional" : "Punch Regularization Unavailable"}</p>
                <p className="mt-0.5 max-w-[65ch]">{isLocked ? "This attendance period is locked for payroll." : isToday(date) ? "Today's punches can be adjusted after the day ends." : "Your current workspace plan does not include self-service regularization. Contact HR to adjust this day's punch."}</p>
              </div>
            ) : !showRegForm && loadingReg ? (
              <p className="text-xs text-ink-muted">Checking regularization status...</p>
            ) : !showRegForm && existingReg ? (
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-ink">Regularization Request</span>
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold"
                    style={{
                      background:
                        existingReg.status === "Approved"
                          ? "var(--tracker-success-light, rgba(16,185,129,0.14))"
                          : existingReg.status === "Rejected"
                            ? "var(--tracker-danger-light, rgba(239,68,68,0.14))"
                            : "var(--att-warn-light, rgba(245,158,11,0.15))",
                      color:
                        existingReg.status === "Approved"
                          ? "var(--tracker-success, #059669)"
                          : existingReg.status === "Rejected"
                            ? "var(--att-error, #dc2626)"
                            : "var(--att-warn, #d97706)",
                    }}
                  >
                    {existingReg.status}
                  </span>
                </div>
                <p className="text-ink-muted tabular-nums">
                  Requested: <strong className="text-ink">{fmt12(existingReg.requestedCheckIn)} → {fmt12(existingReg.requestedCheckOut)}{existingReg.requestedCheckOut && existingReg.requestedCheckIn && String(existingReg.requestedCheckOut) < String(existingReg.requestedCheckIn) ? " (next day)" : ""}</strong>
                </p>
                {existingReg.reason && (
                  <p className="text-[11px] text-ink-subtle break-words">Reason: {existingReg.reason}</p>
                )}
                {existingReg.status === "Rejected" && existingReg.reviewerRemarks && (
                  <p className="text-[11px]" style={{ color: "var(--att-error)" }}>
                    Manager note: {existingReg.reviewerRemarks}
                  </p>
                )}
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => drawerNavigate(`/attendance/regularizations/${existingReg.id ?? existingReg._id}`)}
                    className="text-[11px] font-semibold hover:underline underline-offset-4 cursor-pointer"
                    style={{ color: "var(--att-primary-600)" }}
                  >
                    Track application &rarr;
                  </button>
                  {existingReg.status === "Rejected" && (
                    <button
                      type="button"
                      onClick={() => {
                        setReqCheckIn(toTimeInputValue(record?.checkIn, record?.date || date));
                        setReqCheckOut(toTimeInputValue(record?.checkOut, record?.date || date));
                        setShowRegForm(true);
                        setRegStep(1);
                      }}
                      className="att-tx att-press px-2.5 py-1 text-xs font-semibold rounded-lg hover:opacity-90 cursor-pointer"
                      style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                    >
                      Request Again
                    </button>
                  )}
                </div>
              </div>
            ) : !showRegForm ? (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-ink">Need an adjustment?</p>
                  <p className="text-[11px] text-ink-subtle max-w-[65ch]">This month: {regStats.month} submitted{regStats.pending > 0 ? ` · ${regStats.pending} pending` : ""}.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReqCheckIn(toTimeInputValue(record?.checkIn, record?.date || date));
                    setReqCheckOut(toTimeInputValue(record?.checkOut, record?.date || date));
                    setShowRegForm(true);
                    setRegStep(1);
                  }}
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
                      Step {regStep} of 3
                    </span>
                    <span className="text-xs font-bold text-ink ml-2">
                      {regStep === 1 ? "Adjust Punch Times" : regStep === 2 ? "Reason" : "Confirm Request"}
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
                        Clock-out time must be different from clock-in time.
                      </p>
                    )}
                    {isOvernightReg && (
                      <p className="text-[11px]" style={{ color: regDurationMins > 16 * 60 ? "var(--att-warning)" : "var(--att-ink-muted)" }}>
                        Overnight shift: Clock-out counts on the next day ({regDurationLabel}).
                        {regDurationMins > 16 * 60 ? " Double-check AM/PM if this wasn't intentional." : ""}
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
                ) : regStep === 2 ? (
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
                        type="button"
                        disabled={reasonInvalid}
                        onClick={() => setRegStep(3)}
                        className="att-tx att-press flex-1 py-1.5 rounded-lg text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1 cursor-pointer"
                        style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                      >
                        Review &amp; Confirm
                      </button>
                    </div>
                    {reasonInvalid && (
                      <p className="text-[11px] text-ink-muted">
                        Enter at least 10 characters above to continue.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="rounded-xl p-3 bg-surface border border-hairline-soft space-y-1.5 text-xs">
                      <p className="font-semibold text-ink">
                        Send this correction to your Manager?
                      </p>
                      <p className="text-ink-muted tabular-nums">
                        Date: <strong className="text-ink">{new Date(date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</strong>
                      </p>
                      <p className="text-ink-muted tabular-nums">
                        Time: <strong className="text-ink">{fmt12(`${reqCheckIn}:00`)} → {fmt12(`${reqCheckOut}:00`)}{isOvernightReg ? " (next day)" : ""}</strong>
                      </p>
                      <p className="text-ink-muted break-words">
                        Reason: <span className="text-ink">{reason.trim()}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setRegStep(2)}
                        disabled={isSubmittingReg}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-hairline bg-surface text-ink cursor-pointer disabled:opacity-50"
                      >
                        Edit
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingReg}
                        className="att-tx att-press flex-1 py-1.5 rounded-lg text-xs font-bold disabled:opacity-50 flex items-center justify-center gap-1 cursor-pointer"
                        style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                      >
                        {isSubmittingReg ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                        Confirm &amp; Send
                      </button>
                    </div>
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