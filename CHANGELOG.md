# Changelog

All notable changes to the Workhub ERP Tracker platform are documented in this file.

## [4.5.0] - 2026-11-30

### Security & Hardening
- **Licensing & Multi-Tenant Isolation:** Added `License` model (`control_plane/0006_license`), Ed25519 (`EdDSA`) signed license tokens, grace read-only mode, hard expiry lock, seat-limit enforcement, anti-replay (`jti` + `token_version`), cross-tenant header spoofing rejection (`403 CROSS_TENANT_ACCESS_DENIED`), and `TenantDatabaseRouter` + `TenantIsolationMiddleware`.
- **API Hardening:** Set global DRF `DEFAULT_PERMISSION_CLASSES` to `IsAuthenticated`; added fail-closed `SECRET_KEY` validation when `DEBUG=False`; added ETag (`If-Match` -> `412`) and `expected_updated_at` (`409`) optimistic concurrency, `Idempotency-Key` replay on `bulk-create` and `licenses/activate`, global mass-assignment guard across Populate models, `ScopedRateThrottle` on login/password/license routes, upload extension/size validation, and `/api/health/` + `/api/version/`.
- **Server-Side Excel Export:** Removed `xlsx@0.18.5` completely from `Frontend/` and moved `.xlsx` binary generation to `POST /api/export/excel/` with formula-injection neutralization and audit logging.
- **Credentials & Runtime:** Replaced hardcoded `Axinix@Temp123` default password with `secrets.token_urlsafe(20)`, gated `socketService.connect()` behind `VITE_ENABLE_WEBSOCKET` (default off), and removed hardcoded deploy hook/staging URLs from `deploy.ps1` and `Frontend/vercel.json`.

### SEO & Frontend Quality
- Added headless Chrome SSG prerendering (`External/scripts/prerender.mjs`) generating 51 static routes (50 canonical + `404.html`), `robots.txt`, `sitemap.xml`, per-route meta/canonical/OG/Twitter/JSON-LD, WebP assets, and strict `noindex` / `Disallow: /` on `Frontend/` (Workhub).
- Fixed `usePermission` import in `Frontend/src/layouts/baseLayouts.jsx` and `<main>` landmark in `Frontend/src/pages/login.jsx`.
- Added Vitest component tests, Playwright E2E + axe-core checks, External SEO/contact-form Node tests, unified `npm run test:all`, and GitHub Actions CI.
