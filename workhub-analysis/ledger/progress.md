# Analysis Progress — Workhub Analysis Ledger

| Phase / Role | Module | Status | Date | Report Path |
|---|---|---|---|---|
| Phase 0: Access Check | Attendance | done | 2026-12-01 | `workhub-analysis/ledger/access.md` |
| Role 1: Principal Software Architect | Attendance | done | 2026-12-01 | `workhub-analysis/modules/attendance/01-principal-software-architect.md` |
| Role 2: Product Analyst | Attendance | done | 2026-12-01 | `workhub-analysis/modules/attendance/02-product-analyst.md` |
| Role 3: UI/UX Researcher | Attendance | done | 2026-12-01 | `workhub-analysis/modules/attendance/03-ui-ux-researcher.md` |
| Role 4: Business & Market Strategist | Attendance | done | 2026-12-01 | `workhub-analysis/modules/attendance/04-business-market-strategist.md` |
| Remediation Phase 1 (P0: F-ATT-002, F-ATT-001) | Attendance | done | 2026-12-01 | `backend/tests_api/test_attendance_p0.py` |
| Remediation Phase 2 (P1: F-ATT-003, 004, 005, 006, 011, 013) | Attendance | done (`F-ATT-010` currency added, amount unconfirmed) | 2026-12-01 | `backend/tests_api/test_attendance_p1.py` |
| Remediation Phase 3 (P2/P3: F-ATT-008, 009, 012, 014; F-ATT-007 deferred) | Attendance | done | 2026-12-01 | `Frontend/src/test/attendance.behavior.test.js` |
| Phase 0: Access Check | Payroll | done | 2026-12-01 | `workhub-analysis/ledger/access.md` |
| Role 1: Principal Software Architect | Payroll | done | 2026-12-01 | `workhub-analysis/modules/payroll/01-principal-software-architect.md` |
| Role 2: Product Analyst | Payroll | done | 2026-12-01 | `workhub-analysis/modules/payroll/02-product-analyst.md` |
| Role 3: UI/UX Researcher | Payroll | done | 2026-12-01 | `workhub-analysis/modules/payroll/03-ui-ux-researcher.md` |
| Role 4: Business & Market Strategist | Payroll | done | 2026-12-01 | `workhub-analysis/modules/payroll/04-business-market-strategist.md` |
| Remediation Phase A (F-PAY-001, 002 Phase A, 003, 004, 005, 006) | Payroll | done (engine deferred to `engine-spec.md`) | 2026-12-01 | `backend/tests_api/test_payroll_p0.py`, `backend/tests_api/test_payroll_p1.py`, `Frontend/src/test/payroll.behavior.test.js` |
| Phase 0: Access Check | Tasks | done | 2026-12-01 | `workhub-analysis/ledger/access.md` |
| Role 1: Principal Software Architect | Tasks | done | 2026-12-01 | `workhub-analysis/modules/tasks/01-principal-software-architect.md` |
| Role 2: Product Analyst | Tasks | done | 2026-12-01 | `workhub-analysis/modules/tasks/02-product-analyst.md` |
| Role 3: UI/UX Researcher | Tasks | done | 2026-12-01 | `workhub-analysis/modules/tasks/03-ui-ux-researcher.md` |
| Role 4: Business & Market Strategist | Tasks | done | 2026-12-01 | `workhub-analysis/modules/tasks/04-business-market-strategist.md` |
| Remediation (F-TASK-001..004, F-TASK-005 deferred, + Attendance 3 services) | Tasks & Attendance | done | 2026-12-01 | `backend/tests_api/test_tasks_p0.py`, `backend/tests_api/test_tasks_p1.py`, `Frontend/src/test/tasks.behavior.test.js` |

## Deploy Note — `F-ATT-005` Seed Refresh (Staging & Production)
Run in this exact order after deploying code & migrations (using your environment's Python interpreter):
1. `python manage.py migrate`
2. `python manage.py seed_workhub_modules` *(updates catalog copy only; preserves `price_per_user_monthly`, `currency`, `is_active`, `lifecycle_status` on existing rows)*
3. `python manage.py seed_website_data` *(updates showcase copy via `update_or_create`)*

Both commands are **idempotent** and replace `name`, `description`, `features`, `subtitle`, and `benefits` in-place so removed biometric/geofencing/selfie strings do not linger in existing rows.

## Deploy Note — Payroll Remediation (`F-PAY-001`–`F-PAY-006`, `F-PAY-002` Phase A)
Run in this exact order on staging and production (portable commands; do not use Windows `.venv` paths):
1. `python manage.py migrate` *(applies `payroll.0003_alter_payroll_payroll_status_and_more` — verify zero existing `PayrollRun` duplicates for `(month, year, status)` and zero `Payroll.payroll_status='Processed'` rows beforehand)*
2. `python manage.py seed_workhub_modules` *(updates `payroll` catalog name/description/features; preserves `price_per_user_monthly`, `currency`, `is_active`, `lifecycle_status`)*
3. `python manage.py seed_website_data` *(updates `hrms` showcase copy via `update_or_create`)*
4. `python manage.py audit_payroll_policies` *(read-only verification of `access_policies` scopes for `salary_structure`, `payroll_run`, `payroll`, `expense` across all roles)*

## Deploy Note — Tasks Remediation (`F-TASK-001`–`F-TASK-006`)
Run in this exact order on staging and production (portable commands; do not use Windows `.venv` paths):
1. `python manage.py migrate` *(applies `control_plane.0009_tenant_task_key_prefix`, `tasks.0006_taskkeycounter_task_tenant_id_alter_task_task_key_and_more`, and `tasks.0007` converting `TimeTrackerSession` rate/cost to `DecimalField(12, 2)`)*
2. `python manage.py seed_workhub_modules` *(preserves `price_per_user_monthly`, `currency`, `is_active` on existing `Module` rows)*
3. `python manage.py audit_tasks_policies` *(DEPLOY BLOCKER CHECK: inspect any non-superadmin role holding `daily_activity.read` without `daily_activity.all`; grant `all` manually ONLY for roles where org-wide daily activity visibility is intended)*
