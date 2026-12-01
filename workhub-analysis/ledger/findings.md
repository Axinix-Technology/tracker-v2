# Findings Index — Workhub Analysis Ledger

| ID | Title | Category | Priority | Status |
|---|---|---|---|---|
| F-ATT-001 | Frontend/Mobile ↔ Backend Schema & Contract Mismatch on `Attendance` | Critical architectural issue | P0 | fixed |
| F-ATT-002 | Tenant-Wide Attendance Read Exposure & Missing `get_policy_scope` | Security/permission issue | P0 | fixed |
| F-ATT-003 | Misplaced Cross-Module Routes (`payroll`, `tasks`, `tickets`) Inside `/attendance/` | Integration issue | P1 | fixed |
| F-ATT-004 | Missing Policy Engine Execution, Balance Validation, and Reversal Hooks | Data integrity issue | P1 | fixed |
| F-ATT-005 | Unimplemented Marketing Claims (Biometric Sync, Geofencing, Selfie Verification) | Functional issue | P1 | fixed |
| F-ATT-006 | Leave Balance Validation & Holiday Exclusion Missing on Backend | Functional issue | P1 | fixed |
| F-ATT-007 | `HolidayOverride` & `AttendancePolicy` Are Unwired (Museum Piece / Dead Config) | Unnecessary complexity | P2 | deferred |
| F-ATT-008 | Misleading Geolocation Block & Hardcoded 8h Target in Daily Attendance UI | UX issue | P2 | fixed |
| F-ATT-009 | Fragmented Approval Inbox (Duplicates `index.jsx`, Omits WFH & Comp-Off) | UX issue | P2 | fixed |
| F-ATT-010 | Ambiguous Pricing Currency & Uncompetitive Feature-to-Price Ratio vs. Incumbents (`Module.currency` added; amount unconfirmed) | Commercial weakness | P1 | needs decision (amount unconfirmed) |
| F-ATT-011 | Broken Requester Name & Missing Decision Context in `Approvals Queue` | UX issue | P1 | fixed |
| F-ATT-012 | Redundant Today-Metrics Repetition & Duplicate Sidebar Links (`Monthly Summary` / `Reports`) | UX issue | P3 | fixed |
| F-ATT-013 | Unbacked Form Fields in `Shift Profile` Modal & 8-Tab `Attendance Policy Editor` | Functional issue | P1 | fixed |
| F-ATT-014 | Misleading `100%` Attendance Rate KPI & Truncated `Work Hrs` in `Attendance Reports` | UX issue | P2 | fixed |
| F-ATT-015 | Attendance leave/LOP does not feed Payroll (`Payroll.leave_days` unpopulated) | Integration issue | P1 | deferred (engine-spec.md dependency) |
| F-PAY-001 | Tenant-wide read leak across `SalaryStructure`, `Payroll`, and `Expense` (`Q(status=1)` when `*.read` capability present) | Security gap | P0 | fixed |
| F-PAY-002 | Missing backend payroll calculation engine, PDF payslip generation, bank export, and client-trusted financial payload | Missing capability | P0 | Phase A fixed (engine deferred; spec in `engine-spec.md`) |
| F-PAY-003 | Missing `Payroll` status transition guard (`Paid` -> `Draft`), incomplete `frozen_fields`, and un-locked `SalaryStructure` versioning | Data integrity gap | P1 | fixed |
| F-PAY-004 | `PeriodClosuresTab` (`billing`) embedded in Payroll (`403` standalone), wrong HTTP method (`POST` vs `PUT`), and `404` email-payslip endpoint | Coupling & contract bug | P1 | fixed |
| F-PAY-005 | `PayrollRunsTab.jsx` reads/mutates `run.status` (`SmallIntegerField`) instead of `run.run_status`, breaking KPI counts and Approve/Pay actions | Contract bug | P1 | fixed |
| F-PAY-006 | Mobile `payroll_page.dart` and Web `dashboard.jsx` filter/group by `Payroll.status` (`1`) instead of `payroll_status` + `"Processed"` vs `"Computed"` drift | Contract bug | P1 | fixed (web verified; mobile needs human Flutter run) |
| F-PAY-007 | Unconfirmed Payroll catalog price (`40.00/user/month`) and no Module pricing UI in `Frontend/src` | Commercial / Pricing | P2 | needs decision |
| F-TASK-001 | `TaskService` + 5 sibling services return `True` for all authenticated CRUD with no `get_policy_scope`; `DailyActivityService` leaks on `.read` | Security / Auth bypass | P0 | fixed |
| F-TASK-002 | `CLIENT_BUSINESS_MODULES["tasks"]` lists non-existent `task_board` and omits `comments_thread` | Entitlement registry drift | P1 | fixed |
| F-TASK-003 | Race-prone `AXN-<id>` `task_key` generation, 1-hop-only parent cycle guard, client-trusted `startTime`/`employeeHourlyRate` | Concurrency & integrity | P1 | fixed |
| F-TASK-004 | Priority (`Critical` vs `Weekly Priority`), status (`Done`/`Closed` vs `Completed`), and manual route (`/tasks/sprints`) drift | Catalog / Enum drift | P2 | fixed |
| F-TASK-005 | Task checklists in `TaskDetailPage` are stored only in `localStorage` (`task_checklist_${id}`); relabeled `"stored on this device only"`. Recommended design: server-backed checklist model scoped like parent `Task` + one-time `localStorage` import | Data persistence gap | P2 | deferred |
| F-TASK-006 | Unconfirmed Tasks catalog price (`30.00/user/month`) | Commercial / Pricing | P2 | needs decision |
| F-TASK-007 | `TimeTrackerSession.employeeHourlyRate` and `productionCost` (`backend/tasks/models.py`) migrated from `FloatField` to `DecimalField(12, 2)` (`tasks.0007`) | Data type / Precision | P2 | fixed |
| F-TASK-008 | Tasks visibility hierarchy covers direct reports only (`reporting_manager`/`team_lead`), no multi-level manager chain | Known limit | P3 | deferred |
