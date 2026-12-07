import { expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const RAW_ERROR_PATTERNS = [
  /AxiosError/i,
  /Request failed with status code/i,
  /Traceback \(most recent call last\)/i,
  /TypeError:/i,
  /ReferenceError:/i,
  /SyntaxError:/i,
  /Something went wrong/i,
];

/**
 * Attaches console, pageerror, and HTTP >= 400 listeners for a test.
 */
export function attachRuntimeMonitors(page, { allowStatuses = [] } = {}) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on("pageerror", (err) => {
    const msg = err.message || String(err);
    if (msg.includes("Installations: Missing App configuration")) return;
    pageErrors.push(msg);
  });

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      const locUrl = msg.location()?.url || "";
      if (text.includes("FirebaseError: Installations: Missing App configuration")) return;
      if (text.includes("[GSI_LOGGER]")) return;
      if (locUrl.includes("favicon.ico")) return;
      if (text.includes("status of 404") && !locUrl.includes("/api/")) return;
      if (allowStatuses.includes(403) && (text.includes("status of 403") || text.includes("status code 403"))) return;
      consoleErrors.push(text);
    }
  });

  page.on("response", (res) => {
    const status = res.status();
    const url = res.url();
    if ((url.endsWith("/favicon.ico") || url.includes("/_vercel/insights/")) && status === 404) return;
    if (status >= 400 && !allowStatuses.includes(status)) {
      failedRequests.push(`${status} ${res.request().method()} ${url}`);
    }
  });

  return {
    assertClean() {
      expect(pageErrors, `Uncaught page errors: ${pageErrors.join(" | ")}`).toEqual([]);
      expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
      expect(failedRequests, `Failed HTTP responses: ${failedRequests.join(" | ")}`).toEqual([]);
    },
    getFailedRequests: () => [...failedRequests],
  };
}

/**
 * Verifies visual hierarchy, layout density, and zero horizontal overflow.
 */
export async function auditVisualHierarchy(page, routeLabel, screenshotDir) {
  await page.waitForLoadState("networkidle").catch(() => {});
  expect(page.url(), `[${routeLabel}] Redirected unexpectedly to /login`).not.toContain("/login");

  const audit = await page.evaluate(() => {
    const bodyText = document.body.innerText || "";
    const hasErrorBoundary = bodyText.includes("Something went wrong");
    const overflowX = document.documentElement.scrollWidth > window.innerWidth + 2;

    const heading = document.querySelector("main h1, main h2, h1, h2");
    const bodyStyle = window.getComputedStyle(document.body);
    const bodySize = parseFloat(bodyStyle.fontSize || "14");
    const headingSize = heading ? parseFloat(window.getComputedStyle(heading).fontSize || "0") : 0;

    // Check for clipped buttons/actions or elements extending past <main> right edge
    const mainEl = document.querySelector("main") || document.body;
    const mainRect = mainEl.getBoundingClientRect();
    const clippedControls = [];
    const wrappedActionButtons = [];

    mainEl.querySelectorAll("button, a[role='button']").forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const label = (el.innerText || "").trim().replace(/\s+/g, " ");
      if (!label) return;

      // Skip horizontal scroll containers (e.g. Kanban board columns, wide tables)
      let inHorizontalScroller = false;
      let p = el.parentElement;
      while (p && p !== mainEl) {
        const ox = window.getComputedStyle(p).overflowX;
        if ((ox === "auto" || ox === "scroll") && p.scrollWidth > p.clientWidth + 4) {
          inHorizontalScroller = true;
          break;
        }
        p = p.parentElement;
      }

      // Clipped horizontally against container or viewport
      if (!inHorizontalScroller && (rect.right > mainRect.right + 4 || rect.right > window.innerWidth + 2)) {
        clippedControls.push(`${label} (right=${Math.round(rect.right)} > container=${Math.round(mainRect.right)})`);
      }

      // Single-action button wrapping onto multiple lines (excludes tall card/grid tiles)
      const isTile = rect.height > 72 || el.querySelector("p, h3, h4");
      if (!isTile && label.length <= 45 && rect.height > 46) {
        wrappedActionButtons.push(`${label} (h=${Math.round(rect.height)}px)`);
      }
    });

    return {
      hasErrorBoundary,
      overflowX,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      hasHeading: Boolean(heading && heading.textContent.trim().length > 0),
      headingText: heading ? heading.textContent.trim() : "",
      headingSize,
      bodySize,
      clippedControls,
      wrappedActionButtons,
    };
  });

  expect(audit.hasErrorBoundary, `[${routeLabel}] ErrorBoundary rendered`).toBe(false);
  expect(audit.overflowX, `[${routeLabel}] Horizontal overflow (${audit.scrollWidth} > ${audit.innerWidth})`).toBe(false);
  expect(audit.hasHeading, `[${routeLabel}] Missing visible page heading`).toBe(true);
  expect(audit.headingSize, `[${routeLabel}] Heading size (${audit.headingSize}) should exceed body (${audit.bodySize})`).toBeGreaterThanOrEqual(audit.bodySize);
  expect(audit.clippedControls, `[${routeLabel}] Clipped action controls: ${audit.clippedControls.join(", ")}`).toEqual([]);
  expect(audit.wrappedActionButtons, `[${routeLabel}] Multi-line wrapped action buttons: ${audit.wrappedActionButtons.join(", ")}`).toEqual([]);

  if (screenshotDir) {
    fs.mkdirSync(screenshotDir, { recursive: true });
    const safeName = routeLabel.replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
    await page.screenshot({ path: path.join(screenshotDir, `${safeName}.png`), fullPage: true });
  }
}

/**
 * Verifies PageTransition & compositor button animation durations are crisp (<= 400ms)
 * and that Sidebar + TopNavBar remain mounted across SPA navigation.
 */
export async function auditAnimationsAndShellStability(page, { markShell = false } = {}) {
  const result = await page.evaluate((shouldMark) => {
    const sidebar = document.querySelector("aside");
    const topbar = document.querySelector("header, .lmx-topbar");

    let shellPreserved = true;
    if (shouldMark) {
      window.__e2eSidebarRef = sidebar;
      window.__e2eTopbarRef = topbar;
    } else if (window.__e2eSidebarRef && window.__e2eTopbarRef) {
      shellPreserved = window.__e2eSidebarRef === sidebar && window.__e2eTopbarRef === topbar;
    }

    const pageTransitionEl = document.querySelector("[class*='page-enter']");
    let pageAnimDurationMs = null;
    if (pageTransitionEl) {
      const style = window.getComputedStyle(pageTransitionEl);
      const raw = style.animationDuration || style.transitionDuration || "0s";
      pageAnimDurationMs = parseFloat(raw) * (raw.endsWith("ms") ? 1 : 1000);
    }

    const btn = document.querySelector("main button:not(:disabled), button:not(:disabled)");
    let btnTransitionMs = 0;
    if (btn) {
      const raw = window.getComputedStyle(btn).transitionDuration || "0s";
      btnTransitionMs = parseFloat(raw.split(",")[0]) * (raw.endsWith("ms") ? 1 : 1000);
    }

    return {
      hasSidebar: Boolean(sidebar),
      hasTopbar: Boolean(topbar),
      shellPreserved,
      pageAnimDurationMs,
      btnTransitionMs,
    };
  }, markShell);

  expect(result.hasSidebar, "Sidebar should be mounted").toBe(true);
  expect(result.hasTopbar, "TopNavBar should be mounted").toBe(true);
  expect(result.shellPreserved, "Sidebar & TopNavBar must stay mounted across SPA navigation").toBe(true);
  if (result.pageAnimDurationMs !== null) {
    expect(result.pageAnimDurationMs, "PageTransition animation should be crisp (<= 400ms)").toBeLessThanOrEqual(400);
  }
  expect(result.btnTransitionMs, "Button transition should be fast (<= 300ms)").toBeLessThanOrEqual(300);
}

/**
 * Verifies user-friendly error/validation text contains no raw technical stack traces.
 */
export async function assertUserFriendlyErrors(page) {
  const visibleText = await page.evaluate(() => document.body.innerText || "");
  for (const pattern of RAW_ERROR_PATTERNS) {
    expect(visibleText, `Raw technical error leaked to UI: ${pattern}`).not.toMatch(pattern);
  }
}
