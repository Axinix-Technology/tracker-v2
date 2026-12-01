# Payroll Module — Role 3: UI/UX Researcher

> **Date:** 2026-12-01  
> **Visual Verification Notice:** No live Payroll screenshots were provided in this session. **Every visual, layout, spacing, and styling observation below is `code-inferred, visually unverified`** until verified against rendered screenshots.  
> **Rule:** Facts, Interpretations, Hypotheses, and Recommendations are explicitly separated. Every important claim carries an evidence tag.

---

## 1. Surface Inventory & Component Map

### Facts (verified in code; layout/visuals are `code-inferred, visually unverified`)
| Surface / Route | File | Primary Role | Key UI Elements (code-inferred) | Evidence |
|---|---|---|---|---|
| Payroll Hub (`/payroll`) | `Frontend/src/pages/payroll/index.jsx` | Admin / Finance / Employee | Tab bar (`Payroll Runs`, `Salary Structures`, `Period Closures`, `My Payslips`) | `[C]` |
| Payroll Runs Tab | `Frontend/src/components/payroll/PayrollRunsTab.jsx` | Payroll Admin | 4 stat cards, run cards with progress bar, in-page `create` / `detail` / `payslip` sub-views | `[C]` |
| Salary Structures Tab | `Frontend/src/components/payroll/SalaryStructuresTab.jsx` | HR / Payroll Admin | Employee structure list, in-page builder form with live `computePreview()` (`₹`), version history | `[C]` |
| Period Closures Tab | `Frontend/src/components/payroll/PeriodClosuresTab.jsx` | Finance (Billing-owned) | Period lock/unlock table (`period_closures`, belongs to `billing` module) | `[C]` |
| My Payslips Tab | `Frontend/src/components/payroll/MyPayslipsTab.jsx` | All Employees | 4-year selector pills, payslip list, inline `ProfessionalPayslipVoucher` | `[C]` |
| Payroll Dashboard (`/payroll/dashboard`) | `Frontend/src/pages/payroll/dashboard.jsx` | Finance / Exec | `MonthNavigator`, `StatCard`s, department totals, status counts (`INR`) | `[C]` |
| Payslip Detail (`/payroll/payslip/:id`) | `Frontend/src/pages/payroll/payslip/[id].jsx` | Employee / Admin | Standalone payslip header band (`purple-600` to `indigo-600`), earnings & deductions breakdown (`INR`) | `[C]` |
| Travel Expenses (`/payroll/travel-expenses`) | `Frontend/src/pages/payroll/travel-expenses/index.jsx` | Employee / Approver | Legacy `axiosInstance` + `useUserRole` + `TableGenerator` + `My` / `Pending` tabs | `[C]` |
| Mobile Payroll (`payroll_page.dart`) | `tracker_mobile/lib/pages/payroll/payroll_page.dart` | Mobile Employee | `ListView.builder` of payslip cards with `ShimmerLoading` & Hive `cached_payslips` | `[C]` |

---

## 2. UX Findings & Contract Bugs Observed in UI Code

### Facts
1. **Broken status field & enum on Mobile & Web (`F-PAY-006`):**
   - `tracker_mobile/lib/pages/payroll/payroll_page.dart:65-67, 123` queries `'status': {'$in': ['Processed', 'Approved', 'Paid']}` and reads `pay['status']` `[C]`.
   - `Frontend/src/pages/payroll/dashboard.jsx:66` aggregates `statusCounts[p.status]` `[C]`.
   - `dashboard.jsx:25`, `payslip/[id].jsx:20`, `MyPayslipsTab.jsx:21`, and `payroll_page.dart:66` reference `"Processed"`, whereas backend `PayrollRun.RUN_STATUS_CHOICES` (`backend/payroll/models.py:96-102`) uses `"Computed"` (and `status` on both `Payroll` and `PayrollRun` is `SmallIntegerField(default=1)` for soft-delete, while workflow state is `payroll_status` / `run_status`) `[C]`.
2. **In-page sub-views lose URL state (`code-inferred, visually unverified`):**
   - `PayrollRunsTab.jsx:122-160` and `SalaryStructuresTab.jsx:96` switch views via React `useState("list" | "create" | "detail" | "payslip")` rather than URL routes/query params, so browser Refresh or Back returns the user to the default tab `[C]`.
3. **Duplicate Payslip Viewer Implementations (`code-inferred, visually unverified`):**
   - `MyPayslipsTab.jsx:67` and `PayrollRunsTab.jsx:160` render `ProfessionalPayslipVoucher`, while `Frontend/src/pages/payroll/payslip/[id].jsx` implements a second, separate payslip layout `[C]`.
4. **Inconsistent Legacy Pattern in Travel Expenses (`code-inferred, visually unverified`):**
   - `travel-expenses/index.jsx:4-8, 55, 79` uses `useUserRole()` (`policies.expenses?.update`), `axiosInstance`, and `TableGenerator`, whereas the rest of `/payroll/*` uses `useCapability()` and `PayrollService` `[C]`.
5. **Client-heavy Dashboard Aggregation:**
   - `dashboard.jsx:44-48` fetches up to `limit: 5000` `payrolls` records and computes `totalGross`, `totalNet`, `totalDeductions`, `totalOvertime`, and `deptTotals` in client `useMemo` `[C]`.
6. **Hardcoded INR Currency:**
   - `dashboard.jsx:19`, `payslip/[id].jsx:14`, and `SalaryStructuresTab.jsx:25-32` hardcode `INR` / `₹` `[C]`.

### Interpretation
- **Mobile Payslips is non-functional (`F-PAY-006`):** Filtering `payrolls` by `status IN ['Processed', 'Approved', 'Paid']` against a backend where `status` is `1` (integer soft-delete flag) returns an empty list, so employees on mobile see the empty state even when payslips exist `[C]`.
- **Dashboard status breakdown is broken (`F-PAY-006`):** `statusCounts[p.status]` groups all payslips under key `"1"` instead of `"Draft"`/`"Computed"`/`"Approved"`/`"Paid"` `[C]`.
- **Standalone Payroll UX breaks on tab switch (`F-PAY-004`):** Clicking `Period Closures` inside `/payroll` triggers `period_closures` (`billing` module) and fails with `403 MODULE_NOT_SUBSCRIBED` for standalone Payroll tenants `[C]`.

---

## 3. Usability Evaluation (Heuristic Summary — `code-inferred, visually unverified`)

| Heuristic | Assessment (`code-inferred, visually unverified`) | Evidence |
|---|---|---|
| **Visibility of system status** | **Poor:** `PayrollRunsTab` checks `r.status` (`1`) instead of `r.runStatus`, hiding `Processing`/`Computed`/`Paid` counts and action buttons (`F-PAY-005`); `dashboard.jsx` groups by `p.status` (`1`) (`F-PAY-006`). | `[C]` |
| **Match between system & real world** | **Mixed:** Indian payroll terms (`Basic`, `HRA`, `₹`, `INR`) are consistent, but `Period Closures` (`billing`) is misplaced inside Payroll (`F-PAY-004`). | `[C]` |
| **User control & freedom** | **Poor:** In-page `useState` view switching in `PayrollRunsTab` and `SalaryStructuresTab` breaks browser Back/Refresh. | `[C]` |
| **Consistency & standards** | **Poor:** Two payslip viewers (`ProfessionalPayslipVoucher` vs `payslip/[id].jsx`); `"Processed"` vs `"Computed"` enum drift; legacy `useUserRole` in `travel-expenses/index.jsx` vs `useCapability` elsewhere. | `[C]` |
| **Error prevention** | **Poor:** `SalaryStructuresTab` previews net pay client-side, creating false confidence that the server will compute/enforce the same figures (`F-PAY-002`). | `[C]` |

---

## 4. New Findings Raised by Role 3

- **`F-PAY-006` (P1 — Contract bug):** `tracker_mobile/lib/pages/payroll/payroll_page.dart:65-67, 123` and `Frontend/src/pages/payroll/dashboard.jsx:66` read/filter `Payroll.status` (the `SmallIntegerField(default=1)` soft-delete flag) instead of `payroll_status`, and web/mobile UIs check `"Processed"` instead of `"Computed"`, causing mobile payslips to return empty and web dashboard status counts to group under `"1"` `[C]`.

---

## 5. Recommendations

1. **Fix `Payroll` & `PayrollRun` status field contracts (`F-PAY-005`, `F-PAY-006`):** Standardize both backend serializer output and web/mobile consumers on `runStatus`/`payrollStatus` (and `"Computed"`), removing `"Processed"` drift.
2. **Consolidate Payslip UI:** Route `/payroll/payslip/:id` and `MyPayslipsTab` / `PayrollRunsTab` through one shared `ProfessionalPayslipVoucher` component.
3. **Remove `PeriodClosuresTab` from Payroll (`F-PAY-004`)** or gate it strictly behind `billing` module subscription.
4. **Move Dashboard totals to server-side aggregation** instead of fetching `limit: 5000` records to the browser.
5. **Collect live Payroll screenshots** across all 4 tabs, `/payroll/dashboard`, `/payroll/travel-expenses`, and mobile `payroll_page.dart` before any UI polish pass.
