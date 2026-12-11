---
name: webapp-testing
description: Tests local web applications in a real browser for functionality, responsive layout, accessibility and visual regressions. Use after implementing UI changes or when debugging browser behavior. Do not use to invent test results when no browser or test runtime is available.
---

# Web Application Testing

Use the actual project and browser environment. Do not assume the framework or scripts.

## Reconnaissance

1. Inspect `package.json`, lockfiles, project structure and existing test setup.
2. Identify the app's real start command and port.
3. Check whether a server is already running before starting another.
4. Use the project's installed browser automation tooling where available. Prefer existing Playwright configuration.
5. If Playwright is not installed, explain the dependency and ask before adding a new package unless the task already authorizes it.

## Browser test sequence

1. Load the page and wait for the application to settle.
2. Capture the initial viewport and full-page screenshot where supported.
3. Inspect rendered DOM and console/network errors.
4. Exercise visible controls using accessible roles and labels.
5. Test keyboard navigation and focus visibility.
6. Test representative viewport sizes: narrow mobile, tablet and desktop.
7. Test reduced-motion preferences.
8. Verify key navigation, forms, menus, accordions and dynamic states.
9. Re-test after fixes.

## Reporting

Separate:
- Verified passing checks.
- Confirmed defects.
- Unverified areas and why they were not tested.
- Screenshots or test artifacts produced.
- Files changed.

Never report "fully tested", "WCAG compliant" or "production ready" without evidence and a defined scope. Avoid changing application code merely to make a test pass.
