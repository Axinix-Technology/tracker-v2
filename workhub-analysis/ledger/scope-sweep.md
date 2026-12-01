# Backend Read-Only Permission & Scope Sweep (`Step 0`)

> **Date:** 2026-12-01  
> **Scope:** Read-only AST sweep of all `backend/*/services.py` files. **Tasks (`F-TASK-001`) and Attendance (`PermissionTransactionService`, `PermissionBalanceService`, `HolidayOverrideService`) were remediated in this run; all other modules remain untouched.**

---

## Remaining Modules Ranked by Data Sensitivity (Not Fixed in This Run)

| Rank | Module | Sensitivity Rationale | Services Flagged |
|---|---|---|---|
| **1** | **`users`** | Employee directory, roles, master data | `UserService` (`services.py:27,47-51`), `RoleService` (`163,173-177`), `MasterDataService` (`221,230-234`) |
| **2** | **`hr`** | Employee documents, lifecycle history, HR policies, overrides | `EmployeeDocumentService` (`services.py:25,36`), `EmployeeLifecycleHistoryService` (`98`), `HRPolicyService` (`133,138`), `UserOverrideService` (`224,234`) |
| **3** | **`billing`** | Quotations, OAs, invoices, payments, client ledgers, period closures | `QuotationService` (`127`), `QuotationRevisionService` (`216`), `OrderAcknowledgementService` (`237`), `InvoiceService` (`294`), `PaymentService` (`408`), `PaymentJournalService` (`481`), `ClientLedgerService` (`530`), `PeriodClosureService` (`547`) |
| **4** | **`recruitment`** | Candidate PII, resumes, onboarding, job openings | `JobCategoryService` (`24`), `JobTypeService` (`43`), `JobOpeningService` (`63,68,79`), `CandidateService` (`126,136`), `OnboardingService` (`246`) |
| **5** | **`crm`** | Customer contacts, opportunities, activities, meetings | `LeadTypeService` (`24`), `ReferenceTypeService` (`43`), `ContactService` (`67`), `OpportunityService` (`151`), `CRMActivityService` (`211`), `CRMMeetingService` (`243`) |
| **6** | **`payroll`** *(remaining)* | Batch payroll run headers (`PayrollRun` only; `SalaryStructure`/`Payroll`/`Expense` fixed) | `PayrollRunService` (`backend/payroll/services.py:105`) |
| **7** | **`tickets`** | Support tickets, comments, attachments, participants, logs | `TicketService` (`21`), `TicketCommentService` (`221`), `TicketAttachmentService` (`302`), `TicketActivityLogService` (`338`), `TicketParticipantService` (`346`), `TicketStatusHistoryService` (`354`) |
| **8** | **`notifications`** | User notifications, receptionists, rules, preferences | `NotificationService` (`21`), `NotificationReceptionistService` (`78`), `NotificationRuleService` (`122`), `NotificationPreferenceService` (`148`) |
| **9** | **`contributions`** | Work contributions, categories, factors | `ContributionCategoryService` (`15`), `ContributionFactorService` (`35`), `WorkContributionService` (`65,70`) |
| **10** | **`assets`** | Asset invoices & payments (core asset services already defer to `PolicyEngine`) | `AssetInvoiceService` (`770`), `AssetPaymentService` (`812`) |
| **11** | **`system`** | Status configs, mappings, workflows, release notes, products | `StatusConfigService` (`24,27`), `StatusMappingService` (`43`), `ServiceProviderService` (`96`), `ReleaseNoteService` (`122,127`), `ResourceService` (`188`), `WorkflowService` (`218`), `ProductService` (`247`) |
| **12** | **`control_plane`** | Platform root/admin plane (`is_root` / `platform` guarded) | `TenantService`, `UserLoginService`, `ModuleService`, `ProvisioningRunService`, `PlatformRoleService`, `PlatformUserService`, `RetentionPolicyService`, `RetentionEventService`, `LicenseService` (`backend/control_plane/services.py:20-290`) |

---

## (a) `check_permission` Returning `True` Without `PolicyEngine` (Non-Superadmin)

| Module | Service Class | File & Line | Condition Returning `True` |
|---|---|---|---|
| `attendance` | `PermissionTransactionService` | `backend/attendance/services.py:806` | `if context.action == "create":` |
| `attendance` | `HolidayOverrideService` | `backend/attendance/services.py:903` | `if context.action in ("read", "report", "statistics", "aggregate"):` |
| `contributions` | `ContributionCategoryService` | `backend/contributions/services.py:15` | `read`/`aggregate`/`report` for `is_authenticated` |
| `contributions` | `ContributionFactorService` | `backend/contributions/services.py:35` | `read`/`aggregate` for `is_authenticated` |
| `contributions` | `WorkContributionService` | `backend/contributions/services.py:65` | `read`/`create`/`report`/`statistics`/`aggregate` |
| `control_plane` | `TenantService`, `UserLoginService`, `ModuleService`, `ProvisioningRunService`, `PlatformRoleService`, `PlatformUserService`, `RetentionPolicyService`, `RetentionEventService`, `LicenseService` | `backend/control_plane/services.py:20-284` | `is_root` / `platform` / `read`/`report`/`statistics` |
| `crm` | `LeadTypeService`, `ReferenceTypeService` | `backend/crm/services.py:24,43` | `read`/`report`/`statistics`/`aggregate` |
| `hr` | `EmployeeDocumentService` | `backend/hr/services.py:25` | `if context.action == "create":` |
| `hr` | `HRPolicyService` | `backend/hr/services.py:133,138` | `read`/`report`/`statistics`/`aggregate` + `new_acknowledgment` |
| `hr` | `UserOverrideService` | `backend/hr/services.py:224` | `if context.action == "read":` |
| `notifications` | `NotificationService`, `NotificationReceptionistService`, `NotificationPreferenceService` | `backend/notifications/services.py:21,78,148` | `if getattr(context.user, "is_authenticated", False):` (all actions!) |
| `notifications` | `NotificationRuleService` | `backend/notifications/services.py:122` | `if getattr(context.user, "is_staff", False):` |
| `payroll` | `ExpenseService` | `backend/payroll/services.py:282` | `if context.action == "create":` |
| `recruitment` | `JobCategoryService`, `JobTypeService`, `JobOpeningService` | `backend/recruitment/services.py:24,43,63,68` | `read`/`report`/`statistics`/`aggregate` |
| `recruitment` | `CandidateService` | `backend/recruitment/services.py:126` | `if context.action == "create":` |
| `system` | `StatusConfigService`, `StatusMappingService`, `ServiceProviderService`, `ReleaseNoteService`, `ResourceService`, `ProductService` | `backend/system/services.py:24-247` | `read`/`report`/`statistics`/`aggregate` (`ReleaseNoteService:127` also `update` for `mark_seen`) |
| `tasks` | `TaskTypeService`, `SprintService`, `MilestoneService` | `backend/tasks/services.py:17,37,85` | `context.action == "read"` for `is_authenticated` |
| **`tasks`** | **`TaskService`, `TimeTrackerSessionService`, `EmployeeTaskQueueService`, `EmployeeTaskQueueRequestService`, `CommentsThreadService`, `TodoService`** | **`backend/tasks/services.py:116,317,449,474,495,553`** | **`if getattr(context.user, "is_authenticated", False): return True` (ALL actions!)** |
| `tasks` | `DailyActivityService` | `backend/tasks/services.py:583` | `read`/`create`/`report`/`statistics`/`aggregate` |
| **`tickets`** | **`TicketService`, `TicketCommentService`, `TicketAttachmentService`, `TicketParticipantService`** | **`backend/tickets/services.py:21,221,302,346`** | **`if getattr(context.user, "is_authenticated", False): return True` (ALL actions!)** |
| `tickets` | `TicketActivityLogService`, `TicketStatusHistoryService` | `backend/tickets/services.py:338,354` | `read`/`report`/`statistics`/`aggregate` for `is_authenticated` |
| `users` | `UserService`, `RoleService`, `MasterDataService` | `backend/users/services.py:27,163,221` | `read`/`report`/`statistics`/`aggregate` for `is_authenticated` |

---

## (b) `get_policy_scope` Returning Unconditional `Q(...)` or `.read` Org-Wide `Q`

| Module | Service Class | File & Line | Pattern Found |
|---|---|---|---|
| `assets` | `AssetInvoiceService`, `AssetPaymentService` | `backend/assets/services.py:770,812` | `return models.Q(lifecycle_status=1)` |
| `attendance` | `PermissionTransactionService`, `PermissionBalanceService` | `backend/attendance/services.py:815,887` | `.read` capability → org-wide `Q` |
| `billing` | `QuotationService`, `OrderAcknowledgementService`, `InvoiceService` | `backend/billing/services.py:127,237,294` | `.read` capability → org-wide `Q` |
| `billing` | `QuotationRevisionService`, `PaymentService`, `PaymentJournalService`, `ClientLedgerService`, `PeriodClosureService` | `backend/billing/services.py:216,408,481,530,547` | Unconditional `Q(status=1)` / `Q(lifecycle_status=1)` |
| `contributions` | `WorkContributionService` | `backend/contributions/services.py:70` | `return models.Q(lifecycle_status=1)` |
| `control_plane` | `ProvisioningRunService`, `PlatformRoleService`, `PlatformUserService`, `RetentionPolicyService`, `RetentionEventService`, `LicenseService` | `backend/control_plane/services.py:148-290` | `return Q(lifecycle_status=1)` |
| `crm` | `ContactService`, `OpportunityService` | `backend/crm/services.py:67,151` | `.read` capability → org-wide `Q` |
| `crm` | `CRMActivityService`, `CRMMeetingService` | `backend/crm/services.py:211,243` | `return Q(lifecycle_status=1)` |
| `hr` | `EmployeeDocumentService`, `EmployeeLifecycleHistoryService`, `UserOverrideService` | `backend/hr/services.py:36,98,234` | `.read` capability → org-wide `Q` |
| `payroll` | `PayrollRunService` | `backend/payroll/services.py:105` | `return Q(status=1)` |
| `recruitment` | `JobOpeningService`, `CandidateService`, `OnboardingService` | `backend/recruitment/services.py:79,136,246` | `.read` capability → org-wide `Q` |
| `system` | `StatusConfigService`, `WorkflowService` | `backend/system/services.py:27,218` | `return Q(status=1)` / `Q(lifecycle_status=1)` |
| **`tasks`** | **`DailyActivityService`** | **`backend/tasks/services.py:594`** | **`.read` capability → org-wide `Q(lifecycle_status=1)`** |
