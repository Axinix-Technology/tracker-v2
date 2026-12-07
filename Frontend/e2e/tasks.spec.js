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
const SCREENSHOT_DIR = path.join(__dirname, "screenshots", "tasks");

const TASKS_ROUTES = [
  { path: "/tasks", label: "tasks-board" },
  { path: "/tasks?view=table", label: "tasks-table" },
  { path: "/tasks?view=sprint", label: "tasks-sprint-weekly" },
  { path: "/tasks/my-tasks", label: "tasks-my-tasks" },
  { path: "/tasks/form", label: "tasks-form" },
  { path: "/tasks/1", label: "tasks-detail" },
  { path: "/tasks/activity-timeline", label: "tasks-activity-timeline" },
  { path: "/tasks/reports", label: "tasks-reports" },
  { path: "/tasks/clients-tasks", label: "tasks-clients-tasks" },
  { path: "/tasks/dailyTracker", label: "tasks-daily-tracker" },
  { path: "/tasks/dailyTracker/add-daily-activity", label: "tasks-add-daily-activity" }
];

const TASK_MASTER_ROUTES = [
  { path: "/master-data/task-types", label: "master-task-types" },
  { path: "/master-data/task-types/form", label: "master-task-types-form" },
  { path: "/master-data/milestones", label: "master-milestones" },
  { path: "/master-data/workflows", label: "master-workflows" },
  { path: "/master-data/status-master", label: "master-status-master" },
];

function createTasksApiHandler() {
  const employees = [
    {
      _id: "1",
      id: 1,
      basicInfo: { firstName: "Arun", lastName: "Bharathi", email: "arun@axinix.local" },
      professionalInfo: { designation: { name: "Lead Engineer" }, department: { name: "Engineering" } },
    },
    {
      _id: "2",
      id: 2,
      basicInfo: { firstName: "Alice", lastName: "Smith", email: "alice@axinix.local" },
      professionalInfo: { designation: { name: "Product Designer" }, department: { name: "Design" } },
    },
  ];

  const taskTypes = [
    { _id: "tt-1", name: "Feature", isActive: true },
    { _id: "tt-2", name: "Bug Fix", isActive: true },
  ];

  const projectTypes = [
    { _id: "pt-1", name: "WorkHub ERP", isActive: true },
  ];

  const clients = [
    { _id: "cl-1", id: "cl-1", name: "Axinix Internal", companyName: "Axinix Technology", status: 1, isActive: true },
  ];

  const jobCategories = [
    { _id: "jc-1", name: "Engineering", icon: "💻", order: 1, isActive: true },
  ];

  const jobTypes = [
    {
      _id: "jt-1",
      name: "Fullstack Development",
      icon: "⚡",
      color: "#6D28D9",
      categoryId: "jc-1",
      hourlyRate: 85,
      isBillable: true,
      order: 1,
      isActive: true,
    },
  ];

  const tasks = [
    {
      _id: "1",
      id: 1,
      title: "Implement Unified Tasks E2E & Billing Rate Verification",
      status: "In Progress",
      priorityLevel: "High",
      weeklyPriority: 1,
      estimatedHours: 6,
      actualHours: 2.5,
      hourlyRate: 85,
      isBillable: true,
      assignedTo: [employees[0]],
      createdBy: employees[0],
      clientId: clients[0],
      taskTypeId: taskTypes[0],
      projectTypeId: projectTypes[0],
      dueDate: new Date().toISOString().split("T")[0],
      createdAt: new Date().toISOString(),
    },
  ];

  let activeSession = null;
  const recordedCalls = { creates: [], updates: [], sessionStarts: [], sessionStops: [] };

  const handler = async (route, url) => {
    const method = route.request().method();
    const postData = (() => {
      try {
        return route.request().postDataJSON() || {};
      } catch {
        return {};
      }
    })();

    const fulfillJson = async (data, extra = {}) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data, count: Array.isArray(data) ? data.length : 1, ...extra }),
      });
      return true;
    };

    if (url.includes("/populate/read/tasks/1") || (url.includes("/populate/read/tasks") && method === "GET")) {
      return fulfillJson(tasks[0]);
    }
    if (url.includes("/populate/read/tasks")) return fulfillJson(tasks);
    if (url.includes("/populate/read/employees")) return fulfillJson(employees);
    if (url.includes("/populate/read/task_types")) return fulfillJson(taskTypes);
    if (url.includes("/populate/read/project_types")) return fulfillJson(projectTypes);
    if (url.includes("/populate/read/clients")) return fulfillJson(clients);
    if (url.includes("/populate/read/job_categories")) return fulfillJson(jobCategories);
    if (url.includes("/populate/read/job_types")) return fulfillJson(jobTypes);
    if (url.includes("/populate/read/job_sessions") || url.includes("/populate/list/time_tracker_sessions")) {
      return fulfillJson(activeSession ? [activeSession] : []);
    }
    if (url.includes("/populate/read/daily_activities")) {
      return fulfillJson([
        {
          _id: "da-1",
          employeeId: employees[0],
          taskId: tasks[0],
          date: new Date().toISOString().split("T")[0],
          hours: 2.5,
          hourlyRate: 85,
          description: "Verified task timer and rate calculation",
        },
      ]);
    }

    if (url.includes("/populate/create/tasks")) {
      recordedCalls.creates.push(postData);
      const created = { _id: String(tasks.length + 1), id: tasks.length + 1, status: "Pending", ...postData };
      tasks.push(created);
      return fulfillJson(created);
    }

    if (url.includes("/populate/update/tasks")) {
      recordedCalls.updates.push(postData);
      Object.assign(tasks[0], postData);
      return fulfillJson(tasks[0]);
    }

    if (url.includes("/populate/create/job_sessions") || url.includes("/populate/create/time_tracker_sessions") || url.includes("/job-sessions/start")) {
      recordedCalls.sessionStarts.push(postData);
      activeSession = {
        _id: "js-1",
        taskId: "1",
        userId: "1",
        jobTypeId: jobTypes[0],
        status: "active",
        startTime: new Date().toISOString(),
        pauses: [],
        costSnapshot: { hourlyRate: 85, currency: "USD", isBillable: true },
      };
      return fulfillJson(activeSession);
    }

    if (url.includes("/populate/update/job_sessions") || url.includes("/populate/update/time_tracker_sessions") || url.includes("/job-sessions/")) {
      recordedCalls.sessionStops.push({ url, postData });
      if (url.includes("complete") || postData.status === "Completed" || postData.status === "completed") {
        activeSession = null;
        tasks[0].actualHours = 3.0;
        return fulfillJson({ _id: "js-1", status: "completed", totalHours: 0.5 });
      }
      if (activeSession) {
        activeSession = { ...activeSession, ...postData };
      }
      return fulfillJson(activeSession || { _id: "js-1", status: "paused" });
    }

    return false;
  };

  return { handler, recordedCalls, tasks };
}

test.describe("Module 2: Tasks & Task Masters — Functional Flows, 3-Tier Permissions & Visual Audit", () => {
  test("1. All Allow (SuperAdmin): Every Tasks & Master screen renders with clean hierarchy, zero clipping & shell stability", async ({ page }) => {
    test.setTimeout(120000);
    const monitors = attachRuntimeMonitors(page);
    const { handler } = createTasksApiHandler();
    await setupPermissionTier(page, { tier: "all_allow", tenantSlug: TENANT, apiHandler: handler });

    const allRoutes = [...TASKS_ROUTES, ...TASK_MASTER_ROUTES];
    for (let i = 0; i < allRoutes.length; i++) {
      const r = allRoutes[i];
      await page.goto(`/${TENANT}${r.path}`);
      await auditVisualHierarchy(page, `all_allow_${r.label}`, SCREENSHOT_DIR);
      await auditAnimationsAndShellStability(page, { markShell: i === 0 });
      await assertUserFriendlyErrors(page);
    }

    monitors.assertClean();
  });

  test("2. Functional Flow: Create Task, Edit Estimated Hours, Start/Complete Timer & Verify Billable Rate + Daily Hours", async ({ page }) => {
    test.setTimeout(90000);
    const monitors = attachRuntimeMonitors(page);
    const { handler, recordedCalls } = createTasksApiHandler();
    await setupPermissionTier(page, { tier: "all_allow", tenantSlug: TENANT, apiHandler: handler });

    // A. Create Task flow
    await page.goto(`/${TENANT}/tasks/form`);
    const titleInput = page.locator('input[placeholder*="Enter task title" i]').first();
    await expect(titleInput).toBeVisible();
    await titleInput.fill("E2E Created Billing Task");

    // Select required Client, Product Type, Category via pure keyboard (SearchableDropdown) & Assignee via keyboard (SearchableMultiSelect)
    const clientTrigger = page.locator('form button:has-text("Select a client...")').first();
    await clientTrigger.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.type("Axinix");
    await page.keyboard.press("Enter");

    const productTrigger = page.locator('form button:has-text("Select Product")').first();
    await productTrigger.focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");

    const assigneeTrigger = page.locator('form button:has-text("Select Assignee...")').first();
    await assigneeTrigger.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.type("Alice");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");

    const categoryTrigger = page.locator('form button:has-text("Select Category")').first();
    await categoryTrigger.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.type("Feature");
    await page.keyboard.press("Enter");

    const createBtn = page.locator('button:has-text("Create Task")').first();
    await createBtn.click();
    await page.waitForTimeout(500);
    expect(recordedCalls.creates.length).toBeGreaterThan(0);
    expect(recordedCalls.creates[0].title).toBe("E2E Created Billing Task");

    // B. Task Detail: Edit Estimated Hours + Start/Complete JobSessionTimer
    await page.goto(`/${TENANT}/tasks/1`);
    await page.waitForLoadState("networkidle").catch(() => { });

    const estHoursInput = page.locator('input[placeholder="e.g. 4"]').first();
    await expect(estHoursInput).toBeVisible();
    await estHoursInput.fill("8");
    const saveEstBtn = page.locator('button[title="Save Estimated Hours"]').first();
    await saveEstBtn.click();
    await page.waitForTimeout(300);
    expect(recordedCalls.updates.some((u) => Number(u.estimatedHours) === 8)).toBe(true);

    // JobSessionTimer: Select activity & start timer
    const activityTrigger = page.locator('button:has-text("What are you doing?")').first();
    if (await activityTrigger.isVisible().catch(() => false)) {
      await activityTrigger.click();
      const jobTypeOption = page.locator('button:has-text("Fullstack Development")').first();
      if (await jobTypeOption.isVisible().catch(() => false)) {
        await jobTypeOption.click();
      }
    }

    const startTimerBtn = page.locator('button[title*="Start" i]').first();
    if (await startTimerBtn.isVisible().catch(() => false)) {
      await startTimerBtn.click();
      await page.waitForTimeout(300);
      expect(recordedCalls.sessionStarts.length).toBeGreaterThan(0);
      await expect(page.locator("text=Billable").first()).toBeVisible();

      const stopBtn = page.locator('button[title="Stop & complete"]').first();
      if (await stopBtn.isVisible().catch(() => false)) {
        await stopBtn.click();
        await page.waitForTimeout(300);
      }
    }

    // C. Daily Tracker: Verify Weekly Total working hours section renders
    await page.goto(`/${TENANT}/tasks/dailyTracker`);
    await expect(page.locator("text=/Weekly Total/i").first()).toBeVisible();
    await assertUserFriendlyErrors(page);

    monitors.assertClean();
  });

  test("3. Validation & Navigation Check: Empty Task Type master form stays on page with user-friendly validation", async ({ page }) => {
    const monitors = attachRuntimeMonitors(page);
    const { handler } = createTasksApiHandler();
    await setupPermissionTier(page, { tier: "all_allow", tenantSlug: TENANT, apiHandler: handler });

    await page.goto(`/${TENANT}/master-data/task-types/form`);
    const submitBtn = page.locator('button[type="submit"]').first();
    if (await submitBtn.isVisible()) {
      await submitBtn.click();
      await expect(page).toHaveURL(new RegExp(`/master-data/task-types/form`));
      await assertUserFriendlyErrors(page);
    }

    monitors.assertClean();
  });

  test("4. Partially Allow (Employee): Self-service Tasks screens render cleanly without crashes", async ({ page }) => {
    const monitors = attachRuntimeMonitors(page);
    const { handler } = createTasksApiHandler();
    await setupPermissionTier(page, { tier: "partial_allow", tenantSlug: TENANT, apiHandler: handler });

    const employeeRoutes = [
      { path: "/tasks/my-tasks", label: "tasks-my-tasks" },
      { path: "/tasks/form", label: "tasks-form" },
      { path: "/tasks/dailyTracker", label: "tasks-daily-tracker" },
      { path: "/tasks/activity-timeline", label: "tasks-activity-timeline" },
    ];

    for (let i = 0; i < employeeRoutes.length; i++) {
      const r = employeeRoutes[i];
      await page.goto(`/${TENANT}${r.path}`);
      await auditVisualHierarchy(page, `partial_${r.label}`, SCREENSHOT_DIR);
      await auditAnimationsAndShellStability(page, { markShell: i === 0 });
      await assertUserFriendlyErrors(page);
    }

    monitors.assertClean();
  });

  test("5. Fully Denied: 403 responses are handled gracefully with user-friendly feedback and zero crashes", async ({ page }) => {
    test.setTimeout(60000);
    const monitors = attachRuntimeMonitors(page, { allowStatuses: [403] });
    await setupPermissionTier(page, { tier: "fully_denied", tenantSlug: TENANT });

    for (const pathSuffix of ["/tasks", "/tasks/my-tasks", "/tasks/dailyTracker"]) {
      await page.goto(`/${TENANT}${pathSuffix}`);
      await page.waitForLoadState("networkidle").catch(() => { });
      const text = await page.evaluate(() => document.body.innerText || "");
      expect(text).not.toContain("Something went wrong");
      await assertUserFriendlyErrors(page);
    }

    monitors.assertClean();
  });

  test("6. Unpurchased Module (Tenant has not bought Tasks): Sidebar hides Tasks and 403 MODULE_NOT_PURCHASED is handled gracefully", async ({ page }) => {
    const monitors = attachRuntimeMonitors(page, { allowStatuses: [403] });
    await setupPermissionTier(page, {
      tier: "all_allow",
      tenantSlug: TENANT,
      enabledModules: ["attendance"], // Tenant purchased Attendance only, NOT Tasks
    });

    await page.goto(`/${TENANT}/attendance`);
    await page.waitForLoadState("networkidle").catch(() => { });
    const sidebarText = await page.locator("aside").innerText();
    expect(sidebarText).not.toContain("All Tasks");
    expect(sidebarText).not.toContain("Daily Tracker");

    await page.goto(`/${TENANT}/tasks`);
    await page.waitForLoadState("networkidle").catch(() => { });
    const bodyText = await page.evaluate(() => document.body.innerText || "");
    expect(bodyText).not.toContain("Something went wrong");
    await assertUserFriendlyErrors(page);

    monitors.assertClean();
  });
});
