import { describe, it, expect, beforeEach } from "vitest";
import {
  isOrgWideAttendanceViewer,
  filterTeamEmployeesForViewer,
  resolveEmployeeShift,
  isShiftOvernight,
  formatShiftWindow,
  isEmployeeWeekOff,
  classifyTeamMemberPresence,
  formatSyncAge,
  isNudgeSnoozed,
  snoozeNudge,
} from "../utils/teamTodayHelpers";

describe("3.2.1 Team Today — pure classification & scoping", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("scopes managers to direct reports while keeping org-wide view for HR/SuperAdmin", () => {
    const employees = [
      { id: "e1", reportingManager: "mgr-1" },
      { id: "e2", professionalInfo: { reportingManager: { _id: "mgr-1" } } },
      { id: "e3", reporting_manager: "mgr-2" },
    ];

    expect(isOrgWideAttendanceViewer({ isSuperAdmin: true })).toBe(true);
    expect(
      isOrgWideAttendanceViewer({
        isSuperAdmin: false,
        hasAnyCapability: (caps) => caps.includes("attendance:all"),
      })
    ).toBe(true);
    expect(
      isOrgWideAttendanceViewer({
        isSuperAdmin: false,
        hasAnyCapability: () => false,
        can: () => false,
      })
    ).toBe(false);

    const mgrTeam = filterTeamEmployeesForViewer(employees, "mgr-1", false);
    expect(mgrTeam.map((e) => e.id)).toEqual(["e1", "e2"]);
    expect(filterTeamEmployeesForViewer(employees, "mgr-1", true)).toHaveLength(3);
    expect(filterTeamEmployeesForViewer([], "mgr-1", false)).toEqual([]);
  });

  it("resolves add, update, and remove shift assignments cleanly", () => {
    const dayShift = { id: "s1", name: "General", start_time: "09:00:00", end_time: "18:00:00", grace_period_mins: 15 };
    const afternoonShift = { id: "s2", name: "Afternoon", start_time: "14:00:00", end_time: "22:00:00", grace_period_mins: 15 };
    const shiftsMap = new Map([
      ["s1", dayShift],
      ["s2", afternoonShift],
    ]);

    // Add shift
    const added = [{ employeeId: "e1", shiftId: "s1", start_date: "2026-12-01", is_active: true }];
    expect(resolveEmployeeShift("e1", added, shiftsMap, "2026-12-28")?.id).toBe("s1");

    // Update shift (newer start_date takes precedence)
    const updated = [
      ...added,
      { employeeId: "e1", shiftId: "s2", start_date: "2026-12-20", is_active: true },
    ];
    expect(resolveEmployeeShift("e1", updated, shiftsMap, "2026-12-28")?.id).toBe("s2");

    // Remove / deactivate shift
    const removed = updated.map((a) => ({ ...a, is_active: false }));
    expect(resolveEmployeeShift("e1", removed, shiftsMap, "2026-12-28")).toBeNull();
  });

  it("classifies pre-shift, grace window, late, missed shift, overnight, leave, WFH, and holiday", () => {
    const morningShift = { name: "General", start_time: "09:00:00", end_time: "18:00:00", grace_period_mins: 15 };
    const afternoonShift = { name: "Afternoon", start_time: "14:00:00", end_time: "22:00:00", grace_period_mins: 15 };
    const nightShift = { name: "Night", start_time: "22:00:00", end_time: "06:00:00", grace_period_mins: 15 };

    expect(isShiftOvernight(nightShift)).toBe(true);
    expect(isShiftOvernight(morningShift)).toBe(false);
    expect(formatShiftWindow(nightShift)).toContain("(+1d)");

    const at10AM = new Date(2026, 11, 28, 10, 0, 0);
    const at0910AM = new Date(2026, 11, 28, 9, 10, 0);

    // Pre-shift afternoon worker at 10 AM -> Starts Later (NOT Missed Shift)
    expect(
      classifyTeamMemberPresence({ shift: afternoonShift, now: at10AM }).status
    ).toBe("Starts Later");

    // Within 15m grace at 9:10 AM -> Not Punched Yet (NOT Missed Shift)
    expect(
      classifyTeamMemberPresence({ shift: morningShift, now: at0910AM }).status
    ).toBe("Not Punched Yet");

    // Past grace at 10 AM -> Missed Shift (exception)
    const missed = classifyTeamMemberPresence({ shift: morningShift, now: at10AM });
    expect(missed.status).toBe("Missed Shift");
    expect(missed.isException).toBe(true);

    // Overnight active from yesterday -> Active Overnight (NOT exception)
    const overnight = classifyTeamMemberPresence({
      shift: nightShift,
      yesterdayAttendance: { check_in: "2026-12-27T22:05:00" },
      now: at10AM,
    });
    expect(overnight.status).toBe("Active Overnight");
    expect(overnight.isException).toBe(false);

    // On Leave
    expect(
      classifyTeamMemberPresence({
        shift: morningShift,
        todayAttendance: { status: "On Leave" },
        now: at10AM,
      }).status
    ).toBe("On Leave");

    // WFH
    expect(
      classifyTeamMemberPresence({
        shift: morningShift,
        todayAttendance: { status: "WFH", check_in: "2026-12-28T09:02:00" },
        now: at10AM,
      }).status
    ).toBe("Checked In");

    // Holiday & Week Off
    expect(
      classifyTeamMemberPresence({
        shift: morningShift,
        holiday: { name: "Year End Holiday" },
        now: at10AM,
      }).status
    ).toBe("Holiday / Week Off");

    expect(
      isEmployeeWeekOff(new Date(2026, 11, 27), { week_off_days: [6] }) // Sunday (Python 6 -> JS 0)
    ).toBe(true);

    // Degraded feed never fabricates Missed Shift
    const degraded = classifyTeamMemberPresence({
      shift: morningShift,
      feedsDegraded: true,
      now: at10AM,
    });
    expect(degraded.status).toBe("Status Unavailable");
    expect(degraded.isException).toBe(false);
  });

  it("persists snooze for Today and 3 days and formats sync age", () => {
    const now = new Date(2026, 11, 28, 10, 0, 0);
    expect(isNudgeSnoozed("u1", now.getTime())).toBe(false);
    snoozeNudge("u1", "today", now);
    expect(isNudgeSnoozed("u1", now.getTime() + 60000)).toBe(true);

    expect(formatSyncAge(now.getTime(), now.getTime() + 10000)).toBe("Just now");
    expect(formatSyncAge(now.getTime(), now.getTime() + 5 * 60000)).toBe("5m ago");
  });
});
