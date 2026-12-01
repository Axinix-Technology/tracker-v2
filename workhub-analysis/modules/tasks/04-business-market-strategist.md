# Tasks Module — Role 4: Business & Market Strategist

> **Date:** 2026-12-01  
> **Research Date:** 2026-12-01 (via `search_web`)  
> **Rule:** Facts, Interpretations, Hypotheses, and Recommendations are explicitly separated. Every important claim carries an evidence tag.

---

## 1. ICP & 4-Population Sizing

### Facts
- `seed_workhub_modules.py:55, 65` prices `tasks` at `30.00` per user/month (currency unconfirmed) with `prerequisites: []` `[D]`.

### Interpretation (4-Population Split)
1. **Target ICP:** Indian SMB software agencies, IT consultancies, and service teams (10–150 seats) needing sprint boards, client/project-tagged worklogs, and ticket-to-task handoffs in one affordable suite.
2. **Primary Buyer:** Delivery Head / Engineering Manager / Agency Founder.
3. **Daily Operators:** Project Managers / Scrum Masters (sprints, milestones, queues, reports).
4. **End Consumers:** Engineers, designers, and operations staff (My Tasks, Job Session Timer, Daily Activity Tracker, mobile `tasks_page.dart`).

---

## 2. Competitor Matrix (Researched 2026-12-01)

### Facts
| Vendor | Pricing Model | Core Agile & Time Tracking | Source & Date |
|---|---|---|---|
| **Zoho Sprints** | Free (up to 3 users); Starter **₹70/user/mo** (annual, 12–100 users); Elite **₹175/user/mo** (annual) | Scrum/Kanban, backlog, epics, release management, **global timers & timesheets** from Starter | `[W]` `search_web` 2026-12-01 (itforsme, zoho) |
| **Jira Software** | Free (up to 10 users); Standard **~$8.50–$9.70/user/mo**; Premium **~$17.00–$19.60/user/mo** | Scrum/Kanban, workflows, roadmaps, Atlassian Rovo AI, granular permissions; **marketplace add-ons for time tracking** | `[W]` `search_web` 2026-12-01 (atlassian, najar.ai, breeze.pm) |
| **Linear** | Free (250 active issues); Basic **$10/user/mo** (annual); Business **$16/user/mo** (annual) | Cycles (sprints), roadmaps, triage, GitHub/Slack integrations, AI triage (Business) | `[W]` `search_web` 2026-12-01 (linear.app) |
| **ClickUp** | Free Forever; Unlimited **~$9/user/mo**; Business **~$12–$17/user/mo** | Tasks, docs, whiteboards, dashboards; **unlimited native time tracking & billable tags on Business+** | `[W]` `search_web` 2026-12-01 (clickup, pyrelo.in) |
| **WorkHub Tasks** | `30.00`/user/mo (`seed_workhub_modules.py:55`, currency unconfirmed) | Kanban, Gantt, Sprints, Milestones, Employee Queue, Live Timer + `productionCost`, Daily Activity, Ticket Snapshots; **auth/scope bypass (`F-TASK-001`)** | `[C][D]` 2026-12-01 |

---

## 3. Differentiation Test

### Interpretation
- **Price advantage:** If `30.00` is `₹30/user/month`, WorkHub Tasks undercuts **Zoho Sprints Starter (`₹70/user/mo`)** by >50% and is a fraction of USD-priced tools (Linear `$10`, Jira `~$8.50+`, ClickUp `~$9–$12`) `[D][W]`.
- **Differentiation classification:**
  - **Table Stakes (Broken today):** Role-based permissions & record isolation (`F-TASK-001` — Jira Standard explicitly sells granular permissions), server-persisted checklists (`F-TASK-005`), race-free issue keys (`F-TASK-003`).
  - **Differentiators (Already built in code):** Built-in **live Job Session Timer with `productionCost` derivation**, **Daily Activity Tracker with AI summary**, **Employee Task Queue**, and **Ticket-to-Task immutable snapshots** — features that Jira requires paid marketplace apps for `[C][W]`.

---

## 4. Commercial Viability Verdict

### Verdict: **CONDITIONALLY VIABLE AFTER P0/P1 SECURITY & REGISTRY FIXES** (`[C][D][W]`)

1. **Blocking P0:** **`F-TASK-001`** (`check_permission` returning `True` across all CRUD on 6 services + `.read` leak on `DailyActivityService`) MUST be fixed before multi-user or multi-department sales.
2. **Blocking P1s:** Fix `CLIENT_BUSINESS_MODULES["tasks"]` (`F-TASK-002`: add `comments_thread`, remove `task_board`), fix `task_key` race + hardcoded `AXN-` prefix + client-trusted `startTime`/`employeeHourlyRate` (`F-TASK-003`).
3. **P2 polish:** Align priority/status enums (`F-TASK-004`), persist checklists server-side (`F-TASK-005`), and confirm commercial price/currency (`F-TASK-006`).
