import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  attachRuntimeMonitors,
  auditVisualHierarchy,
  assertUserFriendlyErrors,
} from "./helpers/uxAudit.js";
import { setupPermissionTier } from "./helpers/authContext.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TENANT = process.env.E2E_TENANT_SLUG || "axinix";
const SCREENSHOT_DIR = path.join(__dirname, "screenshots", "attendance");

function pad2(n) {
  return String(n).padStart(2, "0");
}

function getYmd(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * Stateful in-memory backend mock for 3.2.1 Team Today so every lifecycle
 * (empty -> add/update/remove shift -> add holiday -> add leave/WFH/regularization -> approve/reject)
 * can be exercised end-to-end in a real browser.
 */
async function attachStatefulTeamApi(page, initialState) {
  const state = initialState;

  await page.route("**/api/populate/**", async (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes("/populate/read/employees")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: state.employees, count: state.employees.length }),
      });
    }

    if (url.includes("/populate/read/attendances")) {
      const body = route.request().postDataJSON?.() || {};
      const targetDate = body?.filter?.date;
      const rows = state.attendances.filter((a) => !targetDate || a.date === targetDate);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: rows, count: rows.length }),
      });
    }

    if (url.includes("/populate/read/holidays")) {
      if (state.failHolidays) {
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ success: false, message: "Holiday service unavailable" }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: state.holidays, count: state.holidays.length }),
      });
    }

    if (url.includes("/populate/read/shift_assignments")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: state.shiftAssignments,
          count: state.shiftAssignments.length,
        }),
      });
    }

    if (url.includes("/populate/read/shifts")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: state.shifts, count: state.shifts.length }),
      });
    }

    if (url.includes("/populate/read/attendance_policies")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: state.policies, count: state.policies.length }),
      });
    }

    if (url.includes("/populate/read/policy_assignments")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: state.policyAssignments || [],
          count: (state.policyAssignments || []).length,
        }),
      });
    }

    if (url.includes("/populate/read/leaves")) {
      const filterStatus = route.request().postDataJSON?.()?.filter?.status;
      const rows = filterStatus ? state.leaves.filter((r) => r.status === filterStatus) : state.leaves;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: rows, count: rows.length }),
      });
    }

    if (url.includes("/populate/read/regularizations")) {
      const filterStatus = route.request().postDataJSON?.()?.filter?.status;
      const rows = filterStatus
        ? state.regularizations.filter((r) => r.status === filterStatus)
        : state.regularizations;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: rows,
          count: rows.length,
        }),
      });
    }

    if (url.includes("/populate/read/wfh_requests")) {
      const filterStatus = route.request().postDataJSON?.()?.filter?.status;
      const rows = filterStatus
        ? state.wfhRequests.filter((r) => r.status === filterStatus)
        : state.wfhRequests;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: rows, count: rows.length }),
      });
    }

    if (url.includes("/populate/read/comp_off_requests")) {
      const filterStatus = route.request().postDataJSON?.()?.filter?.status;
      const rows = filterStatus
        ? state.compOffRequests.filter((r) => r.status === filterStatus)
        : state.compOffRequests;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: rows, count: rows.length }),
      });
    }

    if (method === "PUT" && url.includes("/populate/update/")) {
      const payload = route.request().postDataJSON?.() || {};
      const id = url.split("/").pop();
      for (const list of [state.leaves, state.regularizations, state.wfhRequests, state.compOffRequests]) {
        const idx = list.findIndex((r) => String(r._id || r.id) === String(id));
        if (idx !== -1) {
          list[idx] = { ...list[idx], status: payload.status, approverComment: payload.approverComment };
        }
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { id, status: payload.status } }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: [], count: 0 }),
    });
  });

  return state;
}

test.describe("3.2.1 Team Today — Full Lifecycle, Red-Team & Accessibility Audit", () => {
  test("1. Empty -> Add/Update/Remove Shift -> Holiday -> Approvals Drawer -> All-at-once + Axe Audit", async ({
    page,
  }) => {
    test.setTimeout(90000);
    const monitors = attachRuntimeMonitors(page);
    await setupPermissionTier(page, { tier: "all_allow", tenantSlug: TENANT });

    const today = getYmd(0);
    const yesterday = getYmd(-1);

    const state = await attachStatefulTeamApi(page, {
      employees: [],
      attendances: [],
      holidays: [],
      shiftAssignments: [],
      shifts: [],
      policies: [{ id: "pol-1", week_off_days: [] }], // 7-day active so day-of-week never flakes test
      leaves: [],
      regularizations: [],
      wfhRequests: [],
      compOffRequests: [],
      failHolidays: false,
    });

    // 1. Empty state (0 direct reports)
    await page.goto(`/${TENANT}/attendance/team`);
    await expect(page.getByText("No team members assigned yet")).toBeVisible();
    await expect(page.getByRole("button", { name: "Open Shift Roster" })).toBeVisible();

    // 2. Add employee + Future Shift ("23:55" so it is pre-shift unless run at 23:55+)
    state.employees = [
      {
        id: "emp-1",
        basicInfo: { firstName: "Aarav", lastName: "Sharma" },
        professionalInfo: { designation: "Backend Engineer", department: "Engineering" },
      },
    ];
    state.shifts = [
      { id: "shift-late", name: "Late Night", start_time: "23:55:00", end_time: "07:55:00", grace_period_mins: 15 },
      { id: "shift-early", name: "Early Morning", start_time: "00:01:00", end_time: "08:00:00", grace_period_mins: 1 },
    ];
    state.shiftAssignments = [
      { employeeId: "emp-1", shiftId: "shift-late", start_date: "2026-12-01", is_active: true },
    ];

    await page.getByRole("button", { name: "Refresh team presence" }).click();
    await page.getByRole("button", { name: /^All Team \(1\)$/ }).click();
    await expect(page.getByText("Starts Later")).toBeVisible();

    // 3. Update Shift to Early Morning (past grace) -> Missed Shift
    state.shiftAssignments = [
      { employeeId: "emp-1", shiftId: "shift-early", start_date: "2026-12-05", is_active: true },
    ];
    await page.getByRole("button", { name: "Refresh team presence" }).click();
    await expect(page.getByText("Missed Shift")).toBeVisible();

    // 4. Remove Shift -> still Missed Shift with "No shift assigned"
    state.shiftAssignments = [];
    await page.getByRole("button", { name: "Refresh team presence" }).click();
    await expect(page.locator("tbody").getByText("No shift assigned")).toBeVisible();

    // 5. Add Holiday -> Holiday / Week Off & 0 exceptions
    state.holidays = [{ id: "hol-1", name: "Year End Holiday", date: today }];
    await page.getByRole("button", { name: "Refresh team presence" }).click();
    await expect(page.getByText("Year End Holiday", { exact: true })).toBeVisible();
    await expect(page.locator("tbody").getByText("Holiday / Week Off")).toBeVisible();
    await expect(page.getByRole("button", { name: /Needs Attention \(0\)/ })).toBeVisible();

    // 6. All-at-once mixed team + Leave + WFH + Overnight + Late + Regularization Approval
    state.holidays = [];
    state.employees = [
      {
        id: "emp-1",
        basicInfo: { firstName: "Aarav", lastName: "Sharma" },
        professionalInfo: { designation: "Backend Engineer", department: "Engineering" },
      },
      {
        id: "emp-2",
        basicInfo: { firstName: "Meera", lastName: "Nair" },
        professionalInfo: { designation: "QA Lead", department: "Quality" },
      },
      {
        id: "emp-3",
        basicInfo: { firstName: "Kabir", lastName: "Verma" },
        professionalInfo: { designation: "Support Ops", department: "Operations" },
      },
      {
        id: "emp-4",
        basicInfo: { firstName: "Diya", lastName: "Menon" },
        professionalInfo: { designation: "Product Designer", department: "Design" },
      },
    ];
    state.shifts = [
      { id: "shift-early", name: "General", start_time: "00:01:00", end_time: "08:00:00", grace_period_mins: 1 },
      { id: "shift-night", name: "Night Ops", start_time: "22:00:00", end_time: "06:00:00", grace_period_mins: 15 },
    ];
    state.shiftAssignments = [
      { employeeId: "emp-1", shiftId: "shift-early", start_date: "2026-12-01", is_active: true },
      { employeeId: "emp-2", shiftId: "shift-early", start_date: "2026-12-01", is_active: true },
      { employeeId: "emp-3", shiftId: "shift-night", start_date: "2026-12-01", is_active: true },
      { employeeId: "emp-4", shiftId: "shift-early", start_date: "2026-12-01", is_active: true },
    ];
    state.attendances = [
      { employee_id: "emp-1", date: today, check_in: `${today}T09:40:00`, is_late: true, status: "Present" },
      { employee_id: "emp-2", date: today, status: "On Leave" },
      { employee_id: "emp-3", date: yesterday, check_in: `${yesterday}T22:05:00`, status: "Present" },
      { employee_id: "emp-4", date: today, check_in: `${today}T08:55:00`, status: "WFH" },
    ];
    state.regularizations = [
      {
        id: "reg-1",
        employeeId: { id: "emp-1", basicInfo: { firstName: "Aarav", lastName: "Sharma" } },
        date: today,
        reason: "Forgot badge at gate",
        status: "Pending",
        created_at: new Date().toISOString(),
      },
    ];

    await page.getByRole("button", { name: "Refresh team presence" }).click();
    await expect(page.getByText("1 pending request")).toBeVisible();

    // Verify all statuses under All Team
    await page.getByRole("button", { name: /^All Team \(4\)$/ }).click();
    await expect(page.locator("tbody").getByText("Late", { exact: true })).toBeVisible();
    await expect(page.locator("tbody").getByText("On Leave", { exact: true })).toBeVisible();
    await expect(page.locator("tbody").getByText("Active Overnight", { exact: true })).toBeVisible();
    await expect(page.locator("tbody").getByText("Checked In", { exact: true })).toBeVisible();

    // Keyboard Ctrl+K search & Enter to open Member Day Drawer
    await page.keyboard.press("Control+k");
    await page.keyboard.type("Aarav");
    const row = page.getByRole("button", { name: /Inspect Aarav Sharma/ });
    await row.focus();
    await page.keyboard.press("Enter");

    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText("Forgot badge at gate")).toBeVisible();

    // Reject validation check (<5 chars)
    await drawer.getByRole("button", { name: "Reject" }).click();
    await drawer.getByRole("button", { name: "Confirm Reject" }).click();
    await expect(drawer.getByText(/at least 5 characters/i)).toBeVisible();
    await drawer.getByRole("button", { name: "Cancel" }).click();

    // 1-click Approve
    await drawer.getByRole("button", { name: "Approve" }).click();
    await expect(drawer.getByText(/No pending.*requests from Aarav/i)).toBeVisible();

    // Escape closes drawer and restores focus to the triggering row
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(row).toBeFocused();

    // Clear search for full UI + Accessibility audit
    await page.getByLabel("Search team").fill("");
    await auditVisualHierarchy(page, "team-today-desktop", SCREENSHOT_DIR);
    await assertUserFriendlyErrors(page);

    // Axe-core WCAG AA check scoped to Team Today page
    const axe = await new AxeBuilder({ page })
      .include("[data-attendance-theme]")
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    const seriousOrCritical = axe.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious"
    );
    expect(seriousOrCritical, JSON.stringify(seriousOrCritical, null, 2)).toEqual([]);

    // Mobile responsive check (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(mobileOverflow).toBe(false);

    expect(monitors.getFailedRequests().filter((r) => r.includes("/api/"))).toEqual([]);
  });

  test("2. Red-Team Degraded Feed: Failed holidays never fabricate Missed Shift", async ({ page }) => {
    await setupPermissionTier(page, { tier: "all_allow", tenantSlug: TENANT });

    await attachStatefulTeamApi(page, {
      employees: [
        {
          id: "emp-1",
          basicInfo: { firstName: "Aarav", lastName: "Sharma" },
          professionalInfo: { designation: "Engineer", department: "Engineering" },
        },
      ],
      attendances: [],
      holidays: [],
      shiftAssignments: [],
      shifts: [],
      policies: [{ id: "pol-1", week_off_days: [] }],
      leaves: [],
      regularizations: [],
      wfhRequests: [],
      compOffRequests: [],
      failHolidays: true,
    });

    await page.goto(`/${TENANT}/attendance/team?status=all`);
    await expect(page.locator("tbody").getByText("Status Unavailable", { exact: true })).toBeVisible();
    await expect(page.locator("tbody").getByText("Missed Shift")).toHaveCount(0);
    await assertUserFriendlyErrors(page);
  });
});
