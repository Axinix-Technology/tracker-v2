import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Moon,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { parsePolicyWeekOffDays } from "../../utils/attendanceHelpers";

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function toLocalDateStr(d) {
  const dt = d instanceof Date ? d : new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(dateObj, offset) {
  const next = new Date(dateObj);
  next.setDate(next.getDate() + offset);
  return next;
}

function formatTime12(raw) {
  if (!raw) return "--:--";
  const [hhStr, mmStr] = String(raw).slice(0, 5).split(":");
  const hh = Number(hhStr);
  const mm = Number(mmStr || 0);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return String(raw).slice(0, 5);
  const ampm = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 || 12;
  return `${String(h12).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${ampm}`;
}

function isOvernightShift(shift) {
  if (!shift?.start_time || !shift?.end_time) return false;
  return String(shift.end_time).slice(0, 5) < String(shift.start_time).slice(0, 5);
}

function normalizeShiftObj(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    id: raw.id ?? raw._id ?? null,
    name: raw.name || "Assigned Shift",
    start_time: String(raw.start_time || "").slice(0, 5),
    end_time: String(raw.end_time || "").slice(0, 5),
    grace_period_mins: raw.grace_period_mins != null ? Number(raw.grace_period_mins) : null,
  };
}

function resolveShiftForDate(assignments, dateStr) {
  if (!Array.isArray(assignments) || assignments.length === 0) return null;
  const matching = assignments.filter((a) => {
    const start = String(a.start_date || "").slice(0, 10);
    const end = a.end_date ? String(a.end_date).slice(0, 10) : null;
    return start && start <= dateStr && (!end || end >= dateStr);
  });
  if (matching.length === 0) return null;
  matching.sort((a, b) => String(b.start_date || "").localeCompare(String(a.start_date || "")));
  const top = matching[0];
  const shiftObj = normalizeShiftObj(top.shiftId || top.shift);
  if (!shiftObj) return null;
  return {
    assignmentId: top.id ?? top._id,
    startDate: String(top.start_date || "").slice(0, 10),
    endDate: top.end_date ? String(top.end_date).slice(0, 10) : null,
    shift: shiftObj,
  };
}

function detectBridgeOpportunity(holidayDateStr, holidaySet, weekOffSet) {
  const dt = new Date(`${holidayDateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return null;
  const dow = dt.getDay();

  // Tuesday holiday -> Monday bridge (if Sunday is week-off and Monday is a workday)
  if (dow === 2) {
    const monStr = toLocalDateStr(addDays(dt, -1));
    const sunDow = addDays(dt, -2).getDay();
    if (weekOffSet.has(sunDow) && !weekOffSet.has(1) && !holidaySet.has(monStr)) {
      return {
        bridgeDate: monStr,
        label: `Tue holiday — 1 day leave (${DAY_SHORT[1]} ${MONTH_SHORT[new Date(`${monStr}T00:00:00`).getMonth()]} ${monStr.slice(8, 10)}) = 4-day break`,
      };
    }
  }

  // Thursday holiday -> Friday bridge (if Saturday is week-off and Friday is a workday)
  if (dow === 4) {
    const friStr = toLocalDateStr(addDays(dt, 1));
    const satDow = addDays(dt, 2).getDay();
    if (weekOffSet.has(satDow) && !weekOffSet.has(5) && !holidaySet.has(friStr)) {
      return {
        bridgeDate: friStr,
        label: `Thu holiday — 1 day leave (${DAY_SHORT[5]} ${MONTH_SHORT[new Date(`${friStr}T00:00:00`).getMonth()]} ${friStr.slice(8, 10)}) = 4-day break`,
      };
    }
  }

  return null;
}

export default function MyShiftHolidaysView({
  user,
  onBack,
  onApplyLeave,
}) {
  const today = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => toLocalDateStr(today), [today]);
  const currentYear = today.getFullYear();

  const userBranch =
    user?.branch?.name ||
    user?.branchName ||
    user?.location ||
    user?.workLocation ||
    "";

  // Card 1: Shift & Policy state (independent loading/error)
  const [shiftLoading, setShiftLoading] = useState(true);
  const [shiftError, setShiftError] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [policy, setPolicy] = useState(null);

  // Card 2: Holidays state (independent loading/error)
  const [holidayLoading, setHolidayLoading] = useState(true);
  const [holidayError, setHolidayError] = useState(null);
  const [holidays, setHolidays] = useState([]);
  const [selectedHolidayIds, setSelectedHolidayIds] = useState(() => new Set());
  const [selectingHolidayId, setSelectingHolidayId] = useState(null);
  const [showPastHolidays, setShowPastHolidays] = useState(false);
  const [viewAllBranches, setViewAllBranches] = useState(false);

  const loadShiftCard = useCallback(async () => {
    if (!user?.id) return;
    setShiftLoading(true);
    setShiftError(null);
    try {
      const [assignResult, policyResult] = await Promise.allSettled([
        axiosInstance.post("/populate/read/shift_assignments", {
          filter: { employeeId: user.id, is_active: true, status: 1 },
          populate: ["shiftId"],
          limit: 50,
        }),
        axiosInstance.post("/populate/read/attendance_policies", {
          limit: 1,
          filter: { status: 1 },
        }),
      ]);

      if (assignResult.status === "fulfilled") {
        setAssignments(assignResult.value.data?.data || []);
      } else {
        const status = assignResult.reason?.response?.status;
        if (status === 403) {
          setAssignments([]);
        } else {
          throw assignResult.reason;
        }
      }

      if (policyResult.status === "fulfilled") {
        setPolicy(policyResult.value.data?.data?.[0] || null);
      } else if (policyResult.reason?.response?.status !== 403) {
        throw policyResult.reason;
      }
    } catch {
      setShiftError("Couldn't load shift schedule");
    } finally {
      setShiftLoading(false);
    }
  }, [user?.id]);

  const loadHolidaysCard = useCallback(async () => {
    if (!user?.id) return;
    setHolidayLoading(true);
    setHolidayError(null);
    try {
      const res = await axiosInstance.post("/populate/read/holidays", {
        limit: 200,
        filter: { status: 1 },
      });
      setHolidays(res.data?.data || []);
      try {
        const selRes = await axiosInstance.post("/populate/read/holiday_selections", {
          filter: { employeeId: user.id, year: new Date().getFullYear(), status: 1 },
          limit: 50,
        });
        setSelectedHolidayIds(
          new Set((selRes.data?.data || []).map((s) => String(s.holidayId_id ?? s.holidayId?.id ?? s.holidayId ?? "")))
        );
      } catch {
        // Optional holiday selections may not be enabled for all roles
      }
    } catch {
      setHolidayError("Couldn't load holidays");
    } finally {
      setHolidayLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadShiftCard();
  }, [loadShiftCard]);

  useEffect(() => {
    loadHolidaysCard();
  }, [loadHolidaysCard]);

  const weekOffSet = useMemo(() => parsePolicyWeekOffDays(policy?.week_off_days), [policy?.week_off_days]);
  const weekOffLabels = useMemo(
    () => Array.from(weekOffSet).sort((a, b) => a - b).map((idx) => DAY_SHORT[idx]),
    [weekOffSet]
  );

  // Scoped holidays for branch + All
  const hasBranchField = useMemo(
    () => holidays.some((h) => Boolean(h.branch || h.branch_name || h.location)),
    [holidays]
  );

  const scopedHolidays = useMemo(() => {
    const sorted = [...holidays]
      .filter((h) => {
        const dStr = String(h.date || "").slice(0, 10);
        return dStr.startsWith(String(currentYear));
      })
      .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

    if (!hasBranchField || viewAllBranches || !userBranch) {
      return sorted;
    }

    const normUserBranch = userBranch.trim().toLowerCase();
    return sorted.filter((h) => {
      const hb = String(h.branch?.name || h.branch || h.branch_name || h.location || "").trim().toLowerCase();
      return !hb || hb === "all" || hb === "global" || hb === normUserBranch;
    });
  }, [holidays, currentYear, hasBranchField, viewAllBranches, userBranch]);

  const holidayDateSet = useMemo(
    () => new Set(scopedHolidays.map((h) => String(h.date || "").slice(0, 10)).filter(Boolean)),
    [scopedHolidays]
  );

  const holidayNameMap = useMemo(() => {
    const map = new Map();
    for (const h of scopedHolidays) {
      const dStr = String(h.date || "").slice(0, 10);
      if (dStr) map.set(dStr, h.name || "Holiday");
    }
    return map;
  }, [scopedHolidays]);

  const upcomingHolidays = useMemo(
    () => scopedHolidays.filter((h) => String(h.date || "").slice(0, 10) >= todayStr),
    [scopedHolidays, todayStr]
  );

  const pastHolidays = useMemo(
    () => scopedHolidays.filter((h) => String(h.date || "").slice(0, 10) < todayStr),
    [scopedHolidays, todayStr]
  );

  const visibleHolidays = showPastHolidays ? scopedHolidays : upcomingHolidays;

  // Current shift & next 7 days strip
  const todayAssignment = useMemo(
    () => resolveShiftForDate(assignments, todayStr),
    [assignments, todayStr]
  );

  const next7Days = useMemo(() => {
    const list = [];
    let prevShiftId = todayAssignment?.shift?.id ?? null;

    for (let i = 0; i < 7; i += 1) {
      const dt = addDays(today, i);
      const dStr = toLocalDateStr(dt);
      const nextDt = addDays(dt, 1);
      const nextStr = toLocalDateStr(nextDt);
      const dow = dt.getDay();
      const nextDow = nextDt.getDay();

      const resolved = resolveShiftForDate(assignments, dStr);
      const shift = resolved?.shift || null;
      const isHoliday = holidayDateSet.has(dStr);
      const isWeekOff = weekOffSet.has(dow);
      const overnight = isOvernightShift(shift);
      const rosterChanged =
        i > 0 &&
        shift &&
        resolved?.startDate === dStr &&
        shift.id !== prevShiftId;

      if (shift) prevShiftId = shift.id;

      const overlapsNextHoliday = overnight && holidayDateSet.has(nextStr);
      const overlapsNextWeekOff = overnight && weekOffSet.has(nextDow);

      list.push({
        date: dt,
        dateStr: dStr,
        dayName: DAY_SHORT[dow],
        dayNum: dt.getDate(),
        monthName: MONTH_SHORT[dt.getMonth()],
        isToday: i === 0,
        shift,
        isHoliday,
        holidayName: holidayNameMap.get(dStr) || null,
        isWeekOff,
        overnight,
        nextDayName: DAY_SHORT[nextDow],
        rosterChanged,
        overlapsNextHoliday,
        overlapsNextWeekOff,
      });
    }
    return list;
  }, [assignments, holidayDateSet, holidayNameMap, today, todayAssignment, weekOffSet]);

  const upcomingRosterChange = useMemo(
    () => next7Days.find((d) => d.rosterChanged) || null,
    [next7Days]
  );

  const currentShift = todayAssignment?.shift || null;
  const currentGrace =
    currentShift?.grace_period_mins ??
    (policy?.grace_period_mins != null ? Number(policy.grace_period_mins) : 15);

  return (
    <div className="space-y-4">
      {/* Compact Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface border border-hairline text-ink hover:bg-surface-1 cursor-pointer"
            style={{ boxShadow: "var(--att-shadow-sm)" }}
          >
            <ArrowLeft size={14} />
            <span>Back to Punch</span>
          </button>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-ink leading-tight">
              My Shift &amp; Holidays
            </h1>
            <p className="text-[11px] text-ink-muted">
              Your assigned shift window, weekly offs, and branch holidays
            </p>
          </div>
        </div>

        {upcomingRosterChange && (
          <div
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border"
            style={{
              background: "var(--att-warning-bg)",
              color: "var(--att-warning)",
              borderColor: "var(--att-warning)",
            }}
          >
            <Sparkles size={13} />
            <span>
              Roster change on {upcomingRosterChange.dayName} ({upcomingRosterChange.monthName}{" "}
              {upcomingRosterChange.dayNum}): {upcomingRosterChange.shift?.name}
            </span>
          </div>
        )}
      </div>

      {/* 2-Card Calm Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* ─── CARD 1: MY CURRENT SHIFT & NEXT 7 DAYS ─── */}
        <section
          className="lg:col-span-6 rounded-2xl bg-surface border border-hairline p-4 sm:p-5 space-y-4"
          style={{ boxShadow: "var(--att-shadow-sm)" }}
          aria-label="My current shift and next 7 days"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Clock size={15} style={{ color: "var(--att-primary-500)" }} />
                <h2 className="text-sm font-bold text-ink">My Current Shift &amp; Next 7 Days</h2>
              </div>
              <p className="text-[11px] text-ink-muted mt-0.5">
                Weekly offs: {weekOffLabels.length > 0 ? weekOffLabels.join(", ") : "None (7-day workweek)"} · Grace: {currentGrace}m
              </p>
            </div>

            {!shiftLoading && !shiftError && (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold"
                style={
                  currentShift
                    ? { background: "var(--att-primary-50)", color: "var(--att-primary-600)" }
                    : { background: "var(--att-elevated)", color: "var(--att-ink-muted)" }
                }
              >
                {currentShift ? (
                  <>
                    <span>{currentShift.name}</span>
                    {isOvernightShift(currentShift) && (
                      <span className="px-1 py-0.2 rounded bg-surface text-[10px] font-bold">+1d</span>
                    )}
                  </>
                ) : (
                  <span>Unassigned</span>
                )}
              </span>
            )}
          </div>

          {shiftLoading ? (
            <div className="space-y-2.5 animate-pulse" aria-busy="true">
              <div className="h-12 rounded-xl bg-surface-1" />
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="h-20 rounded-xl bg-surface-1" />
                ))}
              </div>
            </div>
          ) : shiftError ? (
            <div
              className="rounded-xl p-3.5 border flex items-center justify-between gap-3 text-xs"
              style={{
                background: "var(--att-error-bg)",
                color: "var(--att-error)",
                borderColor: "var(--att-error)",
              }}
              role="alert"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle size={15} className="flex-shrink-0" />
                <span>{shiftError}</span>
              </div>
              <button
                type="button"
                onClick={loadShiftCard}
                className="inline-flex items-center gap-1 font-bold underline underline-offset-2 cursor-pointer"
              >
                <RefreshCw size={12} />
                Retry
              </button>
            </div>
          ) : (
            <>
              {/* Current Shift Summary Row */}
              {currentShift ? (
                <div
                  className="rounded-xl border border-hairline px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  style={{ background: "var(--att-elevated)" }}
                >
                  <div className="flex items-center gap-2 font-semibold text-ink tabular-nums">
                    {isOvernightShift(currentShift) && (
                      <Moon size={13} style={{ color: "var(--att-primary-500)" }} />
                    )}
                    <span>
                      {formatTime12(currentShift.start_time)} – {formatTime12(currentShift.end_time)}
                    </span>
                    {isOvernightShift(currentShift) && (
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                        style={{ background: "var(--att-primary-100)", color: "var(--att-primary-600)" }}
                      >
                        +1d Overnight
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    Target {Number(policy?.full_day_threshold_hours || 8)}h · Grace {currentGrace}m
                  </span>
                </div>
              ) : (
                <div
                  className="rounded-xl border border-hairline px-3.5 py-2.5 flex items-center gap-2 text-xs text-ink-muted"
                  style={{ background: "var(--att-elevated)" }}
                >
                  <AlertTriangle size={14} className="flex-shrink-0" />
                  <span>No shift assigned — Contact HR/Manager</span>
                </div>
              )}

              {/* Next 7 Days Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-7 gap-1.5">
                {next7Days.map((day) => {
                  const hasShift = Boolean(day.shift);
                  const isMuted = !hasShift || day.isWeekOff || day.isHoliday;

                  return (
                    <div
                      key={day.dateStr}
                      className={`att-tx rounded-xl border p-2 flex sm:flex-col items-center sm:items-stretch justify-between gap-1.5 text-center ${
                        day.isToday ? "ring-2 ring-[var(--att-primary-200)]" : ""
                      }`}
                      style={{
                        borderColor: day.rosterChanged
                          ? "var(--att-warning)"
                          : day.isToday
                            ? "var(--att-primary-500)"
                            : "var(--att-hairline)",
                        background: day.isHoliday
                          ? "var(--att-primary-50)"
                          : isMuted
                            ? "var(--att-elevated)"
                            : "var(--att-surface)",
                      }}
                    >
                      <div className="flex sm:flex-col items-center gap-1 sm:gap-0">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                          {day.isToday ? "Today" : day.dayName}
                        </span>
                        <span className="text-xs font-bold text-ink tabular-nums">
                          {day.monthName} {day.dayNum}
                        </span>
                      </div>

                      <div className="flex flex-col items-end sm:items-center gap-1">
                        {day.isHoliday ? (
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap"
                            style={{ background: "var(--att-primary-100)", color: "var(--att-primary-600)" }}
                            title={day.holidayName}
                          >
                            Holiday
                          </span>
                        ) : day.isWeekOff ? (
                          <span className="text-[10px] font-medium text-ink-muted">Off-duty</span>
                        ) : hasShift ? (
                          <>
                            <span className="text-[10px] font-semibold text-ink tabular-nums leading-tight">
                              {day.shift.start_time}–{day.shift.end_time}
                            </span>
                            {day.overnight && (
                              <span
                                className="px-1 py-0.2 rounded text-[9px] font-bold tabular-nums"
                                style={{ background: "var(--att-primary-100)", color: "var(--att-primary-600)" }}
                              >
                                +1d · Ends {day.nextDayName} {day.shift.end_time}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[10px] text-ink-muted">Unassigned</span>
                        )}

                        {day.rosterChanged && (
                          <span
                            className="px-1.5 py-0.5 rounded text-[9px] font-bold"
                            style={{ background: "var(--att-warning-bg)", color: "var(--att-warning)" }}
                          >
                            Roster Change
                          </span>
                        )}

                        {(day.overlapsNextHoliday || day.overlapsNextWeekOff) && !day.isHoliday && !day.isWeekOff && (
                          <span
                            className="px-1.5 py-0.5 rounded text-[9px] font-semibold"
                            style={{ background: "var(--att-warning-bg)", color: "var(--att-warning)" }}
                          >
                            {day.overlapsNextHoliday ? "Shift overlaps Holiday" : "Ends on Week Off"}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* ─── CARD 2: UPCOMING HOLIDAYS (YEAR) ─── */}
        <section
          className="lg:col-span-6 rounded-2xl bg-surface border border-hairline p-4 sm:p-5 space-y-3.5"
          style={{ boxShadow: "var(--att-shadow-sm)" }}
          aria-label={`Upcoming holidays ${currentYear}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <CalendarDays size={15} style={{ color: "var(--att-primary-500)" }} />
                <h2 className="text-sm font-bold text-ink">
                  Upcoming Holidays ({currentYear})
                </h2>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold"
                  style={{ background: "var(--att-elevated)", color: "var(--att-ink-muted)" }}
                >
                  Showing: {viewAllBranches || !userBranch ? "All Branches" : `${userBranch} + All`}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {hasBranchField && userBranch && (
                <button
                  type="button"
                  onClick={() => setViewAllBranches((v) => !v)}
                  className="att-tx px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-hairline hover:bg-surface-1 cursor-pointer"
                  style={
                    viewAllBranches
                      ? { background: "var(--att-primary-50)", color: "var(--att-primary-600)" }
                      : { color: "var(--att-ink-muted)" }
                  }
                >
                  {viewAllBranches ? "My branch only" : "View all branches"}
                </button>
              )}
              {pastHolidays.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPastHolidays((v) => !v)}
                  className="att-tx px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-hairline hover:bg-surface-1 cursor-pointer"
                  style={
                    showPastHolidays
                      ? { background: "var(--att-primary-50)", color: "var(--att-primary-600)" }
                      : { color: "var(--att-ink-muted)" }
                  }
                >
                  {showPastHolidays ? "Hide past holidays" : `Show past (${pastHolidays.length})`}
                </button>
              )}
            </div>
          </div>

          {holidayLoading ? (
            <div className="space-y-2 animate-pulse" aria-busy="true">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-11 rounded-xl bg-surface-1" />
              ))}
            </div>
          ) : holidayError ? (
            <div
              className="rounded-xl p-3.5 border flex items-center justify-between gap-3 text-xs"
              style={{
                background: "var(--att-error-bg)",
                color: "var(--att-error)",
                borderColor: "var(--att-error)",
              }}
              role="alert"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle size={15} className="flex-shrink-0" />
                <span>{holidayError}</span>
              </div>
              <button
                type="button"
                onClick={loadHolidaysCard}
                className="inline-flex items-center gap-1 font-bold underline underline-offset-2 cursor-pointer"
              >
                <RefreshCw size={12} />
                Retry
              </button>
            </div>
          ) : visibleHolidays.length === 0 ? (
            <div
              className="rounded-xl border border-hairline p-4 text-center space-y-2"
              style={{ background: "var(--att-elevated)" }}
            >
              <Calendar size={20} className="mx-auto text-ink-muted" />
              <p className="text-xs font-semibold text-ink">
                No upcoming holidays left this year
              </p>
              {pastHolidays.length > 0 && !showPastHolidays && (
                <button
                  type="button"
                  onClick={() => setShowPastHolidays(true)}
                  className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ background: "var(--att-primary-500)", color: "#FFFFFF" }}
                >
                  Show past holidays
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-hairline/70 border border-hairline rounded-xl overflow-hidden">
              {visibleHolidays.map((h) => {
                const dStr = String(h.date || "").slice(0, 10);
                const dt = new Date(`${dStr}T00:00:00`);
                const isPast = dStr < todayStr;
                const bridge = !isPast ? detectBridgeOpportunity(dStr, holidayDateSet, weekOffSet) : null;
                const branchLabel = h.branch?.name || h.branch || h.branch_name || h.location || null;

                return (
                  <div
                    key={h.id ?? h._id ?? dStr}
                    className={`px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isPast ? "opacity-60 bg-surface-1/40" : "bg-surface hover:bg-surface-1/50"
                    } att-tx`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 flex-shrink-0 rounded-lg py-1 text-center border border-hairline tabular-nums"
                        style={{ background: "var(--att-elevated)" }}
                      >
                        <div className="text-[9px] font-bold uppercase text-ink-muted">
                          {MONTH_SHORT[dt.getMonth()]}
                        </div>
                        <div className="text-xs font-bold text-ink leading-tight">
                          {String(dt.getDate()).padStart(2, "0")}
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-ink truncate">{h.name}</span>
                          {h.is_optional && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                              style={{ background: "var(--att-warning-bg)", color: "var(--att-warning)" }}
                            >
                              Optional
                            </span>
                          )}
                          {branchLabel && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                              style={{ background: "var(--att-elevated)", color: "var(--att-ink-muted)" }}
                            >
                              {branchLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          {DAY_SHORT[dt.getDay()]} · {dStr}
                          {isPast ? " · Past" : ""}
                        </div>
                        {bridge && (
                          <div
                            className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold"
                            style={{ background: "var(--att-primary-50)", color: "var(--att-primary-600)" }}
                          >
                            <Sparkles size={10} />
                            <span>{bridge.label}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      {h.is_optional && !isPast && (
                        selectedHolidayIds.has(String(h.id ?? h._id)) ? (
                          <span
                            className="px-2 py-1 rounded-lg text-[11px] font-semibold"
                            style={{ background: "var(--att-success-bg)", color: "var(--att-primary-600)" }}
                          >
                            Selected
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={selectingHolidayId === (h.id ?? h._id)}
                            onClick={async () => {
                              const hid = h.id ?? h._id;
                              setSelectingHolidayId(hid);
                              try {
                                await axiosInstance.post("/populate/create/holiday_selections", {
                                  employeeId: user.id,
                                  holidayId: hid,
                                  year: new Date().getFullYear(),
                                });
                                setSelectedHolidayIds((prev) => new Set([...prev, String(hid)]));
                              } catch {
                                // Handled by global axios error handler
                              } finally {
                                setSelectingHolidayId(null);
                              }
                            }}
                            className="att-tx att-press px-2.5 py-1.5 rounded-lg border border-hairline text-[11px] font-semibold text-ink hover:bg-surface-1 cursor-pointer disabled:opacity-50"
                          >
                            {selectingHolidayId === (h.id ?? h._id) ? "Saving…" : "Select"}
                          </button>
                        )
                      )}
                      {bridge && (
                        <button
                          type="button"
                          onClick={() => onApplyLeave(bridge.bridgeDate)}
                          className="att-tx att-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer flex-shrink-0"
                          style={{ background: "var(--att-primary-500)", color: "#FFFFFF" }}
                        >
                          <CheckCircle2 size={12} />
                          Apply Leave
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
