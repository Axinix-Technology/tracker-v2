# Workhub (`tracker-v2`) Modular SaaS Readiness Audit

> **Mode:** Read-only architectural & commercial readiness audit (no code edited, no real data migrated).  
> **Target Blueprint:** `docs/research/licensing_strategy_market_research.md` (Pricing Blueprint v3)  
> **Evidence Tags:** `[Fact]` = directly observed in files, test output, or command output; `[Inferred]` = derived from verified facts; `[Unknown]` / `UNVERIFIED` = not verified at runtime or missing telemetry.

---

## A. Verdict

**Overall Go / No-Go for "Sell Independently, Tiered": NO-GO (Conditional Go only for `attendance` + `hr_recruitment` after P0 fixes).** `[Fact]`

The platform already has a strong modular foundation—`PolicyEngine` two-plane enforcement (`backend/control_plane/policy_patch.py`), Ed25519-signed `License.module_entitlements` (`backend/control_plane/licensing.py`), `QueryPlanner` relation entitlement checks (`populate_core/query/planner.py:59-63`), S3 prefixing (`backend/control_plane/storage.py`), and `saas_billing` (`backend/saas_billing/services.py`). However, selling **all 10 commercial modules with Blueprint v3 tiers** is blocked by:

1. **Unimplemented Growth/Scale tier features** advertised in `tier_catalog.py` (biometric sync, geo-fencing, Gantt backend, velocity analytics, asset depreciation calculation, lead scoring, payout simulator, `tickets_internal`/`external`/`combined`).
2. **Workflow-cutting / bypassed tier gates** (`OrderAcknowledgementService.before_update`, `AssetCategoryService.before_create`, `ContributionCategoryService` duplicate `before_create`).
3. **Tenancy & multi-worker gaps** (`ENABLE_TENANT=False` default, missing `migrate_all_tenants`, lazy DB registration missing in `DualTokenAndBearerAuthentication`, fail-open export/payslip checks when `tenant` is `None`).
4. **Pricing-as-Code mismatches** on 7/9 modules vs Blueprint v3 + missing bundle/cycle/proration/dunning mechanics.
5. **Dead SuperAdmin nav items & unguarded Frontend/Mobile pages** (`users/navigation.py`, `TenantContext.jsx`, `useModuleAccess.js`, `auth_provider.dart`).

### Per-Module Readiness Scorecard (0–5)

| Commercial Module | Technical App(s) | Readiness (0–5) | Blocking Gaps |
|---|---|---|---|
| **1. `attendance`** | `attendance` | **3.5 / 5** | `biometric_sync`, `geo_fencing`, `multi_branch_analytics` missing in backend `[Fact]`; `0/12` Frontend pages guarded `[Fact]`; 3 test failures in `test_attendance_p1` `[Fact]`; Cross-Product Hub (`/api/hub/v1/`) missing `[Fact]`. |
| **2. `hr_recruitment`** | `hr` + `recruitment` | **3.5 / 5** | Merged SKU works in `registry.py:216` `[Fact]`, prices match Blueprint v3 `[Fact]`; `1/10` `hrms` pages unguarded & `tracker_mobile` lacks `hr_recruitment` expansion `[Fact]`. |
| **3. `tasks`** | `tasks` | **3.0 / 5** | `tasks/services.py:603` queries `payroll.SalaryStructure` without entitlement check `[Fact]`; `gantt` & `velocity_analytics` missing in backend `[Fact]`; `9/11` Frontend pages unguarded `[Fact]`; prices mismatch Blueprint v3 `[Fact]`. |
| **4. `payroll`** | `payroll` | **3.0 / 5** | `payroll/views.py:23` skips license check if `tenant_id` empty `[Fact]`; `attendance` bridge exists (`payroll/engine.py:39`), but `extra_seat_inr`/tier prices mismatch Blueprint v3 `[Fact]`. |
| **5. `tickets_*`** (`internal` / `external` / `combined`) | `tickets` | **2.0 / 5** | Commercial 3-SKU split (`tickets_internal`, `tickets_external`, `tickets_combined`) does not exist in `tier_catalog.py` or `registry.py` `[Fact]`; `Ticket` model lacks `desk_type`, `csat_rating`, `sla_due_at` columns `[Fact]`. |
| **6. `crm_billing`** | `crm` + `billing` | **2.5 / 5** | `OrderAcknowledgementService.before_update` gates on Growth-tier `period_closure` (`billing/services.py:288`) `[Fact]`; `lead_scoring` & `crm_forecasting` missing `[Fact]`; `16/19` `crm` & `5/9` `accounts` pages unguarded `[Fact]`; prices ~50% below Blueprint v3 `[Fact]`. |
| **7. `assets`** | `assets` | **2.5 / 5** | `AssetCategoryService.before_create` gates on Pro-tier `asset_vendors` instead of `asset_categories` (`assets/services.py:60`) `[Fact]`; `asset_depreciation` calculation missing `[Fact]`; `10/16` pages unguarded `[Fact]`. |
| **8. `feed`** | `feed` | **3.0 / 5** | Hardcoded as always-visible core nav item in `users/navigation.py:179` `[Fact]`; prices & S3 quota (25 GB vs 30 GB Pro) mismatch Blueprint v3 `[Fact]`. |
| **9. `contributions`** | `contributions` | **3.0 / 5** | `ContributionCategoryService.before_create` defined twice (`contributions/services.py:20,30`), overwriting `require_feature` `[Fact]`; `equity_simulator` missing in backend `[Fact]`; prices mismatch Blueprint v3 `[Fact]`. |

---

## B. Findings Register

| ID | Area | Sev | Evidence | Issue | Proposed Fix | Verification | Effort |
|---|---|---|---|---|---|---|---|
| **F-01** | Tenancy / Isolation | **P0** | `backend/config/settings.py:242-243` | `ENABLE_TENANT` & `ENFORCE_TENANT_ISOLATION` default to `'False'`. Unbound queries silently hit `'default'` DB. | Default both to `True` when `not DEBUG`; assert in startup check. | Run `test_licensing_and_isolation` with `ENFORCE_TENANT_ISOLATION=True`. | S |
| **F-02** | Multi-Worker DB | **P0** | `backend/users/authentication.py:133`, `backend/control_plane/apps.py:30-37` | `hydrate_active_tenant_databases()` is never called in `ready()`, and `DualTokenAndBearerAuthentication` only uses `t_obj.database_name` if already in `connections.databases`—falling back to `'default'` on another worker. | Call `register_tenant_database(t_obj.database_name)` lazily in `authentication.py:133` and `hydrate_active_tenant_databases()` on boot. | Test auth against a newly created tenant DB alias not yet in `connections.databases`. | S |
| **F-03** | Entitlements / Export | **P0** | `backend/system/export_views.py:172-173`, `backend/payroll/views.py:23` | Both views wrap license checks in `if tenant:` / `if tenant_id:`, failing **open** if `tenant` is `None`. Also `export_views.py:195` delegates to `populate_core.views_export.ExcelExportView` without tier-feature checks. | Fail closed (`403 TENANT_UNBOUND`) when `tenant is None`; pass `feature` check before export. | Request `/api/export/excel/` with unbound client user → `403`. | S |
| **F-04** | Tier Gates (Workflow Cut) | **P0** | `backend/billing/services.py:286-288`, `backend/assets/services.py:60` | `OrderAcknowledgementService.before_update` requires Growth-tier `period_closure` (locking Pro/Scale users out of updating OAs). `AssetCategoryService.before_create` requires Pro-tier `asset_vendors` (locking Standard users out of creating categories). | Change to `order_acknowledgements` and `asset_categories` respectively. | Create/update OA on `professional` and AssetCategory on `standard` → `200/201`. | S |
| **F-05** | Tier Gates (Bypass) | **P0** | `backend/contributions/services.py:20-34` | `ContributionCategoryService.before_create` is defined twice; line 30 overwrites line 20, bypassing `require_feature("contributions", "six_factor_weighting")`. | Merge into one `before_create` calling `require_feature` first. | Call `create/contribution_category` on `standard` tier → `403 FEATURE_NOT_ENTITLED`. | S |
| **F-06** | Pricing / SKUs | **P0** | `backend/control_plane/tier_catalog.py:301-715`, `backend/control_plane/management/commands/seed_workhub_modules.py:14-212` | 7/9 modules in `MODULE_TIER_CATALOG` mismatch Blueprint v3 prices; `tickets_internal`/`external`/`combined` SKUs missing; `seed_workhub_modules.py` still seeds legacy flat prices with `currency=None`; no bundle/cross-product discounts exist. | Align `tier_catalog.py` to Blueprint v3, add `tickets_*` SKUs & `BUNDLE_CATALOG`, and derive `seed_workhub_modules.py` from `tier_catalog.py`. | Golden test comparing `calculate_module_quote` + bundles against Blueprint v3. | M |
| **F-07** | Nav / Frontend / Mobile | **P1** | `backend/users/navigation.py:179,196`, `Frontend/src/context/TenantContext.jsx:11`, `Frontend/src/hooks/useModuleAccess.js:60`, `tracker_mobile/lib/providers/auth_provider.dart:17,45` | SuperAdmin sees all 18 nav items even with `enabled_modules=[]`; `feed`/`teams`/`messages` hardcoded as core; Frontend & Mobile default to `['*']` / `return true` (fail-open); `0/12` attendance, `2/11` tasks, `3/19` crm pages have `<ModuleGuard>`; `AdminManagerBody.jsx:34` & `reports/index.jsx:30` render unlicensed modules. | Remove `is_superadmin` bypass in `navigation.py`; gate `feed`/`teams`; fail-closed `[]`/`false` in Frontend/Mobile until context loads; wrap all module pages/widgets. | Probe `/api/auth/me/context` with `enabled_modules=[]` → only core nav returned. | M |
| **F-08** | Cross-Module Coupling | **P1** | `backend/tasks/services.py:600-609` | `TimeTrackerSessionService._derive_hourly_rate` imports and queries `payroll.models.SalaryStructure` without checking `is_model_entitled("salary_structure", ...)`. | Guard `_derive_hourly_rate` with `is_model_entitled` (return `0.00` if `payroll` unsubscribed). | Create `TimeTrackerSession` on `tasks`-only tenant without `payroll` query. | S |
| **F-09** | Provisioning Rollback | **P1** | `backend/control_plane/provisioning.py:155-158,214-216` | `_create_physical_database` uses `CREATE DATABASE IF NOT EXISTS`, setting `created_db=True` even if DB pre-existed; mid-provision failure would drop a pre-existing DB. Admin user lacks `must_change_password=True`. | Pre-flight `SHOW DATABASES LIKE` check failing with `DB_ALREADY_EXISTS`; set `must_change_password=True`. | Test provisioning against existing DB name → fails early, DB untouched. | S |
| **F-10** | Lifecycle / Migrations | **P1** | `backend/control_plane/management/commands/`, `backend/control_plane/retention_worker.py:129-187` | No `migrate_all_tenants` command exists; `RetentionWorker.generate_cold_archive` & `purge_database_records` only handle `tickets` and query default DB without binding `tenant.database_name`. | Add `migrate_all_tenants` with per-tenant error isolation; bind `current_tenant_db_var` in `RetentionWorker` and generalize export/purge across all modules. | Run `RetentionWorker` on non-default tenant DB for `attendance` & `tickets`. | M |
| **F-11** | Cache Propagation | **P1** | `backend/control_plane/licensing.py:307-338,442-467` | `activate_license` and `renew_license` do not call `_invalidate_tenant_context(tenant)`, leaving stale `/api/auth/me/context` cached up to `CONTEXT_CACHE_TTL_SECONDS`. | Call `_invalidate_tenant_context(tenant)` in both methods. | Renew/activate license → `/api/auth/me/context` reflects new expiry immediately. | S |
| **F-12** | Test Suite & AuditLog | **P2** | `tests_api` run (`129` tests, `6` failures); `backend/control_plane/licensing.py:182` | 6 existing tests fail (`test_attendance_p1`, `test_security_and_hardening`); `AuditRecorder` logs `Cannot assign "<PlatformUser>": "AuditLog.user" must be a "User" instance` on platform actions. | Fix stale version assertion (`4.5.0`→`4.7.0`), mass-assignment order, `AuditRecorder` platform-actor handling, and SQLite concurrency test guard. | `manage.py test tests_api` passes 100%. | S |
| **F-13** | Cross-Product Hub & Metering | **P2** | `backend/control_plane/tier_catalog.py:48`, `backend/control_plane/storage.py:131` | Zero implementation of Cross-Product Attendance Hub (`/api/hub/v1/`, `ExternalAppLink`, `ExternalIdentityMap`). No S3 delete-object metering hook on normal record/attachment deletion (only on `RetentionWorker` purge), and no seat-overage billing/dunning/proration. | Build Hub M2M endpoints + `ExternalAppLink`; hook S3 delete to `record_storage_usage(-bytes)`; add subscription state machine & dunning. | Integration test for Hub punch ingestion + S3 delete meter decrement. | L |

---

## C. Dependency Matrix & Required Bridges

### 1. App-to-Commercial-Module Mapping
* `attendance` → `attendance` `[Fact]`
* `hr` + `recruitment` → **`hr_recruitment`** (commercial ≠ technical; merged via `COMMERCIAL_SKU_EXPANSIONS` in `backend/control_plane/registry.py:216`) `[Fact]`
* `payroll` → `payroll` `[Fact]`
* `tasks` → `tasks` `[Fact]`
* `tickets` → **`tickets_internal` / `tickets_external` / `tickets_combined`** (commercial ≠ technical: Blueprint v3 splits into 3 SKUs; codebase has 1 `tickets` app/module) `[Fact]`
* `crm` + `billing` → **`crm_billing`** (commercial ≠ technical; merged via `COMMERCIAL_SKU_EXPANSIONS` in `backend/control_plane/registry.py:217`) `[Fact]`
* `assets` → `assets` `[Fact]`
* `feed` → `feed` `[Fact]`
* `contributions` → `contributions` `[Fact]`
* **Core (always entitled):** `users` (`User`, `Role`, `Department`, `Designation`, `Company`, `Client`, `ProjectType`), `notifications`, `dashboard`, `system` `[Fact]`
* **Control Plane (`default` DB):** `control_plane`, `saas_billing` `[Fact]`

### 2. 10×10 Commercial Dependency Matrix
*(Row depends on Column; **Hard** = unguarded ORM FK/import; **Soft** = `is_model_entitled`-guarded bridge or integer ID; **None** = independent)*

| Module \ Depends On | `att` | `pay` | `hr_rec` | `tasks` | `tkt_*` | `crm_bill` | `assets` | `feed` | `contrib` | Core (`users`/`sys`) |
|---|---|---|---|---|---|---|---|---|---|---|
| **`attendance`** | — | None | None | None | None | None | None | None | None | **Hard** (`users.Role/Dept/Desig`) |
| **`payroll`** | **Soft** (`payroll/engine.py:49`) | — | None | None | None | None | None | None | None | **Hard** (`users.User`) |
| **`hr_recruitment`** | None | None | — | None | None | None | None | None | None | **Hard** (`users.Dept/Role`) |
| **`tasks`** | None | **Hard** (`tasks/services.py:603`) | None | — | **Soft** (`tickets.Ticket` FK + `_is_tickets_entitled`) | None | None | None | None | **Hard** (`users.Client/ProjectType`, `notifications`) |
| **`tickets_*`** | None | None | None | **Soft** (`tasks.Task` FK + `_is_tasks_entitled`) | — | None | None | None | None | **Hard** (`users.Client/ProjectType`, `system.Product`, `notifications`) |
| **`crm_billing`** | None | None | None | None | None | — | None | None | None | **Hard** (`users.Client/User`) |
| **`assets`** | None | None | None | None | None | None | — | None | None | **Hard** (`users.User`) |
| **`feed`** | None | None | None | None | None | None | None | — | None | **Hard** (`users.Client`, `notifications`) |
| **`contributions`** | None | None | None | None | None | None | None | None | — | **Hard** (`users.User`) |

**Unlicensed Module Probe (`enabled_modules=[]`):** All 11 technical module endpoints returned `HTTP 403 MODULE_NOT_SUBSCRIBED` (0 `ImportError`, 0 `500`), while `core` (`user`) returned `HTTP 200` `[Fact]`. However, `/api/auth/me/context` returned all 18 sidebar items to SuperAdmin (dead menu items) `[Fact]`.

**Required Bridges:**
1. Guard `backend/tasks/services.py:603` (`SalaryStructure` lookup) with `is_model_entitled("salary_structure", ...)` `[Fact]`.
2. `backend/system/services.py:370` (`WebsiteInquiry` → `crm.Contact`) is already soft-bridged `[Fact]`.
3. `registry.py` holds `PLATFORM_MODELS`, `CLIENT_CORE_MODELS`, `CLIENT_BUSINESS_MODULES`, and `COMMERCIAL_SKU_EXPANSIONS` (132/132 `ModelRegistry` models mapped, 0 duplicates `[Fact]`). **Missing from `registry.py`:** per-module feature keys, menu route mappings, dashboard widget bindings, report bindings, background job scopes, and tier limits `[Fact]`.

---

## D. Tier-Feature Reality Table

| Module | Feature (Blueprint v3) | Min Tier | Status | Flagged (`require_feature`)? | Evidence |
|---|---|---|---|---|---|
| `attendance` | Web/mobile check-in/out, basic leave, holiday calendar | Standard | **Implemented+tested** | Module gate only | `attendance/services.py`, `test_attendance_p0.py` |
| `attendance` | Shift rosters, WFH, regularization, multi-tier leave | Professional | **Implemented+tested** | Yes (`shift_rosters`, `wfh`, `regularization`) | `attendance/services.py:654+` |
| `attendance` | Overtime/comp-off, holiday overrides, permission quotas | Scale | **Partial** (test fail on perm quota) | Yes (`comp_off`, `short_permissions`) | `test_attendance_p1.py:334` failed (500) |
| `attendance` | **Biometric sync** | Growth | **Missing** | Catalog key only | `tier_catalog.py:42` only |
| `attendance` | **Geo-fencing** | Growth | **Missing** | Catalog key only | `tier_catalog.py:43` only |
| `attendance` | Multi-branch attendance analytics | Growth | **Missing** | Catalog key only | `tier_catalog.py:44` only |
| `tasks` | Task board, subtasks, checklists | Standard | **Implemented+tested** | Module gate only | `tasks/services.py`, `test_tasks_p0.py` |
| `tasks` | **Timers** (`TimeTrackerSession`), daily activity, sprints | Professional | **Implemented+tested** | Yes (`time_tracker`, `daily_activity`, `sprints`) | `tasks/services.py:612`, `test_stage1_tasks_and_billing.py` |
| `tasks` | **Gantt chart** | Scale | **Partial** (Frontend UI only; no backend endpoint/flag) | No | `Frontend/.../GanttView.jsx`; `tier_catalog.py:63` |
| `tasks` | **Velocity analytics**, cross-project deps | Growth | **Missing** (catalog/marketing only) | Catalog key only | `tier_catalog.py:69` only |
| `tickets_*` | `tickets_internal` / `tickets_external` / `tickets_combined` | Std–Growth | **Partial** (`Ticket` has no `desk_type`/`channel` col) | Transient payload check only | `tickets/models.py`, `tickets/services.py:302-304` |
| `tickets_*` | **Ticket-to-task** conversion | Scale | **Implemented+tested** | Yes (`ticket_to_task` + `_is_tasks_entitled`) | `tickets/services.py:293`, `test_stage2_tickets.py` |
| `tickets_*` | **CSAT** & SLA timers | Pro/Scale | **Partial** (`Ticket` lacks `csat_rating`/`sla_due_at` cols) | Transient payload check only | `tickets/models.py`, `tickets/services.py:305-308` |
| `hr_recruitment` | Dossiers, org chart, job openings, candidate pipeline | Standard | **Implemented+tested** | Module gate only | `hr/`, `recruitment/`, `test_stage3_hr_recruitment.py` |
| `hr_recruitment` | Document vault, scorecards, offer letters, conversion, onboarding | Pro/Scale | **Implemented+tested** | Yes (`document_vault`, `lifecycle_history`, etc.) | `hr/services.py:49,113`, `recruitment/services.py` |
| `payroll` | Salary structure, digital payslips (PDF/email), ESS | Standard | **Implemented+tested** | Module gate (`payroll/views.py:23` fail-open risk) | `payroll/views.py:59-94`, `test_stage4_payroll.py` |
| `payroll` | **PF/ESI/PT/TDS exports** (`StatutoryExportView`) | Scale | **Implemented+tested** | Yes (`statutory_exports`) | `payroll/views.py:97-142`, `payroll/engine.py:7-8` |
| `crm_billing` | Contacts, leads, quotations, invoices | Standard | **Implemented+tested** | Module gate only | `crm/services.py`, `billing/services.py` |
| `crm_billing` | **Immutable quote revisions** (`QuotationRevision`), OA | Professional | **Implemented+tested** (**OA update broken**) | Yes (`quote_revisions`; `OA.before_update` wrong flag!) | `billing/services.py:234,288`, `test_stage5_crm_billing.py` |
| `crm_billing` | **Lead scoring**, crm_forecasting | Scale/Growth | **Missing** (no scoring engine in `crm/`) | Catalog key only | `tier_catalog.py:165,170` only |
| `crm_billing` | **`ClientLedger`**, **`PeriodClosure`** | Growth | **Implemented+tested** | Yes (`period_closure` on `PeriodClosure`) | `billing/models.py:334,378`, `billing/services.py:603` |
| `assets` | Registry, categories, allocations | Standard | **Implemented+tested** (**Category create broken on Std**) | `AssetCategory` wrong flag (`asset_vendors`) | `assets/services.py:60`, `test_stage6_assets.py` |
| `assets` | **Depreciation** (SLM/WDV) | Scale | **Partial** (`depreciation_rate` field only; no calc engine) | Catalog key only | `assets/models.py:16`, `tier_catalog.py:191` |
| `feed` | Broadcast feed, channels, team messages, moderation | Std/Pro | **Implemented+tested** | Yes (`feed_moderation`, `feed_read_receipts`) | `feed/services.py`, `test_stage7_feed.py` |
| `contributions` | Daily work log, **6-factor weighting** | Std/Pro | **Implemented+tested** (**Category create unflagged**) | Yes on `WorkContribution`; broken on `Category` | `contributions/services.py:20-34,67-116`, `test_stage8_contributions.py` |
| `contributions` | **Payout simulator** | Growth | **Missing** (no backend endpoint; catalog only) | Catalog key only | `tier_catalog.py:240-241` |

---

## E. Target Architecture (Smallest Shippable Unblock)

1. **Entitlement Resolution Formula:**
   $$\text{Effective Access} = \text{Role Capabilities (AccessPolicy)} \cap \text{Tenant Module Entitlements (License.module\_entitlements)} \cap \text{Tenant Limits (Seats, Storage, AI)}$$
   Resolved server-side in `PolicyEngine.authorize` (`backend/control_plane/policy_patch.py`) + `require_feature(ctx, module, feature)` (`backend/control_plane/licensing.py:682`). Never trust JWT claims for authorization; always read `License` + `Tenant` via Redis-versioned cache (`bump_context_version`).
2. **Minimal Data Model Additions:**
   - Extend `control_plane.registry` with `MODULE_UI_ROUTES`, `MODULE_WIDGETS`, and `TICKET_DESK_MODES` (`tickets_internal`, `tickets_external`, `tickets_combined`).
   - Add `ExternalAppLink` & `ExternalIdentityMap` in `control_plane` only when starting Phase 2 (Attendance Hub).
   - Add `BundleRule` & `SubscriptionState` (`Trial`, `Active`, `PastDue`, `Grace`, `Suspended`, `Cancelled`) in `saas_billing`.
3. **Enforcement Points to Close:**
   - Default `ENABLE_TENANT=True`, `ENFORCE_TENANT_ISOLATION=True`; lazy-register DB in `DualTokenAndBearerAuthentication`.
   - Fail closed on `tenant is None` in `ServerExcelExportView` and `payroll/views.py`.
   - Fix workflow-cutting flags (`OrderAcknowledgementService.before_update`, `AssetCategoryService.before_create`, `ContributionCategoryService.before_create`).
   - Remove `is_superadmin` bypass in `users/navigation.py` and fail-open `['*']` defaults in Frontend/Mobile.
4. **Phased Rollout (Smallest Shippable Slice):**
   - **Phase 1 (Smallest Shippable Slice — 2 Modules): `attendance` + `hr_recruitment`** (plus `People Core` bundle). Lowest coupling (`0` cross-module business imports), both already match Blueprint v3 pricing, and `hr_recruitment` requires zero new backend feature builds. Fix P0s (`F-01`..`F-06`), `F-07` nav/UI guards, and gate `biometric_sync`/`geo_fencing` as "Coming Soon / Growth" or build them before selling `attendance` Growth.
   - **Phase 2:** `tasks` + `tickets` (decouple `SalaryStructure`, add `desk_type`/`csat`/`sla` fields & `tickets_*` SKUs) + Cross-Product Attendance Hub (`/api/hub/v1/`).
   - **Phase 3:** `payroll` + `crm_billing` + `assets` + `feed` + `contributions` (align Pricing-as-Code, fix `OA`/`AssetCategory`/`ContributionCategory` gates, build dunning/proration).

---

## F. Decisions Needed from Founders

| Decision | Options | Recommendation |
|---|---|---|
| **1. Blueprint v3 vs `tier_catalog.py` Price Mismatch** | (A) Update `tier_catalog.py` to match Blueprint v3 (`crm_billing` ₹6,999, `tasks` ₹3,999, etc.), or (B) Keep `tier_catalog.py` lower prices. | **Option A** — Blueprint v3 is the signed-off commercial target (`licensing_strategy_market_research.md`); `tier_catalog.py` appears to hold draft numbers. |
| **2. Missing Growth/Scale Features (`biometric`, `geo_fencing`, `gantt` backend, `velocity`, `depreciation`, `lead_scoring`, `payout_simulator`)** | (A) Build before launch of those tiers, or (B) Remove from Growth/Scale tier tables at launch and ship Standard/Pro first. | **Option B for Phase 1** (`attendance` Std/Pro + `hr_recruitment`), **Option A** for Growth tier before marketing it. |
| **3. `tickets_internal` / `tickets_external` / `tickets_combined` SKU Split** | (A) Add `desk_type` field to `Ticket` + split into 3 SKUs in `tier_catalog.py`, or (B) Sell unified `tickets` at launch. | **Option A** if 15% bundle pricing is commercially required; **Option B** for faster Phase 2 ship. |
| **4. `Customization` Tier Scope** | (A) `Growth` + custom add-ons only, or (B) Cherry-pick individual features across tiers. | **Option A** — prevents combinatorial entitlement & QA explosion. |
| **5. Unfinished Billing Mechanics (Proration, Dunning, Seat Overage Auto-Charge)** | (A) Manual invoice/upgrade via Platform Admin for first 20 tenants, or (B) Build automated proration/dunning before launch. | **Option A** for Phase 1 launch; **Option B** before 50+ tenants. |

---

## G. Assumptions & UNVERIFIED Items

- **Assumptions:** (1) `docs/research/licensing_strategy_market_research.md` is the authoritative Pricing Blueprint (v3). (2) `backend/myenv` Python environment and SQLite test DB accurately reflect Django ORM & `populate_core` behavior (MySQL production DDL timing at 100/500 tenants is `[Inferred]`/`[Unknown]`).
- **UNVERIFIED Items:**
  - Actual MySQL schema migration duration & lock behavior across 100–500 `tracker_<subdomain>` schemas (tested only on SQLite).
  - Real S3/R2 bucket IAM policy & actual per-tenant infra cost floor (`₹1,200/mo`) — no AWS billing/usage telemetry collector exists in repo `[Fact]`.
  - `Frontend` Vitest suite (`Frontend/src/test/`) and `tracker_mobile` (`flutter test`) were not executed in this audit.
  - WebSocket / Django Channels real-time notification consumer (not found in `backend/config/` — notifications appear DB/FCM-driven).
