# HR Module Brain

## Overview
This module contains models and services for HR management, employee lifecycle tracking, onboarding automation, employee document compliance, and salary revision management.

## Django Backend Models (`backend_django/hr/models.py`)
| Model | Target DB Table | Table Type | Aliases | Key Fields / Ref | Notes |
|---|---|---|---|---|---|
| `EmployeeDocument` | `employee_documents` | `transaction` | `employee_documents`, `employeedocument` | `employee`, `document_type`, `file_url`, `status`, `approved_by` | Tracks employee verification documents (PAN, Aadhaar, Passport, etc.) with approval workflow |
| `EmployeeLifecycleHistory` | `employee_life_cycle_histories` | `transaction` | `employee_lifecycle_histories`, `employeelifecyclehistory` | `employee`, `change_type`, `effective_date`, `previous_value`, `new_value`, `changed_by` | Immutable audit ledger tracking career progression, promotions, and transfers |
| `HRPolicy` | `hr_policies` | `master` | `hr_policies`, `hrpolicy` | `title`, `category`, `content`, `version`, `status`, `departments`, `roles`, `acknowledgments` | Centralized corporate governance policies with role/department scoping and employee acknowledgments |
| `UserOverride` | `user_overrides` | `master` | `user_overrides`, `useroverride` | `user`, `overrides`, `status` | Granular per-user UI visibility capability overrides (allow/deny) for frontends |

### App Registration (`backend/hr/apps.py`)
- `HrConfig.ready()` eagerly imports `hr.services` so `@register_service(...)` decorators bind reliably on startup before populate requests execute.

## Legacy Node.js Backend Models
| Model | File | Key Fields / Ref | Notes |
|---|---|---|---|
| Employee | Employee.js | `salaryStructure` (Ref: salary_structures), `isDeleted` | Enforces optimistic concurrency (`__v`), soft-delete, and SalaryStructure ref |
| EmployeeLifecycleHistory | EmployeeLifecycleHistory.js | `employeeId`, `changeType`, `effectiveDate`, `previousValue`, `newValue` | Immutable career timeline & audit history log |
| Onboarding | Onboarding.js | `employeeId`, `candidateId`, `status`, `completionPercent`, `checklist` | 8-state onboarding machine with SLA tracking |
| OnboardingTemplate | OnboardingTemplate.js | `department`, `designation`, `employmentType`, `checklist` | Configurable onboarding checklist template |
| hr_policies | hr_policies.js | `status`, `metaStatus`, `applicableDepartments` | Status driven by status_configs |
| Department | Department.js | `name`, `leavePolicy` | Refs: leave_policies |
| Designation | Designation.js | `title`, `level` | Org designation master |
| Role | Role.js | `name`, `permissionVersion` | CBAC permission role master |

## Backend Services (Business Logic Hooks)
| Service File | Description / Functionality |
|---|---|
| lifecycleHistoryService.js | Centralized utility for recording career lifecycle events (joining, promotion, transfer, salary revision, status change) |
| salaryRevisionService.js | Centralized service for versioning SalaryStructure documents, closing effective date windows, updating Employee.salaryStructure pointer, and logging history |
| employee_life_cycle_histories.js | Service hook for EmployeeLifecycleHistory model |
| employees.js | Hook enforcing salaryDetails mutation guard, optimistic concurrency `__v` checks, and automatic history logging |
| candidates.js | Candidate stage hooks including atomic transaction Hire flow with salaryRevisionService & lifecycleHistoryService initialization |
| OnboardingCron.js | Scheduled daily SLA check at 08:00 AM for target date breach detection and notification reminders |
