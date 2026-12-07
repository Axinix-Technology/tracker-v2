import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

/**
 * Dynamically reads CLIENT_CORE_MODELS and CLIENT_BUSINESS_MODULES from
 * backend/control_plane/registry.py so new tables/modules are discovered automatically.
 */
function loadRegistryFromBackend() {
  const registryPath = path.join(REPO_ROOT, "backend", "control_plane", "registry.py");
  const src = fs.readFileSync(registryPath, "utf-8");

  const extractSetStrings = (block) =>
    Array.from(block.matchAll(/"([a-z0-9_]+)"/gi)).map((m) => m[1]);

  const coreMatch = src.match(/CLIENT_CORE_MODELS:\s*Set\[str\]\s*=\s*\{([\s\S]*?)\}/);
  const coreModels = coreMatch ? extractSetStrings(coreMatch[1]) : [];

  const bizMatch = src.match(/CLIENT_BUSINESS_MODULES:\s*Dict\[str,\s*Set\[str\]\]\s*=\s*\{([\s\S]*?)\n\}/);
  const businessModules = {};
  if (bizMatch) {
    const moduleRegex = /"([a-z0-9_]+)":\s*\{([\s\S]*?)\}/g;
    let m;
    while ((m = moduleRegex.exec(bizMatch[1])) !== null) {
      businessModules[m[1]] = extractSetStrings(m[2]);
    }
  }

  return { coreModels, businessModules };
}

/**
 * Dynamically builds the sidebar navigation tree from scripts/playground/sidebar.json,
 * filtered by the tenant's purchased `enabledModules`.
 */
function loadNavigationFromSidebar(enabledModules, tier) {
  if (tier === "fully_denied") return [];
  const sidebarPath = path.join(REPO_ROOT, "scripts", "playground", "sidebar.json");
  const raw = JSON.parse(fs.readFileSync(sidebarPath, "utf-8"));

  const enabledSet = new Set(enabledModules);
  const MODULE_ROUTE_PREFIX = {
    "/attendance": "attendance",
    "/tasks": "tasks",
    "/tickets": "tickets",
    "/payroll": "payroll",
    "/crm": "crm",
    "/accounts": "billing",
    "/assets": "assets",
    "/hrms": "hr",
    "/feed": "feed",
    "/contributions": "contributions",
  };

  const isRouteAllowed = (item) => {
    const route = item.mainRoute || "";
    if (route.startsWith("/master-data") && tier !== "all_allow") return false;
    for (const [prefix, mod] of Object.entries(MODULE_ROUTE_PREFIX)) {
      if (route.startsWith(prefix) && !enabledSet.has(mod)) return false;
    }
    if (item.title === "Attendance" && !enabledSet.has("attendance")) return false;
    if (item.title === "Tasks" && !enabledSet.has("tasks")) return false;
    if (item.title === "Tickets" && !enabledSet.has("tickets")) return false;
    if (item.title === "Master Data" && tier !== "all_allow") return false;
    return true;
  };

  const byId = new Map();
  const roots = [];
  for (const item of raw) {
    if (item.isActive === false) continue;
    byId.set(item._id, { ...item, children: [] });
  }
  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) {
      if (isRouteAllowed(node)) byId.get(node.parentId).children.push(node);
    } else if (!node.parentId) {
      if (isRouteAllowed(node)) roots.push(node);
    }
  }
  return roots
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((r) => ({ ...r, children: r.children.sort((a, b) => (a.order || 0) - (b.order || 0)) }));
}

function modelAliases(name) {
  const aliases = [name];
  if (name.endsWith("y") && !name.endsWith("ay") && !name.endsWith("ey")) {
    aliases.push(`${name.slice(0, -1)}ies`);
  } else if (!name.endsWith("s")) {
    aliases.push(`${name}s`);
  }
  return aliases;
}

/**
 * 3-Tier + License/Entitlement Context Builder driven by backend/control_plane/registry.py
 * and scripts/playground/sidebar.json (zero hardcoded model/nav lists).
 *
 * @param {object} opts
 * @param {"all_allow"|"partial_allow"|"fully_denied"|"unpurchased"} opts.tier
 * @param {string[]|null} opts.enabledModules - Purchased modules for the tenant (defaults to all modules unless tier is unpurchased/fully_denied)
 */
export function buildMockContext({ tier = "all_allow", tenantSlug = "axinix", enabledModules = null } = {}) {
  const { coreModels, businessModules } = loadRegistryFromBackend();
  const allModuleKeys = Object.keys(businessModules);
  const activeModules =
    enabledModules !== null
      ? enabledModules
      : tier === "fully_denied" || tier === "unpurchased"
        ? []
        : allModuleKeys;

  const isSuperAdmin = tier === "all_allow";
  const enabledSet = new Set(activeModules);

  const permissions = {};
  const setModelPerm = (model, perm) => {
    for (const key of modelAliases(model)) {
      permissions[key] = perm;
    }
  };

  // Core models: entitled for any active tenant (gated only by role/RBAC in fully_denied)
  for (const m of coreModels) {
    setModelPerm(
      m,
      tier === "fully_denied"
        ? { read: false, create: false, update: false, delete: false, report: false, isEntitled: true }
        : { read: true, create: isSuperAdmin, update: isSuperAdmin, delete: isSuperAdmin, report: isSuperAdmin, isEntitled: true }
    );
  }

  // Business module models: strictly gated by tenant's purchased enabled_modules
  const selfServiceModels = new Set([
    "attendance", "attendance_punch", "leave", "leave_type", "regularization", "wfh_request", "holiday", "shift",
    "task", "task_type", "daily_activity", "time_tracker_session", "comments_thread", "todo",
  ]);
  const selfCreateModels = new Set([
    "attendance_punch", "leave", "regularization", "wfh_request",
    "task", "daily_activity", "time_tracker_session", "comments_thread", "todo",
  ]);

  for (const [moduleKey, models] of Object.entries(businessModules)) {
    const entitled = enabledSet.has(moduleKey);
    for (const m of models) {
      if (!entitled) {
        setModelPerm(m, { read: false, create: false, update: false, delete: false, report: false, isEntitled: false });
      } else if (tier === "all_allow") {
        setModelPerm(m, { read: true, create: true, update: true, delete: true, report: true, isEntitled: true });
      } else if (tier === "partial_allow") {
        setModelPerm(m, {
          read: selfServiceModels.has(m),
          create: selfCreateModels.has(m),
          update: ["task", "time_tracker_session", "todo"].includes(m),
          delete: false,
          report: false,
          isEntitled: true,
        });
      } else {
        setModelPerm(m, { read: false, create: false, update: false, delete: false, report: false, isEntitled: true });
      }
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
    enabled_modules: activeModules,
    license: { status: "active", hasLicense: true, enabledModules: activeModules },
    capabilities: [],
    permissions,
    navigation: loadNavigationFromSidebar(activeModules, tier),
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
 * Seeds authenticated session & mocks /api/auth/me/context for deterministic permission + license testing.
 */
export async function setupPermissionTier(page, { tier = "all_allow", tenantSlug = "axinix", enabledModules = null, apiHandler = null } = {}) {
  const ctx = buildMockContext({ tier, tenantSlug, enabledModules });
  const { businessModules } = loadRegistryFromBackend();
  const enabledSet = new Set(ctx.enabled_modules);

  // Build reverse lookup: model/alias -> moduleKey to enforce unpurchased module 403s dynamically
  const modelToModule = new Map();
  for (const [mod, models] of Object.entries(businessModules)) {
    for (const m of models) {
      for (const alias of modelAliases(m)) {
        modelToModule.set(alias, mod);
      }
    }
  }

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

      // Enforce module purchase entitlement on /populate/<action>/<model>
      const popMatch = url.match(/\/populate\/(?:read|create|update|delete)\/([a-z0-9_]+)/i);
      if (popMatch) {
        const reqModel = popMatch[1].toLowerCase();
        const ownerModule = modelToModule.get(reqModel);
        if (ownerModule && !enabledSet.has(ownerModule)) {
          return route.fulfill({
            status: 403,
            contentType: "application/json",
            body: JSON.stringify({
              success: false,
              error: { code: "MODULE_NOT_PURCHASED", message: `Your organization has not purchased the ${ownerModule} module.` },
            }),
          });
        }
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
      if (apiHandler) {
        const handled = await apiHandler(route, url);
        if (handled) return;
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
