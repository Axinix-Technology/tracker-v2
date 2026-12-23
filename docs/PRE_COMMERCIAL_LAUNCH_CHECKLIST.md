# WorkHub ERP (`tracker-v2`) — Pre-Commercial Launch Master Checklist (Day-by-Day)

> **Goal:** Turn WorkHub from conditional readiness into a commercially safe, multi-tenant SaaS product — working day by day without shortcuts or hard patches.  
> **Launch Strategy:** Ship **Phase 1 (`People Core`: `attendance` + `hr_recruitment` + `Cross-Product Attendance Hub`)** first, then expand into **Phase 2 (`tasks` + `tickets`)** and **Phase 3 (`payroll` + `crm_billing` + `assets` + `contributions`)**.  
> **Evidence Sources:** `docs/research/workhub_modular_saas_readiness_audit.md`, `docs/research/licensing_strategy_market_research.md`, `docs/research/modular_saas_implementation_plan.md`, and the 4-Persona Market Simulation.

---

## Week 1 — P0 Security, Multi-Tenancy & Entitlement Integrity (Hard Launch Blockers)

### Day 1 — Enforce Tenant Isolation & Multi-Worker DB Hydration (`F-01`, `F-02`)
- [ ] **Default tenant isolation to ON in non-debug environments:** Update `backend/config/settings.py:242-243` so `ENABLE_TENANT` and `ENFORCE_TENANT_ISOLATION` default to `True` when `not DEBUG`, and add a startup assertion.
- [ ] **Hydrate active tenant DBs on boot:** Call `hydrate_active_tenant_databases()` inside `backend/control_plane/apps.py:30-37` (`ready()`).
- [ ] **Lazy-register tenant DBs in authentication:** In `backend/users/authentication.py:133`, call `register_tenant_database(t_obj.database_name)` when a worker receives a request for a newly provisioned tenant not yet in `connections.databases`.
- [ ] **Verify:** Run `test_licensing_and_isolation` with `ENFORCE_TENANT_ISOLATION=True`; confirm unbound client queries fail closed and multi-worker auth routes to `tracker_<subdomain>`.

### Day 2 — Close Fail-Open Exports, Payroll & Safe Provisioning (`F-03`, `F-09`)
- [ ] **Fail closed on unbound export & payroll views:**
  - `backend/system/export_views.py:172-173,195`: Reject `tenant is None` with `403 TENANT_UNBOUND` and enforce `require_feature` before delegating to `ExcelExportView`.
  - `backend/payroll/views.py:23`: Reject empty `tenant_id` with `403 TENANT_UNBOUND` instead of skipping license checks.
- [ ] **Safe tenant DB provisioning (`backend/control_plane/provisioning.py:155-158,214-216`):**
  - Replace `CREATE DATABASE IF NOT EXISTS` with a pre-flight `SHOW DATABASES LIKE` check that fails early with `DB_ALREADY_EXISTS` (never dropping a pre-existing DB on rollback).
  - Set `must_change_password=True` on the initial tenant SuperAdmin user.
- [ ] **Verify:** Unbound export → `403`; provisioning against existing DB name → `DB_ALREADY_EXISTS` without dropping existing data.

### Day 3 — Fix Broken & Bypassed Tier Gates (`F-04`, `F-05`, `F-08`, `F-11`)
- [ ] **Fix workflow-cutting tier gates:**
  - `backend/billing/services.py:286-288`: Change `OrderAcknowledgementService.before_update` from `period_closure` (Growth) to `order_acknowledgements` (Professional).
  - `backend/assets/services.py:60`: Change `AssetCategoryService.before_create` from `asset_vendors` (Professional) to `asset_categories` (Standard).
- [ ] **Fix overwritten hook bypass:**
  - `backend/contributions/services.py:20-34`: Merge duplicate `ContributionCategoryService.before_create` methods so `require_feature("contributions", "six_factor_weighting")` executes first.
- [ ] **Guard cross-module salary lookup:**
  - `backend/tasks/services.py:600-609`: Guard `SalaryStructure` query inside `_derive_hourly_rate` with `is_model_entitled("salary_structure", ...)` (fallback `0.00` if `payroll` unsubscribed).
- [ ] **Invalidate context cache on activation/renewal:**
  - `backend/control_plane/licensing.py:307-338,442-467`: Call `_invalidate_tenant_context(tenant)` in both `activate_license` and `renew_license`.
- [ ] **Verify:** `standard` / `professional` tier tests pass without false `403`s, and license downgrades/renewals propagate immediately.

### Day 4 — Fix AuditLog Platform Actor & Failing Existing Tests (`F-12`, `F-10`)
- [ ] **Fix `AuditRecorder` platform-actor error (`backend/control_plane/licensing.py:182`):** Handle `PlatformUser` actors cleanly without raising `AuditLog.user must be a "User" instance`.
- [ ] **Fix the 6 failing tests in `tests_api`:** Resolve stale version assertion (`4.5.0` → `4.7.0`), mass-assignment order, `test_attendance_p1` permission-quota `500`, and SQLite concurrency test guard.
- [ ] **Add `migrate_all_tenants` & fix `RetentionWorker` (`F-10`):**
  - Create `manage.py migrate_all_tenants` with per-tenant error isolation so schema updates roll out safely across all `tracker_<subdomain>` DBs.
  - Bind `current_tenant_db_var` in `backend/control_plane/retention_worker.py:129-187`.
- [ ] **Verify:** `manage.py test tests_api` passes 100% (0 failures).

---

## Week 2 — Pricing Alignment, UI/Mobile Guardrails & Commercial Packaging

### Day 5 — Align Pricing-as-Code to Blueprint v3 (`F-06`)
- [ ] **Synchronize `backend/control_plane/tier_catalog.py:301-715`** to match `docs/research/licensing_strategy_market_research.md` across all modules (25-employee base slab, extra-employee rates, Standard → Growth prices, S3 quotas `15/25/50/100 GB`).
- [ ] **Derive `seed_workhub_modules.py` from `tier_catalog.py`:** Remove legacy flat prices with `currency=None`.
- [ ] **Implement Bundle & Cycle Rules (`BUNDLE_CATALOG`):**
  - Cycles: Monthly (`1.00x`), 6-Month (`~10% off`), Yearly (`~20% off`) with `-99` charm rounding.
  - Bundles: `People Core` (`12% off`), `Pay & Time` (`12% off`), `3-Module HRMS Core` (`18% off`), `Cross-Product Attendance Hub` (`20% off`: `₹2,199/mo`, `₹21,499/yr`, `₹0` setup).
- [ ] **Commercial Decision Applied (from Market Simulation):** Waive the **₹4,999 one-time setup fee** on **6-month and Yearly** subscriptions (keep ₹4,999 only on Monthly plans) to eliminate SMB trial friction.
- [ ] **Verify:** Golden unit test comparing `calculate_module_quote` + bundles against Blueprint v3 = 0 mismatches.

### Day 6 — Backend Navigation & Fail-Closed Frontend / Mobile Guards (`F-07`)
- [ ] **Remove SuperAdmin menu bypass (`backend/users/navigation.py:179,196`):** Only return navigation items for modules actually enabled on the tenant's active `License`; gate `feed` / `teams` properly.
- [ ] **Fail closed in React & Flutter:**
  - `Frontend/src/context/TenantContext.jsx:11` and `Frontend/src/hooks/useModuleAccess.js:60`: Default to `[]` / `false` (never `['*']` / `return true`) until license context loads.
  - `tracker_mobile/lib/providers/auth_provider.dart:17,45`: Fail closed until entitlements load; add `hr_recruitment` support and guard FCM deep links.
- [ ] **Wrap unguarded Phase 1 & core pages with `<ModuleGuard>`:**
  - Guard all `12/12` `attendance` pages, `hrms` pages, `AdminManagerBody.jsx:34`, and `reports/index.jsx:30`.
- [ ] **Verify:** Probe `/api/auth/me/context` with `enabled_modules=["attendance", "hr_recruitment"]` → only Core + Attendance + HR/Recruitment nav items appear; unlicensed routes block cleanly.

### Day 7 — Pre-Built Role Templates & Clean Onboarding (Simulation Friction Fix)
- [ ] **Ship 1-Click Role & Permission Presets** in `Settings → Roles` (e.g., *HR Admin*, *Shift Manager*, *Employee*, *Agency PM*, *Finance Controller*) so new tenants do not face blank ABAC matrices during a 14-day trial.
- [ ] **CSV Onboarding Dry-Run Import:** Ensure employee master + shift + leave-balance import validates cleanly with clear row-level errors.
- [ ] **Verify:** Provision a fresh test tenant and complete end-to-end onboarding (company → preset roles → 25 employees → first check-in) in under 15 minutes.

---

## Week 3 — Phase 1 Launch Scope (`People Core` + `Attendance Hub`) & Honest Gating

### Day 8 — Gate or Build `attendance` Growth Features (`F-13`, Audit §D)
- [ ] **Decide per-feature launch state:**
  - **Option A (Fastest Phase 1 Launch):** Hide/mark `biometric_sync`, `geo_fencing`, and `multi_branch_analytics` as *"Coming Soon"* in pricing/UI and sell **Standard + Professional** tiers immediately.
  - **Option B (Sell Growth Tier Now):** Implement `source="biometric"` idempotent punch ingestion, branch geofence radius validation on `AttendancePunch`, and branch-grouped analytics.
- [ ] **Hook S3 delete metering (`backend/control_plane/storage.py:131`):** Decrement `storage_used_bytes` on normal attachment/record deletion (not only during `RetentionWorker` purge).
- [ ] **Verify:** Upload + delete leave attachment updates tenant S3 usage meter accurately and blocks above `15/25/50/100 GB` quota.

### Day 9 — Cross-Product Attendance Hub (`/api/hub/v1/`) (`F-13`)
- [ ] **Build `ExternalAppLink` & `ExternalIdentityMap` in `control_plane`** for **Textile ERP**, **Cafe ERP**, and **One School Teacher ERP**.
- [ ] **Build signed M2M Hub endpoints** (`/api/hub/v1/punches`, `/api/hub/v1/employees/sync`) with `Idempotency-Key` support so vertical ERP tenants can add WorkHub Attendance at **₹2,199/mo (`₹0` setup)** with zero CSV exports.
- [ ] **Verify:** Integration test from simulated Textile/Cafe ERP pushes punches idempotently into isolated `tracker_<subdomain>` DB.

### Day 10 — Phase 1 Production Readiness & Staging Smoke Test
- [ ] **Multi-worker Redis check:** Verify `REDIS_URL` is configured when `WEB_CONCURRENCY > 1` so license revocations/downgrades propagate in `<1s`.
- [ ] **Run full automated suites:**
  - Backend: `manage.py test tests_api` (100% pass)
  - Frontend: `npm --prefix Frontend run build` + Playwright E2E on `attendance` & `roles`
  - External site: `npm --prefix External run build` (Hero + 4-Product showcase + pricing alignment)
- [ ] **Commercial Go / No-Go Sign-Off (Phase 1):** Greenlight selling **`attendance`**, **`hr_recruitment`**, **`People Core`**, and **`Attendance Hub`**.

---

## Post-Phase-1 Roadmap (Before Selling Modules 3–10 Commercially)

### Phase 2 — Delivery & Support (`tasks` + `tickets_*`)
- [ ] **Split `tickets` into 3 commercial SKUs (`F-06`):** Add `desk_type`, `csat_rating`, and `sla_due_at` columns to `Ticket`; wire `tickets_internal`, `tickets_external`, and `tickets_combined` (15% bundle discount) in `tier_catalog.py` + `registry.py`.
- [ ] **Complete `tasks` Scale/Growth features:** Add backend Gantt & sprint velocity endpoints behind `require_feature`, and persist `TaskDetailPage` checklists in DB (`F-TASK-005`) instead of `localStorage`.
- [ ] **Guard all remaining `tasks` (9/11) and `tickets` Frontend pages** with `<ModuleGuard>`.

### Phase 3 — Finance, Payroll, Assets & Self-Serve Billing (`payroll`, `crm_billing`, `assets`, `contributions`)
- [ ] **Payroll statutory automation (`payroll`):** Complete deterministic PF / ESI / PT / TDS calculation & exports, wire `attendance` leave/OT bridge end-to-end, and add PDF/bank payout exports.
- [ ] **Tally / Zoho Books compatibility (`crm_billing`):** Add 1-click GST-ready invoice & `ClientLedger` export for CA/Tally reconciliation (since WorkHub does not replace statutory GSTR-1/2B/3B filing).
- [ ] **Assets & Contributions (`assets`, `contributions`):** Implement SLM/WDV `asset_depreciation` engine and `equity_simulator` backend endpoint, or remove from Growth marketing until built.
- [ ] **Automated SaaS Billing (`saas_billing`):** Add seat-overage metering, upgrade/downgrade proration, and dunning (`Trial → Active → PastDue → Grace → Suspended`) before scaling past ~20 tenants.
