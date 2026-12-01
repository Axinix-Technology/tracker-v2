# Attendance Module — Role 2: Product Analyst

**Module:** `attendance`  
**Role:** Product Analyst (*What real problem does each module solve, and is each feature necessary?*)  
**Date:** 2026-12-01  
**Confidence:** Medium (verified via product docs `[D]`, backend models/services `[V]`, and frontend workflows `[V]`; customer feedback and usage telemetry `Not verified — additional investigation required`)

---

## 1. Purpose and Business Problem (§3.1)

### Facts `[D]` `[V]`
- **Stated Purpose**: `docs/WORKHUB_ERP_MASTER_USER_MANUAL.md:107-112` defines Attendance as providing automated time and attendance tracking, flexible shift scheduling, regularization workflows, WFH approvals, holiday calendar enforcement, automated leave balance deduction, and inputs to Payroll.
- **Target Problem**: Replacing manual spreadsheets, paper registers, or disconnected punch/leave emails for SMBs and mid-market teams that need daily presence visibility, leave tracking, and payroll-ready attendance summaries. `[D] docs/WORKHUB_ERP_MASTER_USER_MANUAL.md:107-121`

### Interpretations `[I]`
- `[I]` **Cost of Leaving Unsolved**: Without a centralized attendance & leave ledger, HR/operations spend manual hours reconciling check-in logs, email/chat leave approvals, and LOP (Loss of Pay) days before monthly payroll, creating payroll errors and compliance disputes.
- `[I]` **Willingness to Pay**: Time, attendance, and leave management is a high-frequency (daily) operational need across nearly every organization with salaried or shift-based staff, making it a viable standalone wedge or HR suite anchor (`seed_workhub_modules.py:20` lists it at `$25.00/user/month`).

### Hypotheses `[H]`
- `[H]` **Hypothesis**: Customers evaluating Workhub Attendance at `$25/user/month` expect out-of-the-box shift/late rules, leave balance enforcement, and geofence/biometric verification (per `seed_workhub_modules.py:21-24`), and will churn during onboarding if those rules are not actually enforced server-side.
  - *How to test*: Run 5–10 onboarding walkthroughs or pilot deployments with target SMB buyers and track drop-off at shift/leave policy setup and check-in verification.

---

## 2. Functional Understanding (§3.2)

### 2.1 Primary Entities & Lifecycle State Diagrams

1. **`Leave` (`backend/attendance/models.py:223`)**
   - States observed in code: `Pending` -> `Approved` (via `LeaveService.after_update:63`) or `Rejected` (via `index.jsx:437` / `pending-approvals.jsx`).
   - **Illegal / Unhandled Transitions `[V]`**: No state transition guard exists in `LeaveService`. Transitioning `Approved` -> `Rejected` or `Approved` -> `Pending` does not reverse `LeaveTransaction` debits or `Attendance` `"On Leave"` rows (`services.py:61-94`).

```mermaid
stateDiagram-v2
    [*] --> Pending: before_create (sets Pending)
    Pending --> Approved: Update status="Approved" (debits LeaveTransaction, syncs Attendance)
    Pending --> Rejected: Update status="Rejected"
    Approved --> Rejected: UNGUARDED (no reversal in services.py)
```

2. **`Regularization` (`backend/attendance/models.py:336`)**
   - States: `Pending` -> `Approved` (overwrites `Attendance.check_in`/`check_out` and sets `status="Present"`) or `Rejected`.
   - Duplicate `Pending` requests for the same `attendanceId` are blocked in `RegularizationService.before_create:105-111`.

3. **`WFHRequest` (`backend/attendance/models.py:407`) & `CompOffRequest` (`models.py:473`)**
   - States: `Pending` -> `Approved` (WFH syncs `Attendance.status = "Work From Home"`; CompOff credits `LeaveTransaction` `+1.0` with 90-day expiry) or `Rejected`.
   - No `before_create` overlap or duplicate checks exist on `WFHRequest` or `CompOffRequest`. `[V] backend/attendance/services.py:127-168`

4. **`PermissionTransaction` (`backend/attendance/models.py:605-615`)**
   - States: `AutoConsumed` (default in `services.py:218`), `Pending`, `Approved`, `Rejected`.
   - `after_create` debits `PermissionBalance` when status is `Approved` or `AutoConsumed`, but no `after_update` exists if a `Pending` permission is later `Approved`, nor a reversal if `Rejected`. `[V] backend/attendance/services.py:222-245`

### 2.2 Business Rules & Enforcement Location
| Business Rule | Where Enforced | Gap / Finding |
|---|---|---|
| Leave date bounds (`endDate >= startDate`) & overlap check | Backend (`LeaveService.before_create:33-52`) | Sound `[V]` |
| Leave balance sufficiency check | **UI Only** (`leave-regularization.jsx:365-396` computes `availableDays` client-side); **not enforced in `LeaveService.before_create`** | **Finding (F-ATT-006)**: API allows negative/unbacked leave requests `[V]` |
| Shift grace period, half-day & full-day hour thresholds (`AttendancePolicy`, `Shift`) | **Nowhere** (`AttendancePolicy` & `Shift` are never queried in `services.py`; `index.jsx:76` hardcodes `const TARGET = 8`) | **Finding (F-ATT-004)**: Policy models are decorative `[V]` |
| Duplicate pending regularization | Backend (`RegularizationService.before_create:105-111`) | Sound `[V]` |
| Monthly short-permission quota (`2.0` hrs) | Backend (`PermissionTransactionService.after_create:235` hardcodes `2.0`) | No check preventing over-consumption below `0.0` (`max(0.0, ...)` clamps remaining to 0 without blocking) `[V]` |
| Holiday override resolution (`HolidayOverride`) | **Nowhere** in `services.py` | **Finding (F-ATT-007)**: `HolidayOverride` is stored but never evaluated `[V]` |

### 2.3 Exceptional Situations
- **Cancellations / Reversals**: Not supported cleanly. Cancelling or rejecting an already-approved `Leave`, `WFHRequest`, `CompOffRequest`, or `PermissionTransaction` leaves stale `LeaveTransaction`, `Attendance`, and `PermissionBalance` records. `[V]`
- **Concurrent Edits**: `LeaveService.after_update` checks `already_debited` (`services.py:67-71`), and `CompOffService.after_update` checks `already_credited` (`services.py:133-137`), preventing duplicate ledger entries on retries. However, `PermissionTransactionService.after_create` uses non-atomic read-modify-write (`bal.used_hours = float(bal.used_hours) + hours_debited; bal.save()` without `F()` or `select_for_update`), risking lost updates under concurrency. `[V] services.py:241-243`
- **Bulk Operations**: No bulk approval or bulk shift-assignment validation hooks exist in `services.py`. `[V]`

### 2.4 Responsibility Placement Map
| Owns (Belongs in Attendance) | Consumes (From Core/Platform) | Should NOT Own (Misplaced Here) | Missing (Needed in Attendance) |
|---|---|---|---|
| Daily check-in/out & `Attendance` status | `users.User` (employee identity) | `travel-expenses` (`payroll.Expense` lives in `/attendance/travel-expenses`) `[V]` | Server-side `work_hours` & `overtime_hours` calculation |
| `Shift` & `ShiftAssignment` | `users.Department`, `Role`, `Designation` | `dailyTracker` (`tasks.DailyActivity` lives in `/attendance/dailyTracker`) `[V]` | Leave balance validation & accrual/carry-forward engine |
| `AttendancePolicy`, `Holiday`, `HolidayOverride` | `control_plane` entitlements | `operational-events` (references `tasks`/`tickets` + non-existent model) `[V]` | Leave/WFH/Permission cancellation & reversal |
| `LeaveType`, `LeavePolicy`, `Leave`, `LeaveTransaction` | | | Working-day calendar (excluding weekends/holidays from `Leave.totalDays` — currently `(end - start).days + 1` counts weekends & holidays!) `[V] services.py:55` |
| `Regularization`, `WFHRequest`, `CompOffRequest`, `PermissionBalance/Transaction` | | | |

---

## 3. The Museum Test

> *If this feature is removed, will a meaningful number of potential customers lose a reason to purchase or keep using Workhub?*

| Capability | Frequency of Need | Problem Importance | Customer Demand / Willingness to Pay | Verdict | Evidence / Notes |
|---|---|---|---|---|---|
| **Daily Check-in/Out & Presence** | Daily | High (core attendance) | Essential — table stakes for any attendance product | **Core / Keep** (must fix schema & server timestamps) | `[V] index.jsx`, `models.py:87` |
| **Leave Application, Approval & Ledger** | Weekly / Monthly | High (payroll & compliance) | Essential — primary reason SMBs buy attendance | **Core / Keep** (must enforce balances & exclude holidays) | `[V] models.py:196-296`, `[D] User Manual:116` |
| **Punch Regularization** | Weekly | Medium-High | Expected in self-service attendance tools | **Core / Keep** (fix `work_hours` recalc) | `[V] models.py:307` |
| **WFH Requests** | Weekly | Medium | Expected by hybrid/remote teams | **Core / Keep** | `[V] models.py:389` |
| **Shift & Shift Roster** | Weekly / Monthly | High for shift orgs; Low for 9-to-5 offices | Essential for manufacturing/retail/support | **Keep, but incomplete** (currently not evaluated by `AttendanceService`) | `[V] models.py:11-55` |
| **Comp-Off Requests** | Occasional | Medium (India/APAC SMBs) | Useful differentiator if tied to weekend/holiday work | **Keep, fix hardcoded 1.0** | `[V] models.py:455`, `services.py:146` |
| **Short Permissions (`PermissionBalance`/`Transaction`)** | Occasional | Low-Medium (regional/India SMB practice) | Niche; adds value for strict-shift offices | **Borderline / Keep if policy-driven** (remove hardcoded `2.0`h) | `[V] models.py:553-643` |
| **`HolidayOverride` (5-scope polymorphic table)** | Rare (a few days/year) | Low | Rarely drives purchase; **zero runtime evaluation in `services.py`** | **Museum Piece (currently)** — high schema complexity with no execution engine | `[V] models.py:506-550`, `services.py:270-282` |
| **`operational-events` UI Page** | Unknown | Unknown | Broken (no backend model) | **Dead / Remove or Rebuild** | `[V] Frontend/src/pages/attendance/operational-events/[id].jsx` |
| **Biometric Sync / Geofence Selfie (Catalog Claims)** | Daily (for field/factory) | High for target segment | Major purchase driver if real; **currently unbuilt** | **Unbuilt Promise** — either build or remove from catalog | `[V] seed_workhub_modules.py:21-24` |

*Note: Customer demand & retention impact ratings above are `[I]` interpretations pending customer feedback/telemetry (`Not verified — additional investigation required`).*

---

## 4. Findings (Role 2 — Product Analyst)

### F-ATT-006: Leave Balance Validation & Holiday Exclusion Missing on Backend
Category: Functional issue        Priority: P1
1. Discovered: `LeaveService.before_create` (`backend/attendance/services.py:54-56`) computes `totalDays = (end_date - start_date).days + 1` (counting weekends and `Holiday` dates as leave days) and never checks `LeaveTransaction` / `LeavePolicy` balances. Balance checks only exist in UI (`Frontend/src/pages/attendance/leave-regularization.jsx:365-396`).
2. Why it is a problem: Employees can submit leaves exceeding their quota via API or when UI state is stale, and weekends/holidays inside a leave range are wrongly deducted.
3. Who is affected: Employees and HR/Payroll teams.
4. If unresolved: Overdrawn leave balances and incorrect LOP/payroll deductions.
5. Evidence: `[V] backend/attendance/services.py:54-56`, `[V] Frontend/src/pages/attendance/leave-regularization.jsx:365-396`
6. Recommended solution: Compute working days excluding org weekends and `Holiday` (respecting `HolidayOverride`), and validate available balance from `LeavePolicy` + `LeaveTransaction` inside `LeaveService.before_create`.
7. Expected impact: Accurate leave quotas and server-enforced rules.
8. Implementation complexity: M.
9. Priority rationale: P1 — core functional correctness of leave management.
Status: open

### F-ATT-007: `HolidayOverride` & `AttendancePolicy` Are Unwired (Museum Piece / Dead Config)
Category: Unnecessary complexity        Priority: P2
1. Discovered: `HolidayOverride` (`models.py:506-550`) and `AttendancePolicy` (`models.py:67-79`) have full DB schemas and UI/admin exposure, but `services.py` never reads or applies them.
2. Why it is a problem: Admins configure policies and overrides expecting them to govern late marks, half-days, overtime, and working-day holidays, with zero effect.
3. Who is affected: HR admins configuring Attendance policies.
4. If unresolved: False sense of automation; wasted maintenance surface.
5. Evidence: `[V] backend/attendance/models.py:67-79,506-550`, `[V] backend/attendance/services.py`
6. Recommended solution: Wire `AttendancePolicy`, `Shift`, and `HolidayOverride` into a single server-side attendance evaluation helper called on check-in/out and leave day calculation, or hide `HolidayOverride` until wired.
7. Expected impact: Eliminates dead configuration and delivers promised policy-driven execution.
8. Implementation complexity: M.
9. Priority rationale: P2 — high admin confusion if left unwired.
Status: open
