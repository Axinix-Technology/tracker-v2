# Tasks Module — Role 2: Product Analyst

> **Date:** 2026-12-01  
> **Rule:** Facts, Interpretations, Hypotheses, and Recommendations are explicitly separated. Every important claim carries an evidence tag.

---

## 1. Module Purpose & Problem Statement (§3.1)

### Facts
- `seed_workhub_modules.py:52-66` defines `tasks` (`"Tasks & Project Sprints"`, category `"Operations"`, `price_per_user_monthly: Decimal("30.00")`, `prerequisites: []`) with 6 features: interactive Kanban/list views, milestones/sprints/deadline alerts, ticket snapshots, time tracking & daily activity logs, subtasks/checklists/attachments, and priority matrix (`Critical, High, Medium, Low`) `[D]`.
- `docs/WORKHUB_ERP_MASTER_USER_MANUAL.md:152-186` positions Time Tracking & Agile Tasks as delivery execution (Kanban `To Do -> In Progress -> Review -> Done`, sprint velocity, live job timer with `productionCost`, and cross-module CRM gross margin) `[D]`.

### Interpretation
- **Intended problem:** Unify Jira-style agile task/sprint delivery, live billable time tracking, and daily employee activity logs inside WorkHub ERP `[D][C]`.
- **Actual current state:** The module implements rich operational features (10 backend models, Kanban, Gantt, Sprint Planning, Employee Queue, CommentsThread, Live Job Timer, Daily Activity), **but** leaves authorization wide open (`F-TASK-001`) and exhibits catalog/UI/backend enum drift (`F-TASK-004`).

---

## 2. State Machines & Lifecycle Transitions (§3.2)

### Facts
1. **`Task.status`:**
   - Default `"Backlogs"` (`models.py:133`). No `choices` constraint on the field and no transition guard in `TaskService.before_update` `[C]`.
   - Web UI (`index.jsx:38`, `my-tasks.jsx:33`) uses `["Backlogs", "To Do", "In Progress", "In Review", "Approved", "Completed"]` `[C]`.
   - Backend (`services.py:69, 236, 285`) checks `["Done", "Completed", "Closed"]` `[C]`.
   - User Manual (`184`) documents `To Do -> In Progress -> Review -> Done` `[D]`.
2. **`Sprint.state`:** `"Upcoming"` default (`models.py:35`), `"Completed"` triggers `velocity` sum in `SprintService.before_update` (`services.py:65-72`). No forward-only transition guard `[C]`.
3. **`TimeTrackerSession.status`:** `"active"` -> `"paused"` <-> `"active"` -> `"completed"` / `"stopped"` (`services.py:345-419`). Auto-pauses other active sessions for the same user on `before_create` `[C]`.
4. **`DailyActivity.status`:** `"Pending"` default (`models.py:361`), no transition guard in `DailyActivityService` `[C]`.
5. **`EmployeeTaskQueueRequest.status`:** `"Pending"` forced on create (`services.py:483`), no `before_update` guard `[C]`.

---

## 3. Business Rules & Responsibility Placement (§3.2)

| Rule / Behavior | Expected Owner | Current Location | Gap / Risk | Evidence |
|---|---|---|---|---|
| Access control & record scoping | Backend (`PolicyEngine` + `get_policy_scope`) | Bypassed (`check_permission` returns `True` in 6 services; `.read` leak in `DailyActivityService`) | Any authenticated user can read/edit/delete any task, timer, todo, queue, or comment (`F-TASK-001`) | `[C]` |
| Priority & status enums | Shared schema / backend config | Scattered across `index.jsx` (`Weekly Priority`), `seed_workhub_modules.py` (`Critical`), `services.py` (`Done`/`Closed`) | UI, catalog, and backend disagree (`F-TASK-004`) | `[C][D]` |
| Issue key prefix (`AXN-`) | Tenant config | Hardcoded `f"AXN-{next_num}"` in `services.py:136` | Multi-tenant SaaS customers see `"AXN-"` prefix (`F-TASK-003`) | `[C]` |
| Live timer `startTime` & `employeeHourlyRate` | Backend (`TimeTrackerSessionService`) | Client-writable (`services.py:356, 400`) | Client can backdate `startTime` or inject arbitrary `employeeHourlyRate` (`F-TASK-003`) | `[C]` |
| Documented routes (`/tasks/sprints`, `/tasks/queue-requests`) | Frontend router | Manual (`183-185`) cites routes that do not exist; live UI uses `/tasks?view=sprint` and `/tasks?view=queue` | Documentation drift (`F-TASK-004`) | `[C][D]` |

---

## 4. The Museum Test

> *Can a single paying customer use Tasks right now for real project & sprint delivery?*

- **Verdict:** **NO — Blocked by P0 Security (`F-TASK-001`)** `[C]`.
  - Functionally, Kanban, Gantt, Sprint velocity, Live Timer, and Daily Activity work end-to-end.
  - However, **any authenticated employee can read, edit, or delete any other user's `Task`, `Todo`, `TimeTrackerSession` (including `employeeHourlyRate`/`productionCost`), and `CommentsThread`**, making it unsafe for multi-user or multi-department tenants until `F-TASK-001` is fixed.

---

## 5. New Findings Raised by Role 2

- **`F-TASK-004` (P2 — Catalog / Doc / Enum drift):** Priority matrix (`seed_workhub_modules.py:63` claims `Critical`, UI uses `Weekly Priority`), status enums (`Done`/`Closed` in backend vs `Completed` in UI), and manual routes (`/tasks/sprints`, `/tasks/queue-requests` vs `/tasks?view=sprint|queue`) are out of sync `[C][D]`.
