# UNIO — Product Page Specification

| Attribute | Details |
| :--- | :--- |
| **Document Type** | Functional Page Specification |
| **Product** | UNIO |
| **Scope** | Project & Task Management, Attendance, CRM, HRMS, Support / Helpdesk, Payroll, Assets Management |
| **Audience** | Product Owners, UX/UI Designers, Frontend & Backend Developers, QA Engineers, Implementation Teams |

---

## 1. Purpose & Terminology

This specification defines the purpose, key content, interactions, and business rules for all **238 pages** across the seven UNIO modules. It serves as the shared functional baseline for design, implementation, and QA verification.

### 1.1 Ownership Roles

*Owned* identifies the role primarily responsible for operating and maintaining a page; actual visibility and actions are governed by role permissions, reporting hierarchy, tenant boundaries, and record ownership.

| Ownership Group | Primary Responsibility | Access Scope |
| :--- | :--- | :--- |
| **Organization Owned** | Configured and maintained by an Organization Admin or authorised HR/Admin user | Tenant-wide configuration, masters, policies, security, and audit |
| **Team Lead & Manager Owned** | Used to coordinate work, monitor teams, make decisions, and approve requests | Permitted team, department, branch, or project scope |
| **Employee Owned** | Used by employees to execute daily work and manage personal records | Own records and permitted shared workspaces |
| **Requester Owned** | Used by external clients or internal employees raising and tracking support requests | Own or permitted client-account tickets |

### 1.2 Common Functional Standards

Unless a page specifies an exception, all pages must satisfy these baseline expectations:

| Standard | Functional Requirement |
| :--- | :--- |
| **Access Control** | Hide or disable unauthorised actions in UI; enforce page, record, field, and action permissions on the server. |
| **Tenant Isolation** | Restrict all data access to the user's Organization and permitted client or project scope. |
| **Auditability** | Log create, update, delete, approval, rejection, assignment, and config changes with actor and timestamp. |
| **Search & Filtering** | Large lists must support search, relevant filters, sorting, pagination, and clear-filter actions. |
| **State Clarity** | Display explicit loading, empty, success, validation, permission-denied, and failure states. |
| **Confirmation** | Require confirmation with consequence details before destructive, irreversible, or high-impact actions. |
| **Data Integrity** | Validate inputs on client and server; block invalid status transitions, duplicates, and inconsistent dates/totals. |
| **Responsive Behaviour** | Keep tables, boards, calendars, forms, and menus usable across supported screen sizes. |
| **Notifications** | Alert relevant users when action is needed; prevent duplicate or noisy notifications. |
| **Terminology** | Use plain business language; never expose internal API, database, or engineering jargon to end users. |

---

## 2. Project & Task Management (30 Pages)

**Purpose:** Manage client projects, tasks, sprints, delivery schedules, releases, testing, and deployment visibility.

### 2.1 Organization Owned (Admin) — 8 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 2.1.1 | **Client Master** | Maintain central directory of customers for project association. | Searchable client list (name, code, contact, status, project count); create/edit profiles, addresses, contacts; active/inactive/archived states; linked projects view. | Only authorised admins can edit. Detect duplicates (code, email, tax ID). Block deletion if projects or financial records depend on the client. |
| 2.1.2 | **Employee Master** | Maintain employee records and link to roles, teams, and managers. | Employee list (ID, name, designation, dept, team, manager, email, status, join date); add/edit/deactivate/reactivate; map to roles/teams/projects; responsibility summary. | Unique employee IDs. Deactivation preserves historical task ownership. Role/reporting changes update access checks immediately. |
| 2.1.3 | **Teams & Org Tree** | Define reporting hierarchy and team structure for work assignment. | Hierarchy/tree view of depts, teams, leads, managers; create/edit teams, assign members, nominate leads; move employees; team size and workload indicators. | Prevent circular reporting loops. Membership changes update team visibility/assignment options while retaining historical ownership. |
| 2.1.4 | **Roles & Permissions** | Configure role-based access across project management. | Role permission matrix (page, record scope, table, field/component actions); distinguish view, create, edit, assign, approve, export, archive, delete; create/duplicate/deactivate roles; pre-save summary. | Enforce least privilege on server. Prevent admins from removing their own required admin access. All changes are auditable. |
| 2.1.5 | **Workflow Setup** | Define task lifecycle, statuses, and transition rules. | Configure task types, statuses, stages, priorities, allowed transitions; role-based transition permissions; SLA targets; required transition fields (e.g., resolution note); workflow preview. | Block invalid transitions and deletion of statuses used by historical tasks. Define effective date or migration behaviour for active tasks. |
| 2.1.6 | **Import / Export** | Controlled bulk transfer of task and client data. | Downloadable templates; upload, column mapping, preview, validation, confirmation; row-level error/skip/duplicate report; filtered exports; import job history. | Validate file type, size, columns, formats, references, and scope. Never silently drop invalid rows. Exports respect field permissions. |
| 2.1.7 | **General Settings** | Maintain Organization-wide project management preferences. | Company profile/logo; working days, hours, time zone, holidays; default notifications and module behaviour; last-updated actor and timestamp. | Validate time zones, dates, and working hours. Warn admins when changes affect active schedules or SLA calculations. |
| 2.1.8 | **Audit Log** | Provide traceable history of actions and config changes. | Actor, action, affected record, timestamp, change summary; filter by user, action, module, record, date; before/after values; link to record; gated export. | Append-only for ordinary admins. Mask passwords/secrets. Consistent time zone; preserve entries after user deactivation. |

### 2.2 Team Lead & Manager Owned — 10 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 2.2.1 | **Projects List** | Consolidated view of overseen projects. | List with client, name, owner, team, status, progress, start/target dates, health; search/filter; create project; highlight delayed/blocked/milestone-near projects. | Follow manager scope. Calculate progress via documented rule, not arbitrary percentages. Creation requires minimum ownership/scope fields. |
| 2.2.2 | **Project Overview & Settings** | Main workspace for managing a single project. | Objective, client, owner, status, dates, progress, members, roles, milestones, activity, links; edit settings/membership; risks/blockers; nav to tasks, backlog, releases, testing, reports. | Audit and notify on date, owner, or membership changes. Restrict settings to authorised roles; allow permitted members to view. |
| 2.2.3 | **All Tasks** | Operational view of tasks within permitted project/team scope. | List and board views (ID, title, project, assignee, reporter, status, priority, due date, sprint); search, filter, sort, bulk assign/status, export; side/detail view preserving list context; highlight overdue/blocked/unassigned. | Bulk actions must preview affected count, validate each task, and report per-record failures. Exports respect data scope. |
| 2.2.4 | **Backlog & Sprint** | Plan upcoming work and manage sprint delivery. | Backlog list (type, title, priority, estimate, owner, status); create/edit/reorder items; create/start/close/review sprints with dates/goals; capacity, committed vs. completed, carry-over. | Prevent overlapping/invalid sprint dates per policy. Closing a sprint requires explicit handling of unfinished items. Preserve commitment history. |
| 2.2.5 | **SLA Tracking** | Identify tasks approaching or exceeding delivery targets. | Group by due, at-risk, breached, resolved; show task, owner, client/project, target/remaining/breach time, escalation; filter; reassign/escalate/add note; calculation breakdown. | Use configured calendar, holidays, time zone, and pause rules. Managers cannot erase breaches by editing display fields. Log escalations. |
| 2.2.6 | **Reports & Trends** | Convert project activity into planning insights. | Progress, workload, SLA, completion, and bug reports; charts + tables with date/team/project filters; drill-down to source records; metric definitions; live vs. period indicator; export/share. | Stable metric definitions. Label incomplete data clearly. Report access matches underlying record scope. |
| 2.2.7 | **Calendar & Timeline** | Coordinate delivery dates, dependencies, milestones, and leave. | Calendar/timeline views (day/week/month) of tasks, milestones, dependencies, team leave; filter by project/team/member/type; adjust dates; highlight conflicts/overdue milestones. | Validate date changes against dependencies and permissions. Conflict warnings must explain the conflict, not just change colour. Use org time zone. |
| 2.2.8 | **Releases** | Organise work into releases and communicate scope. | Create/manage versions (name, target date, status, owner); add/remove tasks/bugs; completion progress & unresolved items; editable release notes; planned/active/released/cancelled states. | Block completion while release conditions are unmet unless authorised override is logged. Preserve released task associations. |
| 2.2.9 | **Testing** | Coordinate test cases and execution for projects/releases. | Test cases (preconditions, steps, expected results); test runs & tester assignment; record pass/fail/blocked/not-run with notes/evidence; create/link bug from failed test; coverage & progress. | Retain tester and execution timestamp. Failed tests cannot be marked passed without a new execution. Link bugs to originating test case and run. |
| 2.2.10 | **Code & Deploy** | Delivery visibility across source control, builds, and deployments. | Configured branches, PRs, builds, deployment status; link PRs to tasks; show environment, version, initiator, result, time; failed build summaries; gated deploy actions. | Do not report deployment success until connected system confirms. Protect secrets. Production/destructive deploys require explicit authorisation and confirmation. |

### 2.3 Employee Owned — 12 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 2.3.1 | **Login / Invite** | Securely access UNIO or activate an invited account. | Login, password reset, invite acceptance; show target Organization; configured auth method; first-time setup guidance. | Invites expire per policy and are single-use. Never reveal whether an unrelated email exists or expose security details in errors. |
| 2.3.2 | **Dashboard (My Home)** | Practical daily starting point for employee work. | Tasks due today, overdue, upcoming, recent projects; mentions, notifications, project updates; quick shortcuts to create/open work; personal workload summary. | Show only authorised info. Prioritise actionable items with clear empty states. |
| 2.3.3 | **My Tasks** | Manage tasks connected to the employee. | Tabs/filters for assigned to me, assigned by me, followed, completed; search, filter, sort, list/board views; permitted status updates and detail navigation. | Users can only edit workflow/permission-allowed fields. Following a task never grants access to otherwise restricted records. |
| 2.3.4 | **Create Task** | Consistent form for creating project work. | Project, type, title, description, assignee, priority, sprint, due date, attachments, custom fields; field-level validation and submission result. | Show only accessible projects/assignees. Validate mandatory fields, sprint-to-project match, and due date. Prevent duplicate clicks/submissions. |
| 2.3.5 | **Task Details** | Complete working record for a single task. | Description, status, priority, assignee, reporter, due date, project, sprint; status/reassignment controls; comments, @mentions, attachments, subtasks, time logs, activity history. | Enforce workflow transitions and attachment limits. Preserve comment/activity history. Internal notes visible only to authorised internal users. |
| 2.3.6 | **Notifications** | Collect alerts requiring employee attention. | Task assignments, comments, mentions, status changes; filter by type/read status; mark read (single/bulk); navigate to related record. | Never expose restricted record content in previews. Sync read state across devices. |
| 2.3.7 | **User Profile** | Manage permitted personal account details and preferences. | Profile photo, name, contact details, account info; update editable fields & password; notification preferences; account status & security guidance. | HR/admin-controlled fields are read-only. Require current password/auth verification before sensitive changes. |
| 2.3.8 | **My Timesheet** | Record and review time spent on project tasks. | Task-wise entries (date, duration, project, description); daily/weekly totals; add/edit within permitted period; submitted/approved/locked states. | Prevent invalid durations and prohibited duplicates. Enforce cut-off/approval rules. Changes to locked periods require authorised audit handling. |
| 2.3.9 | **Daily Status Update** | Capture structured daily updates for team visibility. | Completed today, planned tomorrow, blockers; link tasks/projects; submission history & pending/submitted state; incomplete-field prompts. | Use org reporting day and time zone. Status updates do not replace or auto-complete official task status. |
| 2.3.10 | **Feed** | Share Organization/project announcements and team updates. | Chronological announcements & team/project posts (author, time, content, attachments); reactions/comments if enabled; pinned posts. | Restrict audience by org/team/project visibility. Only authorised publishers can post official announcements. |
| 2.3.11 | **Team Chat** | Direct and group work communication. | Direct & group chats; message history, participants, timestamps, unread counts; file sharing, message actions, in-chat search. | Enforce membership and file-access controls. Group changes follow policy. Chat does not replace formal task history or approvals. |
| 2.3.12 | **Tutorial** | Help employees learn UNIO workflows. | Searchable how-to guides & onboarding instructions by module/task; images, short videos, step-by-step guides; recommended/updated guides. | Match user permissions and current UI. Retire or update outdated guides when workflows change. |

---

## 3. Attendance (33 Pages)

**Purpose:** Record employee attendance, manage shifts and leave, process approvals, and prepare reliable data for payroll.

### 3.1 Organization Owned (HR / Admin) — 16 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 3.1.1 | **HR Dashboard** | Company-wide attendance and pending-work overview. | Present, absent, late, on-leave, not-punched counts; daily/historical trends; pending regularisations, leave approvals, exceptions; branch/dept/shift/date filters; drill-down. | Define reporting date and cut-off. Distinguish live status from finalized attendance. Totals must reconcile with register. | **Not Exists** (partial data in `attendance/team.jsx`, `hrms/daily-attendance.jsx`, `hrms/index.jsx`) |
| 3.1.2 | **Employee Master** | Maintain employee records for attendance, leave, and shifts. | Add, edit, import, deactivate, reactivate; ID, name, dept, designation, branch, join date, manager; assign attendance policy & shift; setup summary. | Unique IDs and valid managers. Preserve attendance history on deactivation. Restrict sensitive employment fields. | **Exists (Shared)** (`master-data/employees/index.jsx`, `form.jsx`) |
| 3.1.3 | **Department, Designation & Branch** | Maintain org units and location-based attendance dimensions. | Create/edit depts, designations, branches (location, time zone); assign employees; show active counts and dependencies before edits. | Block deletion of units referenced by employees or history. Branch changes must not rewrite past attendance history. | **Exists (Partial)** (`master-data/departments/`, `master-data/designations/`; no Branch master page) |
| 3.1.4 | **Roles & Permissions** | Control access to attendance data and actions. | Role rights for HR, admins, managers, employees; configure register, balance, approval, report, settings access; manager scope (direct/team/branch/org); actions (edit, approve, lock, unlock, export, adjust). | Enforce scope on server. Hide unrelated employees' data. Audit all permission changes. | **Exists (Shared)** (`settings/role-permissions.jsx`, `settings/roles.jsx`, `master-data/roles/index.jsx`) |
| 3.1.5 | **Shift Master** | Define reusable shift schedules. | Start/end time, grace period, breaks, expected duration; overnight cross-midnight shifts; weekly offs & working days; status, effective dates, schedule preview. | Handle overnight math accurately. Prevent conflicting definitions. Clarify impact on existing vs. future rosters. | **Exists** (`master-data/shifts/index.jsx`, `form.jsx`) |
| 3.1.6 | **Attendance Policy** | Configure how attendance events are classified. | Late arrival, early exit, half-day, overtime, regularisation rules; grace periods, thresholds, eligibility; regularisation limits & approvals; policy mapping & rule preview. | Changes must not silently recalculate locked periods. Version policies with effective dates for historical accuracy. | **Exists** (`attendance/policies/index.jsx`, `master-data/attendance-policies/index.jsx`, `form.jsx`) |
| 3.1.7 | **Leave Policy** | Define leave types, entitlements, and balance math. | Leave types, annual quota, accrual frequency, eligibility; carry-forward, expiry, comp-off validity; min/max duration, advance notice; approval levels & doc rules. | Validate policy combinations and effective dates. Preserve policy versions for past calculations. Clarify holiday/weekly-off treatment. | **Exists** (`master-data/leave-policies/index.jsx`, `form.jsx`, `master-data/leave-types/index.jsx`) |
| 3.1.8 | **Holiday Master** | Maintain holiday calendar for attendance and leave. | Create/edit/publish holidays; assign by branch or employee group; name, date, category, location; import/export; overlap/duplicate detection. | Use org time zone. Audit changes to published holidays as they affect leave and attendance calculations. | **Exists** (`master-data/holidays/index.jsx`, `form.jsx`) |
| 3.1.9 | **Leave Balances** | Review and maintain employee leave balances. | Opening, accrued, used, pending, adjustments, available balance; filter by employee, type, dept, period; manual adjustment with mandatory reason; transaction history; imports. | Balances must trace to transactions. Never overwrite without logging an adjustment. Validate against policy and approvals. | **Exists (Partial)** (`master-data/leave-transactions/index.jsx`, `attendance/leaves/calendar.jsx` ledger) |
| 3.1.10 | **Attendance Register** | Authoritative daily attendance record. | Date-wise in/out times, breaks, worked duration, status; filters (branch, dept, employee, shift, date); late/early/missing/OT/regularised flags; manual edit with reason; punch/request history. | Every manual edit logs editor, timestamp, reason, and prior value. Distinguish raw device punches from corrections. Locked periods require unlock flow. | **Exists (Partial)** (`hrms/daily-attendance.jsx`, `attendance/[id].jsx`) |
| 3.1.11 | **Devices & Locations** | Configure and monitor punch sources & ERP links. | Biometric devices (`X-Integration-Key` webhook, test punch, unmapped code fix); native Axinix Vertical ERP sync (Textile/Cafe/School); GPS radius/work locations; rejected-punch troubleshooting. | Protect device credentials (mask after first reveal) and location data. Explain punch rejection reasons. Show synced status only after confirmed processing. | **Not Exists** (geo-fence fields only inside `attendance/policies/index.jsx`; no biometric/ERP/device page) |
| 3.1.12 | **Attendance Lock & Payroll Export** | Finalise period attendance and export for payroll. | Period totals, payable days, LOP, OT, unresolved exceptions; pre-lock checklist; lock/unlock with reason; format exports; export history & versioning. | Block ordinary edits after lock. Restrict and audit unlocks. Version re-exports so payroll identifies the latest file. | **Exists (Partial)** (`AttendanceLocksPanel.jsx` in `attendance/policies/index.jsx`, `payroll/index.jsx`) |
| 3.1.13 | **Reports** | Attendance and leave analysis for HR. | Daily/monthly reports (late, early exit, OT, leave, absence, exceptions); filters; totals and drill-down; authorised exports. | Match policy calculations. Flag incomplete/unlocked periods. Restrict employee-level data by viewer permissions. | **Exists** (`attendance/reports.jsx`, `attendance/monthly-summary.jsx`, `hrms/daily-attendance.jsx`) |
| 3.1.14 | **Import / Export** | Bulk transfer of employee, punch, and balance data + Local DB Mirror. | Templates (incl. Zoho/greytHR/Biometric); smart column mapping, 20-min leak-check preview (OT/late/missed punches), validation, confirm; row-level error CSV; Automated Local DB Mirror & backups. | Validate employee refs, timestamps, duplicate punches, leave types, balances. Never silently replace existing records. Gate sensitive exports. | **Not Exists** (no dedicated bulk import/export page) |
| 3.1.15 | **Audit Log** | Track changes to records, policies, mappings, and approvals. | Actor, action, affected employee/setting, timestamp, reason; filters; before/after values; link to permitted records. | Retain history after employee deactivation. Mask secrets/unnecessary PII. Append-only for ordinary users. | **Not Exists** (no Attendance audit log page) |
| 3.1.16 | **General Settings** | Configure org-wide attendance behaviour. | Company details & preferences; approval flows, WhatsApp Leave/Approval connector & notification rules; time zone, reporting-day boundaries; impact warnings. | Validate before saving; warn on active-period impact. Audit changes and apply consistently. | **Exists (Shared)** (`settings/general.jsx`, `settings/company.jsx`, `attendance/workflows.jsx`) |

### 3.2 Team Lead & Manager Owned — 5 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 3.2.1 | **Team Today** | Current attendance status of permitted team. | Team list (present, absent, late, on leave, not punched); punch-in time & exceptions; team/shift/date filters; drill-down to detail. | Enforce manager team scope. Label provisional statuses that may change later in the day. | **Exists** (`attendance/team.jsx`, Team tab in `attendance/index.jsx`) |
| 3.2.2 | **Team Calendar** | View team availability and avoid leave conflicts. | Monthly view of team leave, holidays, weekly offs; filters; highlight overlapping leave or low coverage; open request/employee summary. | Respect privacy settings (show only needed leave details). Conflict indicators are informational unless policy blocks overlaps. | **Exists** (`attendance/leaves/calendar.jsx`) |
| 3.2.3 | **Pending Approvals** | Central queue for attendance and leave approvals. | Pending leave, regularisation, and attendance requests; employee, type, dates, reason, policy context; approve, reject, bulk actions, delegation, step history. | Require reason for rejection/policy exceptions. Block self-approval unless policy permits. Bulk actions must list affected requests. | **Exists** (`attendance/pending-approvals.jsx`, Approvals tab in `attendance/index.jsx`) |
| 3.2.4 | **Shift Roster** | Plan and maintain team shift assignments. | Employee-by-date shift grid; assign/change shifts & weekly offs; shift swaps; highlight uncovered shifts, overlaps, invalid assignments; effective dates. | Validate eligibility, rest rules, and policy constraints. Notify affected employees on change. Preserve roster history. | **Exists** (`attendance/shift-roster.jsx`) |
| 3.2.5 | **Team Reports** | Review team attendance patterns. | Team attendance, lateness, OT, leave summaries; date/employee/shift filters; period comparisons & drill-down; authorised export. | Consistent metric definitions and manager scope. Exclude employees outside reporting responsibility. | **Exists (Partial)** (`attendance/reports.jsx` shared with scope filters) |

### 3.3 Employee Owned — 12 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 3.3.1 | **Login** | Authenticate employees into attendance session. | Password/OTP login; password reset & recovery; device registration/verification if required; clear failure messages. | Rate limits, secure sessions, generic errors (never reveal account existence). | **Exists (Shared)** (`login.jsx`, `forgot-password.jsx`, `resetPassword.jsx`) |
| 3.3.2 | **Home / Punch** | Record attendance and view current workday status. | State-aware punch-in/out controls; today's punches, breaks, elapsed/completed hours, shift; location/device checks; acceptance/rejection feedback. | Block duplicate/invalid punch sequences. Apply assigned shift/policy. Show success only after server confirmation. | **Exists** (`attendance/index.jsx`) |
| 3.3.3 | **My Attendance** | Review personal attendance history. | Monthly status calendar; daily in/out, breaks, duration; highlight late, missing punch, holiday, leave, regularised; date detail view. | Own records only (unless granted extra access). Clearly label provisional/pending vs. final attendance. | **Exists** (`attendance/index.jsx`, `attendance/[id].jsx`) |
| 3.3.4 | **Regularisation Request** | Request correction for missed or incorrect punches. | Select date & request type; enter corrected punch & reason; attach evidence if permitted; policy limits & submission status. | Validate request windows, max limits, and punch chronology. Requests never alter the register before approval. | **Exists** (`attendance/leave-regularization.jsx`) |
| 3.3.5 | **Apply Leave** | Submit leave requests. | Leave type, start/end dates, duration; available balance & holiday/off treatment; reason, attachments, approval route. | Validate eligibility, balance, conflicts, limits, and notice. Clearly distinguish submitted vs. approved leave. | **Exists** (`attendance/leave-regularization.jsx` leave tab) |
| 3.3.6 | **My Requests** | Consolidated view of personal attendance/leave requests. | Pending, approved, rejected, cancelled lists; type, dates, submitted date, approver, decision note; cancel eligible pending requests; history. | Block cancellation after policy cut-off or final approval unless permitted. Preserve decision history. | **Exists (Partial)** (recent list in `attendance/leave-regularization.jsx`; detail views `attendance/leaves/[id].jsx`, `regularizations/[id].jsx`, `wfh-requests/[id].jsx`) |
| 3.3.7 | **My Shift & Holidays** | View assigned working schedule and holidays. | Current/upcoming shifts; weekly offs & branch/personal holidays; calendar view & shift details; highlight recent roster changes. | Show effective personal roster, not generic schedule. Historical dates retain the shift/holiday active at that time. | **Exists (Partial)** (shown inside `attendance/index.jsx` & `attendance/leaves/calendar.jsx`; no standalone page) |
| 3.3.8 | **Notifications** | Inform employees of attendance events and decisions. | Approvals, rejections, missed-punch reminders, roster changes; mark read; link to request/date; filter by type. | Never reveal other employees' private info. Prevent duplicate reminders for the same event. | **Exists (Shared)** (`NotificationDrawer.jsx` global drawer; no dedicated page) |
| 3.3.9 | **Profile** | View and maintain permitted attendance-account details. | Employee & contact info; password & alert preferences; registered device info; read-only indicator for HR-managed fields. | Require verification for sensitive changes. HR-controlled details must go through HR workflows. | **Exists (Shared)** (`profile/index.jsx`) |
| 3.3.10 | **Feed** | Share attendance announcements and team updates. | Company announcements, policy notices, team updates (author, date, attachments, pinned); links to policy/help. | Only authorised publishers can post official notices. Target to correct org/audience. | **Exists (Shared)** (`feed/index.jsx`) |
| 3.3.11 | **Team Chat** | Direct and group colleague communication. | Direct/group chats; history, participants, timestamps, unread state; file sharing & search if enabled. | Enforce membership and file permissions. Formal approvals/corrections belong in dedicated workflows, not chat. | **Exists (Shared)** (`messages.jsx`) |
| 3.3.12 | **Tutorial** | Guide employees on attendance tasks. | Role/task-organized guides (punching, attendance, leave, regularisation); illustrated steps, FAQs, policy-specific tips. | Align instructions with org's active policies and current UI. | **Not Exists** (`academy/index.jsx` is developer/architecture docs, not employee attendance help) |

---

## 4. CRM (37 Pages)

**Purpose:** Manage leads, contacts, companies, deals, sales activities, quotations, customer onboarding, and renewals.

### 4.1 Organization Owned (Admin) — 10 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 4.1.1 | **Employee Master** | Maintain employees participating in CRM. | Name, ID, manager, dept, sales role, status; add/edit/deactivate/reactivate CRM access; map to sales teams; assignment eligibility. | Preserve lead/deal ownership history on exit/role change. Reassignments must be explicit and auditable. |
| 4.1.2 | **Department & Designation** | Maintain org structure for CRM reporting and access. | Create/edit depts & designations; link employees; show dependencies & counts; active/inactive filters. | Block deletion while active records depend on it without a safe reassignment flow. |
| 4.1.3 | **Teams & Territories** | Organise sales teams and business/geo territories. | Create sales teams, assign members/leads; define territories (region, segment, rule); map to reps/teams; coverage & conflict view. | Prevent ambiguous ownership in lead assignment rules. Territory changes must not rewrite historical sales responsibility. |
| 4.1.4 | **Roles & Permissions** | Define CRM record and action access. | Own, team, and org-wide scopes; permissions for leads, contacts, clients, deals, quotes, campaigns, reports, settings; actions (create, edit, assign, convert, approve, export, delete); role preview. | Enforce record-level access on server (prevent URL/export bypass). Apply least privilege. |
| 4.1.5 | **Product Master & Price List** | Maintain products and pricing for deals and quotes. | Products/services (code, name, description, unit, status); price lists, tax rates, discount limits; categories & effective dates; active/quotable status. | Validate prices, taxes, effective dates. Price changes must not silently alter issued quotes. Restrict discount overrides. |
| 4.1.6 | **CRM Setup** | Configure sales pipeline and qualification data. | Pipeline stages & order; lead sources, lost reasons, custom fields; lead assignment/distribution rules; required fields for stage/conversion; preview. | Prevent deletion of referenced values. Keep stage transitions and conversion checks consistent and auditable. |
| 4.1.7 | **Integrations** | Connect CRM to lead capture and communication channels. | Web forms, WhatsApp, email, call-logging, maps; connection status, last activity, errors; secure credential controls; test/verify actions. | Never expose API keys/tokens in plain text after saving. Show true connection state; confirm delivery only via provider callback. |
| 4.1.8 | **Import / Export** | Bulk transfer of leads, contacts, clients, products. | Templates & field mapping; preview with missing-field, duplicate, and ref errors; duplicate match/merge; filtered exports; job & error history. | Respect record permissions and opt-outs. Never overwrite customer data without explicit update policy and preview. |
| 4.1.9 | **Audit Log** | Record significant CRM data and config changes. | Actor, record, timestamp, changes; filters (employee, record type, action, date); before/after values; link to permitted record. | Preserve history for deactivated/reassigned users. Mask secrets. Append-only for ordinary users. |
| 4.1.10 | **General Settings** | Configure org-wide CRM defaults. | Company profile; numbering formats (lead, client, deal, quote); default notifications & preferences; impact preview. | Prevent numbering collisions; validate format changes. Existing records keep original IDs. |

### 4.2 Team Lead & Manager Owned — 7 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 4.2.1 | **Sales Dashboard** | Overview of sales activity and pipeline performance. | Lead count, pipeline value, won value, conversion %; breakdowns (team, rep, source, stage, period); overdue follow-ups & at-risk deals; drill-down. | Define metrics and periods. Distinguish estimated pipeline from confirmed won revenue. Apply manager scope. |
| 4.2.2 | **Lead Assignment** | Distribute new/unassigned leads to sales reps. | Unassigned queue (source, territory, customer, received date); auto & manual assignment; proposed assignee & rules; duplicate detection & merge; reassignment history. | Block assignment to inactive/ineligible reps. Merges must preserve activity history and surviving ID. Notify assigned users. |
| 4.2.3 | **Team Activity** | Monitor team engagement and follow-up discipline. | Calls, meetings, messages, completed & pending follow-ups; highlight overdue/no-next-action leads; filters; link to lead/contact/deal. | Consistent activity definitions and timestamps. Count completed only when outcome/completion state is recorded. |
| 4.2.4 | **Approvals** | Review commercial requests requiring approval. | Discount and quotation approval queue; customer, deal, quote value, requested discount, policy limit, requester; approve, reject, request changes; history. | Require reason for rejection/exception. Lock or version approved values so later edits cannot bypass approval. |
| 4.2.5 | **Targets & Incentives** | Set targets and track achievement/incentives. | Targets by rep, team, product, period; achieved vs. target; incentive rules & estimated payouts; period/team comparisons. | Distinguish provisional estimates from approved incentives. Define rules for cancellations, returns, and split deals. Restrict rule edits. |
| 4.2.6 | **Campaigns** | Plan and evaluate targeted communication campaigns. | Audience builder via CRM filters; bulk message composition; delivery/response/source summaries; opt-out & suppression lists; history & owner. | Enforce consent, opt-out, and provider rules. Preview audience size and content before sending. Block suppressed contacts. |
| 4.2.7 | **Reports** | Analyse sales funnel, forecast, sources, and performance. | Lead-source, lost-reason, pipeline forecast, sales-by-person/product reports; filters; charts + totals; drill-down & export. | Document forecast assumptions; separate actuals from estimates. Apply role scope and consistent periods. |

### 4.3 Employee Owned — 20 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 4.3.1 | **Login** | Securely access CRM accounts. | Login, password reset, invite acceptance; org context & first-time setup; configured auth method. | Secure auth; never reveal account existence or security details in error messages. |
| 4.3.2 | **My Dashboard** | Organise daily customer and sales work. | Today/overdue follow-ups, meetings, assigned leads, hot deals; deals missing next action or near close; quick create shortcuts; personal pipeline/targets. | Prioritise own/permitted records. Only label leads "hot" via defined qualification rules. |
| 4.3.3 | **Leads List** | Working list of assigned/visible leads. | Name, company, source, owner, status, priority, next follow-up; add, search, filter, sort, bulk-update, saved filters; open detail. | Validate required fields and duplicates. Bulk updates preview count and respect field permissions. |
| 4.3.4 | **Lead Detail** | Manage qualification and engagement history of one lead. | Contact, company, source, owner, qualification, custom fields; notes, calls, messages, meetings, history; qualify, convert, reassign, mark lost. | Require lost reason when closing lost. Preserve history on conversion; create/link contact, client, and deal without duplicating. |
| 4.3.5 | **Contacts** | Maintain people linked to leads, clients, and deals. | Name, phone, email, role, company, notes; search/filter; add/edit/link to client or deal; interaction history. | Validate contact details and detect duplicates. Respect communication preferences and opt-out status. |
| 4.3.6 | **Clients / Companies** | Consolidated customer-company commercial record. | Profile, address, industry, contacts, owner, status; linked deals, quotes, orders, purchase history; activity & relationship history. | Prevent duplicate companies. Restrict sensitive commercial info by role and ownership scope. |
| 4.3.7 | **Deal Pipeline** | Visual stage-based view of opportunities. | Stage board (deal name, client, value, close date, owner); drag-and-drop stage moves; filters; highlight stale/overdue deals. | Stage moves must enforce the same validation and approval checks as the deal form—no drag-and-drop bypasses. |
| 4.3.8 | **Deal Detail** | Manage commercial details and progress of one deal. | Value, close date, stage, client, contacts, products, owner; notes, files, calls, meetings; quote/order refs; permitted edits & transitions. | Log value/stage history. Validate product totals. Cannot mark won until closure requirements are met. |
| 4.3.9 | **Follow-ups & Calendar** | Plan and track calls, demos, and follow-ups. | Create activity (type, date, time, customer, owner, reminder); calendar & list views; overdue/upcoming/completed; link to CRM records. | Validate dates/time zones. Prevent accidental duplicates; make completion outcomes explicit. |
| 4.3.10 | **Meetups** | Schedule and record customer meetings. | Attendees, date, time, location, CRM links; optional location check-in; notes, outcomes, next actions; upcoming/past views. | Check schedule conflicts. Location features must follow privacy rules and collect minimal data. |
| 4.3.11 | **Messages** | Send and review email/WhatsApp customer messages. | Compose/send via connected providers; select contacts & approved templates; history, delivery state, CRM link; replies. | Respect consent/opt-outs. Show provider-confirmed delivery status. Protect credentials and content. |
| 4.3.12 | **Quotations** | Prepare and manage commercial quotations. | Customer, products, qty, price, tax, discount, validity, terms; PDF generation & send; versioned revisions; status lifecycle (draft → accepted/expired). | Validate math and discount limits. Issued quotes are versioned, never silently overwritten. Route discount overrides to approval. |
| 4.3.13 | **Order Acknowledgement** | Convert accepted quote into confirmed order acknowledgement. | Select accepted quote; confirm products, qty, prices, delivery date, customer; generate/share doc; status & linked quote. | Block conversion of ineligible/already-converted quotes unless revision process allows. Preserve accepted commercial values. |
| 4.3.14 | **Onboarding** | Coordinate post-win customer onboarding steps. | Onboarding checklist (task, owner, due date, status, notes); assign & track; link to client/won deal; highlight overdue/blocked items. | Use configured templates. Completion derives from actual checklist items, not manual percentages. |
| 4.3.15 | **Renewals / AMC** | Track renewals, AMCs, and contract expiries. | Contracts list (client, start/expiry, value, owner); highlight upcoming/overdue; reminders & renewal deals; record outcome linked to prior contract. | Base reminders on configured lead times. Preserve prior contract history; complete renewal only with commercial confirmation. |
| 4.3.16 | **My Targets** | Review personal sales targets and performance. | Targets vs. achieved by period/metric; progress, remaining, deal contributions; estimated incentives; drill-down. | Explain metric definitions; separate estimates from approved incentives. Employees cannot edit assigned targets. |
| 4.3.17 | **Notifications** | Collect CRM alerts needing attention. | Lead assignments, approvals, follow-ups, deal changes; mark read & filter; link to CRM record. | Respect record access in previews. Prevent duplicate or stale reminders. |
| 4.3.18 | **User Profile** | Manage CRM account profile and preferences. | Photo, name, contact, account info; permitted profile/password edits; notification preferences; account status. | Org-controlled fields are read-only. Require verification for password/sensitive changes. |
| 4.3.19 | **Feed** | Share company announcements and sales updates. | Announcements, deal wins, team updates (author, time, attachments, pinned); filter by audience/type. | Restrict publishing to authorised users; respect team/org visibility. |
| 4.3.20 | **Team Chat** | Direct and team communication for sales. | Direct/group chats; history, participants, timestamps, unread state; file sharing & search if enabled. | Enforce membership and file permissions. Formal customer commitments/approvals must be recorded in CRM records. |

---

## 5. HRMS (35 Pages)

**Purpose:** Manage employee lifecycle, recruitment, onboarding, performance, training, documents, and HR service processes.

### 5.1 Organization Owned (HR / Admin) — 16 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 5.1.1 | **HR Dashboard** | Workforce composition and lifecycle overview. | Headcount, active, joiners, exits, attrition; dept/branch/period breakdowns; probation due, onboarding, vacancies, pending HR actions; drill-down. | Define headcount/attrition formulas. Separate current workforce from historical period totals. Restrict sensitive info. |
| 5.1.2 | **Employee Master** | Central HR record for every employee. | Add, edit, import, deactivate, reactivate; identity, employment, dept, designation, branch, manager, status; permitted documents; key dates. | Unique IDs and mandatory fields. Enforce document permissions and retention. Preserve history on exit. |
| 5.1.3 | **Org Structure** | Define branches, departments, designations, and org chart. | Branch/office records; depts & designations; org chart; assign managers & flag vacant/invalid links; employees per unit. | Block circular reporting. Preserve historical org structure for reports and past employee records. |
| 5.1.4 | **Employee Lifecycle & Audit** | Track major employment lifecycle events. | Probation, confirmation, transfer, promotion; effective date, old/new values, HR actor, notes; change timeline; reminders & approvals. | Dated, authorised, auditable events. Never overwrite historical employment details when a new event occurs. |
| 5.1.5 | **Job Openings** | Manage approved vacancies and recruitment needs. | Title, dept, designation, location, type, JD; vacancy count, owner, priority, target dates; draft/open/paused/closed states; careers publishing. | Restrict creation/publishing to authorised users. Closed vacancies remain in recruitment history. |
| 5.1.6 | **Candidates & Offers** | Manage applicants from screening to offer. | Profiles, applications, resumes, source; pipeline stages (applied → offered/rejected); interviews & feedback; template offer letters; offer status. | Restrict candidate PII to recruitment users. Preserve stage history and offer versions. Offer accepted only with recorded response. |
| 5.1.7 | **Onboarding** | Coordinate joining tasks and document verification. | Template-based checklist; assign owners/due dates; document collection & verification; completion, overdue, dependencies; link to employee record. | Restrict identity/employment docs. Log verifier and timestamp. Block completion while mandatory steps remain unless exception is logged. |
| 5.1.8 | **Exit Management** | Coordinate employee resignation and separation. | Resignation date, notice period, last working day, reason; handover, asset return, access removal, clearance; exit interview & relieving letter status. | Restrict sensitive exit info. Audit last-working-day and clearance edits. Follow approved offboarding for access removal. |
| 5.1.9 | **Leave & Holiday Setup** | Configure HR leave and holiday rules. | Leave types, entitlements, balances, holiday calendars; eligibility & approvals; group mapping; pre-publish impact review. | Version policies with effective dates. Coordinate with Attendance module so balances and holidays stay consistent. |
| 5.1.10 | **Performance & Training Setup** | Configure review cycles and training programmes. | Review cycles, timelines, forms, rating criteria, goals, competencies; training courses, categories, eligibility, completion rules; group assignment. | Consistent rating scales; clear timelines. Restrict performance data to authorised participants. |
| 5.1.11 | **Letters & Policies** | Maintain official HR templates and policy acknowledgements. | Letter/doc templates; publish policies & guidance; track employee acknowledgement status/date; version & publication history. | Restrict template editing. Preserve exact policy version acknowledged by each employee. Gate sensitive letters. |
| 5.1.12 | **Reports** | Workforce, recruitment, leave, and attrition reporting. | Headcount, hiring, leave, attrition reports; period/branch/dept/designation/status filters; charts, totals, drill-down; controlled exports. | Document metric definitions and periods. Enforce privacy and role restrictions on individual employee data. |
| 5.1.13 | **Website Integration** | Connect public careers page and forms to HRMS. | Careers integration & published jobs; form settings & fields; secure API keys/credentials; incoming status, health, errors; setup guide. | Protect credentials and candidate data. Validate incoming applications; prevent duplicates. Never expose private data on public endpoints. |
| 5.1.14 | **Roles & Permissions** | Control access to HRMS pages and sensitive HR workflows. | Page & record-level permissions for HR, managers, employees, recruiters; gate docs, performance, compensation, exit data; pre-save scope preview. | Enforce server/record-level least privilege and audit changes. Managers see only data needed for their responsibilities. |
| 5.1.15 | **Audit Log** | Track changes to employee records, workflows, and settings. | Actor, action, employee/record, timestamp, summary; filters; before/after values; link to permitted record. | Protect sensitive values; preserve history. Append-only for ordinary users. |
| 5.1.16 | **General Settings** | Configure HRMS org details and shared workflow rules. | Company details & HR contacts; approval flows & notifications; shared defaults; active-workflow impact preview. | Validate changes; preserve historical workflow decisions. Audit important changes. |

### 5.2 Team Lead & Manager Owned — 5 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 5.2.1 | **My Team** | View reporting team and key HR events. | Team list (role, designation, status); on-leave today & upcoming; probation/confirmation alerts; employee summary within scope. | Show only authorised reporting lines. Hide sensitive HR fields unnecessary for team management. |
| 5.2.2 | **Approvals** | Review HR requests routed to the manager. | Leave, expense, resignation, and configured approvals; requester, details, dates, amount, reason, history; approve, reject, request changes. | Require comments where policy mandates. Block self-approval unless allowed. Respect multi-level approval order. |
| 5.2.3 | **Team Performance** | Review team goals, ratings, and feedback. | Team goals & progress; review status, ratings, feedback; submit manager feedback & review steps; highlight overdue reviews/incomplete goals. | Restrict to authorised review participants. Preserve submitted reviews; route later edits through formal correction flow. |
| 5.2.4 | **Hiring Requests** | Request additional positions and track recruitment. | Vacancy request (role, reason, team, skills, target date); request & approval status; linked job opening after approval; respond to info requests. | Requests never auto-publish as public jobs before approval completes. Preserve request and approval history. |
| 5.2.5 | **Interviews** | Coordinate interviews and capture candidate feedback. | Assigned/upcoming interviews; availability scheduling; candidate & job context; structured feedback (strengths, concerns, recommendation); pending/submitted state. | Restrict candidate details to interview participants. Keep feedback confidential; block unauthorised edits post-submission. |

### 5.3 Employee Owned — 14 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 5.3.1 | **Login** | Securely access HRMS account. | Login, password reset, invite acceptance; configured auth flow; first-time activation guidance. | Secure auth and generic errors. Expired invites require controlled re-invitation. |
| 5.3.2 | **My Dashboard** | Personal overview of HR info and actions. | Announcements, pending onboarding/HR tasks, upcoming holidays; items awaiting action; shortcuts (profile, leave, training, docs, helpdesk); reminders. | Show only own private HR info and targeted announcements. |
| 5.3.3 | **My Profile & Documents** | Review personal/employment info and permitted docs. | Personal, contact, employment, reporting details; uploaded IDs & issued letters; edit HR-permitted fields; upload requested docs. | Validate file type/size. Protect sensitive docs; indicate when submitted changes await HR verification. |
| 5.3.4 | **My Onboarding** | Guide new employees through joining tasks. | Assigned tasks, due dates, owners, status; upload docs & complete forms; task owner contacts; completed vs. pending progress. | Employees cannot mark HR-verification tasks complete without HR verification. Show clear feedback on rejected docs. |
| 5.3.5 | **My Leave & Holidays** | Review leave balances and submit requests. | Balances by type; applicable holiday calendar; apply leave (dates, type, reason, docs); request status & policy guidance. | Validate rules and balance. Distinguish available, pending, and approved leave. |
| 5.3.6 | **Goals & Reviews** | Participate in performance reviews and track goals. | Assigned goals, measures, progress; self-rating & comments during open cycles; released manager feedback & status; completed cycle history. | Respect deadlines and submission states. Employees cannot edit finalized manager ratings without formal correction flow. |
| 5.3.7 | **My Training** | Access assigned learning and training. | Assigned courses, due dates, completion status; course material & progress; assessments/evidence; history & certificates. | Completion derives from course requirements; block self-marking complete when assessment/verification is mandatory. |
| 5.3.8 | **My Assets** | View company assets issued to the employee. | Asset name, ID, issue date, condition, return status; handover/acknowledgement info; report issue/discrepancy; current vs. returned. | Employees cannot alter official ownership or return status. Preserve handover history. |
| 5.3.9 | **HR Helpdesk** | Raise and track HR questions or service requests. | Create request (category, subject, description, attachments); assigned HR owner, status, replies, history; search help articles. | Restrict private HR requests to requester and authorised HR staff. Never expose in public feeds. |
| 5.3.10 | **Resignation** | Submit resignation and follow separation process. | Resignation date, reason, proposed last working day; acknowledgement & approval status; clearance task progress; exit instructions. | Submission initiates workflow (never auto-completes exit). Withdrawals/changes follow policy and are audited. |
| 5.3.11 | **Notifications** | Collect HRMS alerts and reminders. | Approvals, onboarding, review deadlines, training, HR updates; mark read; link to relevant HRMS page. | Respect permissions; avoid confidential HR details in notification previews. |
| 5.3.12 | **User Profile** | Manage employee account-level settings. | Profile photo; secure password change; alert/notification preferences; account status & security info. | Separate account preferences from official employment info. Require verification for sensitive changes. |
| 5.3.13 | **Feed** | Share org announcements and employee updates. | HR announcements, policy updates, company news, team posts (author, time, attachments, pinned); links to policies/actions. | Only authorised users publish official notices. Respect audience and confidentiality settings. |
| 5.3.14 | **Team Chat** | Direct and group colleague communication. | Direct/group messages; history, participants, timestamps, unread state; file sharing if enabled. | Enforce membership and file permissions. Sensitive HR cases/approvals remain in HRMS workflows. |

---

## 6. Support / Helpdesk (31 Pages)

**Purpose:** Manage internal and customer support requests, ticket assignment, SLAs, knowledge articles, and support performance.

### 6.1 Organization Owned (Admin) — 12 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 6.1.1 | **Client Master & Profile** | Maintain customer orgs and support context. | Company details, contacts, support plan, entitlement, portal access; active users, linked tickets; client status & channels. | Unique client records; protect customer ticket data. Audit entitlement changes with effective dates. |
| 6.1.2 | **Employee Master** | Maintain internal employees participating in support. | Details, dept, role, status, support eligibility; add/edit/deactivate/reactivate support access; link to support teams. | Preserve ticket history on agent deactivation. Reassign open tickets via defined process so ownership is never lost. |
| 6.1.3 | **Department & Designation** | Maintain org structure for support routing/reporting. | Create/edit depts & designations; link support agents; employee counts & dependencies; active/inactive filters. | Block removal of referenced structures without safe reassignment. |
| 6.1.4 | **Teams & Agents** | Organise agents into teams and operational roles. | Create teams, assign agents/leads; shifts, availability, supported categories; workload summaries; assignment eligibility. | Avoid routing to inactive/unavailable agents unless rules permit. Preserve assignment history. |
| 6.1.5 | **Roles & Permissions** | Define access to tickets, clients, notes, and admin tools. | Page, data, and client-level access for agents, managers, admins, requesters; actions (view, reply, internal note, assign, transfer, merge, close, reopen, export); preview. | Enforce client isolation and internal-note secrecy on server. Requesters never see internal notes or other clients' tickets. |
| 6.1.6 | **Ticket Setup** | Configure ticket fields and classification. | Types, categories, priorities, statuses; custom & mandatory fields; valid transitions & closure rules; internal vs. customer categories. | Block deletion of values used by existing tickets (use archival/migration). Validate transitions and preserve historical labels. |
| 6.1.7 | **SLA & Escalation** | Define response/resolution targets and escalations. | Targets by priority, plan, category; business hours, holidays, pause rules; escalation levels, recipients, triggers; calculation preview. | Use correct business calendar & time zone. Preserve each ticket's applied SLA policy. Do not reset breach history on reassignment unless defined. |
| 6.1.8 | **Channels & Portals** | Configure customer/employee ticket intake channels. | External customer & internal employee portals; email intake, web widgets, API; portal branding & access; channel status, activity, errors. | Protect credentials; validate incoming requests; map channel identity to correct client/employee. Never expose private tickets publicly. |
| 6.1.9 | **Automation & Templates** | Automate repetitive support work safely. | Auto-assignment/routing; canned replies & templates; auto-close & reminder rules; triggers, conditions, actions, execution log; rule preview. | Prevent conflicting/infinite automation loops. Mark automated actions in ticket history. Auto-close must warn users per inactivity policy. |
| 6.1.10 | **Import / Export** | Bulk transfer of client, employee, and ticket data. | Templates; column mapping & preview; duplicate, reference, and row-error reports; permitted field exports; job history. | Validate client/employee refs, ticket statuses, permissions. Protect customer data and internal notes during export. Never drop failed rows silently. |
| 6.1.11 | **Audit Log** | Track changes to support records and configuration. | Actor, action, ticket/setting, timestamp, summary; filters; before/after values; link to permitted ticket/config. | Preserve history; protect sensitive data. Append-only for ordinary users. |
| 6.1.12 | **General Settings** | Configure org-wide support defaults. | Company profile & support identity; ticket numbering formats; notification rules & shared preferences; impact preview. | Prevent ticket-number collisions; existing tickets keep original IDs. Audit important changes. |

### 6.2 Team Lead & Manager Owned — 6 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 6.2.1 | **Support Dashboard** | Overview of service volume, team performance, and CSAT. | Ticket volume, open/pending, SLA breaches, ratings; breakdowns (status, priority, category, client, team); urgent/ageing alerts; drill-down. | Define reporting period and metric math. Separate current open backlog from tickets created in period. |
| 6.2.2 | **All Tickets** | Consolidated ticket queue within manager scope. | Ticket ID, subject, client, requester, category, priority, status, assignee, SLA; search/filter; assign, transfer, bulk-update; open agent/requester view. | Validate bulk actions and show affected counts. Enforce client boundaries and internal-note permissions. |
| 6.2.3 | **Team Workload** | Balance ticket distribution across agents. | Open tickets per agent, priority mix, ageing, availability; team/category/status filters; highlight overloaded/unavailable; reassign. | Consistent workload definitions. Reassignment preserves history and notifies affected agents. |
| 6.2.4 | **SLA Monitor** | Monitor at-risk, breached, and escalated tickets. | Separate at-risk, breached, escalated; response/resolution deadlines, elapsed time, owner, client, level; filters; escalate/reassign. | Use ticket's applied SLA policy and business calendar. Keep breach/escalation history visible post-resolution. |
| 6.2.5 | **Knowledge Base Editor** | Create and maintain customer and internal articles. | Title, category, content, attachments; public vs. internal visibility; draft/review/published/archived states; search, owner, last-updated. | Enforce review/approval if configured. Public articles must never contain internal instructions, customer data, or secrets. |
| 6.2.6 | **Reports** | Analyse support quality, agent activity, and trends. | Agent, client, category, and type trends; volume, response/resolution time, SLA compliance, reopen rate, ratings; filters; drill-down & export. | Explain metric definitions; label incomplete periods. Respect manager access scope. |

### 6.3 Employee & Requester Owned — 13 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 6.3.1 | **Login** | Authenticate internal agents, employees, and clients. | Password/OTP login per portal; password reset & invite acceptance; org/client portal context; first-time setup. | Secure auth & tenant isolation. Never expose account existence or private client info in errors. |
| 6.3.2 | **Agent Dashboard** | Focused view of an agent's queue and priorities. | Agent's open, overdue, assigned tickets; unassigned/urgent team queue; SLA warnings & recent activity; workspace shortcuts. | Show only authorised tickets. Clearly separate personal assigned tickets from shared team queue. |
| 6.3.3 | **My Tickets** | Track tickets raised by or assigned to the user. | Role-appropriate ticket list; search/filter (ID, subject, status, category, date); priority, latest update, status; open requester view. | Customers see only their authorised client account's tickets. Agents see additional tickets per permissions. |
| 6.3.4 | **Raise Ticket** | Create a new support request. | Type/category, subject, description, attachments, required product/client/issue fields; confirmation & generated ticket ref. | Validate mandatory fields, attachment limits, category access. Prevent duplicate clicks. Create only after server confirmation. |
| 6.3.5 | **Requester Ticket View** | Follow and respond to a submitted ticket. | Subject, description, status, priority, public conversation; replies & permitted attachments; close/reopen if workflow permits; resolution info. | Never display internal agent notes. Reopen/close must follow ticket policy. Preserve full public conversation history. |
| 6.3.6 | **Agent Workspace** | Investigate and resolve tickets. | Details, requester, client context, category, priority, status, SLA; public replies vs. private internal notes; assign, transfer, merge; history & linked tickets; resolution controls. | Clearly distinguish public reply from internal note before sending. Merging preserves history/refs. Enforce permissions & SLA rules. |
| 6.3.7 | **Customer / Employee 360** | Consolidated requester support history and context. | Support-relevant profile; past/active tickets, support plan, service info; navigate to tickets; highlight repeat issues. | Restrict to authorised agents & client scope. Show only support-relevant data; hide unrelated HR/CRM secrets. |
| 6.3.8 | **Help Articles** | Self-service answers before or during ticket creation. | Search/browse FAQs & KB articles by category/audience; content, attachments, related articles; helpfulness feedback. | Public articles for customers; internal articles only for authorised staff. Search must not leak restricted content. |
| 6.3.9 | **Feedback** | Collect requester satisfaction after resolution/closure. | Rating & optional comment; ticket/interaction reference; submission confirmation; manager report visibility. | Define submission window and edit rules. Prevent duplicate submissions unless policy allows updates. |
| 6.3.10 | **Notifications** | Alert users to ticket events requiring attention. | Replies, assignments, status changes, SLA alerts; mark read; link to ticket/page; filter by type/read state. | Customer notifications never contain internal notes or restricted data. Delivery does not imply read status. |
| 6.3.11 | **User Profile** | Manage permitted portal account details. | Name, contact, profile info; password & notification preferences; account status & portal info. | Keep client/HR-controlled fields read-only. Require verification for sensitive account changes. |
| 6.3.12 | **Feed** | Share service announcements and internal updates. | Outage notices & team announcements (author, time, affected service); pinned urgent notices & revision time; targeted audience. | Public outage notices must not expose security/infra details. Restrict publishing; isolate customer vs. internal audiences. |
| 6.3.13 | **Tutorials** | Explain common support processes and portal usage. | Guides for raising tickets, replying, tracking, searching KB; organized by audience/task; illustrated steps/videos; page/KB links. | Serve audience-appropriate tutorials (employee, agent, customer). Keep aligned with active portal and workflows. |

---

## 7. Payroll (39 Pages)

**Purpose:** Manage employee compensation, statutory compliance, monthly payroll processing, bank payouts, full & final settlements, and employee expense claims & advances.

### 7.1 Organization Owned (HR / Finance / Admin) — 22 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 7.1.1 | **Payroll Dashboard** | Monthly payroll readiness, cost, and compliance overview. | Month status (draft, calculated, approved, paid, locked); total payroll cost, headcount, variance vs. last month; statutory & payout due dates; pending inputs, holds, and approvals; drill-down. | Distinguish estimated/draft figures from locked payroll totals. Restrict salary cost visibility to authorised HR/Finance roles. |
| 7.1.2 | **Employee Master** | Maintain payroll-relevant employee and statutory records. | Joiners, exits, employment status, pay group; bank account, IFSC, PAN, UAN, ESI details; tax regime & payment mode; add/edit/deactivate/import. | Validate PAN, UAN, ESI, and bank formats. Mask sensitive account/tax IDs by permission. Preserve historical records on exit. |
| 7.1.3 | **Department & Designation** | Maintain org structure and salary grades for payroll mapping. | Create/edit departments, designations, and pay grades; map to cost centres; active employee counts and dependencies. | Block deletion of units/grades referenced by active employees or historical payroll runs. |
| 7.1.4 | **Company Payroll Settings** | Configure pay cycles, statutory registrations, and rates. | Pay cycle & cut-off dates; PF, ESI, PT, LWF, TAN/PAN registrations; company bank details; statutory rates and ceilings with effective dates. | Version statutory rates with effective dates so past payrolls never recalculate silently under new rules. Audit all changes. |
| 7.1.5 | **Salary Components** | Define earnings, deductions, reimbursements, and calculation formulas. | Basic, HRA, allowances, deductions, employer contributions; fixed, percentage, or formula-based rules; taxable, PF/ESI/PT applicability flags; active/inactive state. | Validate formula syntax and circular references. Prevent deletion of components used in templates or historical payslips. |
| 7.1.6 | **Salary Templates & Assignment** | Build grade-wise CTC structures and assign them to employees. | Grade-wise CTC templates using configured components; CTC breakdown preview; assign/bulk-map employees with effective dates; CTC vs. take-home summary. | Validate component totals against CTC. Changes apply from effective date without rewriting prior locked pay periods. |
| 7.1.7 | **Revisions & Arrears** | Manage salary increments and back-dated pay differences. | Create/import salary revisions with effective date & payout month; auto-calculate back-dated arrear differences; review component-wise breakdown; approve/cancel. | Prevent overlapping revisions for the same effective period. Approved arrears feed into the target payroll run automatically. |
| 7.1.8 | **Monthly Inputs** | Capture variable pay, attendance adjustments, and recoveries for the month. | LOP days, overtime hours, bonuses, incentives, one-time deductions, loan/advance recoveries; attendance sync & bulk import; validation & exception flags. | Lock inputs once the payroll run is finalized. Distinguish synced attendance figures from manual overrides with reason. |
| 7.1.9 | **Payroll Run** | Execute and review monthly salary calculations. | Select pay period & eligible employees; run calculation, place/release salary holds, recalculate individual or all records; component-wise gross, deductions, net pay, and error/warning flags. | Enforce maker-checker separation if configured. Held employees are excluded from payout generation while remaining auditable. |
| 7.1.10 | **Verify & Approve** | Compare, approve, and lock monthly payroll before payout. | Side-by-side comparison vs. previous month (headcount, gross, net, variance reasons); HR and Finance multi-level approval; lock/unlock payroll period. | Block payouts until required approvals complete. Locking prevents further edits; unlocks require high-privilege reason and audit log. |
| 7.1.11 | **Payments** | Generate bank advice and track salary disbursement status. | Generate bank transfer files (NEFT/RTGS/IMPS/format); batch summary; mark/reconcile paid, pending, and failed transactions; retry/re-issue failed payouts. | Only approved payrolls can generate bank advice. Prevent duplicate payment batches for the same employee and period. |
| 7.1.12 | **PF / ESI / PT / LWF** | Manage monthly statutory calculations, returns, and challans. | Employee & employer PF, ESI, PT, LWF calculations; generate ECR & statutory return files; record challan numbers, payment dates, and receipts; filing status. | Reconcile statutory totals with locked payroll runs. Retain generated ECR/return versions and challan proofs for audit. |
| 7.1.13 | **TDS** | Manage monthly income tax deductions and quarterly/annual returns. | Monthly TDS calculation by declared/verified regime & proofs; Form 138 quarterly return data; Form 130 certificate generation & distribution; challan tracking. | Use verified investment proofs after cut-off. Preserve tax computation snapshots per pay period and quarter. |
| 7.1.14 | **Full & Final Settlement** | Calculate and settle exit payouts for separated employees. | Pending salary, leave encashment, notice period recovery/waiver, gratuity, loan/advance/asset recoveries, TDS; approve, pay, and generate FnF statement. | Trigger only for employees in exit/separated workflow. Block final settlement payout until required clearances and approvals complete. |
| 7.1.15 | **Reports** | Payroll, cost, bank, and statutory reporting. | Salary register, department/cost-centre cost, bank advice, variance, and statutory (PF/ESI/PT/TDS) reports; period/dept/status filters; drill-down & export. | Restrict salary reports by role and field permissions. Ensure exported totals reconcile with locked payroll runs. |
| 7.1.16 | **Import / Export** | Bulk transfer of payroll masters, structures, and balances. | Templates for employees, salary structures, opening balances, YTD figures, monthly inputs; column mapping, preview, validation, row-error report; gated exports. | Validate IDs, formats, and statutory numbers before commit. Never silently drop invalid rows. Gate salary exports strictly. |
| 7.1.17 | **Roles & Permissions** | Control access to salary data, runs, and approvals. | Role rights for HR, Finance, managers, employees; gate salary visibility, component edits, payroll run, maker/checker approval, lock, bank advice, and exports. | Enforce maker-checker separation on server. Prevent unauthorized access to individual compensation or bank details. |
| 7.1.18 | **Audit Log** | Track who viewed, modified, approved, or exported payroll data. | Actor, action (including sensitive salary views/exports), affected employee/run, timestamp, before/after values; filters & gated export. | Append-only for ordinary users. Mask bank numbers/secrets while keeping traceability. Preserve history after user exit. |
| 7.1.19 | **General Settings** | Configure company payroll identity, approvals, and alerts. | Company profile, payslip branding, signatory details; payroll & expense approval flows; notification and deadline rules. | Validate before saving; warn when changes affect active payroll cycles. Audit all configuration updates. |
| 7.1.20 | **Expense Categories & Policy** | Configure expense types, limits, receipt rules, and approval levels. | Travel, food, fuel, mileage, and custom categories; grade/role-wise amount limits; mandatory receipt thresholds; multi-level approval rules. | Version policy limits with effective dates so submitted claims are evaluated against the policy active on the expense date. |
| 7.1.21 | **Expense Verification** | Audit submitted bills and approve or reject employee claims. | Claim queue with receipts, category, policy limit check; auto-flag duplicate bills/dates and over-limit claims; approve, partial-approve, send back, or reject with reason. | Require reason for rejection or partial approval. Block self-approval and prevent duplicate reimbursement of the same receipt. |
| 7.1.22 | **Payout & Advance Settlement** | Reimburse approved claims and reconcile travel/expense advances. | Choose payout mode (with monthly payroll or separate off-cycle bank payout); adjust against open advances; recover excess advance balance; settlement status. | Prevent double payout across payroll and off-cycle runs. Maintain clear ledger linking advances, claims, and recoveries. |

### 7.2 Team Lead & Manager Owned — 4 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 7.2.1 | **Team Inputs** | Confirm team attendance-linked pay inputs before payroll cut-off. | Team list with overtime hours, incentives/allowances, LOP days, shift allowances; confirm, adjust within policy, or flag discrepancies; cut-off countdown. | Enforce manager scope and cut-off lock. Managers cannot view or edit base salary/CTC from this screen. |
| 7.2.2 | **Approvals** | Review team expense claims, travel, and salary advance requests. | Pending claims, travel requests, and advance requests; requester, amount, receipts, policy flags; approve, reject, or request clarification. | Require reason on rejection. Respect multi-level approval order and block self-approval. |
| 7.2.3 | **Team Summary** | Monitor team input, overtime, and claim status without exposing salaries. | Team overtime, LOP, claim counts, and input confirmation status by period; highlight pending/unconfirmed items. | Strictly exclude salary, CTC, bank, and payslip figures from this view. |
| 7.2.4 | **Team Expenses** | Track team expense claims, travel requests, and spend trends. | Team claims & travel requests; pending/approved/paid status; category & period spend summary; drill-down to claim details. | Enforce manager team scope. Show policy limit breaches clearly without exposing unrelated HR/payroll data. |

### 7.3 Employee Owned — 13 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 7.3.1 | **Login** | Securely authenticate employees into the Payroll & Expense portal. | Password or OTP login, password reset, invite acceptance; org context & first-time activation. | Rate limits, secure sessions, and generic error messages. Single-use expiring invites. |
| 7.3.2 | **My Dashboard** | Personal overview of pay, tax tasks, and claim statuses. | Latest payslip summary & download; pending tax declarations/proofs; open loan, advance, and expense request statuses; upcoming cut-off alerts. | Show only own compensation and request records. Mask sensitive figures if privacy toggle is enabled. |
| 7.3.3 | **My Salary** | View current salary structure and revision history. | Component-wise CTC & monthly breakdown (earnings, deductions, employer contributions); effective dates; historical salary revision timeline. | Read-only for employees. Reflect only approved and effective salary structures. |
| 7.3.4 | **My Payslips** | View and download monthly payslips. | List of released payslips by month/year; interactive breakdown (earnings, deductions, YTD, LOP/days); PDF download. | Show payslips only after payroll is approved/released per org setting. |
| 7.3.5 | **Tax Declaration & Proofs** | Choose tax regime and submit investment declarations and proofs. | Old vs. New regime selector & comparison; section-wise declarations (80C, 80D, HRA, etc.); upload supporting proofs; verification status & HR remarks. | Enforce regime switch and proof submission cut-off dates. Rejected proofs require resubmission with valid documents. |
| 7.3.6 | **My Tax Documents** | Access annual and quarterly TDS certificates and tax summaries. | Download Form 130 / Form 16, tax computation sheet, and quarterly TDS deduction summary by financial year. | Release certificates only after employer generation/verification. Restrict strictly to own records. |
| 7.3.7 | **Loans, Advance & Claims** | Apply for salary advances/loans and track repayment balances. | Apply for salary advance or loan (amount, reason, tenure); active balance, EMI schedule, recovered vs. remaining; request status & history. | Validate eligibility and max advance limits per policy. Prevent duplicate active requests where restricted. |
| 7.3.8 | **Notifications** | Alert employees on payslips, approvals, and tax/expense deadlines. | Payslip release, claim/advance approvals or rejections, tax proof deadlines; mark read & link to action page. | Never expose sensitive salary amounts in push/email previews unless permitted. |
| 7.3.9 | **User Profile** | Manage personal account details and request bank updates. | Personal & contact details; password change; submit bank account change request with proof/verification; approval status. | Bank and statutory ID changes require HR/Finance verification before taking effect on payouts. |
| 7.3.10 | **Tutorials** | Help employees understand payroll, tax, and expense workflows. | Step-by-step guides for reading payslips, tax declarations, proof uploads, and submitting expenses. | Align guides with active org policies (regimes, expense limits, cut-off dates). |
| 7.3.11 | **Add Expense** | Create and submit or save draft expense claims. | Select category, expense date, amount, description, mileage (if applicable); upload receipt; policy limit check; save draft or submit. | Validate required receipts and policy rules before submission. Prevent duplicate submission of identical claims. |
| 7.3.12 | **My Expenses** | Track all personal expense claims across their lifecycle. | Tabs/filters for draft, pending, approved, rejected, and paid claims; edit/delete drafts, resubmit returned claims, view verifier remarks & payout ref. | Block editing once submitted/approved unless returned by verifier. |
| 7.3.13 | **Travel & Expense Advance** | Request trip travel & advance amounts and track settlement. | Trip details (destination, dates, purpose); request advance amount; link expenses to trip for settlement; view recovered/reimbursed balance. | Validate advance against travel policy. Open advances must be settled or recovered per settlement rules. |

---

## 8. Assets Management (33 Pages)

**Purpose:** Manage the full lifecycle of physical and software assets—from procurement and stock to assignment, maintenance, audits, depreciation, and disposal.

### 8.1 Organization Owned (Admin / Finance) — 21 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 8.1.1 | **Asset Dashboard** | Organization-wide asset inventory, health, and value overview. | Total, assigned, in-stock, in-repair, and disposed counts; warranty/license expiring soon; pending requests & overdue returns; branch/category breakdown; drill-down. | Totals must reconcile with Asset List. Respect branch/cost visibility permissions. |
| 8.1.2 | **Asset List** | Central searchable registry of all tracked assets. | Asset tag/code, name, category, serial no., branch, holder, status, value; add, search, filter, sort, bulk QR label print, export. | Enforce unique asset tags and serial numbers per policy. Exports respect branch and cost permissions. |
| 8.1.3 | **Asset Detail** | Complete lifecycle record for a single asset. | Specs, purchase invoice, vendor, cost, warranty/AMC dates, current holder, location, condition; full custody, transfer, maintenance, and audit history; QR code. | Preserve immutable custody and audit history. Prevent status changes that bypass assignment or disposal workflows. |
| 8.1.4 | **Categories & Locations** | Define asset classification, branches, and custom attributes. | Asset categories & depreciation defaults; branches/locations/rooms; category-specific custom fields; active asset counts & dependencies. | Block deletion of categories or locations referenced by active or historical assets. |
| 8.1.5 | **Vendors** | Maintain supplier directory, ratings, and purchase history. | Vendor profile, contacts, tax IDs, bank/payment terms, performance rating; linked POs, invoices, and past purchases; active/blacklisted status. | Detect duplicate tax IDs/codes. Block new POs to blacklisted/inactive vendors while retaining historical records. |
| 8.1.6 | **Purchase Orders** | Manage procurement requests, quotes, and purchase orders. | Vendor quotation comparison; create/edit PO (items, qty, rate, tax, delivery location); multi-level approval; PO status & PDF export. | Require approval before issuing PO. Prevent editing approved PO quantities/prices without formal revision/re-approval. |
| 8.1.7 | **Goods Receipt & Invoices** | Record received deliveries, inspect condition, and create asset records. | Match receipt against PO; record received/damaged qty & condition; attach vendor invoice; auto-generate individual asset records & tags in stock. | Prevent receiving more than ordered unless tolerance policy allows. Link created assets back to GRN, PO, and invoice. |
| 8.1.8 | **Stock & Consumables** | Track bulk inventory items and consumable supplies. | Quantity in stock, minimum reorder level, branch/store; issue to employees/depts, record returns, restock adjustments; low-stock alerts. | Prevent negative stock quantities. Log every issue, return, and manual stock adjustment with actor and reason. |
| 8.1.9 | **Assign / Transfer / Return** | Manage asset custody handovers, branch transfers, and returns. | Issue to employee/location, transfer between holders/branches, record return; capture condition, photos, notes, and digital employee acknowledgement. | Block assigning already-assigned or disposed assets. Transfer/return logs update custody history and pending acknowledgement state. |
| 8.1.10 | **Maintenance & Warranty** | Track repairs, preventive service schedules, and AMC contracts. | Service/repair tickets, vendor, cost, downtime, condition before/after; AMC contracts & renewal dates; warranty claim tracking; status updates. | Mark asset as "In Repair" during active maintenance so it cannot be assigned concurrently. Link repair costs to asset TCO. |
| 8.1.11 | **Software Licences** | Manage software subscriptions, seat allocations, and renewals. | Licence/subscription name, vendor, total seats, assigned seats, available seats; assign/revoke users; expiry & renewal alerts; cost & invoice ref. | Block seat assignment beyond purchased seat count unless policy allows overage warning. Preserve assignment history. |
| 8.1.12 | **Physical Audit** | Conduct physical verification via QR/barcode scanning. | Create audit cycle by branch/category; scan QR codes to mark verified; flag missing, damaged, or mismatched-location/holder items; reconcile & close audit. | Retain snapshot of expected vs. scanned items. Missing items trigger follow-up/discrepancy workflow rather than silent deletion. |
| 8.1.13 | **Depreciation** | Calculate and track asset book value over time. | Depreciation method (SLM, WDV, etc.), rate, useful life, salvage value; periodic depreciation run; current book value & accumulated depreciation schedule. | Lock posted depreciation periods. Changes to method/rate require effective date and Finance approval. |
| 8.1.14 | **Disposal** | Retire, scrap, or sell end-of-life or damaged assets. | Select asset(s), disposal reason (scrap, sale, lost, write-off); sale/scrap value, buyer/recycler details, supporting docs; approval workflow; finalise disposal. | Require approval before marking disposed. Block disposal of currently assigned assets until returned/reconciled. |
| 8.1.15 | **Reports** | Asset, procurement, maintenance, and financial reporting. | Asset register, custody, purchase/vendor spend, maintenance cost, warranty expiry, and depreciation reports; filters; drill-down & export. | Enforce branch and financial-field permissions. Reconcile book values and counts with source records. |
| 8.1.16 | **Employee Master** | View employees and track assets held during active tenure and exit. | Employee list (ID, dept, branch, status); currently held assets & consumables; exit clearance flag for unreturned assets. | Sync employee status from shared master. Block final exit clearance while mandatory assets remain unreturned unless exception is logged. |
| 8.1.17 | **Department & Designation** | Maintain org structure for asset allocation and cost attribution. | Departments, designations, branches; asset counts & cost attribution by unit; dependency checks. | Block removal of units with active asset allocations without reassignment. |
| 8.1.18 | **Import / Export** | Bulk transfer of assets, vendors, and employee mappings. | Templates; upload, column mapping, preview, duplicate/reference validation, row-error report; filtered exports; job history. | Validate unique tags, categories, branches, and employee refs. Never silently drop failed rows. Gate cost exports. |
| 8.1.19 | **Roles & Permissions** | Control access to asset pages, branches, and financial data. | Permissions for Admin, Finance, IT/Ops, managers, employees; branch-level scope; gate cost, depreciation, PO approval, disposal, and exports. | Enforce branch and cost-data isolation on server. Audit all permission updates. |
| 8.1.20 | **Audit Log** | Track all asset, custody, procurement, and config changes. | Actor, action, asset/record, timestamp, before/after values; filters by user, asset, action, date; link to record. | Append-only for ordinary users. Preserve full asset history even after disposal or employee exit. |
| 8.1.21 | **General Settings** | Configure org-wide asset numbering, approvals, and alerts. | Company profile; asset tag/PO/GRN numbering formats; approval workflows (requests, PO, disposal); warranty/expiry/audit alert rules. | Prevent numbering collisions; existing tags remain unchanged. Audit configuration updates. |

### 8.2 Team Lead & Manager Owned — 3 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 8.2.1 | **Team Assets** | View assets held by reporting team members and pending returns. | Team members & assigned assets (tag, type, issue date, condition); highlight pending handover acknowledgements and overdue returns (e.g., exiting members). | Enforce manager team scope. Hide sensitive purchase/vendor cost details unless permitted. |
| 8.2.2 | **Approvals** | Review team asset requests, transfers, and return requests. | Pending asset requests, custody transfers, and return/damage reports; requester, justification, needed-by date; approve, reject, or add remarks. | Require reason on rejection. Respect multi-level approval flow (Manager → Admin/IT). |
| 8.2.3 | **Purchase Requests** | Raise team asset/equipment requirements and track fulfilment. | Create purchase requirement (item/category, qty, justification, needed-by date, branch); track approval, PO conversion, and delivery status. | Requests route for approval and do not auto-create POs without Admin/Finance authorisation. |

### 8.3 Employee Owned — 9 Pages

| ID | Page | Purpose | Key Content & Actions | Rules & Outcome |
| :--- | :--- | :--- | :--- | :--- |
| 8.3.1 | **Login** | Securely authenticate employees into the Assets portal. | Password or OTP login, password reset, invite acceptance; org context & first-time setup. | Rate limits, secure sessions, and generic error messages. |
| 8.3.2 | **My Dashboard** | Personal overview of held assets, pending handovers, and requests. | Summary of assigned assets & software licences; pending handover acknowledgements; active request/issue statuses; quick actions. | Show only own assigned items and requests. Highlight unacknowledged handovers prominently. |
| 8.3.3 | **My Assets** | View assigned items, accept handovers, and scan QR codes. | List of currently held & past returned assets (tag, serial, issue date, condition); accept/acknowledge new handover; QR scan to verify/open asset. | Employees cannot alter official asset status or ownership directly; acknowledgement records timestamp and condition confirmation. |
| 8.3.4 | **Request Asset** | Submit a new asset or software licence request. | Select asset type/category or software, reason/justification, needed-by date, delivery branch; submit & view confirmation. | Validate mandatory fields and eligibility. Prevent duplicate clicks/submissions. |
| 8.3.5 | **Report Issue / Return** | Report damage, loss, malfunction, or initiate an asset return. | Select held asset; choose type (damage, loss, repair, return); description, photo upload, preferred return date; submit & track resolution. | Require photo/details per policy for damage or loss. Submitting a return request does not mark the asset returned until Admin receives and confirms it. |
| 8.3.6 | **My Requests** | Track personal asset, return, and issue requests. | Pending, approved, rejected, and cancelled requests; approver remarks, fulfilment status; cancel eligible pending requests. | Block cancellation once fulfilled or past approval cut-off. Preserve full request history. |
| 8.3.7 | **Notifications** | Alert employees on approvals, handovers, returns, and maintenance. | Request decisions, pending handover acknowledgements, overdue return reminders, scheduled maintenance alerts; mark read & link to item. | Respect record privacy; prevent duplicate reminders for the same pending handover. |
| 8.3.8 | **User Profile** | Manage personal account details and notification preferences. | Profile info, contact details, password change, notification preferences, account status. | Org-controlled fields (department, branch, manager) remain read-only. |
| 8.3.9 | **Tutorials** | Guide employees on asset requests, QR scanning, and returns. | Step-by-step guides for accepting handovers, scanning QR tags, requesting assets, and reporting issues or returns. | Keep guides aligned with active org policies and current UI flows. |

---

## 9. Cross-Module Design & Verification

### 9.1 Shared Identity & Master Data

UNIO maintains a single consistent identity and navigation model across modules. Shared master data should not be duplicated across modules:

| Shared Entity | Modules Consuming | Architecture Rule |
| :--- | :--- | :--- |
| **Employee Identity & Status** | All 7 modules | Maintain one shared employee master; preserve navigation context and active org/workspace. |
| **Org Units (Dept, Designation, Branch, Manager)** | All 7 modules | Centralised org structure; modules may add domain attributes without creating conflicting copies. |
| **Teams & Membership** | Project, CRM, Support | Shared team definitions with module-specific operational roles where needed. |
| **Roles & Permissions** | All 7 modules | Unified RBAC/ABAC policy enforcement on both UI and server. |
| **Org Profile, Calendar & Holidays** | Project, Attendance, HRMS, Support, Payroll | Consistent time zone, working hours, and holiday calendar across SLA, leave, and payroll math. |
| **Client / Company Identity** | Project, CRM, Support | Single client master shared across projects, commercial deals, and support entitlements. |

### 9.2 Record Ownership vs. Page Ownership

- **Page Ownership:** Role primarily responsible for operating the page (e.g., a manager operates *Lead Assignment*).
- **Record Ownership:** Person, team, or org responsible for a specific record (e.g., an individual rep owns a specific *Lead*).
- **Access Scope:** Determines who can view, edit, or act on each record independently of page ownership.

### 9.3 Critical Workflow Boundaries

| Module / Area | Non-Negotiable Boundary Rule |
| :--- | :--- |
| **Leave** | Submitting a leave request does not approve or deduct final leave until approved. |
| **Regularisation** | Submitting a regularisation request must never directly overwrite attendance before approval. |
| **Tasks** | Task status changes must strictly follow configured workflow transitions. |
| **Quotations** | Sent/issued quotations must retain immutable version history. |
| **Deals** | Marking a deal as won requires meeting all configured closure requirements. |
| **Support Tickets** | Internal agent notes must never be exposed to requesters or customer notifications. |
| **Deployments** | Deployment success is shown only after confirmation from the connected system. |
| **Attendance Lock** | Locked attendance periods cannot be edited via ordinary employee or manager flows. |
| **Payroll Lock & Payout** | Locked payroll periods cannot be edited without an audited unlock; bank advice requires completed approvals and prevents duplicate batches. |
| **Expense Verification** | Approved claims cannot be double-paid across salary payroll and off-cycle settlement; duplicates and over-limit claims must be flagged before approval. |
| **Asset Custody & Disposal** | Submitting a return or issue request does not change asset custody until Admin/IT confirms receipt; assigned assets cannot be disposed until returned or reconciled. |

### 9.4 UI & QA Verification Baseline

| Category | Verification Criteria |
| :--- | :--- |
| **Content & Terminology** | Clear spelling, labels, helper text; no technical jargon in user screens; consistent date/time/currency/duration formats; unambiguous statuses. |
| **Layout & Interaction** | No clipped/overlapping content; consistent spacing & hierarchy; keyboard nav & focus states; adequate touch targets; responsive tables/boards/calendars; non-blocking animations. |
| **Forms & Data** | Mandatory fields marked; actionable field-level validation; server-side validation & sanitisation; masked secrets; duplicate-submit prevention; explicit outcomes. |
| **Permissions & Security** | Page, record, row, field, and action permissions tested; direct URLs cannot bypass rules; tenant/client isolation; internal notes protected; exports match screen scope. |
| **Workflow & Audit** | Valid/invalid transitions tested; approval, rejection, cancel, reassign, escalate paths verified; high-impact confirmations; complete audit logs; scoped notifications. |
| **Reliability** | Loading, empty, error, offline, retry states defined; consistent filters/pagination; safe concurrent edits; totals reconcile with source records; verified integration status. |

---

## 10. Page Inventory & Count Summary

Totals are calculated directly from the individual page entries in Sections 2–8.

| Module | Organization Owned | Team Lead & Manager Owned | Employee / Requester Owned | Total |
| :--- | :---: | :---: | :---: | :---: |
| **Project & Task Management** | 8 | 10 | 12 | **30** |
| **Attendance** | 16 | 5 | 12 | **33** |
| **CRM** | 10 | 7 | 20 | **37** |
| **HRMS** | 16 | 5 | 14 | **35** |
| **Support / Helpdesk** | 12 | 6 | 13 | **31** |
| **Payroll** | 22 | 4 | 13 | **39** |
| **Assets Management** | 21 | 3 | 9 | **33** |
| **Total** | **105** | **40** | **93** | **238** |

> [!NOTE]
> **238 pages** represents the functional page inventory, not necessarily 238 separate screen implementations. Shared experiences (Login, User Profile, Notifications, Feed, Team Chat, and Tutorials) may be implemented as reusable module-aware components or shared routes.

---

## 11. Recommended Use

| Audience / Phase | How to Use This Specification |
| :--- | :--- |
| **UX / UI Design** | Design each page around its stated purpose, primary owner, information hierarchy, and permitted actions. |
| **Product Review** | Verify business workflow coverage and identify missing flows before implementation begins. |
| **Development Planning** | Break pages into routes, reusable components, API contracts, permissions, and backend services. |
| **QA Planning** | Convert each page's rules and boundaries into positive, negative, permission, and workflow test cases. |
| **Release Verification** | Confirm a page is complete only when its data, permissions, error states, responsiveness, and audit trail pass. |

*This document defines functional expectations. Exact field schemas, API contracts, integration providers, approval matrices, and detailed policy values should be finalized during module-level design and API specification.*
