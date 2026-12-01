# Attendance Module — Role 3: UI/UX Researcher

**Module:** `attendance`  
**Role:** UI/UX Researcher (*Does each screen and component placement serve the user's task?*)  
**Date:** 2026-12-01  
**Confidence:** High for Web (all major Attendance web screens **visually verified `[S]`** via 17 live screenshots on 2026-12-01); Low-Medium for Mobile (`tracker_mobile/lib/pages/attendance/attendance_page.dart` remains **code-inferred, visually unverified**).

> **Evidence Notice:** Live screenshots provided on 2026-12-01 visually verify all major Web Attendance screens (`[S]`). Only Mobile `attendance_page.dart` remains `[I]` **code-inferred, visually unverified**.

---

## 1. Screen Inventory & Route Map
| Route / File | Intended User | Primary Task | Status in Code `[V]` |
|---|---|---|---|
| `/attendance` (`Frontend/src/pages/attendance/index.jsx`, 1536 lines) | Employee (`my` tab) & Manager/HR (`team` tab) | Daily clock-in/out, personal weekly/monthly log, team presence & quick approvals | Active, but schema-mismatched with Django `Attendance` `[V]` |
| `/attendance/leave-regularization` (`leave-regularization.jsx`, 1037 lines) | Employee | Apply for Leave, Regularization, WFH, or Comp-Off; view leave balances | Active; combines 4 workflows into 1 page `[V]` |
| `/attendance/pending-approvals` (`pending-approvals.jsx`, 259 lines) | Manager / HR | Review and approve/reject pending Leave & Regularization requests | Active; duplicates `index.jsx` `team` tab `[V]` |
| `/attendance/leaves/calendar` (`leaves/calendar.jsx`, 529 lines) | Employee / Manager | View team/org leaves and holidays on a calendar | Active `[V]` |
| `/attendance/shift-roster` (`shift-roster.jsx`, 338 lines) | HR / Operations Manager | Create shifts and assign employees to shifts | Active `[V]` |
| `/attendance/policies` (`policies/index.jsx`, 195 lines) | HR Admin | Configure `AttendancePolicy` rules + open `AttendancePreviewModal` sandbox | Active, but policies are unwired in backend `[V]` |
| `/attendance/reports` (`reports.jsx`, 1164 lines) & `/attendance/monthly-summary` (`monthly-summary.jsx`, 5 lines) | HR / Manager | View & export monthly attendance reports | `monthly-summary.jsx` is a duplicate alias for `reports.jsx` `[V]` |
| `/attendance/travel-expenses` (`travel-expenses/index.jsx`, 540 lines) | Employee | Submit/view expense claims (`payroll.Expense`) | **Misplaced** (belongs to `payroll` module; 403s if `payroll` unsubscribed) `[V]` |
| `/attendance/dailyTracker` (`dailyTracker/index.jsx`, 917 lines) | Employee | Log daily work activities (`tasks.DailyActivity`) | **Misplaced** (belongs to `tasks` module; 403s if `tasks` unsubscribed) `[V]` |
| `/attendance/operational-events/[id]` (`operational-events/[id].jsx`, 536 lines) | Manager | Resolve operational events linked to tasks/tickets | **Broken** (`operational_events` does not exist in backend) `[V]` |
| Mobile: `tracker_mobile/lib/pages/attendance/attendance_page.dart` (1019 lines) | Employee | Mobile clock-in/out, active hours timer, recent logs | Active; expects `punches[]` & `checkIn` ISO format `[V]` |

---

## 2. Per-Page Deep Analysis (Key Screens)

### 2.1 Daily Attendance (`Frontend/src/pages/attendance/index.jsx`) — Visually Verified `[S]`
- **Task & User**: Employee clocking in/out and checking personal hours (`My Attendance` tab); Manager/HR monitoring team presence (`Team Live Presence` tab) and approving pending requests (`Approvals Queue` tab). `[V][S]`
- **Workflow Walk-through (visually verified `[S]`)**:
  1. **Left Sidebar**: Under `Attendance`, 6 links appear: `Check IN`, `Leave Regularization`, `Monthly Summary`, `Pending Approvals`, `Reports`, `Shift Roster`. Both `Monthly Summary` and `Reports` appear together despite pointing to the same component, and `Pending Approvals` duplicates the `Approvals Queue` tab. `[S]`
  2. **`My Attendance` Tab**: Top `Today` card shows `Check In`, `Check Out`, `Active Logged`, `Not Checked In` pill, and `Clock In` CTA. Immediately below, 3 KPI cards (`0 / 1 d`, `0H:00M`, `0% Shift Target Progress (8h)`) and the `Tuesday, Dec 1` Daywise card repeat the **exact same 4 metrics** (`CLOCK IN`, `CLOCK OUT`, `WORK HOURS`, `TARGET (8H)`) again, plus an empty `PUNCH SESSIONS (0)` box. `[S]`
  3. **`Team Live Presence` Tab**: 4 KPI cards (`TOTAL TEAM: 17`, `CHECKED IN: 0`, `ON LEAVE: 0`, `ABSENT / NOT IN: 17`), search + department filter, and a 3-column card grid showing `Staff · General`, `Absent`, `In: —`, `Out: —` for all 17 users (including test/platform accounts like `root_admin@controlplane.com`, `alice@acme.com`, `NewName`). `[S]`
  4. **`Approvals Queue` Tab**: Shows `Pending Regularizations & Leave Requests` with 1 pending Leave card. The requester name renders as generic `"Employee"` (avatar `U`), with only `Date: 11/10/2026 · Reason: "Family event"` and `Approve`/`Reject` buttons — **missing employee name, leave type, end date/total days, and remaining balance**. `[S]`

| Component | Purpose | Position Rationale `[I]` / Observed `[S]` | Principle | Verdict | Evidence |
|---|---|---|---|---|---|
| `My Attendance` / `Team Live Presence` / `Approvals Queue` tabs | Separates employee self-service from manager oversight & triage | Top-right pill tabs; clear role separation `[S]` | Information hierarchy | **Keep** | `[V] index.jsx:599-609`, `[S]` |
| Check-In / Check-Out button + Geolocation gate | Primary daily action | Prominent green `Clock In` CTA in `Today` card `[S]` | Fitts's Law / Error prevention | **Change** — remove hard geolocation block until backend geofencing exists | `[V] index.jsx:365-429`, `[S]` |
| `Today` card + 3 KPI cards + `Daywise` card | Shows today's punch times, hours, and 8h target | Stacked vertically; **repeats same 4 values 2–3×** on `Daywise` view `[S]` | Minimalism / Information density | **Change** — deduplicate repeated `Check In`/`Out`/`Work Hours`/`Target (8h)` fields and bind `TARGET` to `Shift` | `[V] index.jsx:76,86`, `[S]` |
| `Team Live Presence` 3-col card grid | Live team attendance status | Card grid below search/department filter `[S]` | Scalability / Scannability | **Change** — switch to compact sortable table for >15–20 employees | `[S]` |
| `Approvals Queue` row card | Approve/reject `leaves` and `regularizations` | Single-line card with `Approve`/`Reject` `[S]`; omits `wfh_requests` & `comp_off_requests` `[V]` | Recognition over recall / Error prevention | **Change** — fix `"Employee"` name resolution, show leave type/duration/balance, and unify with `pending-approvals.jsx` | `[V] index.jsx:328-337`, `[S]` |

### 2.2 Leave & Regularization Hub (`Frontend/src/pages/attendance/leave-regularization.jsx`) — Visually Verified `[S]`
- **Task & User**: Employee checking leave balances and submitting Leave, Regularization, WFH, or Comp-Off requests. `[V][S]`
- **Workflow Walk-through (visually verified `[S]`)**:
  - Top-right 4-tab switcher (`Leave`, `Regularize`, `Work From Home`, `Comp-Off`) with clean 2-column layout: form on left (clear `* Required` note and red `*` markers) and `Application Summary`, `My Leave Balances` (`Casual Leave: 12 avail / 12 total`), and `Recent Submissions` on right. `[S]`
  - `Approver` in both the form header and `Application Summary` displays static `"Department Head / Manager"` instead of the resolved manager's name. `[S]`
  - Client-side helper (`lines 365-396`) computes `availableDays` from `maxDaysPerMonth`/`maxDaysPerYear` without querying `LeaveTransaction` ledger balances. `[V][S]`

| Component | Purpose | Position Rationale `[I]` / Observed `[S]` | Principle | Verdict | Evidence |
|---|---|---|---|---|---|
| 4-in-1 Request Forms (`Leave`, `Regularize`, `WFH`, `Comp-Off`) | Single entry point for all attendance exceptions | Top-right pill tabs; clean 2-col split `[S]` | Hick's Law / Cognitive load | **Keep** (layout works well visually; fix static `Approver` label) | `[V] leave-regularization.jsx:442-487`, `[S]` |
| `My Leave Balances` card | Shows remaining leave quota | Right rail alongside form `[S]` | Error prevention / Recognition over recall | **Change** — must read from `LeaveTransaction` ledger instead of static `LeaveType` maxes | `[V] leave-regularization.jsx:365-396`, `[S]` |

### 2.3 Pending Approvals (`Frontend/src/pages/attendance/pending-approvals.jsx`) — Visually Verified `[S]`
- **Task & User**: Manager / HR reviewing pending `leaves` and `regularizations` in a table with `Print`, `Excel`, `Columns`, and `Search records...` controls. `[V][S]`
- **Observed Defects `[S]`**:
  - `EMPLOYEE NAME` column renders **`—`** (dash) on the pending Leave row (`11/10/2026`, `Family event`). `[S]`
  - Duplicates the `Approvals Queue` tab in `index.jsx`, and **omits `wfh_requests` and `comp_off_requests`**. `[V][S]`

### 2.4 Attendance Reports / Monthly Summary (`reports.jsx` & `monthly-summary.jsx`) — Visually Verified `[S]`
- **Task & User**: HR / Manager inspecting `Daily Register`, `Monthly Matrix`, and `Summary Analytics`, plus `Export CSV`. `[S]`
- **Observed `[S]`**:
  - `Daily Register`: Clean table, but `Work Hrs` truncates to `"Calc..."` for active sessions, `Punch Location` is `—`, and test/platform accounts (`root_admin@controlplane.com`, `alice@acme.com`) appear. `[S]`
  - `Monthly Matrix`: High-density 31-day color-coded grid (`P`, `A`, `W`, `L`, `Ho`) with `P / A / L / Hrs` totals — strong scannability. `[S]`
  - `Summary Analytics`: Displays **`ATTENDANCE RATE: 100%`** when only 1 of 17 employees is Present (computes rate over logged rows rather than total roster), and `Daily Attendance Trend` chart area renders empty with 1 record. Only `Export CSV` is present (no `Print` button). `[S]`

### 2.5 Shift Roster (`Frontend/src/pages/attendance/shift-roster.jsx`) — Visually Verified `[S]`
- **Task & User**: HR / Ops Manager viewing weekly shift grid (Mon–Sun) and creating shift profiles via `Create New Shift Profile` modal. `[S]`
- **Observed Schema-to-UI Gap `[S]` vs `[V]`**: The `Create New Shift Profile` modal collects `APPLICABLE GENDER SCOPE`, `NET WORKING HOURS`, `SUNDAY SPECIAL TIMING OVERRIDE` (`SUNDAY START TIME`, `SUNDAY END TIME`, `SUNDAY NET HOURS`), and `DESCRIPTION / NOTES` — **none of which exist** on `backend/attendance/models.py::Shift` (`name`, `start_time`, `end_time`, `grace_period_mins`). `[S][V]`

### 2.6 Attendance Policies (`Frontend/src/pages/attendance/policies/index.jsx`) — Visually Verified `[S]`
- **Task & User**: HR Admin creating `AttendancePolicy` rules and testing them in `Test Preview Sandbox`. `[V][S]`
- **Observed Schema-to-UI Gap `[S]` vs `[V]`**: `Unified Attendance Policy Editor` exposes **8 tabs** (`Basic & Scope`, `Shift & Grace`, `Hours & Status`, `Permission Quota`, `Late Escalation`, `Holiday Work`, `Overtime & Fines`, `Leave Encashment`), whereas `backend/attendance/models.py::AttendancePolicy` only stores `name`, `grace_period_mins`, `half_day_threshold_hours`, `full_day_threshold_hours` and `services.py` never evaluates it. `[V][S]`

### 2.7 Leave Calendar (`Frontend/src/pages/attendance/leaves/calendar.jsx`) — Visually Verified `[S]`
- **Task & User**: Employee / Manager viewing monthly leaves/holidays (`Calendar` tab) and leave credit/debit history (`Balance Ledger` tab). `[V][S]`
- **Observed `[S]`**:
  - `Calendar` tab has 4 KPI cards (`Approved Leaves`, `Pending`, `On Leave`, `Holidays`), a clean Mon–Sun monthly grid, and a right-hand day detail + `Leave Types` legend panel.
  - `Balance Ledger` tab shows a clean empty state (`"No leave transactions found."`) with a refresh icon (no CTA to apply for leave).
  - **Navigation Gap**: `leaves/calendar` is not exposed in the `Attendance` sidebar menu (unlike `Monthly Summary` which duplicates `Reports`). `[S]`

### 2.5 Mobile Attendance (`tracker_mobile/lib/pages/attendance/attendance_page.dart`)
- **Task & User**: Mobile employee check-in/out, live active hours counter, and recent attendance history. `[V]`
- **Smell**: Expects `rec['punches']` list and ISO `checkIn` timestamps (`attendance_page.dart:31-83,169-177`), which do not match Django's `Attendance` (`TimeField` `check_in`/`check_out`, no `punches`). `[V]`

---

## 3. Cross-Module Consistency & UX Smells Summary
1. **Dead Links / Unlicensed Module Traps**: `/attendance/travel-expenses` (`payroll`) and `/attendance/dailyTracker` (`tasks`) sit inside `/attendance/` navigation, causing `403 MODULE_NOT_SUBSCRIBED` for Attendance-only tenants. `/attendance/operational-events/[id]` queries a non-existent backend model. `[V]`
2. **Duplicate Routes & Surfaces**: `monthly-summary.jsx` duplicates `reports.jsx`; `pending-approvals.jsx` duplicates `index.jsx` `team` tab. `[V]`
3. **Misleading System Feedback**: Geolocation permission is required on check-in (`index.jsx:370`) despite no backend geofence check; `My Leave Balances` displays static `LeaveType` caps rather than actual `LeaveTransaction` balances; `Test Preview Sandbox` previews rules the backend ignores. `[V]`

---

## 4. Findings (Role 3 — UI/UX Researcher)

### F-ATT-008: Misleading Geolocation Block & Hardcoded 8h Target in Daily Attendance UI
Category: UX issue        Priority: P2
1. Discovered: `Frontend/src/pages/attendance/index.jsx:369-373,409-413` blocks check-in/out when browser geolocation is denied, even though `backend/attendance/models.py::Attendance` does not store `location` or validate geofences. Line 76 hardcodes `TARGET = 8`.
2. Why it is a problem: Creates unnecessary friction and false security expectations; employees on non-8h shifts see inaccurate progress rings.
3. Who is affected: All web employees clocking in/out.
4. If unresolved: Support tickets from blocked desktop users without GPS/location permissions and confused shift workers.
5. Evidence: `[V] Frontend/src/pages/attendance/index.jsx:76,369-373,409-413`, `[V] backend/attendance/models.py:87-108`
6. Recommended solution: Make geolocation optional/advisory unless an org policy enables geofencing (once implemented), and derive `TARGET` from the employee's `Shift` / `AttendancePolicy`.
7. Expected impact: Eliminates false check-in blocks and aligns UI feedback with shift reality.
8. Implementation complexity: S.
9. Priority rationale: P2 — daily user friction.
Status: open

### F-ATT-009: Fragmented Approval Inbox (Duplicates `index.jsx`, Omits WFH & Comp-Off)
Category: UX issue        Priority: P2
1. Discovered: `pending-approvals.jsx:33-46` and `index.jsx:328-337` both implement pending approval queues for `leaves` and `regularizations`, while neither fetches `wfh_requests` or `comp_off_requests`. Sidebar screenshot confirms both `Pending Approvals` and `Approvals Queue` are exposed simultaneously.
2. Why it is a problem: Managers have two competing places to approve leaves/regularizations and no unified queue for WFH or Comp-Off requests.
3. Who is affected: Managers and HR approvers.
4. If unresolved: Missed WFH and Comp-Off approvals; inconsistent approval UX.
5. Evidence: `[V] Frontend/src/pages/attendance/pending-approvals.jsx:33-46`, `[V] Frontend/src/pages/attendance/index.jsx:328-337`, `[S]`
6. Recommended solution: Consolidate into one unified Approval Inbox (covering Leave, Regularization, WFH, and Comp-Off) and link to it from `index.jsx` `team` tab.
7. Expected impact: Zero missed requests and simpler manager workflow.
8. Implementation complexity: M.
9. Priority rationale: P2 — directly impacts manager daily workflow.
Status: open

### F-ATT-011: Broken Requester Name & Missing Decision Context in `Approvals Queue`
Category: UX issue        Priority: P1
1. Discovered: Live screenshot of `Approvals Queue` tab (`localhost:5173/axinix/attendance`) shows a pending Leave request with requester rendered as `"Employee"` (avatar `U`), only `Date: 11/10/2026` and `Reason: "Family event"`, and no leave type, end date/total days, or remaining balance.
2. Why it is a problem: Approvers cannot tell who is requesting leave, which leave type is being used, how many days are requested, or whether the employee has sufficient balance.
3. Who is affected: Managers and HR approvers.
4. If unresolved: Blind approvals or manual back-and-forth outside the system.
5. Evidence: `[S] Approvals Queue screenshot (2026-12-01)`
6. Recommended solution: Fix `employeeId` populate projection / `employeeName` fallback in `fetchPendingApprovals`, and display `leaveType`, `startDate`–`endDate` (`totalDays`), and remaining balance before `Approve`/`Reject`.
7. Expected impact: Informed, 1-click manager approvals.
8. Implementation complexity: S.
9. Priority rationale: P1 — blocks safe daily approval workflow.
Status: open

### F-ATT-012: Redundant Today-Metrics Repetition & Duplicate Sidebar Links (`Monthly Summary` / `Reports`)
Category: UX issue        Priority: P3
1. Discovered: `My Attendance` screenshot repeats `Check In`, `Check Out`, `Work/Logged Hours`, and `Target (8h)` across 3 stacked blocks (`Today` card, 3 KPI cards, and `Daywise` card), and the sidebar lists both `Monthly Summary` and `Reports` (which render the same component).
2. Why it is a problem: Wastes vertical viewport space on `My Attendance` and confuses navigation with duplicate sidebar entries.
3. Who is affected: All employees and HR users.
4. If unresolved: Cluttered daily screen and redundant navigation items.
5. Evidence: `[S] My Attendance screenshot (2026-12-01)`, `[V] Frontend/src/pages/attendance/monthly-summary.jsx:1-5`
6. Recommended solution: Merge the `Today` card and `Daywise` summary into a single non-redundant header when viewing today, and remove the duplicate `Monthly Summary` sidebar link.
7. Expected impact: Cleaner information-first density and simpler navigation.
8. Implementation complexity: S.
9. Priority rationale: P3 — polish and information density improvement.
Status: open

### F-ATT-013: Unbacked Form Fields in `Shift Profile` Modal & 8-Tab `Attendance Policy Editor`
Category: Functional issue        Priority: P1
1. Discovered: Screenshots of `Create New Shift Profile` (`shift-roster`) and `Unified Attendance Policy Editor` (`policies`) collect `Gender Scope`, `Sunday Override`, `Effective From/To`, `Assignment Scope`, `Permission Quota`, `Late Escalation`, `Holiday Work`, `Overtime & Fines`, and `Leave Encashment`. `backend/attendance/models.py` (`Shift`, `AttendancePolicy`) lacks these fields, and `services.py` does not evaluate them.
2. Why it is a problem: Admins configure detailed rules and shift overrides that are silently discarded or never enforced.
3. Who is affected: HR Admins and Shift Managers.
4. If unresolved: Silent configuration loss and payroll/attendance discrepancies.
5. Evidence: `[S] Shift Profile & Policy Editor screenshots (2026-12-01)`, `[V] backend/attendance/models.py:11-24,67-79`
6. Recommended solution: Either add the corresponding schema fields + server-side evaluation in `services.py`, or hide unsupported tabs/fields until backend support is built.
7. Expected impact: Eliminates silent data loss and false configuration expectations.
8. Implementation complexity: L (backend schema + engine) / S (hide unbacked fields).
9. Priority rationale: P1 — silent data loss in admin configuration.
Status: open

### F-ATT-014: Misleading `100%` Attendance Rate KPI & Truncated `Work Hrs` in `Attendance Reports`
Category: UX issue        Priority: P2
1. Discovered: `Summary Analytics` screenshot displays `ATTENDANCE RATE: 100%` when 1 of 17 employees is Present (and 16 are Absent in `Daily Register`). `Daily Register` also truncates active `Work Hrs` to `"Calc..."` and has `Export CSV` without a `Print` option.
2. Why it is a problem: Misleads HR/management into thinking attendance is 100% when 16/17 employees are absent.
3. Who is affected: HR and leadership reviewing attendance analytics.
4. If unresolved: Inaccurate operational reporting.
5. Evidence: `[S] Daily Register & Summary Analytics screenshots (2026-12-01)`
6. Recommended solution: Calculate Attendance Rate against total active roster/working days (`Present / Total Active Employees`), show `"In Progress"` instead of truncated `"Calc..."`, and add a Print action.
7. Expected impact: Trustworthy executive attendance metrics.
8. Implementation complexity: S.
9. Priority rationale: P2 — misleading management KPI.
Status: open
