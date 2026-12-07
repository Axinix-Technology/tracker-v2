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
const SCREENSHOT_DIR = path.join(__dirname, "screenshots", "tickets");
const TEST_UUID = "11111111-1111-4111-8111-111111111111";

const TICKET_ROUTES = [
  { path: "/Tickets", label: "tickets-queue" },
  { path: "/Tickets/my-tickets", label: "tickets-my" },
  { path: "/Tickets/form", label: "tickets-form" },
  { path: `/Tickets/${TEST_UUID}`, label: "tickets-detail" },
  { path: "/Tickets/reports", label: "tickets-reports" },
];

function createTicketsApiHandler() {
  const employees = [
    {
      id: 1,
      _id: "1",
      first_name: "Arun",
      last_name: "Bharathi",
      username: "arun",
      email: "arun@axinix.local",
      emp_id: "EMP-001",
    },
    {
      id: 2,
      _id: "2",
      first_name: "Alice",
      last_name: "Smith",
      username: "alice",
      email: "alice@axinix.local",
      emp_id: "EMP-002",
    },
  ];

  const clients = [{ id: 1, _id: "1", name: "Axinix Internal" }];
  const products = [{ id: 1, _id: "1", name: "WorkHub ERP" }];
  const projectTypes = [{ id: 1, _id: "1", name: "Bug Fix" }];

  let ticketState = {
    id: 101,
    _id: "101",
    uuid: TEST_UUID,
    ticket_id: "TCK-101",
    title: "Checkout payment gateway timeout on retry",
    user_story: "As a customer, I want retries to succeed without duplicate charges.",
    description: "Verify idempotency key header on payment retry.",
    impact_analysis: "Impacts checkout conversion rate.",
    acceptance_criteria: "Retry reuses idempotency key and returns 200.",
    priority: "High",
    ticket_status: "Open",
    due_date: "2026-12-15",
    proposed_due_date: null,
    due_date_approval_status: "None",
    due_date_rejection_reason: "",
    client: clients[0],
    product: products[0],
    project_type: projectTypes[0],
    assignee: employees[1],
    created_by: employees[0],
    linked_task: null,
    comments: [
      {
        id: 1,
        ticket: 101,
        author: employees[0],
        content: "Investigating payment retry logs.",
        is_internal: false,
        created_at: new Date().toISOString(),
      },
    ],
    attachments: [
      {
        id: 701,
        file_name: "checkout-error.png",
        file_url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        file_size: 2048,
        status: 1,
      },
    ],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const activityLogs = [
    {
      id: 1,
      ticket: 101,
      action: "created",
      performed_by: employees[0],
      details: { priority: "High", status: "Open" },
      created_at: new Date().toISOString(),
    },
  ];

  const calls = { updates: [], creates: [], deletedAttachments: [] };

  const handler = async (route, url) => {
    const method = route.request().method();
    const postData = (() => {
      try {
        return route.request().postDataJSON() || {};
      } catch {
        return {};
      }
    })();

    const fulfillJson = async (data, status = 200) => {
      await route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data }),
      });
      return true;
    };

    if (url.includes("/populate/read/tickets")) {
      return fulfillJson([ticketState]);
    }
    if (url.includes("/populate/create/tickets") && method === "POST") {
      calls.creates.push(postData);
      return fulfillJson({ ...ticketState, ...postData, id: 102, uuid: TEST_UUID }, 201);
    }
    if (url.includes("/populate/update/tickets")) {
      calls.updates.push(postData);
      if (postData.pushTaskSync) {
        ticketState = {
          ...ticketState,
          linked_task: { id: 501, task_key: "AXN-501", title: ticketState.title, status: "To Do" },
        };
      } else if (postData.due_date_action === "approve") {
        ticketState = {
          ...ticketState,
          due_date: ticketState.proposed_due_date,
          proposed_due_date: null,
          due_date_approval_status: "Approved",
        };
      } else if (postData.due_date_action === "reject") {
        ticketState = {
          ...ticketState,
          proposed_due_date: null,
          due_date_approval_status: "Rejected",
          due_date_rejection_reason: postData.due_date_rejection_reason || "Rejected",
        };
      } else if (postData.due_date && ticketState.linked_task) {
        ticketState = {
          ...ticketState,
          proposed_due_date: postData.due_date,
          due_date_approval_status: "Pending",
        };
      } else {
        ticketState = { ...ticketState, ...postData };
      }
      return fulfillJson(ticketState);
    }
    if (url.includes("/populate/read/ticket_participants")) {
      return fulfillJson([{ id: 1, user: employees[0], role: "creator" }]);
    }
    if (url.includes("/populate/read/ticket_activity_logs")) {
      return fulfillJson(activityLogs);
    }
    if (url.includes("/populate/read/employees")) {
      return fulfillJson(employees);
    }
    if (url.includes("/populate/read/clients")) {
      return fulfillJson(clients);
    }
    if (url.includes("/populate/read/products")) {
      return fulfillJson(products);
    }
    if (url.includes("/populate/read/project_types")) {
      return fulfillJson(projectTypes);
    }
    if (url.includes("/populate/read/task_types")) {
      return fulfillJson([{ id: 1, name: "Bug Fix", icon: "Bug", color: "#6366f1" }]);
    }
    if (url.includes("/populate/report/tickets")) {
      return fulfillJson([
        { _id: "Open", name: "Open", count: 3 },
        { _id: "In Progress", name: "In Progress", count: 2 },
        { _id: "Completed", name: "Completed", count: 5 },
      ]);
    }
    if (url.includes("/populate/delete/ticket_attachments/")) {
      const attId = url.split("/").filter(Boolean).pop();
      calls.deletedAttachments.push(attId);
      ticketState = {
        ...ticketState,
        attachments: (ticketState.attachments || []).filter((a) => String(a.id) !== String(attId)),
      };
      return fulfillJson({ deleted: true });
    }
    if (url.includes("/populate/read/status_configs")) {
      return fulfillJson([]);
    }
    return false;
  };

  return { handler, calls };
}

test.describe("Tickets Module E2E & Visual Audit", () => {
  test("audits all ticket routes on desktop & mobile and verifies Convert to Task + Due Date Approval", async ({ page }) => {
    const monitors = attachRuntimeMonitors(page);
    const { handler, calls } = createTicketsApiHandler();

    await setupPermissionTier(page, {
      tier: "all_allow",
      tenantSlug: TENANT,
      apiHandler: handler,
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    for (const r of TICKET_ROUTES) {
      await page.goto(`/${TENANT}${r.path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(300);
      await assertUserFriendlyErrors(page);
      await auditVisualHierarchy(page, r.label);
      await auditAnimationsAndShellStability(page, r.label);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${r.label}-desktop.png`), fullPage: true });
    }

    // Verify Ticket Detail interactive flows: Convert to Task + Due Date Approval
    await page.goto(`/${TENANT}/Tickets/${TEST_UUID}`, { waitUntil: "networkidle" });
    await expect(page.getByText("TCK-101").first()).toBeVisible();

    await page.getByRole("button", { name: /Convert to Task/i }).first().click();
    await expect(page.getByText(/\[AXN-501\]/)).toBeVisible();

    // Propose new due date on task-linked ticket -> Pending approval -> Approve
    const dueInput = page.locator('input[type="date"]').first();
    await dueInput.fill("2026-12-25");
    await expect(page.getByText(/Due Date Approval Pending/i)).toBeVisible();
    await expect(page.getByText("2026-12-25")).toBeVisible();

    await page.getByRole("button", { name: /Approve/i }).click();
    await expect(page.getByText(/Due Date Approval Pending/i)).toHaveCount(0);
    expect(calls.updates.some((u) => u.pushTaskSync === true)).toBe(true);
    expect(calls.updates.some((u) => u.due_date_action === "approve")).toBe(true);

    // Edit Ticket: verify existing image attachment can be removed
    await page.goto(`/${TENANT}/Tickets/form?id=${TEST_UUID}`, { waitUntil: "networkidle" });
    await expect(page.getByText("checkout-error.png")).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await page.locator('button[title="Remove attachment"]').first().click();
    await expect(page.getByText("checkout-error.png")).toHaveCount(0);
    expect(calls.deletedAttachments).toEqual(["701"]);

    // Mobile viewport check on Ticket Queue
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${TENANT}/Tickets`, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "tickets-queue-mobile.png"), fullPage: true });

    monitors.assertClean();
  });
});
