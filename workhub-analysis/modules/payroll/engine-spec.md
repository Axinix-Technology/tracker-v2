# Payroll Calculation Engine Specification (`F-PAY-002` Phase B)

> **Status:** Design Specification Only (Not Yet Implemented)  
> **Date:** 2026-12-01  
> **Constraint:** Zero hardcoded statutory rates in code. All tax, PF, ESI, PT, and LWF rates/slabs/ceilings MUST live in versioned, effective-dated, state-scoped database configuration.

---

## 1. Inputs

| Source | Fields / Entities Consumed | Notes |
|---|---|---|
| **Period** | `month` (1–12), `year` (YYYY), `payroll_run_id` | One active `PayrollRun` per `(month, year, status=1)`. |
| **`SalaryStructure`** | Active version for `(employee, period_end)` where `effective_from <= period_end` and (`effective_to IS NULL` or `effective_to >= period_start`); `ctc`, `earnings[]`, `deductions[]`, `pf_employee_percent`, `pf_ceiling`, `esi_applicable`, `overtime_rate` | If multiple versions span the month (mid-month revision), pro-rate by effective days or apply accountant-approved split rule. |
| **`Attendance` (`F-ATT-015` dependency)** | `working_days`, `present_days`, `lop_days` (unpaid leave / unexcused absence), `leave_days` (paid approved leave), `overtime_hours` | When `attendance` module is subscribed, derived server-side from `Attendance` + `LeaveRequest` + `Holiday` + `AttendancePolicy`. When `attendance` is not subscribed, must be explicitly provided/validated before computation. |
| **`Expense`** | Approved, unreimbursed `Expense` records for `employee` within `expense_period = YYYY-MM` (`expense_status == "approved"`) | Optional reimbursement payout line item; marks included expenses `reimbursed` only upon `PayrollRun` transition to `Paid`. |
| **Employee Tax Profile (New/Required)** | Work state (`pt_state`), tax regime (`Old` / `New`), PAN, UAN, ESIC number, bank account / IFSC | Required for state-specific PT/LWF, Section 192 TDS, and bank payout export. |

---

## 2. Rule Configuration (Versioned, Effective-Dated, Per State)

Create a database-backed `StatutoryRuleSet` (versioned, effective-dated) rather than hardcoding any statutory percentages or thresholds:

- **Fields:**
  - `code` (`PF`, `ESI`, `PT`, `LWF`, `TDS_SLAB`)
  - `jurisdiction_state` (nullable; `NULL` = central/all-India, e.g. `MH`, `KA`, `TN`, `DL` for PT/LWF)
  - `effective_from` (`DateField`), `effective_to` (`DateField`, nullable)
  - `version` (`PositiveIntegerField`)
  - `rules_json` (`JSONField`: slabs, employee/employer contribution rates, wage ceilings, standard deduction, surcharge/cess)
- **Lookup invariant:** For a payroll period `(month, year)`, resolve the unique active rule version where `effective_from <= period_end` and (`effective_to IS NULL` or `effective_to >= period_start`). Store `rule_version_id` snapshot on each `Payroll` record for auditability.

---

## 3. Calculation Pipeline & Rounding Rules

1. **Proration Factor:**
   - `payable_days = max(0, working_days - lop_days)` (paid `leave_days` are included in `payable_days`, not deducted).
   - `proration_ratio = Decimal(payable_days) / Decimal(working_days)` (when `working_days > 0`, else `Decimal("0")`).
2. **Earnings (`earned_breakdown`):**
   - For each earning in `SalaryStructure.earnings`:
     - If `type == "fixed"` or `"variable"`: base amount; if `isProratable`, multiply by `proration_ratio`.
     - If `type == "percentage_of_basic"`: `earned_basic * (amount / 100)`.
   - `overtime_pay = Decimal(overtime_hours) * salary_structure.overtime_rate`.
   - `gross_salary = sum(earned_breakdown.values()) + overtime_pay`.
3. **Deductions (`deduction_breakdown` & Employer Contributions):**
   - Evaluate `SalaryStructure.deductions` (`fixed`, `percentage_of_basic`, `percentage_of_gross` with optional `ceiling`).
   - Evaluate active `StatutoryRuleSet` (`PF`, `ESI`, `PT`, `TDS`) using `Decimal` arithmetic (never `float`).
   - `total_deductions = sum(deduction_breakdown.values())`.
   - `net_salary = max(Decimal("0.00"), gross_salary - total_deductions)`.
4. **Rounding Rules:**
   - All intermediate calculations use `Decimal` with at least 4 decimal places (`ROUND_HALF_UP`).
   - Individual earning/deduction line items rounded to **2 decimal places** (`0.01`, `ROUND_HALF_UP`), or nearest rupee (`1.00`) per statutory rule (e.g., Section 288B / EPF / ESIC rounding defined in `rules_json`).
   - `gross_salary` and `net_salary` equal the exact sum of rounded `earned_breakdown` minus rounded `deduction_breakdown` so payslip line items always foot to the penny.

---

## 4. Outputs

1. **`Payroll` rows (per employee):**
   - Populates `earned_breakdown`, `deduction_breakdown`, `overtime_pay`, `pf_employer_contribution`, `esi_employer_contribution`, `gross_salary`, `net_salary`, `working_days`, `present_days`, `lop_days`, `leave_days`, `overtime_hours`, `salary_structure_id`, `payroll_run_id`, `payroll_status = "Computed"`.
2. **`PayrollRun` aggregates:**
   - Atomically updates `total_employees`, `processed_count`, `failed_count`, `total_gross`, `total_net`, `payroll_ids`, `run_status = "Computed"`.
3. **Payslip PDF:**
   - Server-generated PDF (Form 25B / standard payslip layout) rendered from the frozen `Payroll` snapshot (`Approved`/`Paid`), optionally password-protected (e.g., employee PAN + DOB pattern configured per tenant), stored in `payslip_url` or streamed on demand via scoped endpoint.
4. **Bank Export Format:**
   - Deterministic CSV / Fixed-Width NEFT/RTGS batch file generated **only** for `Approved` or `Paid` `PayrollRun`s, containing: `Employee Code`, `Employee Name`, `Bank Account Number`, `IFSC Code`, `Net Amount`, `Payment Narration (Salary <MMM YYYY>)`, `Transaction Type (NEFT/IMPS/IFT)`.
   - Export endpoint MUST enforce `payroll_run.all` / `is_superadmin` and mask/audit access to bank account numbers.

---

## 5. Test Plan

1. **Unit tests (`Decimal` math):** Fixed/variable/percentage-of-basic earnings, LOP proration, overtime, ceiling caps, zero-net-pay floor, and line-item rounding reconciliation.
2. **Statutory config tests:** Effective-date rule selection, state-specific PT slab switching, mid-year rule version change without mutating prior `Paid` months.
3. **Integration tests (`F-ATT-015`):** `Attendance` + `LeaveRequest` (paid vs LOP) + `Holiday` -> exact `working_days`, `present_days`, `lop_days`, `leave_days`, `overtime_hours`.
4. **Idempotency & concurrency tests:** Re-running `"Draft"`/`"Computed"` `PayrollRun` replaces `Computed` lines cleanly without duplicating `(employee, month, year)`; `"Approved"`/`"Paid"` runs reject recomputation.
5. **Security tests:** Non-admin cannot trigger `PayrollRun` compute, download bank export, or read another employee's PDF payslip.

---

## 6. Open Questions for an Accountant

1. **Working days convention:** Should `working_days` in a month be calendar days (28/29/30/31), fixed 26/30 days, or scheduled working days excluding `AttendancePolicy` week-offs and `Holiday`s?
2. **Mid-month salary revision:** If a `SalaryStructure` changes on the 15th of a month, should earnings be split-prorated across both versions or should the latest effective version apply to the entire month?
3. **Rounding policy:** Should `net_salary` and statutory deductions (PF, ESI, PT, TDS) round to the nearest `₹1` (`ROUND_HALF_UP` / `CEILING` per ESIC) or keep `₹0.01` precision?
4. **TDS regime & investment declarations:** Is monthly TDS computed on projected annual income with employee investment proofs (80C/80D/HRA) or flat estimated deductions at launch?
5. **Expense reimbursements in payslip vs separate payout:** Should approved `Expense` claims be added into `Payroll.net_salary` (non-taxable reimbursement line) or disbursed in a separate `Expense` payout batch?
6. **Payslip PDF password convention:** Confirm tenant preference (e.g., first 4 chars of PAN + DDMM DOB, or unencrypted authenticated download only).
