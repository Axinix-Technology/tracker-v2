# Payroll Module — Role 2: Product Analyst

> **Date:** 2026-12-01  
> **Scope:** `backend/payroll/`, `Frontend/src/pages/payroll/`, `Frontend/src/components/payroll/`, `tracker_mobile/lib/pages/payroll/payroll_page.dart`, `docs/WORKHUB_ERP_MASTER_USER_MANUAL.md`, `backend/control_plane/management/commands/seed_workhub_modules.py`  
> **Rule:** Facts, Interpretations, Hypotheses, and Recommendations are explicitly separated. Every important claim carries an evidence tag.

---

## 1. Module Purpose & Problem Statement (§3.1)

### Facts
- **Catalog positioning:** `seed_workhub_modules.py:34-50` defines `payroll` (`"Payroll & Tax Compliance"`, category `"Finance & HR"`, `price_per_user_monthly: Decimal("40.00")`, `prerequisites: ["attendance"]`) with 6 advertised features:
  1. One-click automated monthly payroll calculation `[D]`
  2. Statutory PF, ESI, TDS, and Professional Tax compliance `[D]`
  3. Flexible earnings and deductions salary structures `[D]`
  4. Expense reimbursement claims with receipt upload `[D]`
  5. Password-protected encrypted PDF payslip generation `[D]`
  6. Direct bank disbursement salary text/excel file export `[D]`
- **User manual positioning:** `docs/WORKHUB_ERP_MASTER_USER_MANUAL.md:125-149` states Payroll exists to automate monthly payroll generation, tax deductions (PF, ESI, TDS, Professional Tax), reimbursement settlements, and 1-click salary slip generation, plus MIS-01 (Employee Total Loaded Cost Sheet) and MIS-10 (Tax Compliance Dashboard) `[D]`.
- **Implemented capabilities (verified in code):**
  - `SalaryStructure` CRUD + versioned inactive-previous-record archiving (`backend/payroll/models.py`, `backend/payroll/services.py`) `[C]`.
  - `PayrollRun` CRUD (`backend/payroll/models.py`, `backend/payroll/services.py`) `[C]`.
  - `Payroll` CRUD (`backend/payroll/models.py`, `backend/payroll/services.py`) `[C]`.
  - `Expense` CRUD (`backend/payroll/models.py`, `backend/payroll/services.py`) `[C]`.
  - Client-side salary preview math (`computePreview` in `Frontend/src/components/payroll/SalaryStructuresTab.jsx:48-89`) `[C]`.
  - Mobile read-only payslip viewer with local Hive caching (`tracker_mobile/lib/pages/payroll/payroll_page.dart`) `[C]`.

### Interpretation
- **Intended problem:** Replace error-prone spreadsheet payroll with an automated, attendance-linked, statutorily compliant monthly payroll engine for Indian SMBs (`₹` currency symbols in `SalaryStructuresTab.jsx:25-32`, PF/ESI/PT/TDS references in `seed_workhub_modules.py:42`) `[C][D]`.
- **Actual current state:** The module is a **data-storage shell (CRUD + client-side preview)** rather than a functioning payroll engine. The core value propositions—automated batch calculation, Indian statutory tax compliance (PF/ESI/PT/TDS), encrypted PDF payslips, bank disbursement files, and attendance-to-payroll LOP sync—are absent from `backend/payroll/services.py` `[C]`.

---

## 2. State Machines & Lifecycle Transitions (§3.2)

### Facts
1. **`SalaryStructure` (`backend/payroll/models.py`, `services.py`):**
   - `is_active` (`BooleanField`), `version` (`PositiveIntegerField`), `status` (`SmallIntegerField`, soft-delete `1/0`).
   - On `before_create`, `SalaryStructureService` deactivates prior active structures for the same `employee` (`is_active=False`) and sets `version = latest.version + 1` `[C]`.
   - No `before_update` or `before_delete` guard prevents mutating historical (`is_active=False`) salary structures `[C]`.

2. **`PayrollRun` (`backend/payroll/models.py:96-111`, `services.py`):**
   - `RUN_STATUS_CHOICES`: `Draft` -> `Processing` -> `Computed` -> `Approved` -> `Paid` (plus `Failed` — exact choice list in `models.py:96-102`; `Draft` default at `models.py:109`) `[C]`.
   - **Backend transition enforcement:** `PayrollRunService.before_update` sets `approved_by`/`approved_at` when `run_status == "Approved"` and `paid_at` when `run_status == "Paid"`, **without** checking whether the previous `run_status` permits that transition `[C]`.
   - **Frontend contract mismatch (`F-PAY-005`):** `PayrollRunsTab.jsx:82, 95, 108-110, 276, 284` checks `run.status === "Computed"` / `"Approved"` / `"Paid"` / `"Processing"` and sends `PayrollService.updateRun(runId, { status: "Approved" })` / `{ status: "Paid" }`. However, on `PayrollRun`, `status` is `models.SmallIntegerField(default=1)` (`models.py:137`), while the workflow state field is `run_status` (`models.py:106`) `[C]`.

3. **`Payroll` (Individual Payslip) (`backend/payroll/models.py`, `services.py`):**
   - `payroll_status`: `Draft`, `Computed`, `Approved`, `Paid` `[C]`.
   - `PayrollService.before_update` freezes `earned_breakdown`, `deduction_breakdown`, `gross_salary`, `total_deductions`, `net_salary`, `working_days`, `present_days`, `lop_days` when existing `payroll_status == "Paid"` (`F-PAY-003` notes missing fields and missing transition guard allowing `Paid` -> `Draft` rollback) `[C]`.

4. **`Expense` (`backend/payroll/models.py`, `services.py`):**
   - Reimbursement claim lifecycle (`Pending` / `Approved` / `Rejected` / `Paid` — `ExpenseService` handles `before_create` and `before_update`) `[C]`.

### Interpretation
- Because `PayrollRunsTab.jsx` reads and writes `status` instead of `run_status`, **the entire Payroll Run approval and payment workflow in the web UI is non-functional** against the Django backend (`1 === "Computed"` is always false, so "Approve Run" and "Mark Paid" buttons never render, and `updateRun` sends a string to a `SmallIntegerField`) `[C]`.

---

## 3. Business Rules & Responsibility Placement (§3.2)

| Rule / Calculation | Expected Owner | Current Location in Code | Gap / Risk | Evidence |
|---|---|---|---|---|
| Monthly earnings & deduction math (`% of Basic`, `% of Gross`, `ceiling`) | Backend (`PayrollService` / `PayrollRunService`) | Frontend-only `computePreview()` (`SalaryStructuresTab.jsx:48-89`) | Server does not compute or validate `gross_salary`, `total_deductions`, `net_salary`; client payloads are trusted (`F-PAY-002`) | `[C]` |
| Statutory PF, ESI, PT, TDS calculation | Backend | Not implemented in `backend/payroll/` | Advertised in catalog (`seed_workhub_modules.py:42`) & manual (`132`), absent in runtime (`F-PAY-002`) | `[C][D]` |
| Attendance / LOP / Overtime feed into Payroll | Backend cross-module sync (`attendance` -> `payroll`) | Not wired; `Payroll.leave_days`, `present_days`, `lop_days`, `overtime_hours` default to `0` (`F-ATT-015`) | Payroll cannot auto-deduct LOP or credit overtime from Attendance | `[C]` |
| `GeneralSettings.payroll` prerequisite gate | Backend (`PayrollRunService` / `SalaryStructureService`) | Documented in `knowledge_brain/Payroll/MODULE_BRAIN.md` (`CONFIGURATION_ERROR`), not enforced in `backend/payroll/services.py` | Drift between Knowledge Brain (`Node.js` era) and Django backend | `[C][D]` |
| Approval & Paid status transitions | Backend (`PayrollRunService`, `PayrollService`) | Partial timestamp stamping in `services.py`; UI checks wrong field `status` (`PayrollRunsTab.jsx`) | Missing transition state machine; UI buttons broken (`F-PAY-003`, `F-PAY-005`) | `[C]` |
| Encrypted PDF payslips & Bank export | Backend | Not implemented (`seed_workhub_modules.py:45-46`); `domainServices.js:75` calls non-existent `/config/payroll/email-payslip/:id` | Advertised features return nothing / `404` (`F-PAY-002`, `F-PAY-004`) | `[C][D]` |

---

## 4. The Museum Test

> *Can a single paying customer use Payroll right now for a real monthly payroll cycle without engineering intervention?*

- **Verdict:** **NO (Fails Museum Test)** `[C]`.
  1. **Security blocker (`F-PAY-001`):** Any employee with `read` access can list every colleague's `SalaryStructure`, `Payroll` payslip, and `Expense`.
  2. **Functional blocker (`F-PAY-002`, `F-PAY-005`):** Creating a `PayrollRun` creates a header row in `payroll_runs` with `0` generated `Payroll` payslips; the UI reads `run.status` (`1`) instead of `run.run_status` (`"Draft"`/`"Computed"`), so "Approve Run" and "Mark Paid" cannot even be triggered.
  3. **Compliance blocker (`F-PAY-002`):** Zero PF/ESI/PT/TDS computation, zero encrypted PDF generation, zero bank payout export, and zero Attendance LOP integration (`F-ATT-015`).

---

## 5. New Findings Raised by Role 2

- **`F-PAY-005` (P1 — Contract bug):** `PayrollRunsTab.jsx` (`82, 95, 108-110, 276, 284`) reads and mutates `run.status` (`"Processing"`, `"Computed"`, `"Approved"`, `"Paid"`) instead of `run.run_status`. On `PayrollRun` (`backend/payroll/models.py:106, 137`), `status` is `SmallIntegerField(default=1)` (soft-delete flag) and `run_status` is the workflow state field, breaking status KPI counts, action buttons, and status updates `[C]`.

---

## 6. Recommendations

1. **P0 — Implement server-side Payroll Calculation Engine (`F-PAY-002`):** Move `computePreview` logic and statutory rules (PF/ESI/PT/TDS) into a deterministic backend engine triggered by `PayrollRunService`, pulling `present_days`/`lop_days`/`leave_days`/`overtime_hours` from `attendance` (`F-ATT-015`) when `attendance` is subscribed.
2. **P0 — Fix `F-PAY-001` scoping** before any multi-user tenant demo.
3. **P1 — Fix `PayrollRun` field contract (`F-PAY-005`):** Align `PayrollRunsTab.jsx` (and mobile if affected) on `run_status` (or serialize `run_status` consistently) and enforce strict `Draft -> Processing -> Computed -> Approved -> Paid` state transitions in `PayrollRunService.before_update`.
4. **P1 — Align `seed_workhub_modules.py` and `WORKHUB_ERP_MASTER_USER_MANUAL.md`:** Remove unimplemented claims (encrypted PDF payslips, bank export, MIS-01/MIS-10) until implemented, following the same honesty standard applied to Attendance (`F-ATT-005`).
