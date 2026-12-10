# Workhub (`tracker-v2`) Modular SaaS Implementation Plan

> **Mode:** Read-only architectural & delivery plan (no code edited, no migrations run).  
> **Evidence Tags:** `[Fact]` = directly verified in repo files/commands; `[Inferred]` = derived from verified code/docs; `[Unknown]` / `UNVERIFIED` = not yet verified in runtime DB, missing blueprint, or uninspected files.  
> **Architecture Principles:** Zero hardcoded role strings or tier `if` branches (governed by `control_plane/registry.py`, `License.module_entitlements`, `MODULE_TIER_CATALOG`, `PolicyEngine`, and `AccessPolicy`); all standard CRUD flows through `populate_core`; each stage ends in a shippable, tested, independently licensable state.

---

## A. Pilot Module Selection for Stage 0

### Candidate Comparison

| Module | Coupling to Other Modules | Existing Test Coverage | Blueprint Tier Features Implemented | Risk | Commercial Value |
|---|---|---|---|---|---|
| **`attendance`** | **Lowest (Zero backend coupling).** `backend/attendance/*.py` has 0 imports from other business modules `[Fact]`. Misplaced UI routes (`travel-expenses` → `payroll`, `dailyTracker` → `tasks`) were relocated (`test_attendance_p1.py:287`) `[Fact]`. | **Tests exist, never executed.** 25 tests across `test_attendance_p0.py` (11) and `test_attendance_p1.py` (14) `[Fact]`, currently blocked from running by `S0-01` `ImportError` `[Fact]`. | 16 models in `registry.py:67-84` + policy/shift resolution (`attendance/services.py:37-80`) `[Fact]`. Tier-to-feature assignment is `[Unknown]` pending founder's attendance tier table. | **Low.** No statutory financial payout or double-entry accounting risk. | **High.** Daily-use SMB wedge; `prerequisites: []` (`seed_workhub_modules.py:30`) `[Fact]`; natural prerequisite for `payroll`. |
| **`payroll`** | **Medium-High.** Catalog declares `prerequisites: ["attendance"]` (`seed_workhub_modules.py:47`); `Payroll.leave_days` is intended to consume `attendance`, though not yet wired in ORM (`payroll/01-principal-software-architect.md:20`) `[Fact]`. | **Tests exist, never executed.** `test_payroll_p0.py` & `test_payroll_p1.py` exist `[Fact]`, blocked by `S0-01`. | **Low-Medium.** Missing server-side gross/net/PF/ESI/PT/TDS calculation engine, PDF payslip generation, bank export, and email payslip route (`F-PAY-002` `[Fact]`). | **Critical.** Financial/statutory compliance liability. | **High**, but blocked by calculation engine + `attendance` integration. |
| **`tasks`** | **Coupled to `tickets`.** `TaskService` syncs `Ticket.ticket_status` (`tasks/01-principal-software-architect.md:19`) `[Fact]`; `tickets/services.py:54-55` imports `Task` and `TaskService` `[Fact]`. | **Tests exist, never executed.** `test_tasks_p0.py` & `test_tasks_p1.py` exist `[Fact]`. | 10 models; `TaskDetailPage` checklists are `localStorage`-only (`F-TASK-005` `[Fact]`). | **Medium.** Registry drift (`comments_thread` duplicated in `tasks` and `feed`, `registry.py:111,162` `[Fact]`). | **High**, but pairing/decoupling with `tickets` adds Stage 0 scope. |
| **`tickets` / `crm_billing` / `hr_recruitment`** | `tickets` imports `tasks.models.Task` (`tickets/services.py:54`) `[Fact]`; `crm` converts to `users_clients` and links to `billing`; `recruitment` has `prerequisites: ["hr"]` (`seed_workhub_modules.py:155`) `[Fact]`. | `tickets/tests.py` exists `[Fact]`; others `UNVERIFIED`. | Varies `[Inferred]`. | **Medium-High**. | Better suited for Stage 1..N after foundation stabilizes. |

### Decision: **`attendance`** (Standalone, No Pairing Required)
- **Why `attendance` alone:** Zero backend imports from other commercial modules `[Fact]`, `prerequisites: []` (`seed_workhub_modules.py:30`) `[Fact]`, 25 existing tests ready to run once `S0-01` lands `[Fact]`, and zero financial-ledger liability.
- **Why pairing with `payroll` is NOT required:** `payroll` has no runtime ORM dependency on `attendance` yet `[Fact]` and is blocked by `F-PAY-002` `[Fact]`.

---

## B. Stage 0 Backend Foundation (Sequential Critical Path)

> **Execution Sequence (Single Developer + AI Agent — Sequential, 6–8 Weeks Total):**
> `S0-00` (`AllowAny` hotfix) → `S0-01` (`Router ImportError`) → **Step 2b (Baseline Attendance Test Run)** → `S0-04` (`registry.py` cleanup) → `S0-02` (`ENABLE_TENANT` + `REDIS_URL` check) → `S0-07` (Seat lock) → `S0-05` (`QueryPlanner`/export/import/jobs) → `S0-06` (5-Tier `module_entitlements` + `require_feature`) → `S0-10` (Audit + cache/JWT propagation) → **Pricing-as-Code PR** → **Lean `S0-03`** (Safe DB provisioning & rollback) → **`S0-08`** (S3 prefix + storage meter — **Pilot Blocker**) → **`S0-09`** (AI isolation — Post-Pilot).

### Step 1 — S0-00: `ExcelExportView` `AllowAny` Security Hotfix `[BLOCKER — Required to Sell Pilot]`
- **Links to:** Unauthenticated export endpoint (`populate_core/views_export.py:26` sets `permission_classes = [AllowAny]` `[Fact]`).
- **Goal:** Immediately replace `AllowAny` with `IsAuthenticated` on `ExcelExportView` (`populate_core/views_export.py:26`).
- **Files/Modules:** `populate_core/views_export.py:26`, `backend/system/export_views.py:119`.
- **Dependencies:** None (first PR).
- **Effort & Risk:** **S** (0.5 day) | **Low**.
- **Tests to add:** Unauthenticated `POST` to export view → `401 Unauthorized`; authenticated `POST` → `200 OK` (subject to `S0-05`).
- **Definition of Done:** `AllowAny` removed; `401` test passes.
- **Rollback Plan:** Revert `permission_classes` line (not recommended).

### Step 2a — S0-01: Fix `TenantDatabaseRouter` `ImportError` `[BLOCKER — Required to Sell Pilot]`
- **Links to:** `manage.py test` crashes during `migrate` with `ImportError: cannot import name 'SecurityViolationError' from 'populate_core.response.exceptions'` (`populate_core/router.py:4` `[Fact]`).
- **Goal:** Export/alias `SecurityViolationError` in `populate_core/response/exceptions.py` (or update `populate_core/router.py:4`) so `DATABASE_ROUTERS = ['populate_core.router.TenantDatabaseRouter']` (`settings.py:236`) loads cleanly.
- **Files/Modules:** `populate_core/response/exceptions.py` / `populate_core/router.py:4`, `backend/config/settings.py:236`.
- **Dependencies:** `S0-00`.
- **Effort & Risk:** **S** (0.5–1 day) | **Low**.
- **Tests to add:** `manage.py test tests_api.test_licensing_and_isolation` passes all router assertions (`test_licensing_and_isolation.py:284-289`).
- **Definition of Done:** `TenantDatabaseRouter` imports and `test_licensing_and_isolation` passes.
- **Rollback Plan:** Revert `populate_core` exception alias.

### Step 2b — Baseline Attendance Test Run `[BLOCKER — Verification Gate]`
- **Goal:** Immediately after `S0-01`, execute `backend\myenv\Scripts\python.exe backend\manage.py test tests_api.test_attendance_p0 tests_api.test_attendance_p1` and record real pass/fail results.
- **Definition of Done:** Actual test output recorded; any failures triaged before pilot feature gating; only passing features upgraded from `"tests exist, never executed"` to `"Implemented+tested"`.

### Step 3 — S0-04: `control_plane/registry.py` Cleanup (Duplicates & Unmapped Models) `[BLOCKER — Required to Sell Pilot]`
- **Links to:** `registry.py:59,153` duplicates `hr_policy`; `registry.py:111,162` duplicates `comments_thread`; 17 registered models in `ModelRegistry` return `None` from `get_module_for_model` and fail closed `[Fact]`.
- **Goal:**
  1. Resolve duplicates (`hr_policy` → `CLIENT_CORE_MODELS`; `comments_thread` → `tasks`, while `feed` uses `feed_comment`).
  2. Map all 17 unmapped models (`access_policy`, `email_config`, `country_master`, `state_master`, `city_master`, `pincode_master`, `company_profile`, `site_section_content`, and 9 `showcase_*` models) into `CLIENT_CORE_MODELS` (or `PUBLIC_CMS_MODELS`).
  3. Add CI invariant test: **0 unmapped models** and **0 overlaps** across `PLATFORM_MODELS`, `CLIENT_CORE_MODELS`, and `CLIENT_BUSINESS_MODULES`.
- **Files/Modules:** `backend/control_plane/registry.py`, `backend/tests_api/test_modular_entitlements_audit.py`.
- **Dependencies:** `S0-01`.
- **Effort & Risk:** **S** (1 day) | **Low**.
- **Definition of Done:** 130/130 registered models mapped with 0 duplicates and 0 unmapped models.
- **Rollback Plan:** Revert `registry.py` dictionary.

### Step 4 — S0-02: Enable `ENABLE_TENANT` & `ENFORCE_TENANT_ISOLATION` + Align `SHARED_APPS` `[BLOCKER — Required to Sell Pilot]`
- **Links to:** `backend/config/settings.py:241-243` defaults `ENABLE_TENANT` and `ENFORCE_TENANT_ISOLATION` to `'False'` `[Fact]`.
- **Goal:** Default `ENABLE_TENANT` and `ENFORCE_TENANT_ISOLATION` to `True` in staging/production configs; verify `POPULATE_CONFIG['SHARED_APPS']` (`settings.py:243`) routes shared apps to `'default'` and tenant apps to `tenant.database_name`.
- **Files/Modules:** `backend/config/settings.py:241-243`, `backend/.env.example`, `populate_core/router.py`.
- **Dependencies:** `S0-01`, `S0-04`.
- **Effort & Risk:** **S** (1–2 days) | **Medium** (surfaces any unbound queries).
- **Tests to add:** Unbound query on `Attendance` with `ENFORCE_TENANT_ISOLATION=True` → `TenantDatabaseUnboundError`; bound query → routes to `tenant.database_name`.
- **Definition of Done:** All baseline tests + isolation tests pass with `ENABLE_TENANT=True` and `ENFORCE_TENANT_ISOLATION=True`.
- **Rollback Plan:** Toggle `ENABLE_TENANT=False` in env (single-tenant dev only).

### Step 5 — S0-07: Seat Limit Enforcement with DB Locking (`select_for_update`) `[BLOCKER — Required to Sell Pilot]`
- **Links to:** `control_plane/licensing.py:397-405` checks `count_active_seats(tenant) + seat_increment > lic.seat_limit` without a lock `[Fact]`.
- **Goal:** Wrap seat-consuming operations (`user`/`employee` `create`, `bulk-create`, and `update` reactivating `is_active=True`/`status=1`) in `transaction.atomic(using="default")` with `License.objects.using("default").select_for_update().filter(tenant=tenant).first()`. **Seat Definition (Confirmed):** Count only active employees belonging to that specific organization (`tenant`'s own `User` records in `tracker_<subdomain>`); external/non-org users are excluded.
- **Files/Modules:** `backend/control_plane/licensing.py:397-405`, `backend/control_plane/policy_patch.py:149-159`, `backend/users/services.py`.
- **Dependencies:** `S0-02`.
- **Effort & Risk:** **S** (1–2 days) | **Low-Medium**.
- **Tests to add:** Concurrency test (`seat_limit=5`, `seats_used=4`, 2 concurrent creates → 1 `201`, 1 `403 SEAT_LIMIT_EXCEEDED`); reactivation at limit → `403`.
- **Definition of Done:** Deterministic concurrency test passes with zero over-allocation.
- **Rollback Plan:** Revert `select_for_update()` wrapper.

### Step 6 — S0-05: Enforce `is_model_entitled` in `QueryPlanner`, Export, CSV Import & Jobs `[BLOCKER — Required to Sell Pilot]`
- **Links to:** `QueryPlanner.plan` (`populate_core/query/planner.py:59-103`) resolves `populate_paths` without checking `is_model_entitled` `[Fact]`; `ServerExcelExportView` (`system/export_views.py:136`) passes `model_name="excel_export"` `[Fact]`; CSV import / `JobQueue` entitlement checks are `UNVERIFIED` `[Fact]`.
- **Goal:**
  1. Validate every `rel_path.target_model` in `QueryPlanner.plan` against `is_model_entitled`; reject unsubscribed traversal with `403 MODULE_NOT_SUBSCRIBED`.
  2. Require target `model` in `ServerExcelExportView` and enforce `is_model_entitled` + `PolicyEngine` scope.
  3. Audit/wire CSV import and `JobQueue` handlers to carry tenant context and verify `is_model_entitled` before execution.
- **Files/Modules:** `populate_core/query/planner.py`, `populate_core/pipeline/stages.py`, `backend/system/export_views.py`.
- **Dependencies:** `S0-00`, `S0-02`, `S0-04`.
- **Effort & Risk:** **M** (3–4 days) | **Medium**.
- **Tests to add:**
  - `"module off"` `populate=`: `attendance`-only tenant queries `/api/populate/read/user?populate=payrolls` → `403 MODULE_NOT_SUBSCRIBED`.
  - `"module off"` export: `attendance`-only tenant exports `payroll` → `403 MODULE_NOT_SUBSCRIBED`; exports `attendance` → `200`.
  - `"tier too low"` export: export of higher-tier report on `Standard` → `403 FEATURE_NOT_ENTITLED`.
- **Definition of Done:** Zero cross-module leakage via `populate=`, export, import, or background jobs.
- **Rollback Plan:** Feature-flag strict relation entitlement check in `POPULATE_CONFIG` while fixing any missed core relation.

### Step 7 — S0-06: `License.module_entitlements` + 5-Tier Declarative Guard (`require_feature`) `[BLOCKER — Required to Sell Pilot]`
- **Links to:** `License` (`control_plane/models.py:389-391`) only has flat `plan` and `enabled_modules: list[str]` `[Fact]`.
- **Goal:**
  1. Add `module_entitlements = models.JSONField(default=dict)` to `License`:
     `{ "<module_id>": { "tier": "<tier_id>", "features": ["..."], "limits": {...} } }`.
  2. **Five Tiers (Ordered Rank, Zero Hardcoded `if tier == ...` — No Cherry-Picking):**
     - Ordered tiers: `standard` (1) → `professional` (2) → `scale` (3) → `growth` (4), plus `custom` (**Customization** = full `growth` tier rank + custom add-ons/formulas/SLAs in `module_entitlements[module_id].custom_addons`; **cherry-picking sub-features without `growth` is NOT allowed**).
     - `MODULE_TIER_CATALOG` stores `min_tier` per feature declaratively.
     - `require_feature(context, module_id, feature_key)` checks: (a) module is enabled, (b) `TIER_ORDER[tenant_tier] >= TIER_ORDER[min_tier]` (where `custom` has rank `>= growth`), or (c) `feature_key` is a `custom`-only add-on in `custom_addons`. Raises `403 MODULE_NOT_SUBSCRIBED` or `403 FEATURE_NOT_ENTITLED`.
- **Files/Modules:** `backend/control_plane/models.py`, `backend/control_plane/migrations/`, `backend/control_plane/licensing.py`, `backend/control_plane/license_views.py`, `backend/users/views.py`.
- **Dependencies:** `S0-05`, `S0-07`.
- **Effort & Risk:** **M** (3–4 days) | **Medium**.
- **Tests to add:**
  - `"module off"` → `403 MODULE_NOT_SUBSCRIBED`.
  - `"tier too low"` (all adjacent pairs: `standard` calling `professional`, `professional` calling `scale`, `scale` calling `growth`) → `403 FEATURE_NOT_ENTITLED`.
  - `custom` tier → `growth` features allowed + explicit `features` override allowed; ungranted override → `403 FEATURE_NOT_ENTITLED`.
- **Definition of Done:** `License.module_entitlements` migrated, signed in Ed25519 token, exposed in `UserContextView`, and enforced via `require_feature`.
- **Rollback Plan:** Revert migration / fall back to `enabled_modules` list.

### Step 8 — S0-10: Entitlement-Change Audit Trail + Cache & JWT Propagation `[BLOCKER — Required to Sell Pilot]`
- **Links to:** `backend/config/settings.py:137-159` (`CACHES` uses `RedisCache` when `REDIS_URL` is set, otherwise per-process `LocMemCache`; `settings.py:139-142` enforces `WEB_CONCURRENCY > 1 requires REDIS_URL` `[Fact]`); `deploy/systemd/` contains only retention service/timer, no Gunicorn unit file `[Fact]`.
- **Goal:**
  1. **Cache Prerequisite:** Enforce `REDIS_URL` (shared Redis cache) in staging/production whenever `WEB_CONCURRENCY > 1` (Gunicorn multi-worker). With per-process `LocMemCache`, cross-worker `<1s` invalidation is **impossible**; `RedisCache` is a hard prerequisite for `<1s` propagation.
  2. On every `LicenseEnforcement` mutation (`issue`, `activate`, `upgrade`, `renew`, `suspend`, `revoke`, `deactivate`), atomically call `bump_context_version(tenant.tenant_id)` in shared cache.
  3. Never trust JWT `enabled_modules` claim for authorization; check cached `Tenant`/license version (invalidated on mutation via Redis) so downgrades/suspensions take effect in `<1s` across all workers without waiting for JWT expiry.
  4. Record `before` and `after` diffs of `module_entitlements`, `enabled_modules`, `plan`, and `seat_limit` in `_audit_license_event`.
- **Files/Modules:** `backend/control_plane/licensing.py`, `backend/users/signals.py`, `backend/users/views.py`, `backend/users/authentication.py`, `backend/config/settings.py`.
- **Dependencies:** `S0-06`.
- **Effort & Risk:** **M** (2–3 days) | **Low-Medium**.
- **Tests to add:** Downgrade `["attendance"]` → `[]` with existing JWT → immediate `403 MODULE_NOT_SUBSCRIBED` and fresh `/api/auth/me/context`; `AuditLog` contains `before`/`after` diff.
- **Definition of Done:** Shared Redis cache verified for multi-worker `<1s` propagation + full `before`/`after` audit trail.
- **Rollback Plan:** Lower `CONTEXT_CACHE_TTL_SECONDS` to 5s.

### Step 9 — Pricing-as-Code Stage 0 PR `[BLOCKER — Before Commercial Quotes]`
- **Links to:** `seed_workhub_modules.py` has flat `price_per_user_monthly` with `currency=None` (`F-ATT-010`, `F-PAY-007` `[Fact]`); Blueprint v3 is verified in `docs/research/licensing_strategy_market_research.md` `[Fact]`.
- **Goal:**
  1. Create a single declarative pricing-as-code registry (`backend/control_plane/pricing.py`) matching Blueprint v3 (`docs/research/licensing_strategy_market_research.md`):
     - **Currency:** `INR` (excl. 18% GST), **25-employee base slab** + per-extra-employee rate (`>25`), **₹4,999** one-time setup fee (`₹0` for Hub connector).
     - **5 Tiers:** `standard`, `professional`, `scale`, `growth`, `custom` (noting `assets` omits `growth` and `feed` omits `scale`/`growth` in Blueprint v3).
     - **3 Cycles (`-99` charm pricing):** `30` days (`1.00x`), `180` days (`~10% off`), `365` days (`~20% off`).
     - **Bundles:** 2-module combos (`~12% off`: People Core, Pay & Time, Delivery & Support, Tickets Combined), 3+ module combos (`18%–28% off`), and Hub connector (`20% off`: `₹2,199/mo`, `₹21,499/yr`).
  2. Drive `seed_workhub_modules.py` and `WorkhubModuleCalculator` API directly from `pricing.py`.
  3. Add CI **golden tests** + a **Blueprint v3 mismatch report** comparing `pricing.py` against `docs/research/licensing_strategy_market_research.md` (and flagging `seed_workhub_modules.py` legacy flat rates).
- **Files/Modules:** `backend/control_plane/pricing.py` (new), `backend/control_plane/management/commands/seed_workhub_modules.py`, `backend/tests_api/test_pricing_golden.py` (new).
- **Dependencies:** `S0-06`.
- **Effort & Risk:** **M** (2–3 days) | **Low**.
- **Definition of Done:** Golden tests pass in CI; zero hardcoded prices in views/calculators; 0 mismatches vs Blueprint v3.
- **Rollback Plan:** Revert pricing module.

### Step 10 — Lean S0-03: Safe Dynamic Tenant DB Provisioning & Rollback `[BLOCKER — Required to Sell Pilot]`
- **Links to:** `control_plane/models.py:162` `ProvisioningRun` is a log table only `[Fact]`.
- **Goal (Safe, Lean MVP):**
  1. Validate `tenant_id`, `subdomain`, `database_name` (strict allowlist `^tracker_[a-z0-9_]+$`).
  2. **Pre-flight collision check:** Query `SHOW DATABASES LIKE ...` (or SQLite path check) and **fail early** with `DB_ALREADY_EXISTS` if the database already exists.
  3. Record `db_created_by_run = True` in `ProvisioningRun` only after `CREATE DATABASE` succeeds in this run.
  4. Register alias in `connections.databases`, run `call_command('migrate', database=alias)`, seed initial `Role` (`is_superadmin=True`), default `AccessPolicy`, admin `User` (`must_change_password = True` — **force reset on first login**), `UserLogin`, and `License`. **Never log the admin bootstrap password or store it in `ProvisioningRun`.**
  5. **Safe Rollback:** On failure, `DROP DATABASE` **only if** `db_created_by_run is True` on this `ProvisioningRun` record; clean `connections.databases[alias]`, mark `ProvisioningRun.status = "Failed"`.
  6. Lazy DB hydration in `TenantIsolationMiddleware` (`control_plane/middleware.py:41`) on cache miss.
- **Files/Modules:** `backend/control_plane/provisioning.py` (new), `backend/control_plane/models.py`, `backend/control_plane/services.py`, `backend/control_plane/middleware.py:41`, `backend/users/models.py` / `auth_views` (`must_change_password`).
- **Dependencies:** `S0-02`, `S0-06`, `S0-10`.
- **Effort & Risk:** **M-L** (4–5 days) | **Medium-High**.
- **Tests to add:**
  - Happy path → `ProvisioningRun.status == "Completed"`, `must_change_password == True`, no password in `ProvisioningRun` or logs.
  - **Name-collision test:** Pre-existing DB with same name → fails early (`DB_ALREADY_EXISTS`) and **does NOT drop** the existing DB.
  - Failure mid-migration → drops only the DB created by this run, cleans `connections.databases`, `status == "Failed"`.
- **Definition of Done:** New tenant provisions safely without restart, forces password reset on first login, and never drops pre-existing DBs.
- **Rollback Plan:** Drop failed run DB manually; revert `provisioning.py`.

### Step 11 — S0-08: S3 Prefix Isolation & Per-Tenant Storage Meter `[BLOCKER — Required to Sell Pilot]`
- **Why Pilot Blocker:** `Leave.document = models.CharField(max_length=512, blank=True, null=True)` exists in `backend/attendance/models.py:276` `[Fact]` (leave/regularization attachments exist, and Hub-ingested punches with photos will also require tenant-prefixed storage).
- **Links to:** `retention_worker.py:70-84` (`boto3` purge) and `hardening.py:58-83` (upload ext/size guard) `[Fact]`; Blueprint v3 defines per-tier S3 quotas: **Standard 15 GB**, **Professional 25 GB**, **Scale 50 GB**, **Growth 100 GB** (`docs/research/licensing_strategy_market_research.md:39-42` `[Fact]`).
- **Goal:**
  1. Enforce canonical object key prefix `tenants/<tenant_id>/<module>/<model>/<uuid>_<filename>` in all upload/presign handlers, rejecting path traversal (`..`).
  2. Add `storage_used_bytes` on `Tenant` (or `TenantUsage`), atomically updated on upload/delete/purge and checked against `License.module_entitlements` / tier S3 quota (`15/25/50/100 GB`).
- **Files/Modules:** `backend/control_plane/models.py`, `backend/control_plane/storage.py` (new), `backend/control_plane/hardening.py`, `backend/control_plane/retention_worker.py`, `backend/attendance/`.
- **Dependencies:** `S0-02`, `S0-06`, `S0-03`.
- **Effort & Risk:** **M** (3–4 days) | **Medium**.
- **Tests to add:**
  - Unit: Key builder rejects `../` and enforces `tenants/<tenant_id>/` prefix.
  - Integration: Upload from Tenant A cannot be read/overwritten by Tenant B; upload exceeding tier `storage_limit_bytes` → `403 STORAGE_QUOTA_EXCEEDED`.
- **Definition of Done:** All attendance attachments and future uploads are tenant-prefixed and metered against Blueprint v3 S3 quotas.
- **Rollback Plan:** Disable quota check while keeping strict `tenants/<tenant_id>/` prefixing.

### Step 12 — S0-09: AI-Isolation Flag `[POST-PILOT / Before Stage 10]`
- **Links to:** `contributions/ai_parser.py:34-35` reads global LLM env vars without per-tenant AI opt-in/isolation check `[Fact]`. Blueprint v3 mandates: *"AI-driven `contributions` ingress is restricted to Axinix's internal default tenant (`₹0` external LLM token cost on commercial client tenants)"* (`docs/research/licensing_strategy_market_research.md:14,163` `[Fact]`).
- **Goal:**
  1. Add `ai_enabled` (default `False` for all commercial tenants; `True` only for Axinix internal default tenant or `custom` client-funded AI) and `ai_isolation_mode` (`"disabled" | "internal_only" | "tenant_isolated"`) to `License.module_entitlements` / `Tenant.settings`.
  2. Route all external LLM calls through a central `AIGateway` that checks `ai_enabled`, strips cross-tenant identifiers, and logs token usage per tenant without logging PII.
- **Files/Modules:** `backend/control_plane/ai_gateway.py` (new), `backend/control_plane/licensing.py`, `backend/contributions/ai_parser.py`, `backend/contributions/views.py`.
- **Dependencies:** `S0-06`.
- **Effort & Risk:** **S** (1–2 days) | **Low** (`attendance` pilot does not use AI `[Fact]`).
- **Tests to add:** Commercial tenant (`ai_enabled=False`) calling AI parse endpoint → `403 FEATURE_NOT_ENTITLED`; internal default tenant (`ai_enabled=True`) → calls `AIGateway` with tenant-isolated context.
- **Definition of Done:** Zero external AI calls possible on commercial client tenants unless explicitly enabled.
- **Rollback Plan:** Default `ai_enabled=False` globally.

---

## C. Pilot Module Work (`attendance` inside Stage 0)

### 1. Tier-by-Tier Feature Matrix (`attendance`)

> **Honesty Rule:** All implemented features below remain marked **`tests exist, never executed`** until **Step 2b** runs `test_attendance_p0` and `test_attendance_p1`.  
> **Source of Tier Assignments:** Verified from Blueprint v3 (`docs/research/licensing_strategy_market_research.md:37-43` `[Fact]`). `MODULE_TIER_CATALOG` stores `min_tier` (`standard` / `professional` / `scale` / `growth` / `custom`) declaratively.

| Feature | Current Status | Evidence | Min Tier (Blueprint v3 `[Fact]`) | S3 Quota & Price (25 emp base) | Gating Work Needed |
|---|---|---|---|---|---|
| Web/Mobile Check-In & Out (`Attendance`, `AttendancePunch`) | `tests exist, never executed` | `attendance/services.py:61-80`, `test_attendance_p0.py:202` `[Fact]` | `standard` | 15 GB S3 (`₹2,799/mo`, +₹55/emp) | Module-level gate (`is_model_entitled`). |
| Basic Leave Requests (`Leave`, `LeaveType`, `LeavePolicy`, `LeaveTransaction`) | `tests exist, never executed` | `test_attendance_p1.py:124,339,491` `[Fact]` | `standard` | (incl. in `standard`) | Verify `Leave` cancellation/reversal; keep basic leave in `standard`. |
| Holiday Calendar (`Holiday`) | `tests exist, never executed` | `test_attendance_p1.py:124` `[Fact]` | `standard` | (incl. in `standard`) | Module-level gate. |
| Shift Rosters (`Shift`, `ShiftAssignment`) | `tests exist, never executed` | `attendance/services.py:37-58` `[Fact]` | `professional` | 25 GB S3 (`₹3,899/mo`, +₹75/emp) | Gate `shift` & `shift_assignment` via `require_feature("attendance", "shift_rosters")`. |
| WFH Requests (`WFHRequest`) | `tests exist, never executed` | `attendance/services.py:154-168` `[Fact]` | `professional` | (incl. in `professional`) | Add duplicate/overlap guard; gate via `require_feature("attendance", "wfh")`. |
| Punch Regularization (`Regularization`) | `tests exist, never executed` | `test_attendance_p0.py:296` `[Fact]` | `professional` | (incl. in `professional`) | Gate via `require_feature("attendance", "regularization")`. |
| Multi-Tier Leave Approvals | `tests exist, never executed` | `attendance/services.py` `[Fact]` | `professional` | (incl. in `professional`) | Gate multi-tier approval chain via `require_feature`; single-level approval remains in `standard` so flows never split. |
| Overtime Rules (`AttendancePolicy` OT) | `tests exist, never executed` | `attendance/services.py:77-80` `[Fact]` | `scale` | 50 GB S3 (`₹4,999/mo`, +₹100/emp) | Gate OT rules via `require_feature("attendance", "overtime_rules")`. |
| Comp-Off Requests (`CompOffRequest`) | `tests exist, never executed` | `test_attendance_p1.py:188` `[Fact]` | `scale` | (incl. in `scale`) | Gate `comp_off_request` via `require_feature("attendance", "comp_off")`. |
| Holiday Overrides (`HolidayOverride`) | `Partial` (schema exists; runtime evaluation unverified) | `attendance/02-product-analyst.md:62` `[Fact]` | `scale` | (incl. in `scale`) | Wire runtime evaluation; gate via `require_feature("attendance", "holiday_overrides")`. |
| Monthly Permission Quotas (`PermissionBalance`, `PermissionTransaction`) | `tests exist, never executed` | `test_attendance_p0.py:500` `[Fact]` | `scale` | (incl. in `scale`) | Gate via `require_feature("attendance", "short_permissions")`; verify atomic balance update. |
| Biometric Sync | `Missing` (**Build in Stage 0**) | `F-ATT-005` `[Fact]` | `growth` | 100 GB S3 (`₹6,499/mo`, +₹125/emp) | Build cloud/device push ingestion adapter (`source="biometric"`, `Idempotency-Key`) + gate via `require_feature("attendance", "biometric_sync")`. |
| Geo-Fencing | `Missing` (**Build in Stage 0**) | `F-ATT-005` `[Fact]` | `growth` | (incl. in `growth`) | Build branch geofence config (lat/lng + radius) & server-side distance check on `AttendancePunch`; gate via `require_feature("attendance", "geo_fencing")`. |
| Multi-Branch Attendance Analytics | `Partial` / `Missing` (`UNVERIFIED` per-branch breakdown) | `reports.jsx` `[Fact]` | `growth` | (incl. in `growth`) | Build/verify branch-grouped analytics endpoint/UI; gate via `require_feature("attendance", "branch_analytics")`. |
| Custom Shift/OT Formulas & Textile/Cafe/One School ERP Connector | `Missing` (Stage 0.5 Hub) | `licensing_strategy_market_research.md:43` `[Fact]` | `custom` | Custom Quote | `Growth` + `custom_addons` (no cherry-picking) + Stage 0.5 Hub. |

### 2. Workflow Integrity & Non-Gated Invariants
- **Never Split a Flow Across Tiers:** Submission (`Leave`, `Regularization`, `WFHRequest`) and its approval/cancellation (`pending-approvals.jsx`) must share the same `min_tier`. `Shift` and `ShiftAssignment` must share the same `min_tier`.
- **Never Gate Security, Compliance, or Data Integrity:** `get_policy_scope`, server-side timestamps, `_CLIENT_DERIVED_ATTENDANCE_FIELDS` stripping (`attendance/services.py:8-12`), leave balance/overlap validation, and audit logging are active on all 5 tiers.

### 3. Frontend (Web) & Mobile (`tracker_mobile`) Changes
- **Attendance Home Screen:** Rename the Stage 0 daily attendance landing screen to **"Attendance home"** (an ordinary module screen, distinct from the cross-product **Attendance Hub** in Stage 0.5).
- **Web (`Frontend/src/`):**
  - Wrap `/attendance/*` routes with `<ModuleGuard module="attendance">` (`ModuleGuard.jsx:10` `[Fact]`) and add `feature` prop support reading `license.moduleEntitlements`.
  - Gate cross-module core page leaks: `Frontend/src/pages/messages.jsx:79`, `Frontend/src/pages/Teams.jsx:51`, `Frontend/src/constants/departmentForm.js:8`, `DesignationForm.js:25` `[Fact]`, and Dashboard attendance widgets with `isModuleEnabled('attendance')`.
- **Mobile (`tracker_mobile/lib/`):**
  - Parse `enabled_modules` & `module_entitlements` in `auth_provider.dart` and `navigation_provider.dart:6` `[Fact]`.
  - Guard `attendance_page.dart` against `is_read_only` / tier features; guard FCM deep links in `fcm_service.dart:74,113` `[Fact]` before navigating.

### 4. Downgrade, Expiry & Cancellation Policy (Confirmed)
- **Pre-Expiry Warning:** Surface renewal/expiry warning banners & notifications (14d / 7d / 1d before `expires_at`) via `LicenseEnforcement.serialize_status` (`daysUntilExpiry`, `expiryWarning`) and Frontend/Mobile banners.
- **Immediate Enforcement on Downgrade or Expiry:** Once downgraded or expired, enforcement is **immediate (`403 MODULE_NOT_SUBSCRIBED` / `403 FEATURE_NOT_ENTITLED` / `403 LICENSE_EXPIRED`)** — no read-only grace window bypassing the downgrade. Historical data remains preserved in the tenant DB (governed by `RetentionPolicy`).

### 5. Stage 0 Non-Blocking Design Constraints for the Future Attendance Hub
To ensure the Stage 0 pilot does not block **Stage 0.5 (Attendance Hub)**:
1. **External Identity Mapping:** Design `ExternalIdentityMap` (`tenant`, `source_app`, `external_employee_id`, `workhub_employee_id`) cleanly so `User`/`Employee` does not hardcode external ERP IDs.
2. **Pluggable M2M Auth:** Keep `DualTokenAndBearerAuthentication` extensible for signed service-to-service tokens (`ExternalAppLink` per linked tenant).
3. **Idempotent, Out-of-Order-Safe Punch Ingestion:** Ensure `AttendancePunch` can accept an `idempotency_key` (unique per tenant) and `source` field (`web`, `mobile`, `hub:<app>`) without assuming real-time server clock order.

---

## D. Stage 0.5: Attendance Hub (Cross-Product Integration Layer)

> **Purpose:** The **Attendance Hub** is the cross-product integration layer through which **Textile, Cafe, School**, and future ERPs consume Workhub modules (starting with `attendance`). It is **not** a UI punch/leave screen.

- **Data & Master Ownership (Confirmed — "Duplicable but Synced"):**
  - Employee master (`ExternalIdentityMap`) and historical punch/leave records are **duplicable and kept in sync** between the client ERP (Textile/Cafe/School) and Workhub. On unlink or cancellation, both systems retain their own synced copy with zero lock-in.
- **Generic Tenant-to-Tenant Link Model:**
  - `ExternalAppLink` (in `control_plane`): links `(client_app_tenant_id, client_app_type)` ↔ `(workhub_tenant_id, enabled_hub_modules, signing_secret_hash, status)`, gated by `require_feature("attendance", "hub_connector")`.
  - Per-module contract starting with `attendance`.
- **Versioned Hub API (`/api/hub/v1/...`):**
  - `POST /api/hub/v1/attendance/punches` — idempotent (`Idempotency-Key` + `external_punch_id`), out-of-order-safe (recomputes `Attendance` summary for that date), `source` tagged, photo attachments stored under `tenants/<tenant_id>/hub/attendance/...` (`S0-08`).
  - `POST /api/hub/v1/attendance/employees/sync` — upserts `ExternalIdentityMap` (`external_employee_id ↔ workhub_employee_id`).
  - `GET /api/hub/v1/attendance/summary` — returns processed attendance/leave/LOP summaries back to the client ERP.
- **Failure Modes & Mitigations:**
  - **Client ERP offline:** Queue/batch replay with `Idempotency-Key`; out-of-order punch recomputation prevents corrupt daily totals.
  - **Duplicate or late punches:** Unique constraint on `(tenant, idempotency_key)` returns `200 OK` (idempotent replay) without double-counting.
  - **Version skew:** Strict `/api/hub/v1/` schema versioning + `X-Hub-Contract-Version` header validation.
  - **Tenant unlink / suspension:** Revoking `ExternalAppLink` or suspending `License` immediately rejects `/api/hub/v1/` calls with `403` while preserving historical data.

---

## E. Per-Module Playbook for Stage 1..N (10 Commercial Modules)

> **10 Commercial Modules Alignment:**
> `seed_workhub_modules.py` currently defines **11** entries (`attendance`, `payroll`, `tasks`, `tickets`, `crm`, `billing`, `assets`, `recruitment`, `hr`, `feed`, `contributions` `[Fact]`). We align entitlements, stages, and the CI matrix to the **10 commercial modules**:
> 1. `attendance` (Stage 0)
> 2. `tasks` (Stage 1)
> 3. `tickets` — splits into `internal` / `external` / `combined` modes (Stage 2)
> 4. `hr_recruitment` — combines `hr` + `recruitment` in one stage (Stage 3)
> 5. `payroll` (Stage 4)
> 6. `crm_billing` — combines `crm` + `billing` in one stage (Stage 5)
> 7. `assets` (Stage 6)
> 8. `feed` (Stage 7)
> 9. `contributions` (Stage 8)
> *(Note: With `tickets` sub-modes or `hr_recruitment` + `crm_billing` combined, confirm whether the 10th commercial module slot is `attendance_hub` or `hr`+`recruitment` counted separately in catalog — logged in Founder Decisions.)*
>
> **How `registry.py` and `seed_workhub_modules.py` represent each:**
> - `control_plane/registry.py`: Maps technical model sets (`CLIENT_BUSINESS_MODULES["hr"]`, `["recruitment"]`, `["crm"]`, `["billing"]`, `["tickets_internal"]` / `["tickets_external"]` or `tickets` feature-gated modes) to commercial module keys via a parent commercial module map.
> - `seed_workhub_modules.py`: Seeds the **10 commercial modules** (merging `hr`+`recruitment` → `hr_recruitment` and `crm`+`billing` → `crm_billing`, and configuring `tickets` modes `internal`/`external`/`combined`), driven from `pricing.py`.

### Reusable 8-Point Module Readiness Checklist
1. **Coupling Removal & Bridges** (check `is_model_entitled` before cross-module side effects).
2. **Registry & Catalog Parity** (0 unmapped, 0 duplicates; `seed_workhub_modules.py` matches shipped code).
3. **Security & ABAC** (`get_policy_scope` on every service, `check_permission` defers `None`, strip derived/privileged fields).
4. **5-Tier Flags (`module_entitlements`)** via `MODULE_TIER_CATALOG` + `require_feature`.
5. **Automated Tests** (P0/P1 + 5-tier & adjacent-downgrade CI matrix).
6. **UI & Mobile Gating** (`<ModuleGuard>`, core-page leak checks, mobile nav & FCM deep links).
7. **Data Migration & Backfill** (`migrate_all_tenants` + `License.module_entitlements` backfill).
8. **Knowledge Brain & Docs** (`MODULE_BRAIN.md` + `index.md`).

### Stage 1..N Order
1. **Stage 1 — `tasks` + `saas_billing`:** Fix `F-TASK-001`..`003`, decouple `TaskService → Ticket`, migrate `localStorage` checklists (`F-TASK-005`). Land `saas_billing` (subscription invoices + idempotent payment webhooks driving `LicenseEnforcement`). *(Effort: M-L)*
2. **Stage 2 — `tickets` (`internal` / `external` / `combined`):** Decouple `tickets/services.py:54-55` hard import of `tasks`; implement `internal`, `external`, and `combined` mode gating via `module_entitlements` + `registry.py`. *(Effort: M)*
3. **Stage 3 — `hr_recruitment` (`hr` + `recruitment`):** Combined stage; resolve `hr_policy` mapping; gate public career-board `candidate` creation (`settings.py:283`) by tenant entitlement. *(Effort: M)*
4. **Stage 4 — `payroll`:** Server-side calculation engine (`F-PAY-002`), PDF payslips, `F-PAY-001`/`003` fixes, `Attendance → Payroll` bridge, decouple `billing` tab (`F-PAY-004`). *(Effort: L)*
5. **Stage 5 — `crm_billing` (`crm` + `billing`):** Combined stage; CRM pipeline + Won Opportunity → Quotation bridge + double-entry `ClientLedger` & `PeriodClosure` optional bridges. *(Effort: L)*
6. **Stage 6 — `assets`:** 11 asset models gated & scoped. *(Effort: S-M)*
7. **Stage 7 — `feed`:** Resolve `comments_thread` split with `tasks`; verify `TeamMessage` scoping. *(Effort: S)*
8. **Stage 8 — `contributions`:** Gate AI parser behind `S0-09` `AIGateway`; 6-factor weighting gated. *(Effort: S)*

---

## F. Cross-Stage Items (Migrations, Rollout & CI Matrix)

### 1. `migrate_all_tenants` Runner & 100/500-Tenant Strategy
- Build `manage.py migrate_all_tenants`:
  - Iterates active `Tenant` records in batches (`--batch-size=25`), registers DB alias, runs `migrate --database=<alias>`, and runs **schema drift detection** (`makemigrations --check --dry-run` + per-tenant `django_migrations` parity check against `default`).
  - Records per-tenant duration and logs p50/p95/total timing benchmarks at **100** and **500** tenants (flagging when parallel worker execution is needed).
  - Supports `--canary` (first 2–3 tenants) and `--resume-from` on failure.

### 2. Existing Live Data Migration into Per-Tenant DBs
- For existing single-DB (`default`) live data:
  1. Export/dump tenant-scoped tables (excluding `SHARED_APPS`) into the newly provisioned `tracker_<subdomain>` DB via a deterministic `migrate_default_to_tenant` command with row-count and checksum verification.
  2. Verify FK integrity (`users.User` IDs match `UserLogin.user_id`), backfill `License.module_entitlements`, switch `Tenant.status = "Active"`, and keep `default` snapshot read-only as rollback fallback for 7 days.

### 3. CI Module / 5-Tier Toggle Matrix
Parameterized CI matrix running on every PR touching `control_plane`, `populate_core`, or any module:
- **Module-off:** `enabled_modules = []` → `403 MODULE_NOT_SUBSCRIBED` on module endpoints, exports, and `populate=` traversal.
- **All 5 Tiers:** `standard`, `professional`, `scale`, `growth`, `custom` (with & without feature overrides).
- **Every Adjacent Downgrade:** `custom → growth`, `growth → scale`, `scale → professional`, `professional → standard`, plus `standard → module off`, asserting immediate `403` even with an existing JWT.
- **Pre-Expiry Warning + Immediate Downgrade:** Test `daysUntilExpiry` warning payload before `expires_at`; test immediate `403` on expiry and on every adjacent downgrade (`custom → growth`, `growth → scale`, `scale → professional`, `professional → standard`, `standard → module off`) even with an existing JWT.

---

## G. Roadmap, Critical Path, First 2 Weeks & Founder Decisions

### 1. Stage-by-Stage Roadmap Table (1 Dev + AI Agent, Sequential)

| Stage | Scope | Exit Criteria | Realistic Effort | Blocking Dependencies |
|---|---|---|---|---|
| **Stage 0** | `S0-00` → `S0-01` → Step 2b → `S0-04` → `S0-02` → `S0-07` → `S0-05` → `S0-06` → `S0-10` → Pricing PR → Lean `S0-03` → `S0-08` + **`attendance`** Pilot (incl. `Growth` Geo-fencing & Biometric sync + Web/Mobile + 5-Tier CI Matrix) | `AllowAny` fixed; `test_attendance_p0/p1` executed & green; `ENABLE_TENANT=True`; Redis cache verified for multi-worker; 0 unmapped models; 5-tier + immediate adjacent-downgrade matrix passes; safe provisioning + collision test; S3 prefix/meter live; `Growth` Geo-fencing & Biometric sync built & tier-gated; Attendance home & core leaks fixed. | **7–8 weeks** | Redis (`REDIS_URL`). |
| **Stage 0.5** | **Attendance Hub** (`/api/hub/v1/...`, `ExternalAppLink`, `ExternalIdentityMap`, M2M auth, idempotent punch ingestion) | Textile/Cafe/School ERP can sync employees, push out-of-order punches idempotently, and pull summaries. | **1.5–2 weeks** | Stage 0 + Hub founder decisions. |
| **Stage 1** | **`tasks`** + **`saas_billing`** + `S0-09` (AI Isolation) | `tasks` decoupled & passing 5-tier matrix; `saas_billing` webhooks live; `AIGateway` built. | **3–4 weeks** | Stage 0. |
| **Stage 2** | **`tickets`** (`internal` / `external` / `combined`) | Mode-gated ticketing standalone without `tasks`; CI matrix green. | **2 weeks** | Stage 1. |
| **Stage 3** | **`hr_recruitment`** (`hr` + `recruitment`) | Combined HR/ATS passing 5-tier matrix; public career board tenant-entitled. | **2–3 weeks** | Stage 0. |
| **Stage 4** | **`payroll`** | Server calculation engine (`F-PAY-002`), PDF payslips, `Attendance→Payroll` bridge. | **4–5 weeks** | Stage 0 + Stage 3. |
| **Stage 5** | **`crm_billing`** (`crm` + `billing`) | CRM pipeline + double-entry billing & `PeriodClosure` bridges. | **3–4 weeks** | Stage 0. |
| **Stage 6–8** | **`assets`** (1.5w) → **`feed`** (1w) → **`contributions`** (1w) | Each passes 8-point checklist & 5-tier CI matrix. | **3.5 weeks** | Stage 0 (+ `S0-09` for Stage 8). |

### 2. Stage 0 Critical Path
`S0-00` → `S0-01` → **Step 2b (Run Attendance Tests)** → `S0-04` → `S0-02` → `S0-07` → `S0-05` → `S0-06` → `S0-10` → **Pricing-as-Code PR** → **Lean `S0-03`** → `S0-08` → **Pilot Attendance Backend/Web/Mobile + 5-Tier CI Matrix**.

### 3. First 2 Weeks — Sequential PR Execution List
- **PR 1 (`S0-00`):** Remove `AllowAny` on `ExcelExportView` (`populate_core/views_export.py:26`) + `401` test.
- **PR 2 (`S0-01` + Step 2b):** Fix `SecurityViolationError` import in `populate_core/router.py:4`; run `test_licensing_and_isolation`, `test_attendance_p0`, `test_attendance_p1`, and record real results.
- **PR 3 (`S0-04`):** Clean `registry.py` (resolve `hr_policy` & `comments_thread`, map 17 unmapped models) + CI invariant test.
- **PR 4 (`S0-02`):** Enable `ENABLE_TENANT=True` & `ENFORCE_TENANT_ISOLATION=True` + fail-closed router tests.
- **PR 5 (`S0-07`):** Seat-limit `select_for_update()` lock + concurrency test.
- **PR 6 (`S0-05`):** `is_model_entitled` in `QueryPlanner.plan`, `ServerExcelExportView`, CSV import & `JobQueue` + `populate=`/export bypass tests.

---

## H. Confirmed Founder Decisions & Remaining Clarification

### Confirmed Decisions (Locked into Plan)
1. **Attendance `Growth` Tier Scope:** Build `Biometric sync` and `Geo-fencing` in Stage 0; provision and gate features strictly by the tier the customer chooses.
2. **Seat Definition:** Count only active employees belonging to that particular organization (`tracker_<subdomain>`); external/other-org users are excluded.
3. **Downgrade & Cancel Policy:** Show pre-expiry warning before plan expiration; enforce downgrade/expiry **immediately** (`403`) with historical data preserved.
4. **Customization Cherry-Picking (`§6.2`):** **Not allowed.** `Customization` (`custom`) = full `Growth` + custom add-ons/SLAs.
5. **Attendance Hub Ownership & Cancellation:** **Duplicable but Synced** — both client ERP and Workhub maintain synced copies.

### One Minor Clarification Before Stage 0.5
- **Hub Connector Tier Placement:** Blueprint v3 lists the Hub connector under `Customization` (`§3.1`) and as a `20% Cross-Product Connector Discount` (`₹2,199/mo`, `₹0` setup, `§5`). We will gate it behind `require_feature("attendance", "hub_connector")` so changing its `min_tier` (`custom` vs `standard` add-on) is a 1-line `MODULE_TIER_CATALOG` config change.

---

## I. Assumptions & `UNVERIFIED` Items
- **Assumptions:** `Axinix-Core` (`populate_core`) can be patched and pinned in `backend/requirements.txt`; MySQL is production DB; Redis (`REDIS_URL`) will be provisioned in staging/prod for multi-worker Gunicorn.
- **`UNVERIFIED` Items:** (1) Actual runtime results of `test_attendance_p0/p1` (blocked by `S0-01`); (2) Live MySQL `AccessPolicy` rows for `attendance`; (3) Gunicorn worker count in production (no Gunicorn unit file in `deploy/systemd/` `[Fact]`); (4) `populate_core` CSV import / `JobQueue` internal handlers; (5) `tracker_mobile` Flutter build/test execution.
