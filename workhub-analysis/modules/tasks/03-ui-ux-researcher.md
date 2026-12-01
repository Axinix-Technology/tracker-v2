# Tasks Module — Role 3: UI/UX Researcher

> **Date:** 2026-12-01  
> **Visual Verification Notice:** No live Tasks screenshots were provided in this session. **Every visual, layout, spacing, and styling observation below is `code-inferred, visually unverified`** until verified against rendered screenshots.  
> **Rule:** Facts, Interpretations, Hypotheses, and Recommendations are explicitly separated. Every important claim carries an evidence tag.

---

## 1. Surface Inventory & Component Map

### Facts (verified in code; visuals are `code-inferred, visually unverified`)
| Surface / Route | File | Primary Role | Key UI Elements (`code-inferred, visually unverified`) | Evidence |
|---|---|---|---|---|
| Tasks Hub (`/tasks`) | `Frontend/src/pages/tasks/index.jsx` | Team / PM | 6 view modes (`board`, `table`, `gantt`, `employee-queue`, `sprint`, `archive`), `UniversalFilterBar`, URL-synced `searchParams` | `[C]` |
| My Tasks (`/tasks/my-tasks`) | `Frontend/src/pages/tasks/my-tasks.jsx` | Assignee | `board`, `table`, `gantt` filtered by `assignedTo: user.id`, `limit: 500` | `[C]` |
| Task Create (`/tasks/form`) | `Frontend/src/pages/tasks/form.jsx` | Creator / PM | `EntityFormPage` with `TASK_CREATE_TABS`, offline `enqueueFormSubmit`, draft persistence (`formDraftKey`), `SearchableMultiSelect` | `[C]` |
| Task Detail (`/tasks/[id]`) | `Frontend/src/pages/tasks/[id].jsx` | Assignee / Team | Inline title/desc edit, `JobSessionTimer`, `SessionHistory`, `DeliveryStageBadge`, comments, attachments, **`localStorage`-only checklist** | `[C]` |
| Daily Tracker (`/tasks/dailyTracker`) | `Frontend/src/pages/tasks/dailyTracker/index.jsx` | Employee | Mon–Sun week strip, inline activity form, AI work summary (`generateDailyWorkSummary`) | `[C]` |
| Tasks Reports (`/tasks/reports`) | `Frontend/src/pages/tasks/reports.jsx` | Manager / Exec | SVG `DonutChartWidget`, 8 report groupings (`status`, `priority`, `client`, `assignee`, `taskType`, `projectType`, `monthly`, `completion`) | `[C]` |
| Client Tasks & Timeline | `Frontend/src/pages/tasks/clients-tasks/`, `activity-timeline.jsx` | Account / PM | Client-grouped task views and activity timeline | `[C]` |
| Mobile Tasks (`tasks_page.dart`) | `tracker_mobile/lib/pages/tasks/tasks_page.dart` | Mobile Employee | `all` vs `queue` tabs, Hive `cached_tasks`, `FileViewer`, `ShimmerLoading`, `assignedTo` filter | `[C]` |

---

## 2. UX Findings (`code-inferred, visually unverified`)

### Facts
1. **Browser-Local Checklists (`F-TASK-005`):** `Frontend/src/pages/tasks/[id].jsx:44-51` stores task checklists exclusively in `localStorage.getItem('task_checklist_${id}')`, with no backend field or API sync `[C]`.
2. **Hardcoded Light-Mode Hex Tokens in Reports (`code-inferred, visually unverified`):** `Frontend/src/pages/tasks/reports.jsx:15-28` hardcodes light pastel hexes (`#ecfdf5`, `#eff6ff`, etc.) for `COLOR_TOKENS` rather than dark/light semantic CSS tokens `[C]`.
3. **URL-State Consistency:** `index.jsx:45-90` persists `view`, `employeeId`, `status`, `priority`, `assignee`, `createdBy`, `client`, `category` in URL `searchParams` (shareable & refresh-safe), whereas `my-tasks.jsx:42-54` stores `viewMode` and `filterValues` only in React `useState` `[C]`.
4. **Priority & Status Drift (`F-TASK-004`):** `reports.jsx:24` styles `'Critical'`, while `index.jsx:37` and `my-tasks.jsx:32` offer `'Weekly Priority'` instead of `'Critical'` `[C]`.

### Interpretation
- **Checklist data loss risk (`F-TASK-005`):** Despite `seed_workhub_modules.py:62` advertising `"Subtasks, checklist items, and file attachments"`, checklists created in `TaskDetailPage` vanish across browsers, devices, and mobile `tasks_page.dart` `[C][D]`.

---

## 3. New Findings Raised by Role 3

- **`F-TASK-005` (P2 — Product / Data persistence gap):** `TaskDetailPage` (`Frontend/src/pages/tasks/[id].jsx:44-51`) persists task checklists only in `localStorage` (`task_checklist_${id}`), so checklist progress is invisible to teammates, managers, and mobile users `[C]`.

---

## 4. Recommendations

1. **Persist Task Checklists in `Task` (`F-TASK-005`):** Add a `checklist` `JSONField` on `Task` (or use subtasks) instead of `localStorage`.
2. **Align `reports.jsx` `COLOR_TOKENS`** with semantic CSS tokens for dark-mode parity and align priority/status enums (`F-TASK-004`).
3. **Collect live screenshots** of `/tasks` (all 6 views), `/tasks/[id]`, `/tasks/dailyTracker`, `/tasks/reports`, and mobile `tasks_page.dart` before UI polish.
