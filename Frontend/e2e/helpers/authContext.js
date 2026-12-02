/**
 * 3-Tier Permission Mock/Session Helper for E2E Verification:
 * - "all_allow": SuperAdmin with full Attendance + Master Data permissions
 * - "partial_allow": Employee with self-service Attendance read/create, no Master Data/Approvals
 * - "fully_denied": Role with zero Attendance & Master Data permissions
 */

export function buildMockContext({ tier = "all_allow", tenantSlug = "axinix" } = {}) {
  const isSuperAdmin = tier === "all_allow";

  const allModels = [
    "attendance",
    "attendance_punch",
    "attendance_policy",
    "holiday",
    "holiday_override",
    "leave",
    "leave_policy",
    "leave_transaction",
    "leave_type",
    "permission_balance",
    "permission_transaction",
    "regularization",
    "shift",
    "shift_assignment",
    "wfh_request",
    "comp_off_request",
  ];

  const partialReadOnly = new Set([
    "attendance",
    "attendance_punch",
    "leave",
    "leave_type",
    "regularization",
    "wfh_request",
    "holiday",
    "shift",
  ]);

  const permissions = {};
  for (const m of allModels) {
    if (tier === "all_allow") {
      permissions[m] = { read: true, create: true, update: true, delete: true, report: true, isEntitled: true };
    } else if (tier === "partial_allow") {
      const canSelf = partialReadOnly.has(m);
      permissions[m] = {
        read: canSelf,
        create: ["attendance_punch", "leave", "regularization", "wfh_request"].includes(m),
        update: false,
        delete: false,
        report: false,
        isEntitled: true,
      };
    } else {
      permissions[m] = { read: false, create: false, update: false, delete: false, report: false, isEntitled: true };
    }
  }

  return {
    user: {
      id: 1,
      name: `Test ${tier}`,
      email: `${tier}@axinix.local`,
      empId: "EMP001",
      role: { id: 1, name: isSuperAdmin ? "SuperAdmin" : tier, level: isSuperAdmin ? 1 : 3, isSuperAdmin },
      tenantId: tenantSlug,
      tenantSlug,
    },
    tenantId: tenantSlug,
    tenantSlug,
    enabled_modules: tier === "fully_denied" ? [] : ["attendance", "hr", "tasks", "tickets"],
    license: { status: "active", hasLicense: true, enabledModules: ["attendance", "hr", "tasks", "tickets"] },
    capabilities: [],
    permissions,
    navigation: tier === "fully_denied" ? [] : [
      {
        _id: "nav-attendance",
        title: "Attendance",
        icon: { iconName: "MdEventAvailable", iconPackage: "react-icons/md" },
        mainRoute: "/attendance",
        order: 1,
        hasChildren: true,
        isParent: true,
        children: [
          { _id: "nav-att-overview", title: "Check In / Attendance", icon: { iconName: "MdEventAvailable" }, mainRoute: "/attendance", order: 1, hasChildren: false, parentId: "nav-attendance", children: [] },
          { _id: "nav-att-roster", title: "Shift Roster", icon: { iconName: "MdSchedule" }, mainRoute: "/attendance/shift-roster", order: 2, hasChildren: false, parentId: "nav-attendance", children: [] },
          { _id: "nav-att-leave", title: "Leave Regularization", icon: { iconName: "MdEventNote" }, mainRoute: "/attendance/leave-regularization", order: 3, hasChildren: false, parentId: "nav-attendance", children: [] },
          { _id: "nav-att-cal", title: "Leave Calendar", icon: { iconName: "MdCalendarMonth" }, mainRoute: "/attendance/leaves/calendar", order: 4, hasChildren: false, parentId: "nav-attendance", children: [] },
        ],
      },
      ...(tier === "all_allow" ? [{
        _id: "nav-master",
        title: "Master Data",
        icon: { iconName: "MdStorage", iconPackage: "react-icons/md" },
        mainRoute: "#",
        order: 2,
        hasChildren: true,
        isParent: true,
        children: [
          { _id: "nav-m-shifts", title: "Shifts", icon: { iconName: "MdDescription" }, mainRoute: "/master-data/shifts", order: 1, hasChildren: false, parentId: "nav-master", children: [] },
          { _id: "nav-m-holidays", title: "Holidays", icon: { iconName: "MdDescription" }, mainRoute: "/master-data/holidays", order: 2, hasChildren: false, parentId: "nav-master", children: [] },
        ],
      }] : []),
    ],
    _v: 1,
  };
}

function makeFakeJwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + 3600 })
  ).toString("base64url");
  return `${header}.${body}.sig`;
}

/**
 * Seeds authenticated session & mocks /api/auth/me/context for deterministic 3-tier permission testing.
 */
export async function setupPermissionTier(page, { tier = "all_allow", tenantSlug = "axinix" } = {}) {
  const ctx = buildMockContext({ tier, tenantSlug });
  const jwtToken = makeFakeJwt({
    id: ctx.user.id,
    email: ctx.user.email,
    tenantId: tenantSlug,
    tenantSlug,
    isSuperAdmin: ctx.user.role.isSuperAdmin,
    plane: "client",
  });

  await page.addInitScript(({ contextPayload, slug, token }) => {
    sessionStorage.setItem("splashShown", "true");
    localStorage.setItem("auth_token", token);
    localStorage.setItem("refresh_token", token);
    localStorage.setItem("x-tenant-id", slug);
    localStorage.setItem("x-tenant-slug", slug);
    localStorage.setItem("auth_user", JSON.stringify(contextPayload.user));
    localStorage.setItem(
      `auth_ctx_cache:${contextPayload.user.id}:${slug}`,
      JSON.stringify({ ctx: contextPayload, cachedAt: Date.now(), version: 1 })
    );
  }, { contextPayload: ctx, slug: tenantSlug, token: jwtToken });

  if (process.env.E2E_LIVE_API !== "true") {
    await page.route("**/api/**", async (route) => {
      const url = route.request().url();
      if (url.includes("/auth/me/context")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, data: ctx }),
        });
      }
      if (url.includes("/auth/me")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, data: ctx.user }),
        });
      }
      if (tier === "fully_denied" && url.includes("/populate/")) {
        return route.fulfill({
          status: 403,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "PERMISSION_DENIED", message: "You do not have permission to access this resource." },
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: [], count: 0 }),
      });
    });
  } else {
    await page.route("**/api/auth/me/context", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: ctx }),
      });
    });
    if (tier === "fully_denied") {
      await page.route("**/api/populate/**", async (route) => {
        await route.fulfill({
          status: 403,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "PERMISSION_DENIED", message: "You do not have permission to access this resource." },
          }),
        });
      });
    }
  }
}
