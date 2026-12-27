/**
 * Pure attendance calculation and payload helpers (unit-tested in Vitest).
 */

/**
 * Attendance Rate Formula:
 *   expected = (isHoliday || isWeekOff) ? 0 : Math.max(0, totalEmployees - onApprovedLeaveCount)
 *   attendanceRate = expected > 0 ? Math.min(100, Math.round((presentCount / expected) * 100)) : 0
 */
export function computeAttendanceRate({
  presentCount = 0,
  totalEmployees = 0,
  onApprovedLeaveCount = 0,
  isHoliday = false,
  isWeekOff = false,
}) {
  if (isHoliday || isWeekOff) return 0;
  const expected = Math.max(0, Number(totalEmployees) - Number(onApprovedLeaveCount));
  if (expected <= 0) return 0;
  return Math.min(100, Math.round((Number(presentCount) / expected) * 100));
}

/**
 * Builds Check-In payload. Proceeds even when geolocation is denied/unavailable,
 * and attaches `location` only when location was granted with coordinates.
 */
export function buildCheckInPayload({ employee, date, status = "Present", locRes }) {
  const payload = {
    employee,
    date,
    punchAction: "check_in",
    status,
  };
  if (
    locRes &&
    locRes.status !== "DENIED" &&
    locRes.location &&
    typeof locRes.location.latitude === "number" &&
    typeof locRes.location.longitude === "number"
  ) {
    payload.location = locRes.location;
  }
  return payload;
}

/**
 * Today's 4-metric grid is already shown in the Today & KPI cards above,
 * so the Daywise card only renders its redundant 4-metric grid for non-today dates.
 */
export function shouldRenderDayMetricsGrid(dateIsToday) {
  return !dateIsToday;
}

const WEEKDAY_NAME_TO_JS = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tuesday: 2,
  wed: 3, wednesday: 3,
  thu: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

/**
 * Converts backend AttendancePolicy.week_off_days (Python weekday 0=Mon..6=Sun)
 * to a Set of JS Date.getDay() values (0=Sun..6=Sat).
 * Preserves explicit [] (7-day workweek); null/undefined defaults to Sunday [0].
 */
export function parsePolicyWeekOffDays(rawList) {
  if (!Array.isArray(rawList)) return new Set([0]);
  if (rawList.length === 0) return new Set();
  const out = new Set();
  for (const item of rawList) {
    if (typeof item === "number" && item >= 0 && item <= 6) {
      out.add((item + 1) % 7);
    } else if (typeof item === "string") {
      const idx = WEEKDAY_NAME_TO_JS[item.trim().toLowerCase()];
      if (idx !== undefined) out.add(idx);
    }
  }
  return out;
}
