
import { test, expect } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  attachRuntimeMonitors,
  auditVisualHierarchy,
  auditAnimationsAndShellStability,
  assertUserFriendlyErrors,
} from "./helpers/uxAudit.js";
import { setupPermissionTier } from "./helpers/authContext.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TENANT = process.env.E2E_TENANT_SLUG || "axinix";
const SCREENSHOT_DIR = path.join(__dirname, "screenshots", "attendance");

const ATTENDANCE_ROUTES = [
  { path: "/attendance", label: "attendance-overview" },
  { path: "/attendance/shift-roster", label: "attendance-shift-roster" },
  { path: "/attendance/leave-regularization", label: "attendance-leave-regularization" },
  { path: "/attendance/leaves/calendar", label: "attendance-leave-calendar" },
  { path: "/attendance/pending-approvals", label: "attendance-pending-approvals" },
  { path: "/attendance/monthly-summary", label: "attendance-monthly-summary" },
  { path: "/attendance/policies", label: "attendance-policies" },
  { path: "/attendance/reports", label: "attendance-reports" },
];

const ATTENDANCE_MASTER_ROUTES = [
  { path: "/master-data/attendance-policies", label: "master-attendance-policies" },
  { path: "/master-data/shifts", label: "master-shifts" },
  { path: "/master-data/holidays", label: "master-holidays" },
  { path: "/master-data/leave-types", label: "master-leave-types" },
  { path: "/master-data/leave-policies", label: "master-leave-policies" },
  { path: "/master-data/leave-transactions", label: "master-leave-transactions" },
];

test.describe("Module 1: Attendance & Attendance Masters — Screen-by-Screen & 3-Tier Permissions", () => {
  test("1. All Allow (SuperAdmin): Every Attendance & Master screen renders with clean hierarchy, animations & shell stability", async ({ page }) => {
    test.setTimeout(90000);
    const monitors = attachRuntimeMonitors(page);
    await setupPermissionTier(page, { tier: "all_allow", tenantSlug: TENANT });

    // Stub populate read calls cleanly if backend is offline in CI, or pass through when live
    if (process.env.E2E_MOCK_API === "true") {
      await page.route("**/api/populate/read/**", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, data: [], count: 0 }),
        });
      });
    }

    const allRoutes = [...ATTENDANCE_ROUTES, ...ATTENDANCE_MASTER_ROUTES];
    for (let i = 0; i < allRoutes.length; i++) {
      const r = allRoutes[i];
      await page.goto(`/${TENANT}${r.path}`);
      await auditVisualHierarchy(page, `all_allow_${r.label}`, SCREENSHOT_DIR);
      await auditAnimationsAndShellStability(page, { markShell: i === 0 });
      await assertUserFriendlyErrors(page);
    }

    monitors.assertClean();
  });

  test("2. Validation & Navigation Check: Empty master form submission shows user-friendly validation without navigating away", async ({ page }) => {
    const monitors = attachRuntimeMonitors(page);
    await setupPermissionTier(page, { tier: "all_allow", tenantSlug: TENANT });

    await page.goto(`/${TENANT}/master-data/shifts/form`);
    await auditVisualHierarchy(page, "master-shifts-form", SCREENSHOT_DIR);

    const submitBtn = page.locator("button[type='submit']").first();
    if (await submitBtn.isVisible()) {
      await submitBtn.click();
      // Should stay on the form page and show user-friendly validation (never raw errors)
      await expect(page).toHaveURL(new RegExp(`/master-data/shifts/form`));
      await assertUserFriendlyErrors(page);
    }

    monitors.assertClean();
  });

  test("3. Partially Allow (Employee): Self-service Attendance screens render cleanly without crashes", async ({ page }) => {
    const monitors = attachRuntimeMonitors(page, { allowStatuses: [403] });
    await setupPermissionTier(page, { tier: "partial_allow", tenantSlug: TENANT });

    if (process.env.E2E_MOCK_API === "true") {
      await page.route("**/api/populate/read/**", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, data: [], count: 0 }),
        });
      });
    }

    for (const r of ATTENDANCE_ROUTES.slice(0, 4)) {
      await page.goto(`/${TENANT}${r.path}`);
      await auditVisualHierarchy(page, `partial_${r.label}`, SCREENSHOT_DIR);
      await assertUserFriendlyErrors(page);
    }

    monitors.assertClean();
  });

  test("4. Fully Denied: 403 responses are handled gracefully with user-friendly feedback and zero crashes", async ({ page }) => {
    const monitors = attachRuntimeMonitors(page, { allowStatuses: [403] });
    await setupPermissionTier(page, { tier: "fully_denied", tenantSlug: TENANT });

    for (const r of ["/attendance", "/master-data/shifts", "/master-data/attendance-policies"]) {
      await page.goto(`/${TENANT}${r}`);
      await page.waitForLoadState("networkidle").catch(() => { });
      await assertUserFriendlyErrors(page);
      const bodyText = await page.evaluate(() => document.body.innerText || "");
      expect(bodyText).not.toContain("Something went wrong");
    }

    monitors.assertClean();
  });
});
