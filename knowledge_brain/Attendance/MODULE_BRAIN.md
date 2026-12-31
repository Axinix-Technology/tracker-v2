# Attendance Module Brain

## Overview
This module governs daily attendance tracking, shift scheduling, punctuality rules, overtime derivation, leave transactions, regularizations, and immutable policy snapshotting.

## Core Architectural Invariant
**Strict Policy-Driven Execution**: Zero hardcoded business thresholds (hours, grace periods, OT caps, LOP multipliers) exist in business handlers. If no valid policy or shift is resolved for an employee on a target date, the engine fails explicitly with `ATTENDANCE_POLICY_REQUIRED` rather than manufacturing fallback values.

### Resolution Precedence
```
AttendancePolicy → Shift → GeneralSettings → REJECT
```

## Backend Models
| Model | Node.js File | Django Model (`backend_django/attendance/models.py`) | MySQL Table | Key Fields | Notes |
|---|---|---|---|---|---|
| `Attendance` | `Attendance.js` | `Attendance` | `attendances` | `employee`, `date`, `check_in`, `check_out`, `work_hours`, `overtime_hours`, `status` | Daily tracking; synced automatically on approved leaves/WFH. |
| `AttendancePolicy` | `AttendancePolicy.js` | `AttendancePolicy` | `attendance_policies` | `name`, `grace_period_mins`, `half_day_threshold_hours`, `full_day_threshold_hours`, `auto_checkout_enabled`, `require_selfie_on_punch`, `block_mock_gps`, `max_optional_holidays` | Policy-driven thresholds, auto-checkout, selfie/mock-GPS guards, and floating holiday quota. |
| `HolidaySelection` | — | `HolidaySelection` | `holiday_selections` | `employeeId`, `holidayId`, `year`, `status` | Employee selections for `is_optional` floating holidays. |
| `OvertimeRequest` | — | `OvertimeRequest` | `overtime_requests` | `employeeId`, `attendanceId`, `date`, `overtime_hours`, `status` | Overtime approval workflow. |
| `ShiftSwapRequest` | — | `ShiftSwapRequest` | `shift_swap_requests` | `employeeId`, `targetEmployeeId`, `swap_date`, `requesterShiftId`, `targetShiftId`, `status` | Employee shift swap requests; creates date-bounded `ShiftAssignment` swaps on approval. |
| `Shift` | `Shift.js` | `Shift` | `shifts` | `name`, `start_time`, `end_time`, `grace_period_mins`, `is_active` | Work windows and scheduled hours. |
| `ShiftAssignment` | `Shift.js` | `ShiftAssignment` | `shift_assignments` | `employeeId`, `shiftId`, `start_date`, `end_date`, `is_active` | Date-ranged employee shift allocation. |
| `ShiftRotation` | — | `ShiftRotation` | `shift_rotations` | `name`, `shift_sequence`, `interval_days`, `start_date`, `department`, `employee_ids`, `is_active` | Rotational auto-roster pattern rules. |
| `LeaveType` | `LeaveTypes.js` | `LeaveType` | `leave_types` | `name`, `max_days_per_month`, `max_days_per_year`, `carry_forward`, `requires_approval` | Master leave categories. |
| `LeavePolicy` | `LeavePolicy.js` | `LeavePolicy` | `leave_policies` | `name`, `leaves_config`, `applicable_roles`, `applicable_departments`, `effective_from` | Policy allocations. |
| `Leave` | `Leave.js` | `Leave` | `leaves` | `employeeId`, `leaveTypeId`, `startDate`, `endDate`, `totalDays`, `status`, `approvals` | Leave requests; automatic date calculation & ledger debit on approval. |
| `LeaveTransaction` | `LeaveTransaction.js` | `LeaveTransaction` | `leave_transactions` | `employeeId`, `leaveTypeId`, `type`, `quantity`, `sourceId`, `expiryDate` | Immutable credit/debit audit ledger. |
| `Regularization` | `Regularization.js` | `Regularization` | `regularizations` | `employeeId`, `attendanceId`, `requestedCheckIn`, `requestedCheckOut`, `status` | Clock correction workflow; updates `Attendance` upon approval. |
| `WFHRequest` | `WFHRequest.js` | `WFHRequest` | `wfh_requests` | `employeeId`, `startDate`, `endDate`, `status`, `reason` | Work-from-home requests; syncs `Attendance.status` to WFH. |
| `CompOffRequest` | `CompOffRequest.js` | `CompOffRequest` | `comp_off_requests` | `employeeId`, `workedDate`, `hoursWorked`, `status`, `expiryDate` | Compensatory off claims; issues 90-day credit transaction. |
| `AttendanceLock` | — | `AttendanceLock` | `attendance_locks` | `tenant_id`, `start_date`, `end_date`, `department`, `is_active`, `locked_by`, `unlocked_by` | Freeze periods blocking all attendance, punch, leave, regularization, WFH, comp-off, permission, holiday, policy, and shift assignment mutations. |

## Axinix-Core Service Hooks (`backend_django/attendance/services.py`)
- **`LeaveService`**:
  - `before_create`: Validates date bounds, checks for overlapping active leaves for the same employee, enforces policy-driven **Sandwich Rule** (`LeavePolicy.sandwich_rule_enabled`) when week-offs/holidays fall between working leave days (`sandwichDays`), and automatically computes `totalDays`.
  - `after_update`: When status changes to `Approved`, records `LEAVE_DEBIT` in `LeaveTransaction` and marks `Attendance` as `On Leave` across date span.
- **`RegularizationService`**:
  - `before_create`: Rejects duplicate pending requests for the same attendance record.
  - `after_update`: When approved, atomically updates `Attendance.check_in` and `Attendance.check_out`.
- **`CompOffService`**:
  - `after_update`: When approved, credits `LeaveTransaction` with a 90-day expiry.
- **`WFHService`**:
  - `after_update`: When approved, updates `Attendance.status` to `Work From Home`.
- **`AttendanceLockService`**:
  - `before_create` / `before_update` / `before_delete`: HR-admin only (`is_superadmin`, `attendance.all`, or `attendance_lock.manage`); enforces overlap checks, immutable dates/department/status, strict boolean `is_active` unlock with `unlocked_by`/`unlocked_at` audit fields, and tenant isolation.
  - `_assert_attendance_unlocked`: Enforced across `AttendanceService`, `AttendancePunchService`, `BiometricPunchAPIView` (HTTP 423, with overnight lookback evaluated against yesterday's lock first), `LeaveService`, `RegularizationService`, `CompOffService`, `WFHService`, `PermissionTransactionService`, `PermissionBalanceService`, `ShiftAssignmentService`, `PolicyAssignmentService`, and `HolidayService`.

## Dynamic API Usage
| File | Method | URL | Target Model |
|---|---|---|---|
| `index.jsx` | GET/POST/PUT | `/populate/:action/attendances`, `/populate/read/shift_assignments`, `/populate/read/holidays` | `attendances`, `shift_assignments`, `holidays` |
| `MyShiftHolidaysView.jsx` | POST | `/populate/read/shift_assignments`, `/populate/read/attendance_policies`, `/populate/read/holidays` | `shift_assignments`, `attendance_policies`, `holidays` (`?tab=schedule` inside `index.jsx`) |
| `leaves/calendar.jsx` | POST/PUT | `/populate/read/employees`, `/populate/read/leaves`, `/populate/read/holidays`, `/populate/read/leave_types`, `/populate/update/leaves/:id` | `3.2.2 Team Calendar`: pure team availability month grid (`Approved` solid teal + `Pending` dashed-amber pills), `Pending / Low Coverage Only` filter, URL state, and `DayCoverageDrawer.jsx` (`< Prev \| Next >`, `"If approved: X/Y available"`, 1-click Approve/Reject) |
| `leave-regularization.jsx` | POST | `/populate/:action/leaves`, `/populate/:action/regularizations` | `leaves`, `regularizations` |
| `pending-approvals.jsx` | GET/PUT | `/populate/read/leaves`, `/populate/read/regularizations`, `/populate/read/wfh_requests`, `/populate/read/comp_off_requests`, `/populate/update/:model/:id` | `3.2.3 Pending Approvals`: URL-backed `Pending` / `Resolved` tabs, `Select clean` bulk-approve (excluding flagged/self requests), quick rejection chips, and self-approval guard |
| `shift-roster.jsx` | POST/PUT | `/populate/read/employees`, `/populate/read/shifts`, `/populate/read/shift_assignments`, `/populate/read/attendances`, `/populate/read/attendance_locks`, `/populate/read/leaves`, `/populate/read/attendance_policies`, `/populate/read/holidays`, `/populate/:action/shift_assignments` | `3.2.4 Shift Roster`: frozen Employee + Mon–Sun grid, inline Quick Shift Popover (assign/split/unassign), locked past/payroll-frozen days, read-only `Approved Leave` pills, `<11h` rest-gap collision warning, row-hover `Fill Mon–Fri`, `Copy Previous Week`, `BulkShiftAssignModal` (`Fill Unassigned only` default), and `0 shifts configured` empty state (`shiftRosterHelpers.js`) |
| `reports.jsx` | POST | `/populate/read/employees`, `/populate/read/branches`, `/populate/read/shifts`, `/populate/read/shift_assignments`, `/populate/read/attendances`, `/populate/read/attendance_locks`, `/populate/read/overtime_requests`, `/populate/read/leaves`, `/populate/read/attendance_policies`, `/populate/read/holidays` | `3.1.13` / `3.2.5 Attendance Reports`: persistent URL-backed Filter Bar (Month, Branch, Dept, Shift, Search), `Provisional — Period Unlocked` / `Locked for Payroll` banner, 4 monochromatic KPI cards, 4 views (`Monthly Matrix` with frozen left Employee + frozen right `P / L / A / OT` + `W1–W5` jump, `Late & Early Exit`, `Overtime` splitting Approved/Pending/Unapproved OT, `Leave & Absence` with `Sandwich Days`), Print compliance header, CSV export, and real-viewport Portal Per-Day Detail Drawer (`attendanceReportsHelpers.js`) |
| `master-data/employees/index.jsx` & `form.jsx` | POST/DELETE | `/populate/read/employees`, `/populate/read/branches`, `/populate/read/shifts`, `/populate/read/shift_assignments`, `/populate/read/attendance_policies`, `/populate/read/policy_assignments`, `/populate/create/shift_assignments`, `/populate/create/policy_assignments` | `3.1.2 Employee Master`: module-gated Attendance slot (`useModuleAccess`), Setup Gap bar (`Show gaps only`), 1-step inline `Assign Shift & Policy` Portal modal, `BulkShiftAssignModal` multi-select action, Reporting Manager delete guard, and `Work Branch & Timezone` field (`employeeForm.js`, `configs/employees.jsx`) |
| `OrgUnitsView.jsx` (`departments`, `designations`, `branches`) | POST/PUT/DELETE | `/populate/read/departments`, `/populate/read/designations`, `/populate/read/branches`, `/populate/read/employees`, `/populate/:action/:model` | `3.1.3 Organization Units`: unified 3-tab `SlidingTabs` (`Departments` \| `Designations` \| module-gated `Branches` with Time Zone), clickable `Active Employees` counts, Archive/Delete guard, and real-viewport Portal CRUD modal |
| `settings/roles.jsx` (`master-data/roles/index.jsx`, `settings/role-permissions.jsx`) | POST/PUT/DELETE | `/populate/read/roles`, `/populate/read/capabilities`, `/populate/read/access_policies`, `/populate/create/roles`, `/populate/update/roles/:id`, `/populate/bulk-upsert/access_policies`, `/populate/delete/roles/:id` | `3.1.4 Roles & Permissions`: single unified Deep Forest Teal business-module configurator (`Own Only`, `Direct Reports`, `Branch`, `All Company`), role search, `Copy Permissions From` starter/role, `Expand / Collapse All` accordions with `View` dependency guard, `Unsaved Changes` switch guard, `Delete Role` / reassign guard, and canonical `model_name` + `forbidden_access` persistence |
| `master-data/shifts/index.jsx` (`ShiftEditorModal.jsx`) | POST/PUT/DELETE | `/populate/read/shifts`, `/populate/read/shift_assignments`, `/populate/create/shifts`, `/populate/update/shifts/:id`, `/populate/delete/shifts/:id` | `3.1.5 Shift Master`: Deep Forest Teal table with `Overnight` badge, timing, duration, grace, clickable `Assigned` counts, starter templates on empty state, delete guard, and `ShiftEditorModal` with Live Schedule Preview (`8h 00m · Ends next day ...`) + `Affects N assigned employees` edit notice |
| `attendance/policies/index.jsx`, `attendance/locks.jsx`, `master-data/attendance-policies/index.jsx` | POST/PUT/DELETE | `/populate/read/attendance_policies`, `/populate/read/policy_assignments`, `/populate/read/attendance_locks`, `/populate/:action/attendance_policies` | `3.1.6 Attendance Policy` & `3.1.12 Attendance Locks`: separated `AttendanceLocksPanel` to `/attendance/locks`, added `overtime_enabled` / `overtime_multiplier` / `late_permission_offset_enabled` / `week_off_days` controls, clickable `Assigned` counts, preset overwrite confirmation, and last-active/assigned delete & deactivate guards |

## Planned Policy & Schema Extensions (Verified Gaps for HR Master Pages `3.1.6` & `3.1.7`)
- **Emergency Leave (`LeaveType` / `LeavePolicy`):** Currently `LeaveType` and `LeavePolicy` have no `is_emergency`, `allow_negative_balance`, or `allow_open_ended_return` flags, and `Leave.endDate` is non-null. Add configurable Emergency Leave flags in `LeaveType` / `LeavePolicy` before enabling the Emergency Leave / `Return TBD` option on `leave-regularization.jsx`.
- **Comp-Off Expiry & Encashment (`AttendancePolicy` / `CompOff`):** Add configurable policy options for auto-crediting Comp-Off on holiday/week-off work, claim window (`comp_off_claim_window_days`), expiry deadline (`days`), and unused Comp-Off encashment (`per_day_salary` vs `dismiss`).
- **Monthly Regularization Cap (`AttendancePolicy`):** Add `max_regularizations_per_month` to `AttendancePolicy` + `RegularizationService.before_create` if an org-configurable monthly limit is required.
- **3.1.7 Leave Policy (`LeavePolicyWorkspace`, `LeaveRolloverRun`):**
  - Unified 2-tab workspace ([LeavePolicyWorkspace.jsx](file:///d:/Axinix%20Projects/tracker-v2/Frontend/src/components/Attendance/LeavePolicyWorkspace.jsx)) shared across `/master-data/leave-policies` and `/master-data/leave-types` (`SlidingTabs`, `<nav aria-label="Breadcrumb">`, Light/Dark Deep Forest Teal).
  - [LeavePolicyDrawer.jsx](file:///d:/Axinix%20Projects/tracker-v2/Frontend/src/components/Attendance/LeavePolicyDrawer.jsx) & [LeaveTypeModal.jsx](file:///d:/Axinix%20Projects/tracker-v2/Frontend/src/components/Attendance/LeaveTypeModal.jsx) enforce inline quota math (`Monthly Cap <= Annual Quota`, `Carry-Forward Cap <= Annual Quota`, `Max Continuous Days <= Annual Quota`), `None (0)` vs `Unlimited` clarity, inline `+ Create Leave Type`, and Sandwich Rule toggle.
  - `LeaveTypeService.before_delete` (`backend/attendance/services.py`) blocks deleting Leave Types referenced by active `LeavePolicy` records or active `Leave` requests (`metaStatus=1`).
  - Year-End Carry-Forward Rollover: `LeaveRolloverRun` (`attendance.0015_leaverolloverrun`), `execute_leave_rollover` + `LeaveRolloverService`, `rollover_leave_balances` management command, and [LeaveRolloverModal.jsx](file:///d:/Axinix%20Projects/tracker-v2/Frontend/src/components/Attendance/LeaveRolloverModal.jsx) provide idempotent dry-run previews and `carry_forward` `LeaveTransaction` posting.
