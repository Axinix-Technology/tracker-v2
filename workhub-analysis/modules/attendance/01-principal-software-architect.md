# Attendance Module — Role 1: Principal Software Architect

**Module:** `attendance`  
**Role:** Principal Software Architect (*Is it built soundly, and can it be sold and run module by module?*)  
**Date:** 2026-12-01  
**Confidence:** Medium (full backend/frontend/mobile source code verified `[V]`; runtime MySQL `AccessPolicy` rows and live API responses `Not verified — additional investigation required`)

---

## 1. Module Dependencies (Both Directions)

> Per run rules, dependencies are listed only; other modules are not analyzed here.

### 1.1 Inbound Dependencies (What Attendance Needs)
| Dependency | Type | Classification (1–5) | Data / Function Needed | Behavior if Absent | Evidence |
|---|---|---|---|---|---|
| `users` (`User`, `Department`, `Role`, `Designation`) | Platform Core | 1 · Mandatory platform infrastructure | Employee identity (`AUTH_USER_MODEL`), department/role/designation targeting for `LeavePolicy`, `Leave`, `Regularization`, `WFHRequest`, `CompOffRequest` | Broken (FKs fail) | `[V] backend/attendance/models.py::ShiftAssignment.employeeId, LeavePolicy.applicable_roles` |
| `populate_core` (`BaseService`, `ModelRegistry`, `PolicyEngine`) | Platform Core | 1 · Mandatory platform infrastructure | Model/service registration, 10-stage CRUD/policy/audit pipeline | Broken (no API routes exist outside `populate_core`) | `[V] backend/attendance/models.py:3`, `[V] backend/config/urls.py:17-18` |
| `control_plane` (`policy_patch`, `registry`, `licensing`) | Platform Core | 1 · Mandatory platform infrastructure | Tenant binding, license validity, `attendance` module entitlement gate | Broken (no multi-tenant isolation or entitlement gate) | `[V] backend/control_plane/policy_patch.py:138-209`, `[V] backend/control_plane/registry.py:62-78` |
| `payroll` (`expenses`) | Commercial Module | Misplaced UI dependency (should not be in `/attendance/`) | `/attendance/travel-expenses` queries `/populate/read/expenses` and `/populate/create/expenses` | **Broken (`HTTP 403 MODULE_NOT_SUBSCRIBED`)** when `payroll` is not purchased | `[V] Frontend/src/pages/attendance/travel-expenses/index.jsx:86,147` |
| `tasks` (`daily_activities`, `task_types`) | Commercial Module | Misplaced UI dependency (should not be in `/attendance/`) | `/attendance/dailyTracker` queries `daily_activities` and `task_types` | **Broken (`HTTP 403 MODULE_NOT_SUBSCRIBED`)** when `tasks` is not purchased | `[V] Frontend/src/pages/attendance/dailyTracker/index.jsx:100,121` |
| `tickets` & `operational_events` | Commercial Module / Orphan | Broken UI dependency | `/attendance/operational-events/[id]` queries `operational_events` (non-existent in backend) and populates `taskId`, `ticketId` | **Broken** (backend model missing) | `[V] Frontend/src/pages/attendance/operational-events/[id].jsx:39-45` |

### 1.2 Outbound Dependencies (What Other Modules Need From Attendance)
| Consumer Module | Data / Contract Referenced | Evidence |
|---|---|---|
| `payroll` | Declared `"prerequisites": ["attendance"]` in module catalog; `Payroll.leave_days` field exists (no direct ORM import/query on `attendance` observed in `backend/payroll/*.py`) | `[V] backend/control_plane/management/commands/seed_workhub_modules.py:48`, `[V] backend/payroll/models.py:241` |
| `billing` | `PeriodClosure.modules` help text lists `"attendance"` as a lockable module | `[V] backend/billing/models.py:388` |
| `hr` | Module/entity choice enum includes `"Attendance"` | `[V] backend/hr/models.py:193` |
| `system` / `control_plane` | Navigation mapping (`"attendance": "attendance"`) and catalog seeding (`module_id: "attendance"`) | `[V] backend/control_plane/management/commands/seed_workhub_modules.py:16-31` |

---

## 2. Technical Architecture Analysis (Four-Bucket Decision Breakdown)

### Facts `[V]` `[D]`
- **Unified Populate Pipeline**: All 15 Attendance models are registered via `@register_model` and served exclusively through `/api/populate/:action/:model` (`backend/config/urls.py:17-18`). Zero custom Django views or URL routes exist in `backend/attendance/`. `[V] backend/attendance/models.py`, `[V] backend/config/urls.py`
- **Service Hook Coverage**: 8 of 15 models have `@register_service` classes (`AttendanceService`, `LeaveService`, `RegularizationService`, `CompOffService`, `WFHService`, `PermissionTransactionService`, `PermissionBalanceService`, `HolidayOverrideService`). The other 7 models (`Shift`, `ShiftAssignment`, `AttendancePolicy`, `Holiday`, `LeaveType`, `LeavePolicy`, `LeaveTransaction`) have no custom service hooks in `backend/attendance/services.py`. `[V] backend/attendance/services.py`
- **Documentation vs. Code Contradiction**: `knowledge_brain/Attendance/MODULE_BRAIN.md:7-12` states a "Core Architectural Invariant: Strict Policy-Driven Execution" with resolution precedence `AttendancePolicy -> Shift -> GeneralSettings -> REJECT` and zero hardcoded thresholds. In `backend/attendance/services.py`, `AttendancePolicy` and `Shift` are never imported or queried, and `PermissionTransactionService.after_create` hardcodes `"granted_hours": 2.0` (`services.py:235`). `[D] knowledge_brain/Attendance/MODULE_BRAIN.md#L7-L12` vs `[V] backend/attendance/services.py:235`
- **Catalog Claims vs. Code**: `seed_workhub_modules.py:17-29` and `seed_website_data.py:286-300` advertise `"Biometric hardware & cloud fingerprint sync"` and `"Geofenced mobile punch with live selfie verification"`. Neither biometric sync, geofence radius validation, nor selfie storage exists in `backend/attendance/models.py` or `services.py`. `[V] backend/attendance/models.py`, `[V] backend/control_plane/management/commands/seed_workhub_modules.py:23-24`

### Interpretations `[I]`
- `[I]` Reasonable reading: `backend/attendance/` was migrated from an earlier Node.js/MongoDB codebase (evidenced by camelCase model fields like `employeeId`, `startDate`, `endDate`, `requestedCheckIn`, frontend references to `_id`, `punches[]`, and `operational_events` which still appear in `Frontend/src/pages/attendance/` and `tracker_mobile/lib/pages/attendance/attendance_page.dart`).

### Unverifiable Intentions
- Why `Shift`, `AttendancePolicy`, and `LeavePolicy` were left without server-side calculation hooks in `services.py` is not documented in code or commit comments. `Not verified — additional investigation required.`
- Whether `AccessPolicy` database rows in MySQL restrict `Leave`, `Regularization`, `WFHRequest`, and `CompOffRequest` at runtime is `Not verified — additional investigation required.` (no live DB access).

### Problems & Risks
1. **Frontend/Mobile ↔ Backend Schema Drift (P0)**: Frontend (`index.jsx:378-392`) and Mobile (`attendance_page.dart:169-177`) send camelCase ISO datetimes (`checkIn: new Date().toISOString()`), `location`, `workType`, `managerId`, `employeeName` and read `punches[]` and `_id`. Django `Attendance` defines `check_in = TimeField`, `check_out = TimeField`, `employee = FK`, and has no `punches`, `location`, `workType`, or `managerId` fields.
2. **Client-Trusted Timestamps (P0)**: `handleCheckIn` and `handleCheckOut` send client-generated `new Date().toISOString()`, and `AttendanceService` has no `before_create`/`before_update` hook to enforce server time or calculate `work_hours`/`overtime_hours`.
3. **Tenant-Wide Read Exposure on `Attendance` (P0)**: `AttendanceService.check_permission` returns `True` for all authenticated `read` requests without `get_policy_scope`, bypassing `PolicyEngine` row scoping.

---

## 3. Database & Data Lineage Analysis

### 3.1 Key Entities & Field Lineage
| Entity.field | Origin | Created by | Owning Module | Consumers | Copied or Referenced | Who Can Modify | On Source Change / Delete | History / Audit |
|---|---|---|---|---|---|---|---|---|
| `Attendance.check_in`, `check_out`, `status` | Manual (punch) or Synced (Leave/WFH/Reg) | Employee UI / `LeaveService` / `WFHService` / `RegularizationService` | `attendance` | Attendance UI, Mobile, Payroll (intended) | Source of truth | Employee (punch), `LeaveService`, `WFHService`, `RegularizationService` | Overwritten in-place (`update_or_create` / `.save()`) | `populate_core` audit log; no field-level history table `[V]` |
| `Attendance.work_hours`, `overtime_hours` | Derived (intended) / Default `0.0` | Not computed in `services.py` `[V]` | `attendance` | Attendance UI, Reports | Source of truth | Unprotected in `AttendanceService` | Not recalculated on `Regularization` approval `[V]` | `populate_core` audit log |
| `Leave.totalDays` | Derived | `LeaveService.before_create` | `attendance` | `LeaveService.after_update` -> `LeaveTransaction` | Copied as `-abs(totalDays)` to `LeaveTransaction.quantity` | `LeaveService` on create | Not updated/reversed if `Leave` is edited or cancelled after approval `[V]` | `populate_core` audit log |
| `LeaveTransaction.quantity` | Generated | `LeaveService.after_update`, `CompOffService.after_update` | `attendance` | Balance calculations | Immutable ledger row (intended) | Service hooks (no `before_update` block!) | No reversal entry on Leave cancellation/rejection after approval `[V]` | `LeaveTransaction` table + `populate_core` audit log |
| `PermissionBalance.used_hours`, `remaining_hours` | Derived | `PermissionTransactionService.after_create` | `attendance` | Permission UI | Derived from `PermissionTransaction` | `PermissionTransactionService` | Not reversed if `PermissionTransaction` is rejected/deleted `[V]` | `PermissionTransaction` + `populate_core` audit log |
| `HolidayOverride.target_id` | Manual | Admin | `attendance` | Holiday resolution (no hook found) | Polymorphic ID (`GLOBAL`/`LOCATION`/`DEPARTMENT`/`SHIFT`/`EMPLOYEE`) | Admin (via `AccessPolicy`) | No FK constraint; orphaned if target deleted `[V]` | `populate_core` audit log |

### 3.2 Cross-Entity & Cross-Module Data Lineage
```mermaid
flowchart LR
    U[users.User / Department / Role] -->|FK: employee, department| ATT[attendance.Attendance]
    U -->|FK: employeeId| LV[attendance.Leave]
    U -->|FK: employeeId| REG[attendance.Regularization]
    U -->|FK: employeeId| WFH[attendance.WFHRequest]
    U -->|FK: employeeId| CO[attendance.CompOffRequest]
    U -->|FK: employee| PT[attendance.PermissionTransaction]

    LV -->|after_update: Approved| LT[attendance.LeaveTransaction -LEAVE_DEBIT]
    LV -->|after_update: Approved| ATT
    WFH -->|after_update: Approved| ATT
    REG -->|after_update: Approved| ATT
    CO -->|after_update: Approved| LT2[attendance.LeaveTransaction +COMPOFF_CREDIT]
    PT -->|after_create: AutoConsumed/Approved| PB[attendance.PermissionBalance]

    ATT -.->|Intended / Prerequisite; no ORM link yet| PAY[payroll.Payroll]
```

---

## 4. API & Service Analysis

All endpoints route through `POST/PUT/DELETE /api/populate/:action/:model` (`backend/config/urls.py:17-18`).

| Model (`@register_model`) | Service (`@register_service`) | `check_permission` | `get_policy_scope` | Lifecycle Hooks | Notes |
|---|---|---|---|---|---|
| `attendance` | `AttendanceService` | `read` -> `True` for any auth user; else `None` | **Missing** | None | **Security gap**: any user can read all employees' attendance `[V] services.py:6-11` |
| `leave` | `LeaveService` | Inherited (`None`) | **Missing** | `before_create`, `after_update` | Overlap check & `totalDays` calc; no balance check; no reversal `[V] services.py:14-94` |
| `regularization` | `RegularizationService` | Inherited (`None`) | **Missing** | `before_create`, `after_update` | Blocks duplicate `Pending`; overwrites `check_in`/`check_out` without recalc `[V] services.py:97-124` |
| `comp_off_request` | `CompOffService` | Inherited (`None`) | **Missing** | `after_update` | Hardcodes `quantity=1.0` credit, 90-day expiry `[V] services.py:127-151` |
| `wfh_request` | `WFHService` | Inherited (`None`) | **Missing** | `after_update` | Syncs `Attendance.status = "Work From Home"` `[V] services.py:154-168` |
| `permission_transaction` | `PermissionTransactionService` | `create` -> `True`; else `None` | `permission_transaction.read/.all` else self | `before_create`, `after_create` | Auto-debits `PermissionBalance` with hardcoded `2.0`h default `[V] services.py:175-245` |
| `permission_balance` | `PermissionBalanceService` | `None` | `permission_balance.read/.all` else self | None | Properly scoped `[V] services.py:248-267` |
| `holiday_override` | `HolidayOverrideService` | `read/report/statistics/aggregate` -> `True`; else `None` | **Missing** | None | Read open to all auth users `[V] services.py:270-282` |
| `shift`, `shift_assignment`, `attendance_policy`, `holiday`, `leave_type`, `leave_policy`, `leave_transaction` | **None registered** | Default `PolicyEngine` | Default `PolicyEngine` | None | Relies solely on DB `AccessPolicy` (`Not verified` without live DB) `[V] models.py` |

---

## 5. Independent Purchasing Assessment (Scenarios a–e)

| Scenario | Backend Behavior `[V]` | Frontend Behavior `[V]` | Verdict |
|---|---|---|---|
| **(a) `attendance` alone** | `control_plane/policy_patch.py:195` allows all 15 `attendance` models + `CLIENT_CORE_MODELS`; blocks `payroll`/`tasks`/`tickets` with `403 MODULE_NOT_SUBSCRIBED`. | **Degraded / Broken**: `/attendance/travel-expenses` calls `expenses` (`payroll`) and `/attendance/dailyTracker` calls `daily_activities` + `task_types` (`tasks`), triggering `403 MODULE_NOT_SUBSCRIBED`. `/attendance/operational-events/[id]` calls non-existent `operational_events`. | Backend: **Pass**; Frontend: **Fail** |
| **(b) `attendance` + 1 dependency (`payroll` or `tasks`)** | `attendance` + `payroll` works independently at API level. | Whichever of `travel-expenses` (`payroll`) or `dailyTracker` (`tasks`) is unsubscribed still fails with `403`. | Partial |
| **(c) Full platform** | All models entitled. | `operational-events/[id]` still broken (model missing in backend); `Attendance` check-in/out schema mismatch (`punches[]`, `location`). | Degraded |
| **(d) Full platform, then `attendance` expires** | `policy_patch.py:195` immediately blocks all 15 `attendance` models with `403 MODULE_NOT_SUBSCRIBED`. Data remains in tenant DB. | UI pages fail on API calls. | Backend gating: **Pass** |
| **(e) `attendance` alone, then `payroll` bought later** | `payroll` unlocks immediately; however, no automated reconciliation/back-fill script or service hook exists to sync historical `Attendance` / `Leave` into `Payroll.leave_days`. | No UI prompt or sync trigger. | **Undefined** (finding) |

**Where entitlements are enforced:** Centrally at API layer in `backend/control_plane/policy_patch.py:195-202` (`PolicyEngine.authorize`). No UI-only gating bypass found on backend. `[V]`

---

## 6. Security & Permission Assessment

1. **Tenant-Wide Read Leak (`AttendanceService`)**: `check_permission` returns `True` for all authenticated `read` actions with no `get_policy_scope` (`services.py:8-11`). Any employee can query any colleague's attendance timestamps and status. `[V]`
2. **Missing Ownership Enforcement on Requests**: `LeaveService.before_create` (`services.py:38-41`) accepts `data.get("employeeId")` from client payload without checking whether `context.user` is authorized to submit leave on behalf of another employee (unlike `PermissionTransactionService.before_create:202-209`, which properly checks `PolicyEngine.has_capability`). `RegularizationService`, `CompOffService`, `WFHService` also lack `get_policy_scope`. `[V]`
3. **Client-Side Clock & Approver Spoofing**: Frontend sends `checkIn: new Date().toISOString()` and `approvedAt: new Date().toISOString()` (`index.jsx:379,439`). Backend does not overwrite `check_in`/`check_out`/`approvedAt`/`approvedBy` with server-side `timezone.now()` or `context.user`. `[V]`
4. **DB `AccessPolicy` Rules**: Actual `AccessPolicy` rows in MySQL are `Not verified — additional investigation required.`

---

## 7. Integration & Failure Scenarios

| Integration / Hook | Trigger | Failure / Edge Case | What Happens in Code `[V]` | What User Sees |
|---|---|---|---|---|
| `LeaveService.after_update` -> `LeaveTransaction` & `Attendance` | `Leave.status == "Approved"` | Approved leave is later `Cancelled` or `Rejected` | No reversal logic exists; `LEAVE_DEBIT` remains in `LeaveTransaction` and `Attendance` remains `"On Leave"` | Stale/corrupted leave balance & attendance |
| `LeaveService.before_create` | New leave request | Employee has 0 leave balance | No balance check against `LeaveTransaction` or `LeavePolicy` | Request succeeds with negative/unbacked balance |
| `RegularizationService.after_update` -> `Attendance` | `Regularization.status == "Approved"` | Corrected `requestedCheckIn` / `requestedCheckOut` | Updates `check_in`, `check_out`, `status="Present"`, but does **not** recompute `work_hours` or `overtime_hours` | `work_hours` stays `0.0` or stale |
| `CompOffService.after_update` -> `LeaveTransaction` | `CompOffRequest.status == "Approved"` | Partial-day comp-off (`hoursWorked = 4.0`) | Hardcodes `quantity=1.0` and `leaveTypeId=None` | Always credits 1 full day |
| `PermissionTransactionService.after_create` -> `PermissionBalance` | `AutoConsumed` / `Approved` | First permission of the month | Hardcodes `granted_hours=2.0` default (`services.py:235`) | Ignores org policy if >2h or <2h |

---

## 8. Findings (Role 1 — Principal Software Architect)

### F-ATT-001: Frontend/Mobile ↔ Backend Schema & Contract Mismatch on `Attendance`
Category: Critical architectural issue        Priority: P0
1. Discovered: `Frontend/src/pages/attendance/index.jsx:378-392` and `tracker_mobile/lib/pages/attendance/attendance_page.dart:169-177` send `checkIn` (ISO datetime), `location`, `workType`, `managerId`, `employeeName` and read `punches[]` and `_id`. `backend/attendance/models.py::Attendance` defines `check_in` (`TimeField`), `check_out` (`TimeField`), `employee`, `shift`, and has no `punches` or `location` fields.
2. Why it is a problem: Live check-in/check-out, multi-punch tracking, and geolocation persistence fail or silently drop data.
3. Who is affected: All web and mobile users clocking in/out.
4. If unresolved: Core attendance tracking is broken or loses punch/location data in production.
5. Evidence: `[V] backend/attendance/models.py:86-123`, `[V] Frontend/src/pages/attendance/index.jsx:378-392`, `[V] tracker_mobile/lib/pages/attendance/attendance_page.dart:31-83,169-177`
6. Recommended solution: Align `Attendance` model/serializer contract (add `AttendancePunch` child table or `punches` JSON + `location` fields, or update frontend/mobile to use canonical Django fields) and add `before_create`/`before_update` server-side timestamp & `work_hours` calculation in `AttendanceService`.
7. Expected impact: Restores end-to-end check-in/out reliability and server-authoritative timekeeping.
8. Implementation complexity: M (schema migration + service hooks + frontend/mobile alignment).
9. Priority rationale: P0 — core workflow contract mismatch.
Status: open

### F-ATT-002: Tenant-Wide Attendance Read Exposure & Missing `get_policy_scope`
Category: Security/permission issue        Priority: P0
1. Discovered: `AttendanceService.check_permission` (`backend/attendance/services.py:8-11`) returns `True` for all authenticated `read` requests and defines no `get_policy_scope`. `LeaveService`, `RegularizationService`, `CompOffService`, `WFHService` also lack `get_policy_scope`.
2. Why it is a problem: Any authenticated employee in a tenant can read all colleagues' attendance records, bypassing `PolicyEngine` ABAC scoping.
3. Who is affected: All tenant organizations and employees.
4. If unresolved: Horizontal privilege escalation / employee privacy breach.
5. Evidence: `[V] backend/attendance/services.py:6-11`
6. Recommended solution: Remove the blanket `return True` in `AttendanceService.check_permission` (return `None` to defer to `PolicyEngine`) and implement `get_policy_scope` using `PolicyEngine.has_capability` (matching `PermissionTransactionService`).
7. Expected impact: Enforces strict self-vs-manager/HR row scoping.
8. Implementation complexity: S (20–30 lines in `services.py` + API tests).
9. Priority rationale: P0 — data privacy / security exposure.
Status: open

### F-ATT-003: Misplaced Cross-Module Routes (`payroll`, `tasks`, `tickets`) Inside `/attendance/`
Category: Integration issue        Priority: P1
1. Discovered: `Frontend/src/pages/attendance/travel-expenses/index.jsx` calls `expenses` (`payroll` module), `dailyTracker/` calls `daily_activities`/`task_types` (`tasks` module), and `operational-events/[id].jsx` calls non-existent `operational_events` + `tasks`/`tickets`.
2. Why it is a problem: Customers who purchase `attendance` standalone receive `HTTP 403 MODULE_NOT_SUBSCRIBED` or broken screens inside the Attendance section.
3. Who is affected: Standalone Attendance buyers and full-platform users hitting `operational-events`.
4. If unresolved: Breaks independent purchasing promise and causes 403/404 errors in production.
5. Evidence: `[V] Frontend/src/pages/attendance/travel-expenses/index.jsx:86`, `[V] Frontend/src/pages/attendance/dailyTracker/index.jsx:100,121`, `[V] Frontend/src/pages/attendance/operational-events/[id].jsx:39`
6. Recommended solution: Move `travel-expenses` to `Payroll`, move `dailyTracker` to `Tasks` (or gate nav/routes on `enabled_modules`), and remove or implement `operational_events`.
7. Expected impact: Clean standalone `attendance` module boundary.
8. Implementation complexity: M (route relocation + entitlement gating in navigation).
9. Priority rationale: P1 — directly breaks modular purchasing.
Status: open

### F-ATT-004: Missing Policy Engine Execution, Balance Validation, and Reversal Hooks
Category: Data integrity issue        Priority: P1
1. Discovered: `AttendancePolicy` and `Shift` are never queried in `services.py`; `LeaveService` does not validate leave balance or reverse `LeaveTransaction`/`Attendance` when an approved leave is cancelled; `RegularizationService` does not recalculate `work_hours`; `CompOffService` hardcodes `1.0` day; `PermissionTransactionService` hardcodes `2.0`h default.
2. Why it is a problem: Contradicts `MODULE_BRAIN.md` ("Strict Policy-Driven Execution"), allows unbacked leaves, and leaves corrupted balances on cancellations/regularizations.
3. Who is affected: HR admins, payroll, and employees.
4. If unresolved: Inaccurate leave balances and work hours feeding into payroll.
5. Evidence: `[V] backend/attendance/services.py:14-168,235`, `[D] knowledge_brain/Attendance/MODULE_BRAIN.md:7-12`
6. Recommended solution: Implement policy resolution (`AttendancePolicy` -> `Shift` -> `GeneralSettings`), leave balance check in `LeaveService.before_create`, reversal hooks on status transition out of `Approved`, and `work_hours` recalculation in `RegularizationService.after_update`.
7. Expected impact: Data integrity across attendance, leave ledger, and payroll readiness.
8. Implementation complexity: L (business logic + state machine + unit tests).
9. Priority rationale: P1 — financial/payroll correctness risk.
Status: open

### F-ATT-005: Unimplemented Marketing Claims (Biometric Sync, Geofencing, Selfie Verification)
Category: Functional issue        Priority: P1
1. Discovered: `seed_workhub_modules.py:17-29` and `seed_website_data.py:286-300` advertise biometric hardware sync, geofenced mobile punch, and live selfie verification. None exist in `backend/attendance/`.
2. Why it is a problem: Commercial misrepresentation / immediate buyer disappointment upon onboarding.
3. Who is affected: Sales, buyers, and implementation teams.
4. If unresolved: Failed POCs and customer churn.
5. Evidence: `[V] backend/control_plane/management/commands/seed_workhub_modules.py:21-24`, `[V] backend/attendance/models.py`
6. Recommended solution: Either implement geofence radius + selfie upload + biometric webhook ingestion, or remove those claims from `seed_workhub_modules.py` and `seed_website_data.py`.
7. Expected impact: Aligns product reality with commercial promises.
8. Implementation complexity: S (if copy fix) / L (if feature build).
9. Priority rationale: P1 — blocks honest sales & onboarding.
Status: open
