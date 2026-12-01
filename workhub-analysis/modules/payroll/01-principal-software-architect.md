# Payroll Module — Role 1: Principal Software Architect

**Module:** `payroll`  
**Role:** Principal Software Architect (*Is it built soundly, and can it be sold and run module by module?*)  
**Date:** 2026-12-01  
**Confidence:** Medium (full backend/frontend/mobile source code verified `[V]`; live MySQL `access_policies` rows and runtime API responses `Not verified — additional investigation required`)

---

## 1. Module Dependencies (Both Directions)

> Per run rules, dependencies are listed only; other modules are not analyzed here.

### 1.1 Inbound Dependencies (What Payroll Needs)
| Dependency | Type | Classification (1–5) | Data / Function Needed | Behavior if Absent | Evidence |
|---|---|---|---|---|---|
| `users` (`User`, `Department`, `Client`, `ProjectType`) | Platform Core | 1 · Mandatory platform infrastructure | Employee identity (`AUTH_USER_MODEL`), department (`Payroll.department`), client & project type (`Expense.client`, `Expense.project_type`) | Broken (FKs fail) | `[V] backend/payroll/models.py:17,215,386,391` |
| `populate_core` (`BaseService`, `ModelRegistry`, `PolicyEngine`) | Platform Core | 1 · Mandatory platform infrastructure | Model/service registration, 10-stage CRUD/policy/audit pipeline | Broken (no custom API routes exist) | `[V] backend/payroll/models.py:4`, `[V] backend/config/urls.py:17-18` |
| `control_plane` (`policy_patch`, `registry`, `licensing`) | Platform Core | 1 · Mandatory platform infrastructure | Tenant binding, license validity, `payroll` module entitlement gate | Broken | `[V] backend/control_plane/policy_patch.py:195`, `[V] backend/control_plane/registry.py:79-84` |
| `attendance` | Commercial Module | Declared `2 · Mandatory commercial module dependency` in catalog (`prerequisites: ["attendance"]`), **0 ORM/code usage in `backend/payroll/`** | `Payroll.working_days`, `present_days`, `lop_days`, `leave_days`, `overtime_hours` fields exist, but **no import or query on `attendance` exists** | Backend works independently (because unlinked); catalog blocks standalone purchase | `[V] backend/control_plane/management/commands/seed_workhub_modules.py:48`, `[V] backend/payroll/services.py` |
| `billing` (`period_closures`) | Commercial Module | Misplaced UI dependency inside `/payroll` | `PeriodClosuresTab` in `PayrollPage` calls `/populate/read/period_closures` (`billing` module) | **Broken (`HTTP 403 MODULE_NOT_SUBSCRIBED`)** when `billing` is not purchased | `[V] Frontend/src/pages/payroll/index.jsx:16`, `[V] Frontend/src/components/payroll/PeriodClosuresTab.jsx:60`, `[V] backend/control_plane/registry.py:101` |

### 1.2 Outbound Dependencies (What Other Modules Need From Payroll)
| Consumer Module | Data / Contract Referenced | Evidence |
|---|---|---|
| `billing` | `PeriodClosure.modules` help text lists `"payroll"` as a lockable module | `[V] backend/billing/models.py:388` |
| `hr` | `HR` module/entity choice enum references `"Payroll"` | `[V] backend/hr/models.py` |
| `Frontend` reports | `PayrollSubmissionReport.jsx` reads `payrolls` (`leaveDays`, `grossSalary`, `netSalary`) | `[V] Frontend/src/components/reports/PayrollSubmissionReport.jsx:209` |

---

## 2. Technical Architecture Analysis (Four-Bucket Decision Breakdown)

### Facts `[V]` `[D]`
- **Unified Populate Pipeline**: All 4 Payroll models (`SalaryStructure`, `PayrollRun`, `Payroll`, `Expense`) are registered via `@register_model` and served through `/api/populate/:action/:model`. Zero custom Django views or URL routes exist in `backend/payroll/`. `[V] backend/payroll/models.py`, `[V] backend/config/urls.py`
- **No Backend Calculation Engine**: `PayrollRunService` (`services.py:88-151`) and `PayrollService` (`services.py:158-235`) only validate status transitions and freeze 8 fields on `Payroll`. There is **no** server-side calculation engine to compute `gross_salary`, `net_salary`, PF, ESI, PT, TDS, overtime pay, or generate `Payroll` rows from `PayrollRun` + `SalaryStructure` + `Attendance`. `[V] backend/payroll/services.py`
- **Broken Email Payslip Route**: `PayrollService.emailPayslip` (`Frontend/src/services/domainServices.js:75`) calls `POST /config/payroll/email-payslip/${payrollId}`, which does not exist in `backend/config/urls.py`. `[V] Frontend/src/services/domainServices.js:74-77`, `[V] backend/config/urls.py`
- **Catalog Claims vs. Code**: `seed_workhub_modules.py:39-46` advertises `"One-click automated monthly payroll calculation"`, `"Statutory PF, ESI, TDS, and Professional Tax compliance"`, `"Password-protected encrypted PDF payslip generation"`, and `"Direct bank disbursement salary text/excel file export"`. None of these 4 exist in `backend/payroll/`. `[V] backend/control_plane/management/commands/seed_workhub_modules.py:39-46`

### Interpretations `[I]`
- `[I]` Reasonable reading: `backend/payroll/` was migrated from Node.js (`Backend/src/services/business/payrollEngine.js` referenced in `knowledge_brain/Payroll/MODULE_BRAIN.md:44`), and the Django service layer ported the schema and state-transition guards without porting the actual payroll computation engine, PDF generator, or email endpoint.

### Unverifiable Intentions
- Why `PayrollRun` stores `employee_ids` and `payroll_ids` as `JSONField` arrays alongside a `Payroll.payroll_run` FK is not documented. `Not verified — additional investigation required.`
- Runtime `AccessPolicy` rows in MySQL for `salary_structure`, `payroll_run`, `payroll`, and `expense` are `Not verified — additional investigation required.`

### Problems & Risks
1. **Employee-to-Employee Salary & Payslip Data Leak (`F-PAY-001`, P0)**: `SalaryStructureService.get_policy_scope` (`services.py:34`), `PayrollService.get_policy_scope` (`services.py:176`), and `ExpenseService.get_policy_scope` (`services.py:262`) check `PolicyEngine.has_capability(context, "<model>.read")`. Because `has_capability("<model>.read")` returns `True` for any role with `"read"` in its `AccessPolicy` (including regular employees viewing their own payslips), any employee with `read` access receives `Q(status=1)` — exposing **every employee's salary structure, payslips, and expenses**.
2. **Missing Payroll Calculation Engine & Client-Writable Financials (`F-PAY-002`, P0)**: `PayrollService.before_create` allows callers to supply `gross_salary`, `net_salary`, `earned_breakdown`, `deduction_breakdown`, and `payroll_status: "Approved"`/`"Paid"` directly; `PayrollRun` has no computation engine.
3. **Incomplete Freeze & State Guards (`F-PAY-003`, P1)**: `PayrollService.before_update` does not enforce forward-only state transitions on `Payroll.payroll_status` (allowing `Paid` -> `Draft` to unfreeze!), and omits `leave_days`, `overtime_hours`, `pf_employer_contribution`, `esi_employer_contribution` from `frozen_fields`.

---

## 3. Database & Data Lineage Analysis

| Entity.field | Origin | Created by | Owning Module | Consumers | Copied or Referenced | Who Can Modify | On Source Change / Delete | History / Audit |
|---|---|---|---|---|---|---|---|---|
| `SalaryStructure.ctc`, `earnings`, `deductions` | Manual | HR/Finance | `payroll` | `Payroll.salary_structure` (FK) | Referenced (`SET_NULL`) | HR/Finance; `version` auto-increments & closes prior `effective_to` `[V] services.py:57-70` | Immutable `employee`, `version`, `effective_from` `[V] services.py:77` | Versioned rows + `populate_core` audit |
| `Payroll.gross_salary`, `net_salary`, `earned_breakdown`, `deduction_breakdown` | Intended: Derived; Actual: Client-supplied `[V]` | Client payload (no backend calc) | `payroll` | `MyPayslipsTab`, `PayrollSubmissionReport`, Mobile `payroll_page.dart` | Snapshot | Creator before `Approved`; partially frozen post-`Approved` `[V] services.py:215-222` | Unprotected against `Paid` -> `Draft` rollback `[V]` | `populate_core` audit |
| `Payroll.working_days`, `present_days`, `lop_days`, `leave_days` | Intended: Synced from `attendance`; Actual: Default `0.0` / manual `[V]` | Manual / unlinked | `payroll` (intended consumer of `attendance`) | `Payroll`, `PayrollSubmissionReport` | Snapshot | Creator | Not synced on `Attendance`/`Leave` changes (`F-ATT-015`) | `populate_core` audit |
| `Expense.day_total`, `expense_period` | Derived | `ExpenseService.before_create` / `before_update` | `payroll` | `travel-expenses` UI | Derived from `expenses` JSON | Employee (create), Approver (status) | Recomputed on `expenses` update `[V] services.py:322-325` | `populate_core` audit |

```mermaid
flowchart LR
    U[users.User / Department / Client] --> SS[payroll.SalaryStructure]
    U --> PR[payroll.PayrollRun]
    U --> EXP[payroll.Expense]
    SS -->|FK: salary_structure| PAY[payroll.Payroll]
    PR -->|FK: payroll_run| PAY
    ATT[attendance.Attendance & Leave] -.->|Intended; NOT wired in code| PAY
    PAY --> RPT[PayrollSubmissionReport / Payslip UI]
```

---

## 4. API & Service Analysis

| Model (`@register_model`) | Service (`@register_service`) | `check_permission` | `get_policy_scope` | Lifecycle Hooks | Notes |
|---|---|---|---|---|---|
| `salary_structure` | `SalaryStructureService` | `None` (defers to `PolicyEngine`) | `salary_structure.read` or `.all` -> `Q(status=1)` (**leak!**) | `before_create`, `before_update` | Auto-versions & closes prior open `effective_to`; blocks mutating 4 fields `[V] services.py:16-81` |
| `payroll_run` | `PayrollRunService` | `None` | `Q(status=1)` (unscoped!) | `before_create`, `before_update` | Blocks duplicate `Approved`/`Paid` month-year; enforces `valid_transitions`; **no computation** `[V] services.py:88-151` |
| `payroll` | `PayrollService` | `None` | `payroll.read` or `.all` -> `Q(status=1)` (**leak!**) | `before_create`, `before_update` | Unique `(employee, month, year)`; partial freeze post-`Approved`; **no status transition guard** `[V] services.py:158-234` |
| `expense` | `ExpenseService` | `create` -> `True`; else `None` | `expense.read` or `.all` -> `Q(status=1)` (**leak!**) | `before_create`, `before_update` | Auto-computes `day_total` & `expense_period` `[V] services.py:241-327` |

---

## 5. Independent Purchasing Assessment (Scenarios a–e)

| Scenario | Backend Behavior `[V]` | Frontend Behavior `[V]` | Verdict |
|---|---|---|---|
| **(a) `payroll` alone** | `control_plane/policy_patch.py:195` allows the 4 `payroll` models + `CLIENT_CORE_MODELS`. Catalog declares `prerequisites: ["attendance"]` (`seed_workhub_modules.py:48`), though backend has no hard dependency on `attendance`. | **Degraded**: `Period Closures` tab in `PayrollPage` calls `period_closures` (`billing` module -> `403 MODULE_NOT_SUBSCRIBED`); `emailPayslip` calls non-existent `/config/payroll/email-payslip/:id` (`404`). | Backend: **Pass**; Frontend: **Degraded** |
| **(b) `payroll` + `attendance`** | Works for CRUD; no automated data flow from `attendance` to `payroll`. | Same `403` on `Period Closures` without `billing`. | Partial |
| **(c) Full platform** | All models entitled. | `emailPayslip` still `404`; `PayrollRun` has no computation engine. | Incomplete |
| **(d) Full platform, then `payroll` expires** | `policy_patch.py:195` immediately blocks all 4 `payroll` models with `403 MODULE_NOT_SUBSCRIBED`. | UI fails on API calls. | Backend gating: **Pass** |
| **(e) `payroll` alone, then `attendance` bought later** | `attendance` unlocks; no sync/back-fill exists to populate `Payroll.working_days`/`leave_days` from `attendance`. | Manual entry only. | **Undefined** |

---

## 6. Security & Permission Assessment

1. **Critical Horizontal Data Leak (`F-PAY-001`, P0)**: `SalaryStructureService`, `PayrollService`, and `ExpenseService` check `PolicyEngine.has_capability(context, "<model>.read")` in `get_policy_scope` and return `Q(status=1)` (org-wide!). Any employee with `read` permission in `AccessPolicy` can read all colleagues' CTCs, payslips, and expenses. `[V] services.py:34,176,262`
2. **Client-Supplied `payroll_status` & Financials on Create (`F-PAY-002`, P0)**: `PayrollService.before_create` uses `data.get("payroll_status", "Draft")` without stripping `"Approved"`/`"Paid"` or computing figures server-side. `[V] services.py:209`
3. **`Payroll.before_update` Status Rollback (`F-PAY-003`, P1)**: No `valid_transitions` check on `Payroll.payroll_status`, allowing `Paid` -> `Draft` to bypass `frozen_fields`. `[V] services.py:215-234`
4. **`SalaryStructureService.before_create` Missing Employee Authorization**: Does not verify caller has `salary_structure.create` capability before closing another employee's `SalaryStructure` (relies on `AccessPolicy`). `[V] services.py:40-73`

---

## 7. Integration & Failure Scenarios

| Integration / Hook | Trigger | Failure / Edge Case | What Happens in Code `[V]` | What User Sees |
|---|---|---|---|---|
| `PayrollPage` -> `period_closures` | Opening `Period Closures` tab | `billing` module not subscribed | `403 MODULE_NOT_SUBSCRIBED`; `updatePeriodClosure` also uses `POST` instead of `PUT` (`domainServices.js:71`) | Error / broken tab |
| `PayrollService.emailPayslip` | Clicking Email Payslip | Endpoint `/config/payroll/email-payslip/:id` missing in `config/urls.py` | `404 Not Found` | Failed email action |
| `PayrollRun` -> `Payroll` generation | Creating/computing a `PayrollRun` | No backend calculation hook exists | Only saves `PayrollRun` status; no payslips generated or PF/ESI/TDS computed | Empty or uncalculated run |
| `SalaryStructureService.before_create` | Creating new version for employee | Concurrent creates | No `transaction.atomic()` or `select_for_update()` around version increment & `latest.save()` (`services.py:58-70`) | Duplicate `version` numbers |

---

## 8. Findings (Role 1 — Principal Software Architect)

### F-PAY-001: Org-Wide Salary, Payslip, and Expense Read Leak via `.read` Capability Check
Category: Security/permission issue        Priority: P0
1. Discovered: `SalaryStructureService.get_policy_scope` (`services.py:34`), `PayrollService.get_policy_scope` (`services.py:176`), and `ExpenseService.get_policy_scope` (`services.py:262`) grant `Q(status=1)` whenever `PolicyEngine.has_capability(context, "<model>.read")` is `True`.
2. Why it is a problem: `PolicyEngine.has_capability` returns `True` for any role with `"read"` in `AccessPolicy` (including standard employees viewing their own payslips), exposing all employees' CTCs, payslips, and expenses.
3. Who is affected: All tenant organizations and employees.
4. If unresolved: Severe confidential compensation & PII breach.
5. Evidence: `[V] backend/payroll/services.py:34,176,262`
6. Recommended solution: Check only `<model>.all` (never `<model>.read`) for org-wide scope, matching the pattern established in `AttendanceService`.
7. Expected impact: Strictly isolates employees to their own compensation and expense records.
8. Implementation complexity: S.
9. Priority rationale: P0 — confidential salary data leak.
Status: open

### F-PAY-002: Missing Backend Payroll Computation Engine & Client-Writable Payslip Financials
Category: Critical architectural issue        Priority: P0
1. Discovered: `backend/payroll/services.py` has no computation engine to derive `Payroll` records from `PayrollRun` + `SalaryStructure` + `Attendance`, and `PayrollService.before_create` accepts client-supplied `gross_salary`, `net_salary`, `earned_breakdown`, `deduction_breakdown`, and `payroll_status`.
2. Why it is a problem: Payroll totals and statutory deductions (PF, ESI, PT, TDS) are not computed server-side, and a caller can create an already-`Approved`/`Paid` payslip with arbitrary amounts.
3. Who is affected: Finance/HR teams and employees.
4. If unresolved: Payroll module cannot perform its core job-to-be-done; financial tampering risk.
5. Evidence: `[V] backend/payroll/services.py:88-211`, `[V] backend/control_plane/management/commands/seed_workhub_modules.py:39-46`
6. Recommended solution: Implement deterministic server-side payroll calculation inside `PayrollRunService` / `PayrollService`, force `payroll_status="Draft"` on create, and compute/lock financial fields server-side.
7. Expected impact: Delivers authoritative, tamper-proof payroll processing.
8. Implementation complexity: XL (statutory rules + Attendance integration + PDF export).
9. Priority rationale: P0 — core module capability absent & financial integrity risk.
Status: open

### F-PAY-003: Incomplete Freeze & State Transition Guards on `Payroll` and `SalaryStructure` Concurrency
Category: Data integrity issue        Priority: P1
1. Discovered: `PayrollService.before_update` (`services.py:215-234`) lacks a state transition map (allowing `Paid` -> `Draft` rollback) and omits `leave_days`, `overtime_hours`, `pf_employer_contribution`, `esi_employer_contribution` from `frozen_fields`. `SalaryStructureService.before_create` (`services.py:58-70`) increments `version` without `transaction.atomic()`/`select_for_update()`.
2. Why it is a problem: Approved/paid payslips can be unfrozen by rolling back status, and concurrent salary revisions can collide on `version`.
3. Who is affected: Finance/HR admins and auditors.
4. If unresolved: Post-approval payslip tampering and version collisions.
5. Evidence: `[V] backend/payroll/services.py:58-70,215-234`
6. Recommended solution: Enforce `valid_transitions` on `Payroll.payroll_status`, freeze all financial/attendance snapshot fields post-`Approved`, and wrap `SalaryStructure` versioning in `transaction.atomic()` + `select_for_update()`.
7. Expected impact: Immutable financial ledger post-approval.
8. Implementation complexity: S.
9. Priority rationale: P1 — financial audit integrity.
Status: open

### F-PAY-004: Misplaced `billing` (`period_closures`) Tab & Broken `/config/payroll/email-payslip` Endpoint
Category: Integration issue        Priority: P1
1. Discovered: `PayrollPage` (`Frontend/src/pages/payroll/index.jsx:16`) embeds `PeriodClosuresTab` (`period_closures`, which belongs to `billing`), `domainServices.js:71` uses `POST` instead of `PUT` for `updatePeriodClosure`, and `domainServices.js:75` calls non-existent `POST /config/payroll/email-payslip/:id`.
2. Why it is a problem: Standalone `payroll` buyers hit `403 MODULE_NOT_SUBSCRIBED` on `Period Closures`, and Email Payslip returns `404`.
3. Who is affected: Standalone Payroll buyers and Finance admins.
4. If unresolved: Broken UI actions and failed standalone module experience.
5. Evidence: `[V] Frontend/src/pages/payroll/index.jsx:16`, `[V] Frontend/src/services/domainServices.js:70-77`, `[V] backend/config/urls.py`
6. Recommended solution: Gate `Period Closures` on `billing` entitlement (or move to `billing`), fix `PUT` method, and implement or remove `emailPayslip`.
7. Expected impact: Clean standalone `payroll` boundary and zero 404/403 traps.
8. Implementation complexity: M.
9. Priority rationale: P1 — breaks standalone purchasing & core payslip action.
Status: open
