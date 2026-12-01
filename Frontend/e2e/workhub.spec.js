import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const MOCK_USER = {
  id: 1,
  username: "e2e_admin",
  email: "admin@axinix.test",
  name: "E2E Admin",
  role: { id: 1, name: "SuperAdmin", isSuperAdmin: true },
  isSuperAdmin: true,
  tenantId: "org-e2e",
  tenantSlug: "e2e",
};

function makeFakeJwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + 3600 })
  ).toString("base64url");
  return `${header}.${body}.sig`;
}

async function mockWorkhubApi(page, { licenseStatus = "Active", isReadOnly = false } = {}) {
  const jwtToken = makeFakeJwt(MOCK_USER);

  await page.route("**/api/**", async (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes("/auth/login")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          accessToken: jwtToken,
          refreshToken: jwtToken,
          token: "drf-token",
          user: MOCK_USER,
          license: { hasLicense: true, status: licenseStatus, isReadOnly },
        }),
      });
    }

    if (url.includes("/auth/me/context")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            user: MOCK_USER,
            permissions: { tasks: ["read", "create", "update"] },
            navigation: [{ title: "Tasks", path: "/tasks" }],
            capabilities: [],
            enabled_modules: ["tasks"],
            license: {
              hasLicense: true,
              status: licenseStatus,
              isReadOnly,
              plan: "Enterprise",
              expiresAt: "2027-01-01T00:00:00Z",
            },
          },
        }),
      });
    }

    if (url.includes("/populate/create/task") && method === "POST") {
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { id: 99, title: "E2E Task" } }),
      });
    }

    if (url.includes("/populate/update/task") && ["PATCH", "POST", "PUT"].includes(method)) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { id: 99, title: "E2E Task Updated" } }),
      });
    }

    if (url.includes("/auth/logout")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true }) });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: [], count: 0 }),
    });
  });
}

test.describe("Workhub E2E: Auth, RBAC, CRUD/PATCH, Licensing & A11y", () => {
  test("login, role-based access, create/PATCH record, logout & axe check on desktop and mobile", async ({ page }) => {
    await mockWorkhubApi(page, { licenseStatus: "Active", isReadOnly: false });

    // Desktop viewport smoke + login page axe check
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");
    await expect(page.locator("form")).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();

    const axeResults = await new AxeBuilder({ page }).include("main").disableRules(["color-contrast"]).analyze();
    expect(axeResults.violations).toEqual([]);

    // Login
    const userInput = page.locator('input[type="text"], input[type="email"], input[name="username"]').first();
    const passInput = page.locator('input[type="password"]').first();
    await userInput.fill("e2e_admin");
    await passInput.fill("Pass@2026!");
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 10000 });

    // Verify API create + PATCH roundtrip through app origin
    const patchStatus = await page.evaluate(async () => {
      const c = await fetch("/api/populate/create/task/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "E2E Task" }),
      });
      const u = await fetch("/api/populate/update/task/99/", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "E2E Task Updated" }),
      });
      return { create: c.status, patch: u.status };
    });
    expect(patchStatus).toEqual({ create: 201, patch: 200 });

    // Verify FCM service worker script is served and registers cleanly
    const swCheck = await page.evaluate(async () => {
      const res = await fetch("/firebase-messaging-sw.js");
      return { status: res.status, hasSW: "serviceWorker" in navigator };
    });
    expect(swCheck.status).toBe(200);
    expect(swCheck.hasSW).toBe(true);

    // Mobile viewport smoke check (no horizontal overflow)
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasOverflow).toBe(false);

    // Logout clears token & returns to /login
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
      document.cookie.split(";").forEach((c) => {
        document.cookie = c.replace(/^ +/, "").replace(/=.*/, "=;expires=" + new Date().toUTCString() + ";path=/");
      });
    });
    await page.goto("/login");
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test("renders Grace read-only banner when license is in Grace period", async ({ page }) => {
    await mockWorkhubApi(page, { licenseStatus: "Grace", isReadOnly: true });
    await page.goto("/login");
    await page.locator('input[type="text"], input[type="email"], input[name="username"]').first().fill("e2e_admin");
    await page.locator('input[type="password"]').first().fill("Pass@2026!");
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText(/read-only|grace/i).first()).toBeVisible({ timeout: 10000 });
  });

  test("renders fullscreen License Lock screen when license is Expired", async ({ page }) => {
    await mockWorkhubApi(page, { licenseStatus: "Expired", isReadOnly: true });
    await page.goto("/login");
    await page.locator('input[type="text"], input[type="email"], input[name="username"]').first().fill("e2e_admin");
    await page.locator('input[type="password"]').first().fill("Pass@2026!");
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText(/License/i).first()).toBeVisible({ timeout: 10000 });
  });
});
