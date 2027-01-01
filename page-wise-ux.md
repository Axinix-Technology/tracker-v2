# UNIO — Page-by-Page UX Definition

> **Global UX Rules:**
> 1. **Unsaved Edits & Offline Drafts:** Never let touched forms or editors discard changes silently on tab/row switch, modal close, or network failure. Guard navigation with an **Unsaved Changes** prompt and auto-save drafts to `localStorage` (showing a `Draft restored` banner with `Discard`).
> 2. **Dismissible & Snoozable Nudges:** Proactive alerts and decision banners (setup gaps, timezone mismatches, pending blockers) must be **dismissible with a re-remind schedule** (`Snooze: Today · 3 days · Next week`) so users stay in control without permanently losing reminders.

---

## 3.1.1 HR Dashboard (Attendance — Organisation Owned)

> **Current Code Status:** **Not Exists** as a standalone page. Partial pieces are scattered across `Frontend/src/pages/attendance/team.jsx` (today's team presence, no branch/shift/date filter), `Frontend/src/pages/hrms/daily-attendance.jsx` (punch register report), `Frontend/src/pages/hrms/index.jsx` (HRMS dashboard), and `Frontend/src/components/Attendance/AttendanceLocksPanel.jsx` (nested inside `attendance/policies/index.jsx`).

### 1. Purpose
Give HR/Payroll one daily control screen to spot today's company-wide attendance exceptions and clear period-close blockers before payroll lock.

### 2. User
HR Admin, Payroll Operations, and Organisation Admin (with org/branch-wide attendance scope).

### 3. Moment
- **Daily (post shift-start grace):** Spot who hasn't punched in, who is late, and who missed yesterday's punch-out.
- **Period-end (pre-payroll):** Verify zero unresolved exceptions and lock the attendance period.

### 4. Need
**High** (daily operational check + critical monthly payroll gate).
- **Merge / Keep verdict:** **Keep as the HR mode/view — do not build a disconnected duplicate.** Upgrade `attendance/team.jsx` (or mount `/attendance/hr-dashboard` over the same shared grid/hooks) with Org/Branch/Department/Shift/Date scope for HR roles, while keeping Manager Team Today scoped to reporting lines.

### 5. Calm
Fixed 3-zone layout (sticky Scope/Date/Sync bar → 4 KPI tiles + Blockers bar → Exception table with inline detail drawer):
- **Shown by default:**
  - 4 KPI counts: **Present**, **Not Yet Punched** (split clearly from confirmed **Absent**), **Late**, **On Leave**.
  - 1 **Blockers bar**: Pending Approvals count, Unresolved Missed Punches (prior days), and Period Lock status.
  - 1 **Exception-first employee list** (default filtered to actionable exceptions only: Absent, Late, Missed Punch, Not Yet Punched after grace).
- **Hidden until needed:** Full-org "Present" rows (1 click on Present tile/filter), historical multi-day trends (link to Reports), raw punch coordinates/device logs (inside row detail drawer).
- **Never shown:** Raw API/DB error traces, biometric device credentials/keys, edit/regularize buttons on a locked period, or fabricated counts when data feeds fail.

### 6. Navigation
Preserve active `Branch`, `Date`, and `Filter` in URL query params across all links:
- **Pending Approvals** → `attendance/pending-approvals.jsx`
- **Daily Attendance Register** → `hrms/daily-attendance.jsx`
- **Attendance Lock & Payroll** → `AttendanceLocksPanel.jsx` (currently inside `attendance/policies/index.jsx`)
- **Leave Calendar** → `attendance/leaves/calendar.jsx`
- **Shift Roster** → `attendance/shift-roster.jsx`

### 7. Surfaced for them
Tell HR before they go hunting:
1. **Unresolved missed punches** from yesterday/prior days (not hidden inside past calendar dates).
2. **Pending approvals blocking period close** (count + oldest pending age).
3. **Period lock status** (`Unlocked — X exceptions` vs. `Locked (Read-Only)`).
4. **Shift-aware status**: Separate `Not Yet Punched (shift started)` from `Upcoming (>2h away)` and `Active Overnight` so HR never chases someone whose shift hasn't started or who is mid-night-shift.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Chase or fix a missing/late punch** | Employee has `Absent`, `Late`, or `Missed Punch` after grace | Employee row with shift, expected vs. actual punch, and gap | Open inline detail drawer to **Regularize / Review Day** |
| **Clear approval backlog** | Pending approvals > 0 (especially near period end) | Blocker chip: `X approvals pending (oldest: Yd)` | **Review Pending Approvals** (opens `pending-approvals.jsx`) |
| **Lock attendance for payroll** | Period end reached & period is unlocked | Lock readiness chip: `0 exceptions — Ready` or `X blockers remain` | **Go to Attendance Lock** (or blocked state with blocker list) |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap for HR Dashboard |
| :--- | :---: | :--- |
| **Web Punch In/Out, Breaks, Overnight Shifts (18h lookback)** | ✅ | Backend/punch handles overnight, but `attendance/team.jsx` uses browser `new Date()` (`getLocalDateString`) with no 18h overnight lookback—night-shift workers risk showing as Absent/Missed Punch. |
| **Calm Manager Approval Queue (with overlap/frequency notes & attachments)** | ✅ | Exists in `attendance/pending-approvals.jsx`, but HR Dashboard needs the pending count + oldest-age blocker chip linking straight to it. |
| **Attendance Lock / Freeze Period (Company & Dept Scope, Audit Trail)** | ✅ | `AttendanceLocksPanel.jsx` exists inside `attendance/policies/index.jsx` (hard to discover) and isn't surfaced as a lock-readiness status on any dashboard. |
| **Multi-Tenant Isolation, Audit Logs, RBAC** | ✅ | RBAC (`usePermissions` / `useCapability`) exists in `team.jsx`, but there is no Attendance Audit Log UI (`3.1.15` Not Exists) to inspect HR dashboard/register overrides. |
| **Notifications / Email / Push Reminders** | ❌ Missing | HR cannot see reminder status or trigger a nudge for missed punches / stale approvals from the dashboard. |
| **Auto-Checkout / Missed-Punch Close Job** | ❌ Missing | Unclosed punches from prior days remain open indefinitely and accumulate as manual HR exceptions. |
| **Multi-Timezone per Branch** | ❌ Missing | `team.jsx` relies on browser local time; multi-branch HR cannot filter by branch or evaluate branch-local shift grace/day boundaries. |
| **Overtime Approval Workflow (OT auto-computed)** | ❌ Missing | OT exceptions cannot be surfaced as actionable approval items on the dashboard. |
| **Late-Penalty-to-LOP / Permission Offset Execution** | ❌ Missing | HR cannot preview pending LOP/late-penalty deductions before locking payroll. |

### Worst cases (Challenged by `red-team-hacker`)
1. **Empty org / holiday looks "100% healthy":** On 0 employees, 0 assigned shifts, or a holiday/weekly off, `0 Absent / 0 Blockers` falsely implies payroll-ready. **Design fix:** Show an explicit `No shifts scheduled — Holiday/Weekly Off` or `Setup incomplete — Assign shifts` banner (linking to `shift-roster.jsx`) and disable Lock readiness.
2. **Partial API failure fabricates "Absent":** If `employees` loads but `leaves`, `holidays`, or `pending-approvals` fails, employees on leave get marked `Absent` and blockers show `0`. **Design fix:** Never compute Absent or Ready-to-Lock from partial feeds; show a per-feed degraded banner (`Leave/Holiday data unavailable — counts paused`) with Retry and Lock CTA disabled.
3. **Stale morning cache & timezone drift:** Leaving the tab open from 9 AM to 1 PM shows stale counts; browser UTC/local time misclassifies branch shifts. **Design fix:** Show `Last synced Xm ago` + manual Refresh + auto-refresh on tab focus, and evaluate all shift/day boundaries in the selected branch's timezone.
4. **Wrong role hits URL directly:** Non-HR user opening the URL could see empty org counts or a Lock button that 403s. **Design fix:** Gate on HR capability before rendering org data; show a clean restricted state with a single link to `Team Today` (`attendance/team.jsx`) or `My Attendance` (`attendance/index.jsx`).
5. **Double-clicks on actions / Refresh:** Repeated clicks trigger duplicate regularizations, exports, or out-of-order responses. **Design fix:** Disable/spinner-lock action buttons while in-flight and abort/ignore superseded Refresh requests.
6. **Overnight shift collisions:** Yesterday's 10 PM–6 AM shift looks like a "Missed Punch" at 9 AM, and tonight's 10 PM shift looks "Not Yet Punched" all day. **Design fix:** Anchor to Shift Business Date with 18h+ lookback; label active night shifts `Active Overnight (ends 6:00 AM)` and separate `Upcoming (>2h away)` from actionable `Not Yet Punched`.
7. **Locked period still screams "Action Needed":** Showing red alerts or Regularize buttons on a locked period misleads HR. **Design fix:** When locked, switch blockers bar to calm `Period Locked (Read-Only)` with lock actor/timestamp, hide/disable Regularize/Notify/Lock actions, and demote prior-period items to informational.
8. **Tab-hopping for lazy users:** Scattering resolution across 5 routes loses context. **Design fix:** Keep the fixed 3-zone layout with an inline row drawer for quick review/regularize, and persist Branch/Date/Filter in URL query params on all drill-down links.

---

## 3.1.2 Employee Master (Attendance — Organisation Owned)

> **Current Code Status:** **Exists (Shared)** at `Frontend/src/pages/master-data/employees/index.jsx` & `form.jsx` (`constants/employeeForm.js`). Currently captures `reportingManager` and bank branch, **not** Attendance Policy, Shift, Leave Policy, Work Branch/Timezone, or Biometric/RFID IDs.
> **Shared-Component Rule:** `Employee Master` is shared across all 5 sellable modules (`2.1.2` Project, `3.1.2` Attendance, `4.1.1` CRM, `5.1.2` HRMS, `6.1.2` Support). Attendance-specific UI must **only** render when Attendance is licensed—never pollute CRM-only, Project-only, or Support-only tenants.

### 1. Purpose
Maintain the single shared employee directory and ensure every active employee has an assigned Shift, Attendance Policy, and Reporting Manager.

### 2. User
HR Admin / Organisation Admin.

### 3. Moment
Onboarding a new hire, updating reporting lines/shifts, or clearing unassigned setup gaps before payroll.

### 4. Need
**High** (shared master across all 5 modules).
- **Merge / Keep verdict:** **Keep ONE shared `Employee Master` using a Core + Module-Slot pattern.**
  - **Shared Core (always shown):** Employee ID, Name, Email, Dept, Designation, Reporting Manager, Join Date, Status.
  - **Attendance Slot (shown only when Attendance is licensed):** Shift, Attendance Policy, Leave Policy, Work Branch/Timezone, Biometric/RFID ID. *(Sibling modules plug in similarly: Project → Teams/Projects; CRM → Sales Team/Eligibility; HRMS → Docs/Lifecycle; Support → Support Team/Eligibility).*

### 5. Calm
3-zone layout (Conditional gap chip + Search/Filter bar → Compact directory table → Tabbed edit drawer):
- **Shown by default:**
  - Search + Filters (Status, Dept, plus **Attendance Setup Gap** filter *only if Attendance is licensed*) + `+ Add Employee` & `Import CSV`.
  - **Table columns:**
    - *Always:* **Employee** (name + ID), **Dept / Designation**, **Reporting Manager**, **Status** (Active/Inactive).
    - *1–2 modules licensed:* Show active module's summary badge (e.g., **Shift & Policy** when Attendance is active).
    - *3+ modules licensed (Full UNIO):* Collapse into **1 unified `Setup` badge** (`Complete` / `1 gap`) so the table never overflows horizontally.
- **Hidden until needed:** Module-specific tabs inside the Edit Drawer (render **only** tabs for licensed modules: `Basic`, `Work & Reporting`, `[Attendance & Leave]`, `[HRMS Docs]`, etc.).
- **Never shown:** Unlicensed module tabs/badges, raw database IDs, or JSON payloads.

### 6. Navigation
- **Shift Roster** → `attendance/shift-roster.jsx`
- **Attendance Policies** → `attendance/policies/index.jsx`
- **Leave Policies** → `master-data/leave-policies/index.jsx`
- **Org Chart** → `master-data/employees/org-chart.jsx`

### 7. Surfaced for them
- **Setup-gap alert chip** above the table (`X Active missing Shift/Policy`) so HR sees incomplete attendance setups without opening every profile.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Fix missing Shift/Policy** | Active employee lacks Shift or Policy | `Missing Shift/Policy` badge on row | Click badge for **1-step inline Shift/Policy popover** |
| **Bulk-onboard new hires** | Multiple rows selected | Sticky bulk bar (`X selected`) | **Bulk Assign Shift / Policy / Manager** |
| **Offboard / deactivate** | Employee exits | Active toggle on row/drawer | **Deactivate** (preserves history; prompts manager reassignment if needed) |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap for Employee Master |
| :--- | :---: | :--- |
| **5-Tier Effective-Dated Policy + Immutable `rules_snapshot`** | ✅ | Policies exist, but `employeeForm.js` has no **Attendance Policy** or **Shift** picker on the employee record. |
| **`LeavePolicy` M2M Scoping, Cross-Month Caps, Balance Ledger** | ✅ | Leave policies exist, but Employee Master has no **Leave Policy** assignment view/summary. |
| **Bulk Shift Assignment (100+ employees, atomic rollback)** | ✅ | Exists in `attendance/shift-roster.jsx`, not on Employee Master's table/bulk bar. |
| **Self-Service Biometric API (SHA-256 hashed key, 60s debounce)** | ✅ (email/id only) | Matches by email/ID only; Employee Master has no **Biometric / Device Employee Code** field. |
| **Multi-Timezone per Branch** | ❌ Missing | `employeeForm.js` only has bank `accountDetails.branch`, no **Work Branch / Timezone** assignment. |
| **Dedicated RFID Card UID Lookup** | ❌ Missing | No **RFID Card UID** field on Employee Master. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Module bleed across standalone buyers:** Hardcoding Attendance columns/tabs breaks UX for CRM-only or Project-only tenants. **UI fix:** Gate all Attendance chips, columns, bulk actions, and drawer tabs behind the Attendance license flag; collapse multi-module badges into 1 `Setup` pill when 3+ modules are active.
2. **Empty org / missing Shifts or Policies:** Blank table or empty dropdowns dead-end onboarding. **UI fix:** Show empty-state canvas (`Import CSV` / `+ Add Employee`) and an inline `+ Create Shift / Policy` link inside empty dropdowns.
3. **Failed dropdown loads & duplicate ID/Email:** Generic save errors wipe or stall work. **UI fix:** Show inline `Failed to load — Retry` inside dropdowns, and live collision hints on ID/Email (`Already used by [Name] (Inactive) — View / Reactivate?`).
4. **Lazy-user bulk setup (40+ hires):** Opening 40 drawers × multiple tabs is too slow. **UI fix:** Row checkboxes + conditional sticky `Bulk Assign Shift / Policy` bar + clickable 1-step inline popover on `Missing Shift/Policy`.
5. **Deactivating a Reporting Manager:** Turning `Active` off silently orphans direct reports (and module-owned work). **UI fix:** Intercept the toggle with a compact reassignment modal/popover (`Manages X employees — Reassign to [Manager]`) before deactivating.
6. **Tab-hidden validation:** Clicking Save fails on hidden tabs. **UI fix:** Show error-count badges on tab headers (`Attendance (2)`) and a `Save & Fix Next` footer button when clearing setup gaps.

---

## 3.1.3 Department, Designation & Branch (Attendance — Organisation Owned)

> **Current Code Status:** **Exists (Partial, Shared)** at `master-data/departments/` & `master-data/designations/`. **Branch** master page does not exist yet.
> **Shared-Component Rule:** Shared across all 5 sellable modules (`2.1.3`, `3.1.3`, `4.1.2`, `5.1.3`, `6.1.3`). Show `Departments` and `Designations` to all modules; show the `Branches` tab (and Branch Timezone/Location fields) **only** when Attendance or HRMS is licensed.

### 1. Purpose
Maintain the organisation's structural units (Departments, Designations, and work Branches) used for grouping employees, reporting, and branch-level attendance rules.

### 2. User
HR Admin / Organisation Admin.

### 3. Moment
Initial org setup, opening a new office/branch, or restructuring teams.

### 4. Need
**High** (foundational master data).
- **Merge / Keep verdict:** **Merge into ONE 3-tab Org Units page** (`Departments` | `Designations` | `[Branches]`) instead of 3 separate disconnected lists.

### 5. Calm
- **Shown by default:** 3-tab bar → Search + `+ Add [Unit]` → Table (`Name`, `Code`, `Time Zone` *[Branches only]*, `Active Employees` count, `Status`).
- **Hidden until needed:** Create/Edit drawer (`Name`, `Code`, `Parent/Head` optional, `Location & Time Zone` *[Branches only]*).
- **Never shown:** Raw IDs or unlicensed module tabs.

### 6. Navigation
- **Employee Master** → `master-data/employees/index.jsx` (via clickable `Active Employees` count)
- **Holiday Master** → `master-data/holidays/index.jsx` *(when Branches exist)*

### 7. Surfaced for them
- Clickable `Active Employees` count on each row so HR knows immediately why a unit cannot be deleted.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Add org unit** | Missing dept, role, or branch | `+ Add` button + inline form | **Create unit** |
| **Retire unused unit** | `Active Employees = 0` vs `> 0` | `Delete` enabled if `0`; disabled with `Reassign X employees` link if `> 0` | **Archive / Reassign & Delete** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Multi-Timezone per Branch** | ❌ Missing | `Departments` and `Designations` exist, but there is **no Branch Master** and no branch timezone field. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Empty org & hidden-tab URL trap:** Show a guided empty state on 0 records; if `?tab=branches` is opened when Attendance/HRMS isn't licensed, fall back cleanly to `Departments` with a brief notice.
2. **Blocked delete dead-end:** Make `Active Employees` clickable (opens filtered Employee Master) and offer **Archive** so admins don't rename units to `OLD - Sales`.
3. **Failed count load & double-clicks:** Show `—` (never `0`) if the employee-count fetch fails; lock Save while in-flight and preserve form values on error.

---

## 3.1.5 Shift Master (Attendance — Organisation Owned)

> **Current Code Status:** **Exists** at `Frontend/src/pages/master-data/shifts/index.jsx` & `form.jsx` (`configs/shifts.js`).

### 1. Purpose
Define reusable work shifts (start/end times, breaks, overnight rules, and weekly offs) to assign to employees.

### 2. User
HR Admin / Organisation Admin.

### 3. Moment
Initial Attendance setup or when introducing a new shift schedule (e.g., night shift).

### 4. Need
**High** (required before Attendance tracking or Roster planning works).
- **Merge / Keep verdict:** **Keep** as a dedicated Attendance master-data page.

### 5. Calm
- **Shown by default:** Search + `+ Add Shift` → Table (`Shift Name`, `Timing` e.g. `09:00 – 18:00`, `Overnight` badge if cross-midnight, `Break`, `Weekly Offs`, `Assigned` count, `Status`).
- **Hidden until needed:** Create/Edit drawer with **Live Schedule Preview** (`Net work hours: 8h 00m`, `Ends next day 06:00`).
- **Never shown:** Raw cron/lookback config or JSON snapshots.

### 6. Navigation
- **Shift Roster** → `attendance/shift-roster.jsx`
- **Employee Master** → `master-data/employees/index.jsx`

### 7. Surfaced for them
- **Live Overnight & Net Duration badge** in the editor so admins immediately see if `22:00 – 06:00` crosses midnight and how breaks affect net hours.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Create standard/night shift** | New schedule needed | Timing, break, weekly offs + live preview | **Save Shift** |
| **Edit in-use shift** | `Assigned > 0` | Warning banner: `Affects X assigned employees` | **Save & Apply to Future Roster** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Web Punch In/Out, Breaks, Overnight Shifts (18h lookback)** | ✅ | Overnight shifts supported; UI needs explicit live preview & Weekly-Off spillover warning. |
| **Rotational / Auto-Roster & Shift Swap** | ❌ Missing | Shifts are static templates; no rotational pattern or auto-roster rules in Shift Master. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Overnight & break-boundary math:** Prevent negative durations on `22:00 – 06:00`, block `Break > Shift Duration` inline, and flag when an overnight shift spills into a selected `Weekly Off` day.
2. **Silent impact on in-use edit/delete:** Warn `"Affects N assigned employees"` before saving timing edits, and make `Assigned` clickable when blocking deletion.
3. **Empty org & form-reset on error:** Offer 1-click starter templates (`General 9–6`, `Night 10–6`) on empty state, and never clear `Weekly Offs` checkboxes if Save fails.

---

## 3.1.6 Attendance Policy (Attendance — Organisation Owned)

> **Current Code Status:** **Exists** at `Frontend/src/pages/attendance/policies/index.jsx` & `master-data/attendance-policies/` (includes `STARTER_PRESETS`, geo-fence fields, and `AttendanceLocksPanel.jsx`).

### 1. Purpose
Configure how daily punches are classified (grace period, half-day/full-day thresholds, permission quota, and geo-fencing).

### 2. User
HR Admin / Organisation Admin.

### 3. Moment
Initial Attendance setup or when updating company lateness/geo-fence rules.

### 4. Need
**High** (core rule engine for Attendance).
- **Merge / Keep verdict:** **Keep, but separate `AttendanceLocksPanel` out to `3.1.12`**. Mixing rare policy setup with monthly payroll locking clutters this page; keep a single link to Locks instead.

### 5. Calm
- **Shown by default:** Preset strip (`Standard`, `Flexible`, `On-Site`) + Policy list (`Policy Name`, `Grace`, `Half/Full Day`, `Geo-Fence` pill, `Assigned` count, `Status`).
- **Hidden until needed:** Policy Editor drawer with grouped sections (`Timing & Thresholds`, `Permission Quota`, `Geo-Fence & Location` collapsed when off).
- **Never shown:** `rules_snapshot` JSON internals or payroll lock/unlock controls (move to `3.1.12`).

### 6. Navigation
- **Employee Master** → `master-data/employees/index.jsx`
- **Attendance Lock & Payroll** → `3.1.12` (once separated from this page)

### 7. Surfaced for them
- **Plain-language rule summary** on each card/row (e.g., `15m grace · 4h half / 8h full · Geo-fence off`) so HR doesn't have to open every policy to compare rules.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Quick-start policy** | Fresh org or new work mode | 3 starter preset cards | **Use Preset & Customize** |
| **Enable geo-fencing** | On-site / office-only rule | Lat/Long, Radius (m), Strict Block toggle | **Save Policy** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **5-Tier Effective-Dated Policy + Immutable `rules_snapshot`** | ✅ | Policies & presets exist in `attendance/policies/index.jsx`, though `AttendanceLocksPanel` is currently coupled into the same page. |
| **Geo-Fencing + Strict Safe Block + WFH Exemption** | ✅ | Geo-fence fields (`geo_fence_enabled`, `geo_fence_strict_block`, `geo_fence_radius_meters`) exist in `policies/index.jsx`. |
| **Overtime Approval Workflow (OT auto-computed)** | ❌ Missing | No OT threshold/approval rules in Attendance Policy UI. |
| **Late-Penalty-to-LOP / Permission Offset Execution** | ❌ Missing | No late-to-LOP deduction rule configuration in Policy UI. |
| **Selfie / Liveness & GPS Mock-Location Detection** | ❌ Missing | No selfie/liveness or mock-GPS toggle in Geo-Fence settings. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Preset misclick & inverted thresholds:** Confirm before a starter preset overwrites an edited form; validate inline against `Grace > Half-Day`, `Half-Day >= Full-Day`, or `Geo-fence enabled` with `0`/empty radius.
2. **Coupled `AttendanceLocksPanel` failure:** Move Locks to `3.1.12` (leaving a compact status link here) so a Locks API error never breaks Policy editing.
3. **Deactivating the last fallback policy:** Block deactivating/deleting the org's only active policy (or one with assigned employees) until a replacement is chosen.

---

## 3.1.7 Leave Policy (Attendance — Organisation Owned)

> **Current Code Status:** **Exists** at `Frontend/src/pages/master-data/leave-policies/index.jsx`, `form.jsx`, and `Frontend/src/pages/master-data/leave-types/index.jsx`.
> **Shared-Component Rule:** Owned by Attendance, and also surfaced under HRMS (`5.1.9 Leave & Holiday Setup`) when HRMS is licensed—keep one shared implementation.

### 1. Purpose
Define leave types (CL, SL, PL, Comp-Off) and entitlement rules (annual quota, accrual, carry-forward, and caps).

### 2. User
HR Admin / Organisation Admin.

### 3. Moment
Annual leave-year setup or when introducing a new leave category/policy.

### 4. Need
**High** (required for leave balances and employee leave applications).
- **Merge / Keep verdict:** **Merge `Leave Policies` and `Leave Types` into ONE 2-tab page** (`Leave Policies` | `Leave Types`) so HR doesn't bounce between two separate master-data routes.

### 5. Calm
- **Shown by default:** 2-tab bar → Search + `+ Add` → Table (`Policy / Leave Type`, `Quota`, `Accrual`, `Carry-Forward`, `Assigned Scope`, `Status`).
- **Hidden until needed:** Policy Editor drawer (`Entitlement & Accrual`, `Carry-Forward & Expiry`, `Application Limits & Docs`).
- **Never shown:** Raw ledger transactions (`3.1.9` handles balances) or internal M2M IDs.

### 6. Navigation
- **Leave Balances** → `master-data/leave-transactions/index.jsx`
- **Team / Leave Calendar** → `attendance/leaves/calendar.jsx`

### 7. Surfaced for them
- **Policy summary chip** per row (`12/yr · Monthly · Carry-fwd: 5`) and clear distinction between `0` (disabled) and `—` (unlimited/unset).

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Create leave type & policy** | New leave category needed | Tabbed Leave Type / Policy form | **Save Policy** |
| **Retire a policy** | Old policy replaced | `Assigned Scope` count + Archive/Delete | **Archive Policy** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **`LeavePolicy` M2M Scoping, Cross-Month Caps, Balance Ledger** | ✅ | Exists across `leave-policies/` and `leave-types/`, but split across two separate routes instead of one 2-tab flow. |
| **Sandwich Rule** | ❌ Missing | No sandwich-rule toggle (counting weekly offs/holidays between leave days) in Leave Policy UI. |
| **Year-End Carry-Forward Rollover Job** | ❌ Missing | Carry-forward limits can be configured, but no rollover status/preview or next-year trigger exists. |
| **Optional / Floating Holidays** | ❌ Missing | No floating/optional holiday quota support in Leave Policy. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Chicken-and-egg empty state:** If `Leave Types` is empty when creating a Leave Policy, put an inline `+ Create Leave Type` action inside the Leave Type dropdown.
2. **Boundary math & `0` vs. blank:** Block `Carry-Forward > Annual Quota` and `Max Continuous Days > Quota` inline; visually label `0` as `None (0)` and blank as `Unlimited` so admins don't misread them.
3. **In-use delete & tab-switch loss:** List blocking policies/groups when deleting an in-use Leave Type, preserve search/draft state across tab switches, and show `—` (never `0`) if scope counts fail to load.

---

## 3.1.8 Holiday Master (Attendance — Organisation Owned)

> **Current Code Status:** **Exists** at `Frontend/src/pages/master-data/holidays/index.jsx` & `form.jsx` (`configs/holidays.js`).
> **Shared-Component Rule:** Shared between Attendance (`3.1.8`) and HRMS (`5.1.9`). Show `Applicable Branch` scoping only when Branches exist.

### 1. Purpose
Maintain the annual holiday calendar (national, regional, company holidays) used for attendance and leave calculations.

### 2. User
HR Admin / Organisation Admin.

### 3. Moment
Before the start of a new calendar year, or when adding an ad-hoc public holiday.

### 4. Need
**High** (prevents false absences and wrong leave deductions on holidays).
- **Merge / Keep verdict:** **Keep** as one shared Holiday Master across Attendance & HRMS.

### 5. Calm
- **Shown by default:** Year picker (`2026`) + Branch filter *(if Branches exist)* + `List | Calendar` toggle + `+ Add Holiday` / `Import CSV` → Table (`Date & Day`, `Holiday Name`, `Category`, `Applicable To`, `Status`).
- **Hidden until needed:** Add/Edit modal (`Name`, `Date`, `Category`, `Branch Scope` default `All`) and CSV import preview modal.
- **Never shown:** Raw timezone offsets or past-year clutter (filtered by Year picker).

### 6. Navigation
- **Team / Leave Calendar** → `attendance/leaves/calendar.jsx`
- **Department, Designation & Branch** → `3.1.3`

### 7. Surfaced for them
- **Duplicate / overlap warning** if two holidays fall on the same date for the same branch/scope.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Set up new year's holidays** | New year selected with 0 holidays | Empty year state | **Copy Recurring from Prior Year** or **Import CSV** |
| **Add / edit holiday** | New or changed holiday | Date, Name, Branch scope | **Save Holiday** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Optional / Floating Holidays** | ❌ Missing | Holidays are fixed/mandatory; no `Optional / Floating` flag or employee-pick limit. |
| **Multi-Timezone per Branch** | ❌ Missing | No Branch Master (`3.1.3`) yet to scope regional holidays cleanly per branch timezone. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Empty new year & view mismatch:** Selecting an empty year (e.g., `2027`) should offer a 1-click `Copy recurring from 2026` / `Import CSV`; keep the Branch filter synced between `List` and `Calendar` views and badge `All Branches` vs. branch-specific dates.
2. **All-or-nothing CSV import failure:** Show a row-level error preview (`DD/MM` format, duplicate date, unknown branch) with `Skip invalid & import valid` instead of failing the whole file silently.
3. **Past/today holiday edit & Branch load failure:** Warn when editing/deleting today's or a past holiday (`Existing attendance records won't auto-recalculate`); if Branches fail to load in the modal, show inline `Retry` without blocking `All Branches` save.

---

## 3.1.4 Roles & Permissions (Attendance — Organisation Owned)

> **Current Code Status:** **Exists (Shared, 3 redundant pages)** at `settings/roles.jsx` (calm business-module editor), `settings/role-permissions.jsx` (developer-heavy ABAC matrix with `isSelf`/`isRef` jargon), and `master-data/roles/` (basic CRUD).
> **Shared-Component Rule:** Shared across all 5 sellable modules (`2.1.4`, `3.1.4`, `4.1.4`, `5.1.14`, `6.1.5`). Render **only** the permission accordions for modules licensed to the tenant (`useModuleAccess`).

### 1. Purpose
Let organisation admins configure what each role can view, create, edit, approve, and lock across their licensed UNIO modules in plain business language.

### 2. User
Organisation Admin / HR Admin.

### 3. Moment
Initial org setup, creating a custom role (e.g., Branch HR, Shift Lead), or adjusting manager team/branch scope.

### 4. Need
**High** (shared governance across all 5 modules).
- **Merge / Keep verdict:** **Merge all 3 existing pages into ONE page** using the `settings/roles.jsx` business-module layout. Retire the raw `REGISTRY_FUNCTIONS` (`isSelf`, `isRef`) matrix from ordinary admin UX and remove the duplicate `master-data/roles/` list.

### 5. Calm
2-pane layout (Left: searchable Role list → Right: licensed-module accordions + sticky Save bar):
- **Shown by default:**
  - **Left pane:** Searchable role list with `System` lock badge, `X employees` count, dirty dot on unsaved edits, and `+ New Role` (with inline `Copy from existing role`).
  - **Right pane:** Only licensed module accordions (e.g., *Attendance & Time*, *Leaves & Regularization*). Each accordion header shows a live summary pill (`Team Scope · 4 actions`) and `Expand / Collapse All`.
  - **Inside each accordion:** Plain **Scope** selector (`Own`, `Team`, `Branch`, `All`), **Action** toggles (`View`, `Create`, `Edit`, `Approve`, `Export`, `Lock/Unlock`), and **Sensitive Fields** toggle (e.g., `GPS Punch Coordinates`).
- **Hidden until needed:** Confirmation modal when saving high-impact changes (`Affects X employees`) or switching roles with unsaved edits.
- **Never shown:** Unlicensed modules, raw model names, or developer registry keys (`isSelf`, `isTeamMember`, `isRef`).

### 6. Navigation
- **Employee Master** → `master-data/employees/index.jsx` (via clickable `X employees` count)
- **Audit Log** → `3.1.15` (to review past permission changes)

### 7. Surfaced for them
- **Impact summary & unsaved bar:** Shows `Affects X employees` (or `No employees assigned yet`) before saving, and flags when `View` is off so dependent actions don't look active.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Create custom role** | New responsibility needed | `+ New Role` modal with `Copy from [Role]` starter | **Create & Customize** |
| **Adjust role scope/actions** | Manager needs Team vs. Branch access | Module accordion with Scope & Action toggles | **Save Changes** (with employee impact count) |
| **Delete unused role** | `Employees = 0` and not a System role | `Delete` enabled if `0`; disabled with `Reassign X employees` link if `> 0` | **Delete Role** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Multi-Tenant Isolation, Audit Logs, RBAC** | ✅ | `settings/roles.jsx` & `usePermissions` work, but 3 overlapping UI pages exist (`roles.jsx`, `role-permissions.jsx`, `master-data/roles/`) and `roles.jsx` lacks an `Audit Log` link. |
| **Multi-Timezone per Branch** | ❌ Missing | No `Branch` scope option in `roles.jsx` yet (depends on `3.1.3` Branch Master). |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Unsaved edits lost on role switch:** Clicking another role or nav link mid-edit wipes work. **UI fix:** Show a dirty dot on the edited role row and a `Save & Switch / Discard / Stay` modal before leaving.
2. **In-use or built-in role deletion:** Silent disabled `Delete` confuses admins. **UI fix:** Show a lock badge on built-in roles; when `employees > 0`, disable `Delete` with `Assigned to X employees — Reassign` link.
3. **Blank `+ New Role` fatigue:** Starting with all toggles OFF takes too many clicks. **UI fix:** Put `Copy permissions from [Role]` inline inside `+ New Role`, and show a clean empty state for `0 permissions` or single-module tenants.
4. **Accordion hunting & broken toggles:** Closed accordions hide active rights, and `Edit ON` with `View OFF` is invalid. **UI fix:** Show a live summary pill on each closed accordion (`Attendance · Team · 4 actions`), add `Expand/Collapse all`, and auto-disable/clear dependent actions when `View` is OFF.
5. **3-page legacy confusion & `0` employee copy:** Admins used to 3 routes will hunt for tabs. **UI fix:** Unify under one header (no legacy sub-tabs), add role search in the left pane, and phrase impact copy cleanly (`No employees assigned yet` vs. `Affects 14 employees`).

---

## 3.1.9 Leave Balances (Attendance — Organisation Owned)

> **Current Code Status:** **Exists (Partial)** — `master-data/leave-transactions/index.jsx` (`configs/leave-transactions.js`) is a read-only raw transaction dump, and `attendance/leaves/calendar.jsx` only shows the logged-in user's own `Balance Ledger`. **No HR-wide Leave Balances or Adjustment UI exists yet.**

### 1. Purpose
Let HR review every employee's leave balance math (`Opening`, `Accrued`, `Used`, `Pending`, `Available`) and apply traceable manual adjustments.

### 2. User
HR Admin / Payroll Operations.

### 3. Moment
Monthly leave audit, mid-year onboarding credits, balance dispute resolution, or pre-payroll lock verification.

### 4. Need
**High** (critical for payroll accuracy and employee trust).
- **Merge / Keep verdict:** **Build/Keep ONE HR Leave Balances page** that replaces the raw `leave-transactions/` dump as the main screen, using a row **Ledger History Drawer** for the transaction trail.

### 5. Calm
- **Shown by default:**
  - Dismissible top alert strip if issues exist: `X employees have negative or over-pending balances`.
  - Filter bar (`Period/Year`, `Leave Type`, `Department`, `Search`) + `Negative / Over-Pending` quick chip.
  - Right-aligned `tabular-nums` table (`Employee`, `Leave Type`, `Opening`, `Accrued`, `Used`, `Pending`, `Available`, pinned `Adjust` button).
  - Subtle formula hint: `Available = Opening + Accrued − Used − Pending`.
- **Hidden until needed:**
  - **Ledger History Drawer** (on row click: pinned summary bar + chronological credit/debit trail).
  - **Adjust Balance Modal** (quick-tap `-1 / -0.5 / +0.5 / +1` chips + decimal input, `Mandatory Reason`, live `Current → New Available` preview).
- **Never shown:** Raw Mongo/DB IDs or unlogged balance overwrites.

### 6. Navigation
- **Leave Policy** → `3.1.7`
- **Team / Leave Calendar** → `attendance/leaves/calendar.jsx`
- **Pending Approvals** → `attendance/pending-approvals.jsx`
- **Attendance Lock & Payroll** → `3.1.12`

### 7. Surfaced for them
- **Negative / Over-Pending flags:** Highlight negative `Available` in red (`-1.5 d`) and `Pending > Available` in amber before payroll lock.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Adjust employee balance** | Onboarding credit, comp-off correction, or dispute | Adjust modal with `Current → New Available` preview & reason | **Save Adjustment** |
| **Audit disputed balance** | Employee questions remaining days | Row drawer with full credit/debit transaction timeline | **Inspect Ledger / Adjust** |
| **Bulk credit / adjust** | Multiple rows selected | Sticky bulk bar (`Adjust Selected (N)`) | **Apply Bulk Adjustment** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **`LeavePolicy` M2M Scoping, Cross-Month Caps, Balance Ledger** | ✅ | Backend/personal ledger exists in `leaves/calendar.jsx`, but **no HR-wide balance grid or adjustment UI** exists. |
| **Year-End Carry-Forward Rollover Job** | ❌ Missing | No year-end rollover preview/status or batch rollover action in Leave Balances. |
| **Sandwich Rule** | ❌ Missing | No sandwich-rule deduction indicator in `Used` / Ledger History when weekly offs or holidays are counted against a balance. |
| **Optional / Floating Holidays** | ❌ Missing | No floating-holiday balance tracking. |
| **Medical Emergency (Undetermined Return / Balance Override)** | ❌ Missing *(Product gap)* | No emergency leave mode for undetermined duration or controlled negative-balance override pending medical proof. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Empty org / no Leave Policy:** Collapse filters when `policies === 0` and show a single CTA (`Set up Leave Policy → 3.1.7`), reserving `No matching balances` for filter misses.
2. **Negative vs. Pending math confusion:** Display the `Available = Opening + Accrued − Used − Pending` hint, red pill for negative `Available`, and amber warning when `Pending > Available`.
3. **Failed ledger load in drawer:** Keep the employee's pinned balance summary visible at the top of the drawer and show an inline `Retry` state in the timeline body (with `Adjust Balance` still accessible).
4. **Half-day (`0.5`) & accrual decimals:** Right-align all numeric columns with `tabular-nums`, and provide `-1 / -0.5 / +0.5 / +1` quick chips beside a decimal input in the Adjust modal.
5. **Lazy-user repetition & modal misclicks:** Pin `Adjust` in the rightmost column, add a sticky `Adjust Selected (N)` bulk bar, and block accidental backdrop close (or prompt `Discard?` + draft save) when `Days` or `Reason` is touched.

---

## 3.1.10 Attendance Register (Attendance — Organisation Owned)

> **Current Code Status:** **Exists (Partial)** — `hrms/daily-attendance.jsx` is a read-only `ReportPageLayout` report, and `attendance/[id].jsx` is a single-record approval view. **No interactive HR Attendance Register with raw-vs-edited comparison or manual correction drawer exists yet.**

### 1. Purpose
Provide the authoritative daily log of employee punches, worked hours, and statuses, with traceable manual corrections when exceptions occur.

### 2. User
HR Admin / Payroll Operations.

### 3. Moment
Investigating daily punch discrepancies, fixing missed punches before payroll lock, or auditing raw device punches against manual edits.

### 4. Need
**High** (source of truth for payroll preparation).
- **Merge / Keep verdict:** **Keep as the interactive operational Register** (distinct from `3.1.13 Reports`, which is aggregate analytics).

### 5. Calm
- **Shown by default:**
  - Filter bar (Date Range defaulting to `Today` or current open cycle, Branch, Dept, Shift, Employee Search) + quick chips (`Missing Punch`, `Late`, `Overtime`, `Edited`).
  - Table (`Employee`, `Shift Date`, `Shift`, `First In / Last Out` + `+N punches` / `+1d` overnight tag, `Breaks`, `Worked`, `Status` + `Edited` / `Regularized` / `Lock` badge, pinned `Edit` or `View` action).
- **Hidden until needed:** **Punch & Edit History Drawer** (on row click: chronological punch timeline, raw device vs. corrected values, edit audit trail, inline Edit form with mandatory reason, and `Prev / Next Exception` stepper).
- **Never shown:** Raw GPS/biometric JSON payloads or active Edit/Save controls on locked dates.

### 6. Navigation
- **HR Dashboard** → `3.1.1`
- **Pending Approvals** → `attendance/pending-approvals.jsx`
- **Attendance Lock & Payroll** → `3.1.12`
- **Reports** → `attendance/reports.jsx`

### 7. Surfaced for them
- **Inline exception & lock cues:** Highlight `Missing Punch`, `Unpaired`, `Late`, `Overtime`, `Edited`, and per-row `Locked` icons so HR spots what needs fixing vs. what is read-only at a glance.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Fix missed / wrong punch** | `Missing Punch` or `Unpaired` row on unlocked date | Drawer with shift window, punch timeline, and live worked-hours preview | **Save Correction** (with mandatory reason) |
| **Batch-fix exceptions** | Multiple unlocked exception rows selected | Sticky bulk bar (`Bulk Regularize`) | **Fill Shift End / Set Status** (with shared reason) |
| **Audit raw vs. edited** | `Edited` or `Regularized` badge on row | Drawer comparing original device punch vs. override + actor/reason | **Inspect History** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Web Punch In/Out, Breaks, Overnight Shifts (18h lookback)** | ✅ | Backend handles overnight, but `hrms/daily-attendance.jsx` is read-only and lacks `+1d` overnight indicators or an edit drawer. |
| **Self-Service Biometric API (SHA-256 hashed key, 60s debounce)** | ✅ (email/id only) | No UI in Register to inspect/ignore duplicate biometric taps beyond 60s or view punch source (`Web` / `Biometric`). |
| **Attendance Lock / Freeze Period (Company & Dept Scope)** | ✅ | Lock exists in backend/panel, but Register has no per-row lock indicator or read-only lock guard. |
| **Auto-Checkout / Missed-Punch Close Job** | ❌ Missing | Unclosed punches remain open until HR manually edits them in the Register. |
| **Overtime Approval Workflow (OT auto-computed)** | ❌ Missing | OT is computed, but Register has no OT approve/reject action. |
| **Late-Penalty-to-LOP / Permission Offset Execution** | ❌ Missing | No LOP/offset status column or adjustment indicator in Register. |
| **Multi-Timezone per Branch** | ❌ Missing | No Branch filter or branch-local time display in Register. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Empty or massive date range:** Default to `Today` (or open cycle) with a max-range cap + pagination bar; split empty states into *No data for period* vs. *No rows match filters* with a 1-click **Clear filters** CTA.
2. **Overnight shifts crossing midnight (`22:00 → 06:00`):** Anchor `Date` to **Shift Date**, append `+1d` on next-day `Out`, and show the shift window in the drawer header so HR doesn't "fix" a valid night shift.
3. **Mixed locked/unlocked date ranges:** Use per-row lock icons (with lock cycle tooltip), swap `Edit` to `View` on locked rows, and render the drawer in strict read-only mode with a `Locked by Payroll` banner.
4. **Multiple punches / double taps in one day:** Show `First In / Last Out` with a `+N punches` / `Unpaired` chip inline; inside the drawer, show a chronological punch timeline with a 1-click **Ignore duplicate** toggle.
5. **Lazy-user drawer & batch friction:** Add **Prev / Next Exception** stepper arrows inside the drawer (staying in flow without closing), plus row checkboxes with a **Bulk Regularize** bar (`Fill Shift End` + shared reason).

---

## 3.1.11 Devices, Biometric & Vertical ERP Sync (Attendance — Organisation Owned)

> **Current Code Status:** **Not Exists** as a standalone page (backend self-service Biometric API with SHA-256 `X-Integration-Key` & 60s debounce exists; geo-fence fields currently live inside `attendance/policies/index.jsx`).
> **Commercial Priority (Phase A):** Directly unlocks **Existing Axinix Vertical ERP Clients** (`Textile`, `Cafe`, `One School Teacher ERP`) and eliminates the **2-day/month biometric CSV headache**.

### 1. Purpose
Let HR and IT admins self-serve connect biometric hardware, Axinix Vertical ERPs, and office geo-fence locations in minutes—and see live sync health without needing support tickets.

### 2. User
HR Admin / Organisation Admin / IT Setup Contact.

### 3. Moment
Initial onboarding (connecting biometric devices or Vertical ERP) or troubleshooting a missed/rejected device punch.

### 4. Need
**High** (primary commercial wedge for Vertical ERP & factory/office buyers).
- **Merge / Keep verdict:** **Build ONE dedicated `Devices & Locations` page** with 3 clean tabs (`Biometric Devices` | `Vertical ERP Sync` | `Work Locations & Geo-Fence`), moving location/radius management out of `3.1.6` Policy clutter.

### 5. Calm
- **Shown by default:**
  - 3-tab bar (`Biometric Devices` | `Vertical ERP Sync` | `Work Locations`).
  - **Biometric Devices tab:** Device list (`Device Name`, `Branch`, `Sync Method: Webhook / Push`, `Last Sync`, `Status` pill: `Connected` / `Delayed` / `Error`) + `+ Connect Device` + `3-Minute Setup Guide` link.
  - **Vertical ERP Sync tab:** One-click connector cards (`Textile ERP`, `Cafe ERP`, `One School Teacher ERP`) showing `Sync Status`, `Last Employee/Attendance Pull`, `Unmapped IDs` count, and `Sync Now`.
  - **Recent Punch Rejections strip:** Plain-English errors (`Employee Code B-104 not found — Map ID` or `Duplicate tap ignored within 60s`).
- **Hidden until needed:** **Connect Device Drawer** (generates `Webhook URL` + masked `X-Integration-Key` with 1-click Copy & `Send Test Punch` verifier) and **Raw Sync Logs** drawer.
- **Never shown:** Unmasked integration secrets after initial reveal, raw HTTP stack traces, or vendor-specific desktop SDK installers.

### 6. Navigation
- **Employee Master** → `3.1.2` (to map missing Biometric / Device Employee Codes)
- **Attendance Register** → `3.1.10` (to inspect synced punches)
- **Import / Export** → `3.1.14` (fallback CSV upload for offline devices)

### 7. Surfaced for them
- **Unmapped Device Code & Stale Sync alerts:** Highlight `X device punches couldn't match an employee` with a 1-click `Map to Employee` popover, and warn if a connected device hasn't synced in `>2 hours`.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Connect biometric device** | New device or onboarding | Webhook URL + `X-Integration-Key` + `Send Test Punch` | **Verify & Save Device** |
| **Fix unmapped punch** | Device code not matched to Employee Master | `Code B-104` + employee picker | **Map Employee Code** |
| **Link Axinix Vertical ERP** | Tenant uses Textile / Cafe / School ERP | ERP connector card + employee/branch mapping preview | **Enable & Sync Now** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Self-Service Biometric API (SHA-256 hashed key, 60s debounce)** | ✅ (Backend) | Backend API exists, but **no UI exists** to generate/rotate `X-Integration-Key`, run a test punch, or view rejected punches. |
| **Native Vertical ERP Sync (Textile / Cafe / School)** | ❌ Missing | Planned Phase A connector to pull employee/attendance/billing summaries from Axinix vertical ERPs. |
| **Dedicated RFID Card UID Lookup** | ❌ Missing | Device punch matching currently uses email/employee code only; no RFID UID field. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Revealing `X-Integration-Key` repeatedly:** Showing the raw secret on every page load is a security risk. **UI fix:** Show the full key **once** on creation (with Copy button), then mask as `axn_live_••••9f2a` with a `Rotate Key` confirmation modal.
2. **Silent webhook failure during setup:** Admin pastes URL into device software and thinks it works. **UI fix:** Include a live **`Waiting for Test Punch…`** listener in the Connect drawer that turns green the second a test payload lands.
3. **Unmapped employee codes silently dropped:** Biometric machines use numeric IDs (`1042`) while HR uses emails. **UI fix:** Queue unmatched codes in an `Unmapped Punches` strip with a 1-click `Link to Employee` dropdown instead of discarding them.

---

## 3.1.12 Attendance Lock & Payroll Export (Attendance — Organisation Owned)

> **Current Code Status:** **Exists (Partial)** — `AttendanceLocksPanel.jsx` currently lives inside `attendance/policies/index.jsx` (basic date-range + department lock/unlock only). **No pre-lock readiness checklist, period totals table, or versioned payroll export UI exists yet.** (`PeriodClosuresTab.jsx` handles broader financial closures on the Payroll/Accounts side.)
> **Module Independence Rule:** Must work standalone for Attendance-only buyers (exporting clean CSV/XLSX for external payroll) and integrate seamlessly when UNIO Payroll is also licensed (`Sync to Payroll` split-button option).

### 1. Purpose
Finalise an attendance period (freeze edits) and export verified, versioned payable-day totals for payroll.

### 2. User
HR Admin / Payroll Operations.

### 3. Moment
End of payroll cycle (monthly/bi-weekly) when closing attendance and handing off totals.

### 4. Need
**High** (critical monthly payroll gate).
- **Merge / Keep verdict:** **Promote `AttendanceLocksPanel` out of `3.1.6` Policies into this dedicated page**, adding the pre-lock checklist, period summary table, and versioned export.

### 5. Calm
- **Shown by default:**
  - Period + Scope bar (`Month / Custom Range`, `Company / Dept`) + 3-state status pill (`Unlocked (Editable)` · `Locked v2 (Current)` · `Locked v2 — Export Outdated`).
  - **Pre-Lock Readiness Strip:** Clickable blocker chips (`X Pending Approvals`, `Y Missing Punches`, `Z Negative Leave`) passing Period/Scope/`backTo` context.
  - **Period Summary Table:** `Employee`, `Payable Days`, `LOP`, `OT Hours`, `Exceptions` (right-aligned `tabular-nums`).
  - **Sticky Action Bar:** `Lock Period` (or `Unlock`) + smart Export split-button (`Export Payroll CSV/XLSX`, or `Sync to Payroll` when Payroll is licensed) + latest 1-liner (`Locked v2 · Re-download`).
- **Hidden until needed:**
  - **Lock / Unlock Confirmation Modal** (blocker breakdown + acknowledgment checkbox + quick-select unlock reason chips).
  - Collapsible **Lock & Export History** drawer (`Version`, `Timestamp`, `Actor`, `Current` vs. `Superseded`, `Re-download`).
- **Never shown:** Unversioned overwrite exports or active `Export Final Payroll` on an unlocked period.

### 6. Navigation
- **Pending Approvals** → `attendance/pending-approvals.jsx`
- **Attendance Register** → `3.1.10`
- **Leave Balances** → `3.1.9`
- **UNIO Payroll** → `payroll/index.jsx` *(shown only if Payroll module is licensed)*

### 7. Surfaced for them
- **Blocker counts & stale-export warning:** Surface unresolved exceptions before locking, and flag `Export Outdated` if a period was unlocked, edited, and re-locked after the last export.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Clear blockers & lock period** | Period end reached; `Unlocked` | Readiness strip + Period Summary totals | **Lock Period** (or `Lock with X exceptions…`) |
| **Export payroll file** | Period is `Locked` | Current version badge + last-used format | **Export Payroll** (`Export Draft Preview` if unlocked) |
| **Reopen for emergency fix** | `Locked` period needs correction | Unlock modal with quick reason chips (`Missed Punch`, `Late Leave`, `OT Fix`) | **Unlock Period** (increments version on re-lock) |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Attendance Lock / Freeze Period (Company & Dept Scope, Audit Trail)** | ✅ | `AttendanceLocksPanel.jsx` exists, but it is buried inside `attendance/policies/index.jsx` and lacks pre-lock checklist, totals, and export versioning. |
| **Overtime Approval Workflow (OT auto-computed)** | ❌ Missing | OT is computed, but unapproved OT cannot be flagged as a pre-lock blocker yet. |
| **Late-Penalty-to-LOP / Permission Offset Execution** | ❌ Missing | `LOP` column cannot reflect automated late-penalty deductions until that rule engine exists. |
| **Multi-Timezone per Branch** | ❌ Missing | No Branch scope filter for locking/exporting branch-specific cycles. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Overlapping custom/dept lock ranges:** Selecting a range/company that partially overlaps an existing lock mixes frozen/editable rows. **UI fix:** Show an inline **Range Conflict Banner** naming the colliding lock, disable `Lock Period`, and offer a 1-click `Snap to next unlocked range`.
2. **Locking with unresolved blockers & lost context:** Hard-blocking 500 staff for 1 missing punch stalls payroll. **UI fix:** Preserve `Period + Scope + backTo` in Readiness links; allow `Lock with X exceptions…` via a confirmation modal with blocker breakdown and an `Exclude unresolved` toggle.
3. **Unlock → edit → re-lock version confusion:** Payroll Ops can accidentally download a stale `v1` file or export an unlocked period. **UI fix:** Use the 3-state status pill (`Unlocked` / `Locked v2 (Current)` / `Export Outdated`), label unlocked exports `Export Draft Preview`, and badge history rows `Current` vs. `Superseded`.
4. **Partial/failed load masquerading as "0 blockers":** Timeout showing empty/zero counts tricks HR into locking. **UI fix:** Disable `Lock` & `Export` on partial/failed loads (with inline Retry) and on empty scope; show an explicit `All checks passed • Ready to lock` state when verified `0`.
5. **Lazy-user export & unlock friction:** Re-picking export targets or typing unlock reasons from scratch wastes clicks. **UI fix:** Remember last-used export target on the sticky split-button, surface `Locked v2 · Re-download` above the collapsed History drawer, and add quick-select reason chips in the Unlock modal.

---

## 3.1.13 Reports (Attendance — Organisation Owned)

> **Current Code Status:** **Exists** at `Frontend/src/pages/attendance/reports.jsx` (`attendance/monthly-summary.jsx` redirects here; `hrms/daily-attendance.jsx` covers `H-05` daily punch report).
> **Shared-Scope Note:** Serves both **HR Reports (`3.1.13`)** (org/branch scope) and **Team Reports (`3.2.5`)** (manager team scope) via one unified Reports page.

### 1. Purpose
Give HR and Operations clean, formula-consistent attendance and leave analytics (lateness, early exits, overtime, leave, and absence trends) for review, drill-down, and export.

### 2. User
HR Admin / Payroll Operations (and Team Leads/Managers for `3.2.5` scoped to their reporting team).

### 3. Moment
Weekly/monthly attendance reviews, leadership reporting, or investigating repeat lateness/overtime patterns.

### 4. Need
**High** (read-only analytics, distinct from `3.1.10` daily Register edits and `3.1.12` Payroll Lock).
- **Merge / Keep verdict:** **Keep as one unified Reports route** (retire the redundant `attendance/monthly-summary.jsx` redirect once routes settle).

### 5. Calm
- **Shown by default:**
  - Persistent **Filter Bar** *above* the tabs (`Month / Range`, `Branch`, `Dept`, `Shift`, `Employee Search`) + active-filter chip strip (`Clear all`).
  - **Report Type Tabs:** `Monthly Matrix` | `Late & Early Exit` | `Overtime` | `Leave & Absence`.
  - Persistent amber **`Provisional — Period Unlocked`** banner (with `Go to Lock →` link) when viewing an unlocked/mid-month period.
  - **4-card KPI strip** (with `?` formula tooltips) + Data Table (`Export CSV/Excel` & `Print` with active filters + generated timestamp).
- **Hidden until needed:** Day-cell popover (`Open Register 3.1.10`) on the Monthly Matrix, and formula breakdown tooltips.
- **Never shown:** Inline punch-editing controls (belong in `3.1.10`), raw JSON/DB IDs, or unlabeled provisional numbers.

### 6. Navigation
- **Attendance Register** → `3.1.10` (on row/day-cell drill-down)
- **Attendance Lock & Payroll** → `3.1.12` (from the Provisional banner)

### 7. Surfaced for them
- **`Provisional — Period Unlocked` banner** + `PROVISIONAL (AS OF <DATE/TIME>)` stamp on Print/Export so mid-month numbers are never mistaken for final payroll totals.
- **Outlier highlights:** Surface repeat-late or high-OT employees at the top of their respective tabs.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Investigate repeat late / OT** | Outlier row in `Late` or `Overtime` tab | Employee summary + day breakdown | **Open Register (`3.1.10`)** for that employee/period |
| **Share / archive report** | Monthly review or audit request | Filtered table + active-filter summary | **Export CSV/Excel** or **Print** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Web Punch In/Out, Breaks, Overnight Shifts (18h lookback)** | ✅ | `reports.jsx` computes Present/Late/Absent/Leave/OT, but lacks `Provisional` lock banners, frozen matrix columns, and multi-tab separation. |
| **Overtime Approval Workflow (OT auto-computed)** | ❌ Missing | `reports.jsx` sums `overtimeHours`, but cannot separate `Approved OT` vs. `Unapproved OT`. |
| **Late-Penalty-to-LOP / Permission Offset Execution** | ❌ Missing | No automated late-penalty-to-LOP deduction column in Reports. |
| **Multi-Timezone per Branch** | ❌ Missing | No Branch filter or branch-timezone grouping in `reports.jsx`. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Wide 31-day Monthly Matrix horizontal scroll:** Employee names and row totals scroll off-screen on 1366px displays. **UI fix:** Freeze **Employee** (left) and **Summary Totals (`P / L / A / OT`)** (right), use compact single-char cells (`P`, `L`, `A`, `H`, `WO`) with a click popover to `Open Register`, and add `W1–W5` quick-jump pills.
2. **Unlocked / mid-month `Provisional` mistaken for final payroll:** Small status pills get cropped out of screenshots/prints. **UI fix:** Place a persistent amber `Provisional — Period Unlocked` banner above the KPI strip, and stamp `PROVISIONAL (AS OF <DATE/TIME>)` on Print headers and Export previews.
3. **Zero-match or future-month filter:** Empty full-page states hide which filter caused `0` results. **UI fix:** Keep the Filter Bar visible, render KPIs as `-` (not `0`), and show an inline table empty state naming active filters + `Reset Filters`.
4. **Slow report load or failed export:** Large matrices lag and invite double-clicks. **UI fix:** Show KPI + table skeleton shimmers while keeping the Filter Bar interactive, lock `Export`/`Print` into `Exporting…` while in-flight, and show an inline `Export failed — Retry` banner.
5. **Tab switching wipes filters for lazy users:** Re-picking Month/Branch/Dept across tabs wastes clicks. **UI fix:** Anchor the Filter Bar *above* the Report Type tabs so filters persist across all 4 tabs, with a compact active-filter chip strip.

---

## 3.1.14 Import / Export (Attendance — Organisation Owned)

> **Current Code Status:** **Not Exists** as a dedicated page (only table-level CSV exports exist in reports/lists).
> **Shared-Component Rule:** Build **ONE shared Import / Export wizard shell** across licensed modules (`2.1.6` Project, `3.1.14` Attendance, `4.1.8` CRM, `6.1.10` Support). Show Attendance data types (`Employees`, `Attendance Punches`, `Leave Balances`, `Holidays`) **only** when Attendance is licensed.

### 1. Purpose
Make bringing existing Attendance data *into* UNIO effortless during onboarding and ongoing ops, while keeping bulk data backup/export accessible without turning onboarding into a 50/50 "data in / data out" exit door.

### 2. User
HR Admin / Payroll Operations.

### 3. Moment
Initial org setup, migrating biometric punch files, or bulk-loading opening leave balances.

### 4. Need
**Medium-High** (keeps bulk CSV plumbing off daily operational pages).
- **Merge / Keep verdict:** **Build ONE shared Import/Export wizard** where each licensed module registers its own templates, validators, and export datasets.

### 5. Calm
Single-purpose **Bulk Data Import** workspace (with secondary `Data Backup & Export` link in the header `⋮` menu / footer, **not** an equal `Import | Export` split tab):
- **Primary View — 4-step Import stepper:**
  1. **Choose Data Type & Download Template** (`Employees`, `Attendance Punches`, `Leave Balances`, `Holidays` + `Zoho People / greytHR / Raw Biometric` starter presets + `Last used mapping` chip).
  2. **Upload & Map Columns** (dropzone with instant file/header check, smart auto-mapping of common biometric/Zoho/greytHR headers, pinned Unmapped/Required fields, 1-row sample values, plus compact **Date/Time Format & Timezone** bar when date columns are mapped).
  3. **Preview, Leak Check & Fix** (`Valid`, `Duplicates`, `Errors` tabs, clickable Error Reason filter chips, Locked Period banner if applicable, **20-Min Leak-Check Summary** on `Attendance Punches` showing *detected late minutes, unapproved overtime hours, and missing punches* before committing, `Skip invalid & import valid`, `Download Error CSV`).
  4. **Confirm & Result** (imported/skipped/failed summary + `Upload Fixed Error CSV` shortcut).
- **Secondary — `Data Backup & Automated Local Mirror` (drawer/sub-view, gated by permission):** Pick Dataset + Date/Dept/Branch filters + format (`CSV / XLSX / Raw SQL`) for compliance backups, plus **Automated Local DB Mirror** schedule & signed sync-token setup so IT/SMB clients can mirror a live raw copy to their own server. Operational exports stay where users work (`3.1.12` Payroll Export, `3.1.13` Reports).
- **Collapsible History:** **Recent Import Jobs** below the stepper.
- **Never shown:** Unlicensed module data types, a prominent 50/50 `Import | Export` split during onboarding, silent row drops, or raw stack traces.

### 6. Navigation
- **Employee Master** → `3.1.2`
- **Leave Balances** → `3.1.9`
- **Attendance Register** → `3.1.10`
- **Holiday Master** → `3.1.8`

### 7. Surfaced for them
- **Pre-commit summary & format preview:** Live parsed date preview (`"01/04/2026 09:15" → 01 Apr 2026, 9:15 AM`) in Step 2, and exact `Valid · Duplicates · Errors · Locked` counts in Step 3 before writing a single row.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Import bulk data** | File uploaded & mapped | Step 3 counts (`X Valid · Y Errors`) + Error Reason chips | **Import Valid Rows** (or `Download Error CSV`) |
| **Re-upload fixed rows** | Partial import finished with errors | Step 4 Result screen | **Upload Fixed Error CSV** (jumps to Step 2 with mapping preserved) |
| **Export dataset** | HR needs offline backup/audit file | Dataset + scope filters | **Export CSV / XLSX** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Self-Service Biometric API (SHA-256 hashed key, 60s debounce)** | ✅ (email/id only) | Live API exists, but **no bulk punch CSV import wizard** exists for offline/legacy biometric exports. |
| **Attendance Lock / Freeze Period** | ✅ | Lock exists, so the Import wizard must explicitly block/exclude punch imports falling into locked periods. |
| **Multi-Timezone per Branch** | ❌ Missing | Punch imports need an explicit **Format & Branch Timezone** selector until Branch Master (`3.1.3`) exists. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Bad file / wrong template:** Uploading `Employees.csv` under `Attendance Punches` or a 0-row file wastes time in Step 2. **UI fix:** Reject right in the dropzone with the exact reason + 1-click `Switch to [Detected Type]` or `Download Template`.
2. **Ambiguous date/time formats (`01/04/2026`):** Silent parsing flips Jan 4 into Apr 1. **UI fix:** Show a compact **Format & Timezone bar** (`DD/MM/YYYY · 24h · Org TZ` + live 3-row parsed preview) whenever date/time columns are mapped.
3. **Importing into a locked period:** Biometric CSVs often mix open and closed payroll weeks. **UI fix:** Show a **Locked Period banner** in Step 3 (`42 rows fall in locked period`) with a 1-click `Exclude locked rows & continue` toggle.
4. **50–500 row errors & re-upload fatigue:** Ungrouped errors and restarting the wizard are painful. **UI fix:** Add **Error Reason filter chips** in Step 3 (`38 Missing ID · 12 Bad Date`), and an `Upload Fixed Error CSV` CTA in Step 4 that jumps straight to Step 2 with mapping preserved.
5. **Lazy-user column mapping:** Re-mapping 10+ biometric columns weekly is tedious. **UI fix:** Pin `Unmapped / Required` fields to the top with sample values, add a `Last used mapping` 1-click chip, and disable `Next` until required columns are mapped.

---

## 3.1.15 Audit Log (Attendance — Organisation Owned)

> **Current Code Status:** **Not Exists** for Attendance (`hrms/lifecycle-audit.jsx` covers HRMS lifecycle events only; backend `AuditLog` model exists).
> **Shared-Component Rule:** Build **ONE shared Audit Log viewer** across licensed modules (`2.1.8`, `3.1.15`, `4.1.9`, `5.1.15`, `6.1.11`). Show only licensed modules in the `Module` filter, pre-selecting `Attendance` when opened from Attendance.

### 1. Purpose
Give HR and Admins a read-only, searchable history of who changed what (punches, policies, leave balances, approvals, locks) and when.

### 2. User
HR Admin / Organisation Admin / Compliance Reviewer.

### 3. Moment
Investigating a disputed punch edit, unexpected leave-balance change, or emergency payroll unlock.

### 4. Need
**Medium-High** (essential for payroll accountability and dispute resolution).
- **Merge / Keep verdict:** **Build ONE shared Audit Log page** with module-scoped filters rather than 5 separate audit log implementations.

### 5. Calm
- **Shown by default:**
  - Filter bar (`Date Range` defaulting to `Last 7 days`, `Module` *[Attendance pre-selected]*, `Action Type`, `Actor`, `Employee / Record Search`) + quick toggle (`Manual edits only` vs. `Include system & bulk`).
  - Clean table (`Timestamp`, `Actor`, `Action`, `Target Record`, `Summary` with muted `Reason` sub-line when present). Collapse identical bulk runs into 1 expandable row (`Bulk Regularize · 142 records`).
- **Hidden until needed:** **Diff Drawer** on row click (`Changed fields only` by default, `Show X unchanged` toggle, vertical stacked diff for nested policy rules, `Prev / Next` row steppers, `Open Record` link).
- **Never shown:** Edit/delete buttons on audit entries, raw JSON blobs, or unlicensed modules.

### 6. Navigation
- Deep-link from Diff Drawer (`Open Record` preserving back-filter state or opening in new tab) to:
  - `3.1.10` Attendance Register
  - `3.1.6` Attendance Policy
  - `3.1.9` Leave Balances
  - `3.1.12` Attendance Lock & Payroll

### 7. Surfaced for them
- **Plain-English diff summary** directly in the table row (`In-Time: — → 09:05 AM`) so HR doesn't have to open every row to find the right edit.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Investigate a disputed change** | Employee/payroll questions a value | Diff summary + `Before → After` drawer | **Inspect Diff / Open Record** |
| **Narrow down to one person** | Suspect repeated edits | Row/drawer quick-filter shortcuts | **Filter by this Employee / Actor** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Multi-Tenant Isolation, Audit Logs, RBAC** | ✅ | Backend `AuditLog` exists, but **no Attendance Audit Log UI** exists (`hrms/lifecycle-audit.jsx` is HRMS lifecycle only). |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Bulk & system log floods:** A biometric sync or bulk regularize dumps 500+ rows, burying manual edits. **UI fix:** Add a `Manual edits only` toggle and collapse identical batch events into one expandable row (`Bulk Regularize · 142 records`).
2. **Unreadable `Before/After` on nested policy objects:** Side-by-side tables truncate or scroll horizontally on `3.1.6` policy edits. **UI fix:** Default the Diff Drawer to **Changed fields only** (collapse unchanged keys) and stack nested diffs vertically.
3. **Deactivated actor or deleted target record:** UUIDs or 404 links break investigation. **UI fix:** Render snapshot labels (`Priya S. (Deactivated)` / `System Job`) and swap `Open Record` for a disabled `Record Deleted` pill when the target is gone.
4. **Slow query on wide date ranges:** Unbounded ranges time out and look like empty logs. **UI fix:** Default to `Last 7 days`, warn before `>90 days`, and separate `No matching changes` from `Taking too long — narrow range / Switch to Last 7 days`.
5. **Lazy-user investigation friction:** Closing/reopening drawers and losing filters wastes time. **UI fix:** Add `Prev / Next` steppers inside the Diff Drawer, 1-click `Filter by this Employee / Actor` shortcuts, and fold `Reason` under `Summary` only when present.

---

## 3.1.16 General Settings (Attendance — Organisation Owned)

> **Current Code Status:** **Exists (Shared & Split)** — Company profile lives in `settings/company.jsx`, org defaults/notifications/scheduler/maintenance live in `settings/general.jsx`, and Attendance approval chains (`Leave`, `Regularization`, `WFH`, `Comp-Off`) live separately in `attendance/workflows.jsx`.
> **Shared-Component Rule:** Merge `settings/company.jsx` + `settings/general.jsx` into ONE shared **General Settings** page (`Org Profile`, `Time & Calendar`, `Notifications`), and render the **Attendance Rules & Approvals** section **only** when Attendance is licensed. Hide internal platform/dev tabs (`maintenance`, raw `scheduler` model triggers like `comments_threads`) from ordinary org admins.

### 1. Purpose
Configure organisation-wide profile, time zone, reporting-day boundaries, notification defaults, and Attendance approval workflows in one calm screen.

### 2. User
Organisation Admin / HR Admin.

### 3. Moment
Initial tenant onboarding or when updating company-wide time zone, reporting-day cut-offs, or approval chains.

### 4. Need
**High** (foundational tenant & module configuration).
- **Merge / Keep verdict:** **Consolidate `company.jsx`, `general.jsx`, and `attendance/workflows.jsx` into ONE sectioned Settings page** with module-gated tabs so admins never hunt across 3 separate settings routes.

### 5. Calm
2-pane layout (Left vertical section nav → Right focused single-section form + sticky bottom Save bar):
- **Left Nav (always shown):** `Org Profile`, `Time & Calendar`, `Notifications`, plus `[Attendance Rules & Approvals]` *(only when Attendance is licensed)*. Show a dirty dot (`•`) on any section with unsaved edits.
- **Right Pane:**
  - *Org Profile:* Company name, logo uploader (with `Reset to org initials`), primary contact/HR/payroll emails, address.
  - *Time & Calendar:* Default Time Zone, Currency, Working Days.
  - *Notifications:* Plain-English toggles scoped to licensed modules (e.g., *Missed punch reminder*, *Approval decision*, *Roster change*).
  - *Attendance Rules & Approvals (if Attendance licensed):* Reporting-day cut-off (for overnight shifts), **WhatsApp Leave & Approval Connector** toggle (lets staff apply/approve leaves via WhatsApp without switching apps), + 4 collapsible workflow rows (`Leave`, `Regularization`, `WFH`, `Comp-Off`) with 1-line chain summaries (`Manager → HR Admin`) and `Copy from` / `Apply to all`.
- **Sticky Save Bar:** Lists modified sections (`Unsaved changes in Org Profile, Time & Calendar` + `Discard all` + `Save`).
- **Never shown:** Vendor/internal-only tools (`Menu`, `Maintenance`, `Capabilities`, `Sidebar Policy`, raw `Scheduler`), unlicensed module sections, or raw JSON. *(Note: `Dashboard Builder` remains client-facing so orgs can customise their dashboards.)*

### 6. Navigation
- **Shift Master** → `3.1.5`
- **Attendance Policy** → `3.1.6`
- **Holiday Master** → `3.1.8`
- **Audit Log** → `3.1.15`

### 7. Surfaced for them
- **System vs. Org Timezone Mismatch Banner:** Check active device/browser timezone against the saved org timezone; if different (e.g., *Device is in `Asia/Kolkata`, org is `America/New_York`*), show a prominent, **dismissible/snoozable** banner (`Switch to Local TZ` or `Keep Org TZ · Remind in 3 days ▾`).
- **Before/After Impact Diff** whenever `Time Zone` or `Reporting-day cut-off` is changed (`00:00 IST → 04:00 IST · affects 3 active shifts & open punches from today onward`), plus a `Draft restored` banner if `localStorage` holds newer unsaved edits.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Update timezone / cut-off** | Admin edits `Time Zone` or `Reporting-day cut-off` | Before/after impact diff + `Revert to saved` + acknowledgment checkbox | **Save Settings** |
| **Configure approval chain** | New org or changing `Leave/WFH/Reg` approvers | 4 collapsible workflow rows with `Use default (Direct Manager)` or `Copy from` | **Save Workflow** |
| **Toggle attendance alerts** | Too many or missing reminders | Module-scoped notification toggles | **Save Preferences** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Multi-Tenant Isolation, Audit Logs, RBAC** | ✅ | Settings exist across `general.jsx`, `company.jsx`, and `workflows.jsx`, but are fragmented across 3 routes and expose dev tabs (`maintenance`, `scheduler`) in `general.jsx`. |
| **Notifications / Email / Push Reminders** | ❌ Missing | `general.jsx` has notification type toggles, but Attendance reminders (missed punch, approval nudges) are not wired end-to-end. |
| **Multi-Timezone per Branch** | ❌ Missing | `general.jsx` only has one org-wide `localization.timezone`; per-branch timezones depend on `3.1.3` Branch Master. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Changing Time Zone or cut-off mid-month:** A passive warning is ignored when flipping timezone mid-cycle. **UI fix:** Show a **before/after diff block** (`00:00 IST → 04:00 IST`), a `Revert to saved` link, and require an acknowledgment checkbox before `Save` enables.
2. **Broken or empty Approval Workflow step:** Half-configured chains stall employee requests. **UI fix:** Highlight missing/deleted approver roles in red (`Approver role missing — select fallback`), block Save until fixed, and offer a 1-click `Use default (Direct Manager)` on empty types.
3. **Switching nav sections with unsaved edits / stale drafts:** Popups on every tab click are annoying, and stale `localStorage` drafts can silently override live data. **UI fix:** Show dirty dots (`•`) on modified left-nav items, list modified sections in the sticky Save bar, and show a `Draft restored from [time] — Discard & load live` banner.
4. **Failed Save or Logo Upload:** Disappearing toasts leave users unsure what failed. **UI fix:** Anchor an inline Save Error banner above the sticky Save bar naming the failed section + `Retry`, and give the Logo Uploader explicit `Uploading`, `Error (>2MB PNG/SVG)`, and `Reset to org initials` states.
5. **Lazy-user workflow repetition:** Rebuilding `Manager → HR Admin` 4 times is tedious. **UI fix:** Show a 1-line chain summary on each collapsed row and add `Copy from [Leave ▾]` + `Apply to all` in the workflow header.

---

## 3.2.1 Team Today (Attendance — Team Lead & Manager Owned)

> **Current Code Status:** **Exists (Duplicated)** at `Frontend/src/pages/attendance/team.jsx` **and** as the `Team` tab inside `Frontend/src/pages/attendance/index.jsx`. Currently marks anyone without a punch today (except leave/holiday) as `Absent` with no pre-shift or overnight-shift distinction.

### 1. Purpose
Give Team Leads and Managers one quick daily view of who on their team is checked in, late, absent/not-yet-punched, or on leave today.

### 2. User
Team Lead / Reporting Manager.

### 3. Moment
Morning standup / shift start to check team availability and unblock pending requests.

### 4. Need
**High** (daily manager check).
- **Merge / Keep verdict:** **Unify `attendance/team.jsx` and the `Team` tab of `attendance/index.jsx` into ONE shared Team Today view/component** so managers never see two slightly different lists.

### 5. Calm
- **Shown by default:**
  - Dismissible/snoozable top nudge: `X Pending Approvals` (with `Snooze: Today · 3 days`).
  - Fixed-order summary filter pills: `All` | `Exceptions` | `On Leave` | `Checked In` (defaulting to `Exceptions`, or calm `Everyone accounted for` when 0 exceptions).
  - Search + Shift filter + `Last synced Xm ago` with manual Refresh.
  - Compact team table (`Employee`, `Shift`, `Punch In`, `Status` badge: `Checked In`, `Late`, `Missed Shift`, `Starts 2:00 PM`, `Active Overnight`, `On Leave`, `Holiday / Week Off`).
- **Hidden until needed:** **Member Day Drawer** on row click (today's punch timeline, leave/WFH note, and 1-click `Approve / Reject` if that member has a pending request today).
- **Never shown:** Org-wide employees outside the manager's scope, raw GPS coordinates, or payroll lock/salary controls.

### 6. Navigation
- **Pending Approvals** → `attendance/pending-approvals.jsx` (for bulk triage)
- **Team Calendar** → `attendance/leaves/calendar.jsx`
- **Shift Roster** → `attendance/shift-roster.jsx`

### 7. Surfaced for them
- **Pending Approvals nudge** at the top of the view, plus **shift-aware statuses** (`Starts 2:00 PM`, `Active (yesterday's shift)`, `Holiday / Week Off`) so managers don't ping people who aren't actually late or absent.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Check who is missing/late** | `Exceptions` pill > 0 | Filtered list of `Late` and `Missed Shift` members | Click row to **Inspect Day / Note** |
| **Unblock a team request** | Pending request on team | Top nudge banner or inline action in Member Drawer | **Approve / Reject** (or `Open Queue 3.2.3` for bulk) |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Web Punch In/Out, Breaks, Overnight Shifts (18h lookback)** | ✅ | `team.jsx` marks un-punched staff as `Absent` without checking if their shift starts later or if an overnight shift is active. |
| **Calm Manager Approval Queue (with overlap/frequency notes & attachments)** | ✅ | `team.jsx` fetches pending approvals via `usePendingApprovals`, but forces a jump to `pending-approvals.jsx` even for 1 quick member approval. |
| **Multi-Timezone per Branch** | ❌ Missing | `team.jsx` uses browser `new Date()` rather than member/branch timezone for distributed teams. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **0 direct reports vs. 0 exceptions vs. 0 filter matches:** Indistinguishable empty lists confuse managers. **UI fix:** Use 3 explicit empty states: *No team members assigned* (link to `Shift Roster 3.2.4`), *Everyone is accounted for* (keep summary pills visible), and *No search/shift match* (`Reset filters`).
2. **Holiday / week-off false-alarm flood:** Non-working members flood `Exceptions` as `Absent`. **UI fix:** Exclude `Holiday / Week Off` from `Exceptions`; when the whole team is off, show a calm `Today is <Holiday/Week Off> · X checked in` strip.
3. **Overnight / late-shift member flagged `Absent` at 9 AM:** Afternoon/night staff trigger false alarms. **UI fix:** Label pre-shift members `Starts 2:00 PM` and overnight staff `Active (yesterday's shift)`, keeping only `Late` / `Missed Shift` in `Exceptions`.
4. **Failed partial load masked as `0` or `Absent`:** Failed sub-fetches hide urgent approvals or accuse people on leave. **UI fix:** Never coerce failed feeds to `0` or `Absent`; show `Couldn't load approvals · Retry` on the nudge and `Status unavailable` on affected rows.
5. **Lazy-user spatial drift & approval context-switch:** Auto-reordering pills breaks muscle memory, and leaving the page for 1 approval loses filters. **UI fix:** Keep the 4 summary pills in fixed order preserving Shift/search filters, and put a 1-click `Approve / Reject` inside the **Member Day Drawer**.

---

## 3.2.2 Team Calendar (Attendance — Team Lead & Manager Owned)

> **Current Code Status:** **Exists (Mixed)** at `Frontend/src/pages/attendance/leaves/calendar.jsx` (currently combines a team Leave Calendar with a personal `Balance Ledger` tab).

### 1. Purpose
Help managers see team availability across the month and spot overlapping leave or low-coverage days before approving requests.

### 2. User
Team Lead / Reporting Manager (and HR Admin).

### 3. Moment
Reviewing a leave request or planning weekly/sprint/shift coverage.

### 4. Need
**Medium-High** (essential visual check against leave collisions).
- **Merge / Keep verdict:** **Keep `Team Calendar` focused purely on team availability**—move the personal `Balance Ledger` tab out to Employee `My Leave` (`3.3.5`).

### 5. Calm
- **Shown by default:**
  - Month Navigator (`< Oct 2026 >` + `Today` button) + Team / Leave-Type / Status filters + **`Pending / Low Coverage Only`** quick-filter pill (dims unaffected days).
  - Fixed-height 3-row Month Grid cells: Row 1 (`Date #` + `Low coverage` dot), Row 2 (truncated `Holiday` strip if any), Row 3 (`Approved` solid pill `2 Off` + `Pending` dashed-amber pill `1 Pending`).
- **Hidden until needed:**
  - Hover/focus tooltip (`Available: X/Y · Pending: Z`).
  - **Day Coverage Drawer** on cell click (`< Prev Day | Next Day >` stepper, `Pending Requests` pinned at top with live `"If approved: X/Y available"` capacity delta + `Approve / Reject`, `On Leave` with `AM`/`PM` tags, and `Available` list).
- **Never shown:** Individual medical/private leave reasons (unless policy permits) or personal leave-balance ledgers.

### 6. Navigation
- **Pending Approvals** → `attendance/pending-approvals.jsx`
- **Shift Roster** → `attendance/shift-roster.jsx`
- **Team Today** → `attendance/team.jsx`

### 7. Surfaced for them
- **Overlapping Pending & Low Coverage cues** directly on calendar cells (`Low coverage` dot + dashed-amber `Pending` pill) so managers spot collisions before opening a request.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Check coverage for a date range** | Manager clicks a day or hovers | `Available: X/Y`, `On Leave` (`AM/PM`), `Pending` | Step across days via `< Prev | Next >` in Drawer |
| **Resolve a conflicting request** | `Pending` pill on a low-coverage day | `"If approved: X/Y available"` capacity delta | **Approve / Reject** inline in Day Drawer |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Calm Manager Approval Queue (with overlap/frequency notes)** | ✅ | Overlap notes exist in `pending-approvals.jsx`, but `calendar.jsx` has no Day Coverage Drawer with inline `"If approved: X/Y"` preview. |
| **Optional / Floating Holidays** | ❌ Missing | Calendar shows fixed holidays only; no floating/optional holiday indicators. |
| **Sandwich Rule** | ❌ Missing | No visual indicator when a weekend/holiday between leaves counts as a sandwich deduction. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **5+ people off overflowing the cell:** Name lists blow out row heights on popular bridge days. **UI fix:** Lock cells to a fixed 3-row budget (`Date #` + dot → `Holiday` strip → capped summary pill `5 Off · 2 Pending`), never rendering full name lists inside month cells.
2. **Pending vs. Approved confusion:** Merging both into one count misleads capacity checks. **UI fix:** Use a **solid pill** for `Approved` and a **dashed-amber pill** for `Pending`, and show `"If approved: X/Y available"` inside the Day Drawer.
3. **Half-day & multi-day spans:** Isolated daily counts hide continuous blockers and `AM/PM` half-days. **UI fix:** Render multi-day leaves as connected horizontal indicators and show `AM` / `PM` micro-tags in the Day Drawer.
4. **Failed/empty month load looking "100% available":** A blank grid tricks managers into approving everything. **UI fix:** Show a dimmed skeleton + `Retry` banner on API failure, `No team members in scope` on empty team, and `0 leaves match filters` strip with `Clear filters`.
5. **Lazy-user multi-day clicking:** Clicking 4 separate cells to check a 4-day leave is tedious. **UI fix:** Add a `Pending / Low Coverage Only` quick-filter pill, hover tooltips, and `< Prev Day | Next Day >` steppers inside the Day Drawer.

---

## 3.2.3 Pending Approvals (Attendance — Team Lead & Manager Owned)

> **Current Code Status:** **Exists** at `Frontend/src/pages/attendance/pending-approvals.jsx` (and duplicated as the `Approvals` tab inside `attendance/index.jsx`). Already surfaces `Team overlap`, supporting attachments, mandatory 5-char rejection note, and 7-day history; **missing** bulk-approve, delegation, and frequency pattern notes.

### 1. Purpose
Give managers one calm queue to review and decide Leave, Regularization, WFH, and Comp-Off requests with full team and policy context.

### 2. User
Team Lead / Reporting Manager (and HR Admin for escalations).

### 3. Moment
Daily/weekly triage when employees submit requests, or before payroll lock.

### 4. Need
**High** (central approval hub).
- **Merge / Keep verdict:** **Keep `attendance/pending-approvals.jsx` as the primary queue**, and have the `Approvals` tab inside `attendance/index.jsx` render the exact same shared component.

### 5. Calm
- **Shown by default:**
  - Top tabs (`Pending (X)` | `Recent Decisions (7d)`) + Type chips (`All`, `Leave`, `Regularization`, `WFH`, `Comp-Off`) + `Delegate` button pinned top-right.
  - 2-pane layout:
    - **Left:** Compact request list (oldest-pending first) with checkboxes + warning dots on flagged rows + `Select clean only (X)` bulk bar.
    - **Right:** Detail Card with employee reason, `Team overlap: X also off`, `Pattern: 3rd this month`, leave balance / punch diff, attachment thumbnails, quick rejection reason chips (`Team overlap`, `Over balance`, `Missing proof`, `Policy limit`), note field, and fixed bottom-right `Approve` / `Reject` footer.
- **Hidden until needed:** Full attachment lightbox modal, Delegation modal (`Delegate to [Manager] for [Dates]`), and Bulk Approve confirmation bar.
- **Never shown:** Self-approval buttons, unrelated teams' requests, or raw API IDs.

### 6. Navigation
- **Team Calendar** → `attendance/leaves/calendar.jsx`
- **Attendance Register** → `3.1.10`
- **Attendance Lock & Payroll** → `3.1.12`

### 7. Surfaced for them
- **Decision context in the Detail Card:** Surface `Team overlap (X also off)`, `Request frequency (3rd regularization this month)`, and `Over-balance / Policy exception` warnings before the manager clicks Approve.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Approve / Reject single request** | Request selected in queue | Reason, overlap, frequency, balance/punch diff, quick reject chips | **Approve** or **Reject** (fixed footer) |
| **Bulk-approve routine requests** | Clean requests selected | Confirmation bar (`Approve X clean · Y flagged skipped`) | **Approve Selected** |
| **Delegate while away** | Manager going on leave | `Delegate` modal (assignee + date range) | **Set Delegate** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Calm Manager Approval Queue (with overlap/frequency notes & attachments)** | ✅ | `Team overlap` and attachments exist in `pending-approvals.jsx`, but **frequency notes**, **bulk-approve (clean only)**, and **delegation** are missing. |
| **Overtime Approval Workflow (OT auto-computed)** | ❌ Missing | No `Overtime` type tab or OT approval queue item yet. |
| **Notifications / Email / Push Reminders** | ❌ Missing | No stale-approval reminder indicator or nudge. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **Empty inbox / zero pending strands 2-pane layout:** Blank Detail Card beside an empty list wastes space. **UI fix:** Replace the 2-pane split with a centered empty state (`View Recent Decisions (7d)` or `Reset filter`), keeping top-right controls pinned.
2. **Bulk-approve sweeps in conflicts unseen:** `Select All` could auto-approve `Over-Balance` or `Team overlap` exceptions. **UI fix:** Exclude warning-flagged rows by default (`Select clean only (X)`), mark flagged rows with a warning dot, and show `Approve X clean · Y flagged skipped`.
3. **Stale list when employee cancels or another approver acts:** Clicking Approve on a withdrawn/decided item throws a generic error. **UI fix:** Swap the card footer for an inline banner (`Withdrawn by employee` / `Decided by [Name]`) + `Next pending →` without jumping scroll.
4. **Failed attachment or decision call wipes notes:** Broken attachment `404` or failed save shouldn't clear the manager's typed note. **UI fix:** Contain attachment errors inside the thumbnail (`Preview failed · Retry`), preserve the note on save failure, and show `Failed to save · Retry` above the buttons.
5. **Mandatory rejection note slows fast triage:** Typing custom sentences for common rejections invites junk text (`"."`). **UI fix:** Add 1-click rejection reason chips (`Team overlap`, `Over balance`, `Missing proof`, `Policy limit`) above the note field, and keep `Approve`/`Reject` in fixed footer coordinates across all request types.

---

## 3.2.4 Shift Roster (Attendance — Team Lead & Manager Owned)

> **Current Code Status:** **Exists** at `Frontend/src/pages/attendance/shift-roster.jsx` (uses `ShiftEditorModal.jsx` and `BulkShiftAssignModal.jsx` in a `Mon–Sun` grid).

### 1. Purpose
Plan and maintain weekly shift assignments and weekly offs across the manager's team.

### 2. User
Team Lead / Reporting Manager (and HR Admin).

### 3. Moment
Weekly/monthly roster planning, covering an absent teammate, or assigning shifts to new hires.

### 4. Need
**High** (dedicated weekly planning grid; cannot be merged into daily `Team Today` without crowding it).
- **Merge / Keep verdict:** **Keep** as a dedicated weekly Shift Roster page.

### 5. Calm
- **Shown by default:**
  - Week Navigator (`< Week of Oct 12 >` + `This Week`) + Team/Shift/Search filters + `Copy Previous Week` + `Bulk Assign`.
  - Weekly Grid (`Employee` left-frozen, `Mon–Sun` columns with lock icon on past/payroll-frozen days): compact shift pills (`09–18`, `Night`, `WO`, `Leave`, amber `Unassigned`, red `⚠ 3h rest` conflict).
  - Row hover quick actions (`Fill Mon–Fri`, `Copy Row`).
- **Hidden until needed:**
  - **Quick Shift Popover** on editable cell click (pick shift, set `Week Off`, or resolve `3h rest` conflict).
  - **Bulk Shift Assign Modal** (defaults to `Fill Unassigned only`, with `Overwrite existing` impact preview).
- **Never shown:** Editable controls on `Approved Leave` or payroll-locked days, or raw shift-ID hashes.

### 6. Navigation
- **Shift Master** → `3.1.5`
- **Team Calendar** → `attendance/leaves/calendar.jsx`
- **Team Today** → `attendance/team.jsx`

### 7. Surfaced for them
- **Unassigned & Rest-Gap alerts:** Highlight `Unassigned` cells in amber and cross-day/cross-week rest collisions (`⚠ 3h rest from Sun Night`) directly on the affected cell.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Assign / fix a single cell** | Cell clicked (unlocked) | Quick Shift Popover (plus rest-conflict warning if any) | **Select Shift / Set Week Off** |
| **Roster a new week fast** | Empty/unassigned week | Top-bar `Copy Previous Week` | **Copy Previous Week (Unassigned Only)** |
| **Bulk-assign 100+ staff** | New batch or org-wide change | `Bulk Assign` modal with impact summary | **Apply Bulk Assignment** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Bulk Shift Assignment (100+ employees, atomic rollback)** | ✅ | `BulkShiftAssignModal.jsx` exists in `shift-roster.jsx`, but needs `Fill Unassigned only` default and a `Copy Previous Week` top-bar shortcut. |
| **Rotational / Auto-Roster & Shift Swap** | ❌ Missing | No automated weekly/bi-weekly rotation generator or employee-initiated shift-swap flow. |
| **Multi-Timezone per Branch** | ❌ Missing | Grid assumes one timezone; no branch-local shift timing indicator. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **0 shifts configured or empty filter:** Dead empty grid leaves users stuck. **UI fix:** Show *"No shifts configured"* with CTA to `Shift Master (3.1.5)` (and disable `Bulk Assign`), separate from *"No matching employees"* (`Clear Filters`).
2. **Overnight-to-morning rest collision (including Sun → Mon):** Night `22:00–06:00` into `09:00–18:00` spans two weeks. **UI fix:** Flag the Monday cell (`⚠ 3h rest from Sun Night`) and offer 1-click fixes (`Set Week Off` / `Pick later shift`) inside the popover.
3. **Editing past, locked, or `Leave` cells:** Clicking immutable cells only to fail on save wastes time. **UI fix:** Lock past/payroll-frozen columns (header lock icon + muted surface) and make `Leave`/locked cells read-only with a hover reason.
4. **Bulk-assign accidental overwrite & partial failure:** Blind bulk-assign wipes `Week Off`s. **UI fix:** Default modal to `Fill Unassigned only` (with `Overwrite` impact preview: *Skips 12 Leaves, overwrites 8 shifts*) and show a `Retry Failed` drawer on partial errors.
5. **Lazy-user week-copying & repetitive clicking:** 35+ clicks to set up a week is tedious. **UI fix:** Promote `Copy Previous Week` to the top bar and add row-hover quick actions (`Fill Mon–Fri` / `Copy Row`).

---

## 3.2.5 Team Reports (Attendance — Team Lead & Manager Owned)

> **Shared Page:** Shares **`3.1.13 Reports`** (`Frontend/src/pages/attendance/reports.jsx`), automatically scoped to the Manager's reporting team. See **3.1.13** for full UX, Figma layout, gaps, and worst cases.

---

## 3.3.2 & 3.3.3 Home / Punch & My Attendance (Merged — Employee Owned)

> **Current Code Status:** **Exists (Single Merged Page)** at `Frontend/src/pages/attendance/index.jsx` (Left: Today's Punch Card with Start/End Break & geo-fence; Right: Week Strip / Monthly Calendar + Day Detail Card). *(`3.3.1 Login` is skipped here as shared auth.)*

### 1. Purpose
Give employees **one unified Attendance Home** to punch in/out, manage breaks, and review their monthly attendance calendar and missed-punch fixes without switching routes.

### 2. User
Employee (all staff).

### 3. Moment
Start of workday, break start/end, and end of workday (2–4 times daily).

### 4. Need
**Critical** (highest-frequency screen in Attendance).
- **Merge / Keep verdict:** **Merge `3.3.2 Home / Punch` and `3.3.3 My Attendance` into ONE page** (`attendance/index.jsx` with `Today | My Attendance` tabs on small screens / split view on desktop).

### 5. Calm
- **Shown by default (`Today` / Punch):**
  - Hero **Today's Punch Card** (pinned at top Y-coordinate): Shift window (`09:00 – 18:30`), pre-flight location pill (`Inside Zone` / `Locating…` / `Location Blocked` / `Outside Radius`), live elapsed timer, and fixed non-swapping button slots (`Punch In` → `Start Break / Resume Work` + `Punch Out` → `Day Complete`).
  - **Action Alert Slot (below the Punch Card):** Dismissible/snoozable `Unclosed punch yesterday — Regularize`.
  - **Today's Punch Timeline** + 4 quick-action links.
- **`My Attendance` Tab / Panel:**
  - Month Navigator (`< Oct 2026 >`) + **Payroll Locked** banner (closed months) or **`⚠ 3 need attention · < 1/3 >`** stepper chip (open months).
  - 4 summary pills (`Present`, `Late`, `Absent / Missed`, `Leave`) + Mon–Sun Calendar (`Present`, `Late`, `Missed`, `Pending`, `Regularized`, `Leave`, `Holiday`, `Week Off`, muted `Unscheduled / Pre-joining`).
  - **Day Detail Card** (`In / Out` with `+1d` overnight tag, expandable multi-punch/break timeline, `Provisional` or `Locked for payroll` badge, and `Regularize this day` when eligible).
- **Hidden until needed:** Expandable break/punch timeline and Manager tabs (`Team`, `Approvals` — shown only to managers).
- **Never shown:** Org-wide stats, raw lat/long numbers, red `Absent` dots on future/pre-joining dates, or active `Regularize` buttons on payroll-locked months.

### 6. Navigation
- **Regularisation Request** → `attendance/leave-regularization.jsx?type=regularization`
- **Apply Leave** → `attendance/leave-regularization.jsx?type=leave`
- **My Requests** → `3.3.6`
- **My Shift & Holidays** → `3.3.7`

### 7. Surfaced for them
- **Unclosed punch from yesterday** surfaced below the Punch Card with 1-click `Regularize` (lets day-shift staff still `Punch In` today), plus **`⚠ 3 need attention · < 1/3 >`** stepper on the calendar so employees jump straight to missed/absent days.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Start / end workday or break** | Daily arrival, lunch, departure | Fixed-position Punch Card + location pill + timer | **Punch In** / **Start Break** / **Punch Out** |
| **Fix missed / half day** | Unclosed yesterday or `Missed` cell on unlocked month | Alert below card or Day Detail + `< 1/3 >` stepper | **Regularize this day** |
| **Work on Holiday / Leave / Week-Off** | Non-working day state | Dedicated calm state (`Holiday` / `Approved Leave` / `Week-Off`) | **Work Today (Comp-Off)** *(secondary confirm)* |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Web Punch In/Out, Breaks, Overnight Shifts (18h lookback)** | ✅ | Exists in `attendance/index.jsx`; needs `Ongoing Shift` vs. `Unclosed Yesterday` split, `+1d` overnight tag in calendar, and expandable break timeline. |
| **Geo-Fencing + Strict Safe Block + WFH Exemption** | ✅ | `getBrowserLocation` exists; needs pre-flight location pill before tap. |
| **Attendance Lock / Freeze Period** | ✅ | Calendar does not show a `Payroll Locked` banner or disable `Regularize` on locked past months yet. |
| **Auto-Checkout / Missed-Punch Close Job** | ❌ Missing | Unclosed punches stay open until the employee submits Regularization (`3.3.4`). |
| **Sandwich Rule** | ❌ Missing | No indicator on calendar cells when a weekend/holiday was deducted under a sandwich rule. |
| **Selfie / Liveness & GPS Mock-Location Detection** | ❌ Missing | No selfie capture or mock-GPS check on Punch In. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **GPS denied / out-of-radius:** Failing post-tap frustrates users. **UI fix:** Add a pre-flight location pill inside the Punch Card (`Inside Zone` / `Locating…` / `Location Blocked` / `Outside Radius — Punch as Remote?`).
2. **Double-tap, slow network, or stale overnight tab:** Leaving yesterday's tab open or double-tapping causes duplicate/stale punches. **UI fix:** Lock CTA in `Punching…`, show `Sync Failed — Retry`, and auto-refresh on day rollover/focus.
3. **Overnight shift vs. unclosed missed punch:** Night-shift workers (`22:00–06:00`) shouldn't see false missed-punch alarms. **UI fix:** Distinguish `Ongoing Shift (Started Yesterday)` (`Punch Out` primary) from `Unclosed Yesterday` (non-blocking alert below card), and anchor calendar cells to start date with `Out 06:30 (+1d)`.
4. **Holiday, Leave, Week-Off, or Pre-joining / Future month:** Active `Punch In` on leave/holidays or red `Absent` dots on future/pre-joining dates confuse users. **UI fix:** Switch hero card to a non-working-day state (`Work Today (Comp-Off)` secondary), mute `Unscheduled / Pre-joining` cells, and disable `>` past active/next month.
5. **Provisional today vs. Payroll-locked past month:** Active `Regularize` on today or locked months causes errors. **UI fix:** Keep Today as `In Progress · Provisional`, and show `Payroll Locked` banner on closed months (disabling `Regularize`).
6. **Lazy-user muscle memory & multi-day ping-pong:** Shifting Y-positions, swapping `Start Break`/`Punch Out`, or re-hunting missed days after returning from `3.3.4` wastes clicks. **UI fix:** Pin Punch Card at fixed Y-coordinate (alerts *below*), keep `Start Break` & `Punch Out` in separate fixed slots, and use `⚠ 3 need attention · < 1/3 >` stepper preserving month/day on return.

---

## 3.3.4, 3.3.5 & 3.3.6 Employee Requests — Regularization, Apply Leave & My Requests (Merged — Employee Owned)

> **Current Code Status:** **Exists (Partial)** at `Frontend/src/pages/attendance/leave-regularization.jsx` (already houses `Leave`, `Regularization`, `WFH`, and `Comp-Off` tabs + `Recent Requests`, plus detail routes `attendance/leaves/[id].jsx`, `regularizations/[id].jsx`, `wfh-requests/[id].jsx`).
> **Architecture Rule:** **One URL, Two Sections** (`My Requests` List + `New Request` Create Form)—do **not** create separate sidebar menu items or separate pages for Apply Leave, Regularization, and My Requests. Deep links (`?type=leave`, `?type=regularization&date=...`) open the Create section directly.

### 1. Purpose
Give employees **one single hub** to track all personal attendance/leave requests and submit new Leave, Regularization, WFH, or Comp-Off requests.

### 2. User
Employee (all staff).

### 3. Moment
Submitting a missed-punch fix (`3.3.4`), applying for planned/emergency leave (`3.3.5`), or checking/withdrawing a submitted request (`3.3.6`).

### 4. Need
**High** (primary employee self-service workflow).
- **Merge / Keep verdict:** **Merge `3.3.4 Regularisation Request`, `3.3.5 Apply Leave`, and `3.3.6 My Requests` into ONE route** (`attendance/leave-regularization.jsx`) with two sections (`My Requests` List + `New Request` Composer).

### 5. Calm
- **Section A — `My Requests` (List, fixed top-right `+ New Request` CTA):**
  - Status chips (`All`, `Pending`, `Approved`, `Rejected / Withdrawn`) + Type filter + Search.
  - Compact table (`Type`, `Dates / Duration`, `Submitted`, `Approver`, `Status` badge, `Withdraw` on eligible pending rows).
  - Row click opens **Request Detail Drawer** (approval timeline, decision note, attachments, pinned `Withdraw` footer).
- **Section B — `New Request` (4-Tab Composer: `Leave` | `Regularization` | `WFH` | `Comp-Off`):**
  - *Regularization tab:* Top **Quota & Cutoff Strip** + Left **Detected Issues Picker** (or `Pick another date`) + Right **Correction Form** (locked unaffected punch by `Request Type`, `+1 day` overnight chip + duration badge, `Reuse last reason`, `Submit & Next Issue`).
  - *Leave tab:* **Leave Type** picker showing live `Available Balance` (`CL · 4.5 d left`), `From – To` dates + `Half-Day (AM/PM)` scope, live **Day Breakdown Pill** (`5 calendar days = 3 Leave + 2 Week-Offs`), `* Required` attachment indicator when policy mandates, `Approver` preview, `Submit Leave`.
- **Hidden until needed:** Request Detail Drawer, attachment preview modal, and `Emergency / Return TBD` toggle *(when Medical Emergency is supported)*.
- **Never shown:** Separate nav items for Leave vs. Regularization vs. My Requests, or editable `Submit` on payroll-locked dates.

### 6. Navigation
- **Home / Punch & My Attendance** → `3.3.2 & 3.3.3` (preserving month/day return state)
- **My Shift & Holidays** → `3.3.7` (to check holidays/offs before applying)

### 7. Surfaced for them
- **Auto-detected missed punches & quota** on Regularization, **live Balance & Week-Off breakdown** on Leave, and **Pending count / decision notes** in My Requests—before the employee submits or chases HR.

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Fix a missed punch** | Detected issue or picked open date | Original punch vs. shift time + `+1 day` duration badge | **Submit Request** (or **Submit & Next Issue**) |
| **Apply for leave** | Employee selects Leave Type & dates | Live `Available Balance` + `Day Breakdown` + `Approver` | **Submit Leave** |
| **Track or withdraw a request** | Pending row in `My Requests` | Status badge + Detail Drawer timeline | **Withdraw Request** |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Regularization, WFH, Comp-Off (90d expiry), Short Permissions** | ✅ | Exists in `leave-regularization.jsx`; needs `+1 day` overnight chip, `Submit & Next Issue`, and a unified `My Requests` list section. |
| **`LeavePolicy` M2M Scoping, Cross-Month Caps, Balance Ledger** | ✅ | Entitled leave types load in `leave-regularization.jsx`, but personal `Balance Ledger` currently lives in `leaves/calendar.jsx` instead of here. |
| **Attendance Lock / Freeze Period** | ✅ | Needs explicit read-only `Payroll Locked` card when `?date=` or picked date falls in a locked period. |
| **Sandwich Rule** | ❌ Missing | No warning in the Day Breakdown Pill when weekends/holidays would be counted as leave. |
| **Medical Emergency (Undetermined Return / Balance Override)** | ❌ Missing *(Product gap)* | No `Open-ended / Return TBD` date mode or controlled `0 balance — routes for override` flow for medical emergencies. |
| **Auto-Checkout / Missed-Punch Close Job** | ❌ Missing | Employees must manually regularize unclosed punches. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **0 detected issues / 0 requests / filter-zero states:** Empty lists shouldn't look broken. **UI fix:** Distinguish `No missed punches this month` (promote `Pick another date`), `No requests yet` (`+ New Request`), and `No matching requests` (`Clear filters`).
2. **Already-pending, payroll-locked, or stale `Withdraw` race:** Acting on locked/decided items shouldn't throw cryptic errors. **UI fix:** Swap the Regularization form for a read-only `Status / Lock Card` on pending/locked dates; on stale `Withdraw`, show `Already approved by [Name]` and refresh the row.
3. **Overnight `Out < In`, `0-Leave` range, & half-day ambiguity:** Night shifts (`22:00 → 06:00`), holiday-only ranges (`0 Leave`), or multi-day `Half-Day` break validation. **UI fix:** Lock unaffected punch + add `+1 day` duration badge; turn Day Breakdown into a blocker on `0 Leave` / inverted dates; restrict `Half-Day` to single-day or explicit Start/End; flag overlapping requests inline.
4. **Zero/failed balance, quota exhausted, & Medical Emergency:** Letting users type before checking limits wastes effort. **UI fix:** Show Quota/Balance strips up front with inline shortfall/retry states; mark policy-required attachments `* Required` immediately; support `Return TBD` + `routes for override` for Medical Emergencies.
5. **Lazy-user context loss (List ↔ Create & tab switches):** Checking `My Requests` mid-form or switching tabs (`Leave | Regularization | WFH | Comp-Off`) must not wipe typed inputs or active filters, and `>1` missed punch should offer `Submit & Next Issue` + `Reuse last reason`.

---

## 3.3.5 Apply Leave (Attendance — Employee Owned)

> **Merged into `3.3.4, 3.3.5 & 3.3.6`:** Shares `Frontend/src/pages/attendance/leave-regularization.jsx` (`Leave` tab of the New Request section). See **3.3.4, 3.3.5 & 3.3.6** above.

---

## 3.3.6 My Requests (Attendance — Employee Owned)

> **Merged into `3.3.4, 3.3.5 & 3.3.6`:** Shares `Frontend/src/pages/attendance/leave-regularization.jsx` (`My Requests` list section + Request Detail Drawer). See **3.3.4, 3.3.5 & 3.3.6** above.

---

## 3.3.7 My Shift & Holidays (Attendance — Employee Owned)

> **Current Code Status:** **Exists (Partial)** — Shift info and holidays are surfaced inside `attendance/index.jsx` and `attendance/leaves/calendar.jsx`, with no dedicated view.
> **Architecture Rule:** Do **not** add a separate sidebar menu item; expose as a URL-backed sub-tab (`?tab=schedule`) inside `attendance/index.jsx` (opened from the Punch Card shift pill or contextual link).

### 1. Purpose
Let employees view their assigned shift schedule, weekly offs, upcoming roster changes, and applicable branch/company holidays.

### 2. User
Employee (all staff).

### 3. Moment
Checking tomorrow's shift start time, verifying a recent roster change, or planning leave around upcoming holidays.

### 4. Need
**Medium** (low daily standalone need).
- **Merge / Keep verdict:** **Keep as a URL-backed sub-tab inside `attendance/index.jsx`** (`?tab=schedule`), not a separate top-level page.

### 5. Calm
2-card layout:
- **Card 1 — My Current Shift & Next 7 Days:** Shift Name (`General 09:00–18:30`), Break, Grace period, Weekly Offs, and a 7-day strip highlighting any upcoming **Roster Change** (`Changed to Night 22:00–06:00 on Mon`) and `+1d` overnight spans.
- **Card 2 — Upcoming Holidays (Year):** Default-scoped to the employee's branch + `All` (`Showing: <Branch> + All` pill), chronological upcoming list (`Date`, `Day`, `Holiday Name`), `Show past holidays` toggle, and `View all branches` toggle.
- **Hidden until needed:** Past holidays and other branches' holidays.
- **Never shown:** Team/org-wide rosters (belong in `3.2.4`) or raw policy rules.

### 6. Navigation
- **Home / Punch & My Attendance** → `3.3.2 & 3.3.3`
- **Employee Requests (`Apply Leave`)** → `attendance/leave-regularization.jsx?type=leave&date=...` (pre-filled on bridge/holiday CTAs)

### 7. Surfaced for them
- **Upcoming Roster Changes** (`Your shift changes next Monday`) and **Bridge / Long-Weekend Opportunities** (`Thu holiday — 1 day leave = 4-day break` with pre-filled `Apply Leave`).

### 8. Decisions

| Decision | Trigger | What the Page Shows | One Action Offered |
| :--- | :--- | :--- | :--- |
| **Verify upcoming shift** | Roster change or overnight shift | 7-day strip with `Roster Change` & `+1d` badges | Check start/end time |
| **Plan leave around a holiday** | Upcoming holiday / bridge day | `Thu holiday — 1 day leave = 4-day break` | **Apply Leave** *(pre-fills bridge date)* |

### 9. Gaps (vs. `comparision1.md`)

| Comparison Item | Comparison Status | Code Reality & Gap |
| :--- | :---: | :--- |
| **Optional / Floating Holidays** | ❌ Missing | Holidays are fixed; no floating-holiday picker or remaining-quota indicator. |
| **Rotational / Auto-Roster & Shift Swap** | ❌ Missing | No upcoming rotation preview or employee shift-swap request button. |
| **Multi-Timezone per Branch** | ❌ Missing | Holiday & shift display assumes one org timezone rather than branch-local timezone. |

### Worst cases (Figma UI Fixes from `red-team-hacker`)
1. **No shift assigned / unassigned roster:** Unassigned staff break fixed `09:00–18:30` assumptions. **UI fix:** Show an explicit `Unassigned` pill on the Punch Card and a muted 7-day strip with `No shift assigned — Contact HR/Manager`.
2. **Overnight shift crossing into a holiday or weekly off:** Employees misread whether to clock in on Sunday night before a Monday holiday. **UI fix:** Show `+1d` / `Ends Mon 06:00` spanning indicators and an explicit `Shift overlaps Holiday` / `Off-duty` badge.
3. **Branch-specific vs. all-branch holiday confusion & Q4 empty list:** Mixing branches forces mental filtering. **UI fix:** Default-scope to `Showing: <Branch> + All`, tuck other branches under `View all branches`, and show `No upcoming holidays left this year` + `Show past holidays` CTA.
4. **Failed partial load:** A single failed fetch shouldn't blank the whole sub-tab. **UI fix:** Render independent per-card skeletons and inline `Couldn't load shift / holidays · Retry` states.
5. **Lazy-user holiday-to-leave planning:** Volatile drawers lose state on refresh and blank Leave forms force date re-entry. **UI fix:** Use a URL-backed sub-tab (`?tab=schedule`), badge bridge days, and pre-fill target bridge date(s) on `Apply Leave`.

---

## 3.3.8 – 3.3.12 Core Platform Touchpoints (Shared Across All Modules)

> **Architecture Rule:** These are **Core Platform experiences** present in every standalone or multi-module UNIO deployment—never duplicate them per module. Attendance only plugs in light contextual triggers/widgets when licensed:

| ID | Core Experience | Code Status | Lightweight Attendance Contribution |
| :--- | :--- | :--- | :--- |
| **3.3.8** | **Notifications** | **Exists (Shared)** (`NotificationDrawer.jsx`) | Approval decisions, missed-punch reminders, and roster change alerts (deep-linking to `3.3.2` or `3.3.4–3.3.6`). |
| **3.3.9** | **Profile** | **Exists (Shared)** (`profile/index.jsx`) | Read-only Work Shift, Reporting Manager, and Branch info (HR-managed fields locked; password/alert prefs editable). |
| **3.3.10** | **Feed** | **Exists (Shared)** (`feed/index.jsx`) | Company/holiday notices and attendance policy updates posted by authorised HR publishers. |
| **3.3.11** | **Team Chat** | **Exists (Shared)** (`messages.jsx`) | Direct/team messaging; formal leave/regularization approvals remain strictly in `3.2.3` / `3.3.4–3.3.6`. |
| **3.3.12** | **Tutorial** | **Not Exists** *(Contextual help)* | Lightweight 3-minute self-serve UI walkthroughs & `?` tips inside Punch (`3.3.2`), Requests (`3.3.4–3.3.6`), Biometric Setup (`3.1.11`), and CSV Import (`3.1.14`)—no separate full-page module needed. |
