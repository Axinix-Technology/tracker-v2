import { describe, it, expect } from "vitest";
import {
  computeAttendanceRate,
  buildCheckInPayload,
  shouldRenderDayMetricsGrid,
} from "../utils/attendanceHelpers.js";

describe("Attendance Phase 3 Behavior Tests", () => {
  it("F-ATT-014: 1 present of 17 expected is 6% (not 100%), and excludes approved leave / holiday / week off", () => {
    expect(
      computeAttendanceRate({ presentCount: 1, totalEmployees: 17 })
    ).toBe(6);

    // Excludes 2 employees on approved leave -> 1 / 15 = 7%
    expect(
      computeAttendanceRate({
        presentCount: 1,
        totalEmployees: 17,
        onApprovedLeaveCount: 2,
      })
    ).toBe(7);

    // Holiday or week off -> 0 expected -> 0%
    expect(
      computeAttendanceRate({
        presentCount: 1,
        totalEmployees: 17,
        isHoliday: true,
      })
    ).toBe(0);
    expect(
      computeAttendanceRate({
        presentCount: 1,
        totalEmployees: 17,
        isWeekOff: true,
      })
    ).toBe(0);
  });

  it("F-ATT-008: check-in proceeds when geolocation is denied/unavailable, and sends location only when granted", () => {
    const denied = buildCheckInPayload({
      employee: 7,
      date: "2026-12-01",
      locRes: { status: "DENIED", location: null },
    });
    expect(denied).toEqual({
      employee: 7,
      date: "2026-12-01",
      punchAction: "check_in",
      status: "Present",
    });
    expect(denied.location).toBeUndefined();

    const granted = buildCheckInPayload({
      employee: 7,
      date: "2026-12-01",
      locRes: { status: "GRANTED", location: { latitude: 12.97, longitude: 77.59 } },
    });
    expect(granted.location).toEqual({ latitude: 12.97, longitude: 77.59 });
  });

  it("F-ATT-012: today metrics grid renders only for non-today dates on My Attendance", () => {
    expect(shouldRenderDayMetricsGrid(true)).toBe(false);
    expect(shouldRenderDayMetricsGrid(false)).toBe(true);
  });
});
