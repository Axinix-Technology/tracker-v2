# Payroll Module — Role 4: Business & Market Strategist

> **Date:** 2026-12-01  
> **Research Date:** 2026-12-01 (via `search_web`)  
> **Rule:** Facts, Interpretations, Hypotheses, and Recommendations are explicitly separated. Every important claim carries an evidence tag.

---

## 1. ICP & 4-Population Sizing

### Facts
- `seed_workhub_modules.py:38, 48` sets Payroll at `40.00` per user/month with `prerequisites: ["attendance"]` `[D]`.
- `SalaryStructuresTab.jsx:25-32`, `dashboard.jsx:19`, and `payslip/[id].jsx:14` hardcode Indian Rupee (`₹` / `INR`) formatting, and `seed_workhub_modules.py:42` targets Indian statutory regimes (`PF, ESI, TDS, and Professional Tax`) `[C][D]`.

### Interpretation (4-Population Split)
1. **Target ICP (Ideal Customer Profile):** Indian SMBs (20–250 employees) in services, IT, field operations, or agencies already subscribing to WorkHub `attendance` who want attendance-to-payroll automation without paying ₹90–₹180 PEPM for Keka or RazorpayX Payroll.
2. **Primary Buyer:** Founder / Finance Controller / HR Manager responsible for monthly salary runs and statutory compliance.
3. **Daily / Monthly Operators:** HR/Payroll Admin (1–3 seats per org) running monthly batches, plus Finance Approvers (`Approved` -> `Paid`).
4. **End Consumers:** Every active employee (viewing monthly payslips on web/mobile and submitting expense claims).

---

## 2. Competitor Matrix (Researched 2026-12-01)

### Facts
| Vendor | Pricing Model (India, excl. 18% GST) | Core Payroll & Statutory Compliance | Direct Payouts / Accounting | Source & Date |
|---|---|---|---|---|
| **Zoho Payroll** | Free (up to 10 emp); Standard ₹1,000/mo annual (25 emp) + ₹40/extra emp; Professional ₹3,000/mo (50 emp) + ₹60/extra | Automated EPF-ECR (12%/12%), ESI (0.75%/3.25%), Sec 192 TDS + Form 16, state PT & LWF, ESS mobile app | Direct bank payouts via partners; Zoho Books auto-journal | `[W]` `search_web` 2026-12-01 (Zoho, codroiditlabs, ohosolutions) |
| **greytHR** | Starter Free; Essential ₹2,495/mo (up to 50 emp) + ₹45/extra; Growth ₹4,495/mo (up to 50) + ₹85/extra | Automated PF/ECR, ESI, PT, TDS (Old/New regime), digitally signed Form 16 / 12BA, ESS | Core HR + Leave; Expense add-on ~₹35/user/mo | `[W]` `search_web` 2026-12-01 (greythr, hrone, icehrm) |
| **Keka HR** | Foundation ~₹6,999–₹9,999/mo; Strength ~₹9,999–₹12,999/mo (effective ~₹90–₹180 PEPM) | Full HR + Attendance + Payroll + Expense + ESS | Enterprise workflows, OKRs, timesheets | `[W]` `search_web` 2026-12-01 (keka, hrone, meagle360) |
| **RazorpayX Payroll** | Prime ₹3,499/mo (up to 20 emp) + ₹150/extra; Elite ₹6,499/mo (up to 50 emp) | Automated PF/ECR, ESI, PT, LWF, TDS + Form 16 | Native 1-click direct salary deposit via RazorpayX banking | `[W]` `search_web` 2026-12-01 (razorpay, productgrowth) |
| **WorkHub Payroll** | `40.00`/user/mo (`seed_workhub_modules.py:38`), requires `attendance` prerequisite | **Not implemented** in `backend/payroll/services.py` (`F-PAY-002`); CRUD + client-side preview only | **Not implemented** (`404` email-payslip, no bank export, `F-PAY-004`) | `[C][D]` 2026-12-01 |

---

## 3. Differentiation Test

### Interpretation
- **Price advantage:** At `₹40/user/mo` (`seed_workhub_modules.py:38`), WorkHub Payroll is priced in line with Zoho Payroll Standard's marginal seat cost (`₹40/emp` annual) and below greytHR Essential (`₹45/emp` above 50) and RazorpayX (`₹150/emp` above 20) `[D][W]`.
- **Differentiation classification:**
  - **Table Stakes (Currently Missing — Blocking Parity):** Automated batch payroll calculation, PF/ESI/PT/TDS computation, Form 16 / ECR exports, bank payout file export, encrypted PDF payslips (`F-PAY-002`), role-scoped salary privacy (`F-PAY-001`), and working Approve/Pay + mobile payslips (`F-PAY-005`, `F-PAY-006`).
  - **Potential Differentiator (Unwired):** Native tight coupling inside WorkHub ERP (`Attendance` LOP/overtime -> `Payroll` -> `Tasks`/`CRM` project labor cost & `Billing` client invoicing). Right now `F-ATT-015` leaves Attendance -> Payroll unwired, and `F-PAY-004` leaks a `Billing` tab (`PeriodClosuresTab`) into Payroll without clean module boundaries `[C]`.

---

## 4. Commercial Viability Verdict

### Verdict: **NOT COMMERCIALLY SELLABLE TODAY** (`[C][D][W]`)

1. **Blocking P0s:**
   - **`F-PAY-001`:** Tenant-wide salary & expense read leak (`Q(status=1)`) violates baseline payroll confidentiality.
   - **`F-PAY-002`:** Zero backend calculation engine, zero statutory compliance (PF/ESI/PT/TDS), zero PDF/bank export — buyers paying `₹40/user/mo` get empty CRUD tables while Zoho Payroll offers full EPF-ECR/ESI/TDS/Form 16 **free for up to 10 employees** `[W]`.
2. **Blocking P1s:**
   - **`F-PAY-005` & `F-PAY-006`:** Web Payroll Run Approve/Pay buttons and Mobile Payslips are broken by `status` vs `run_status`/`payroll_status` and `"Processed"` vs `"Computed"` mismatches.
   - **`F-ATT-015`:** Despite `prerequisites: ["attendance"]`, Attendance leave/LOP/overtime does not feed `Payroll`.
   - **`F-PAY-004`:** `PeriodClosuresTab` (`billing`) fails for standalone `attendance + payroll` tenants.

### Recommendations
1. **Do not market or sell Payroll** until `F-PAY-001` through `F-PAY-006` and `F-ATT-015` are resolved and verified.
2. **Minimum Viable Commercial Release (Phase 1–2):**
   - Fix `F-PAY-001` (strict `self`/`team`/`all` scoping on `SalaryStructure`, `Payroll`, `Expense`).
   - Build server-side calculation engine (`F-PAY-002`) consuming `attendance` LOP/overtime (`F-ATT-015`) + configurable PF/ESI/PT/TDS rules, plus server-side PDF payslip & NEFT/CSV bank export.
   - Fix `F-PAY-003`, `F-PAY-004`, `F-PAY-005`, `F-PAY-006` state machine & contract bugs.
3. **Catalog honesty:** Immediately align `seed_workhub_modules.py` and `WORKHUB_ERP_MASTER_USER_MANUAL.md` with actual implemented capabilities until the engine ships.
