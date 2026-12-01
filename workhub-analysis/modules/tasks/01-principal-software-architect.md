# Tasks Module — Role 1: Principal Software Architect

**Module:** `tasks`  
**Role:** Principal Software Architect (*Is it built soundly, and can it be sold and run module by module?*)  
**Date:** 2026-12-01  
**Confidence:** Medium (full backend `models.py` and `services.py` verified `[V]`; live MySQL `access_policies` rows `Not verified — additional investigation required`)

---

## 1. Module Dependencies (Both Directions)

### 1.1 Inbound Dependencies (What Tasks Needs)
| Dependency | Type | Classification (1–5) | Data / Function Needed | Behavior if Absent | Evidence |
|---|---|---|---|---|---|
| `users` (`AUTH_USER_MODEL`, `Client`, `ProjectType`) | Platform Core | 1 · Mandatory platform infrastructure | Assignees, creators, followers, client/project tags on `Task`, `Sprint`, `Milestone`, `TimeTrackerSession`, `DailyActivity` | Broken (FKs fail) | `[V] backend/tasks/models.py:37-115,326-345` |
| `populate_core` (`BaseService`, `ModelRegistry`, `PolicyEngine`) | Platform Core | 1 · Mandatory platform infrastructure | Model/service registration, 10-stage CRUD/policy/audit pipeline | Broken | `[V] backend/tasks/models.py:4`, `services.py:6` |
| `control_plane` (`registry`, `policy_patch`) | Platform Core | 1 · Mandatory platform infrastructure | Module entitlement gate (`CLIENT_BUSINESS_MODULES["tasks"]`) | Broken | `[V] backend/control_plane/registry.py:104-115` |
| `notifications` (`Notification`) | Platform Core | 1 · Mandatory platform infrastructure | Post-commit notifications on task assignment, follower updates, and `@mention` comments | Non-blocking (`try/except pass` in `on_commit`) | `[V] backend/tasks/services.py:243-304,514-540` |
| `tickets` (`Ticket`) | Commercial Module | 4 · Optional cross-module link (softened by `ticket_snapshot`) | `Task.linkedTicketId` FK + `after_create`/`after_update` syncing `Ticket.ticket_status` to `"In Progress"` / `"Resolved"` | Soft-degrades (`try/except pass`), but mutates `tickets` without checking subscription | `[V] backend/tasks/models.py:118-120`, `services.py:271-287` |

### 1.2 Outbound Dependencies (What Other Modules Need From Tasks)
| Consumer Module | Data / Contract Referenced | Evidence |
|---|---|---|
| `tickets` | Links support tickets to engineering `Task`s (`linkedTicketId`) and receives status sync (`In Progress`, `Resolved`) | `[V] backend/tasks/services.py:271-287` |
| `Frontend` reports & `contributions` | Reads `tasks`, `time_tracker_sessions`, `daily_activities` (`isBillable`, `productionCost`, `actualHours`) | `[V] backend/tasks/models.py:137,207-209` |

---

## 2. Technical Architecture Analysis

### Facts `[V]` `[D]`
- **Unified Populate Pipeline:** All 10 models in `backend/tasks/models.py` (`TaskType`, `Sprint`, `Milestone`, `Task`, `TimeTrackerSession`, `EmployeeTaskQueue`, `EmployeeTaskQueueRequest`, `CommentsThread`, `Todo`, `DailyActivity`) are registered via `@register_model` and served through `/api/populate/:action/:model` `[V]`.
- **Registry Drift (`F-TASK-002`):** `CLIENT_BUSINESS_MODULES["tasks"]` (`backend/control_plane/registry.py:104-115`) lists `"task_board"` (no `TaskBoard` model exists in `backend/tasks/models.py`) and **omits** `"comments_thread"` `[V]`.
- **Permission & Scope Bypass (`F-TASK-001`):**
  - `TaskService`, `TimeTrackerSessionService`, `EmployeeTaskQueueService`, `EmployeeTaskQueueRequestService`, `CommentsThreadService`, and `TodoService` (`services.py:114-555`) all implement `check_permission` returning `True` for **every authenticated user** across **all actions** (`read`, `create`, `update`, `delete`) and define **no `get_policy_scope`** `[V]`.
  - `DailyActivityService.get_policy_scope` (`services.py:594`) checks `PolicyEngine.has_capability(context, "daily_activity.read")` → `Q(lifecycle_status=1)`, leaking all employees' daily logs to anyone with `.read` `[V]`.
  - `TaskTypeService`, `SprintService`, `MilestoneService` (`services.py:16,36,84`) return `True` for all authenticated `read`s `[V]`.
- **Concurrency & Integrity Gaps (`F-TASK-003`):**
  - `TaskService.before_create` (`services.py:134-136`) derives `task_key = f"AXN-{next_num}"` from `Task.objects.order_by("-id").first()` without `select_for_update()`/sequence locking and hardcodes the `"AXN-"` prefix `[V]`.
  - `TaskService.before_create` / `before_update` (`services.py:139,211`) only blocks direct self-parenting (`parentTask == instance.id`), not multi-hop cycles (`A -> B -> A`) `[V]`.
  - `TimeTrackerSessionService` (`services.py:356,400-402`) accepts client-sent `startTime` and `employeeHourlyRate` and computes `productionCost` in `float` (`FloatField` on `models.py:208-209`) `[V]`.

### Interpretations `[I]`
- **P0 Security Risk:** Because `TaskService` and `TimeTrackerSessionService` return `True` in `check_permission` with no `get_policy_scope`, any authenticated user can read, edit, or delete another user's tasks, personal `Todo`s, `TimeTrackerSession` hourly rates/costs, and `CommentsThread`s, completely bypassing `AccessPolicy`.

---

## 3. Independent Purchasing Assessment (Scenarios a–e)

| Scenario | Backend Behavior `[V]` | Verdict |
|---|---|---|
| **(a) `tasks` alone** | `seed_workhub_modules.py:65` declares `prerequisites: []`. Core 9 models work, but `"comments_thread"` is missing from `CLIENT_BUSINESS_MODULES["tasks"]` and `"task_board"` is a dead entry (`F-TASK-002`). | **Degraded** (registry mismatch + `F-TASK-001` auth bypass) |
| **(b) `tasks` + `tickets`** | `TaskService` auto-updates `Ticket.ticket_status` (`In Progress` / `Resolved`) and preserves `ticket_snapshot`. | **Partial** (mutates `Ticket` directly without checking `tickets` entitlement) |
| **(c) Full platform, then `tasks` expires** | `policy_patch.py` blocks the 9 mapped `tasks` models; `comments_thread` is unmapped in `CLIENT_BUSINESS_MODULES["tasks"]`. | **Gap** (`F-TASK-002`) |

---

## 4. Findings (Role 1 — Principal Software Architect)

- **`F-TASK-001` (P0 — Security/permission bypass):** `TaskService`, `TimeTrackerSessionService`, `EmployeeTaskQueueService`, `EmployeeTaskQueueRequestService`, `CommentsThreadService`, and `TodoService` (`backend/tasks/services.py:114-555`) return `True` for all authenticated actions in `check_permission` with no `get_policy_scope`, and `DailyActivityService.get_policy_scope` (`services.py:594`) grants org-wide reads on `daily_activity.read`.
- **`F-TASK-002` (P1 — Entitlement registry drift):** `CLIENT_BUSINESS_MODULES["tasks"]` (`backend/control_plane/registry.py:104-115`) lists non-existent `"task_board"` and omits `"comments_thread"`.
- **`F-TASK-003` (P1 — Concurrency & data integrity):** `TaskService.before_create` (`services.py:134-136`) generates `AXN-<id>` keys without locking/uniqueness safety; `parentTask` cycle check is 1-hop only; `TimeTrackerSessionService` trusts client `startTime`/`employeeHourlyRate` and stores `productionCost` in `FloatField`.
