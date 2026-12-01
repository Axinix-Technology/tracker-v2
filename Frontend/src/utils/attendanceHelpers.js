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
