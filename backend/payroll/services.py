import datetime
import logging
from django.db import models, transaction
from django.db.models import Q
from django.utils import timezone
from populate_core.registry import BaseService, register_service
from populate_core.response.exceptions import AuthorizationError, ValidationError

logger = logging.getLogger(__name__)


def _require_payroll_feature(context, feature_key: str) -> None:
    from control_plane.licensing import require_feature

    require_feature(context, "payroll", feature_key)


# ============================================================================
# 1. SALARY STRUCTURE SERVICE
# ============================================================================

@register_service("salary_structure")
class SalaryStructureService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True

        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False

        # Defer read, create, update to PolicyEngine (AccessPolicy & ABAC conditions)
        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return Q()

        from populate_core.policy.engine import PolicyEngine
        # Only roles with explicit .all capability see all active salary structures
        if PolicyEngine.has_capability(context, "salary_structure.all"):
            return Q(status=1)

        # Standard employee/manager fallback: only see their own salary structure
        return Q(employee=context.user, status=1)

    def before_create(self, context, data):
        from .models import SalaryStructure

        target_emp_id = data.get("employee") or data.get("employee_id") or data.get("employeeId")
        if not target_emp_id:
            raise ValueError("employee is required.")

        emp_id = target_emp_id if not hasattr(target_emp_id, "id") else target_emp_id.id
        data["employee_id"] = emp_id

        eff_from = data.get("effective_from") or data.get("effectiveFrom")
        if not eff_from:
            raise ValueError("effective_from date is required.")

        data["effective_from"] = eff_from
        data["created_by_id"] = getattr(context.user, "id", None)

        # 1. Lock only the target employee's User row by pk to serialize versioning without table locks
        import threading
        import time
        from contextlib import nullcontext
        from django.contrib.auth import get_user_model
        from django.db import OperationalError, connection

        sqlite_lock_ctx = nullcontext()
        if connection.vendor == "sqlite":
            if not hasattr(SalaryStructureService, "_sqlite_emp_locks"):
                SalaryStructureService._sqlite_emp_locks = {}
                SalaryStructureService._sqlite_meta_lock = threading.Lock()
            with SalaryStructureService._sqlite_meta_lock:
                sqlite_lock_ctx = SalaryStructureService._sqlite_emp_locks.setdefault(emp_id, threading.Lock())

        with sqlite_lock_ctx:
            for attempt in range(10):
                try:
                    with transaction.atomic():
                        User = get_user_model()
                        User.objects.select_for_update().only("id").get(pk=emp_id)

                        # 2. Versioning: Find latest version and increment
                        latest = SalaryStructure.objects.filter(employee_id=emp_id).order_by("-version").first()
                        next_version = (latest.version + 1) if latest else 1
                        if next_version > 1:
                            _require_payroll_feature(context, "salary_versioning")
                        data["version"] = next_version

                        # 3. Close previous open version
                        if latest and latest.effective_to is None:
                            eff_from_date = (
                                datetime.date.fromisoformat(str(eff_from)[:10])
                                if isinstance(eff_from, str)
                                else eff_from
                            )
                            prev_end = eff_from_date - datetime.timedelta(days=1)
                            latest.effective_to = prev_end
                            latest.save()
                    break
                except OperationalError:
                    if attempt == 9:
                        raise
                    time.sleep(0.03 * (attempt + 1))

        data["status"] = 1
        return data

    def before_update(self, context, instance, data):
        # Prevent mutating immutable historical fields
        immutable_fields = ["employee", "employee_id", "version", "effective_from"]
        for f in immutable_fields:
            if f in data and str(data[f]) != str(getattr(instance, f, None)):
                raise ValueError(f"Field '{f}' is immutable once a salary structure version is registered.")
        return data


# ============================================================================
# 2. PAYROLL RUN SERVICE
# ============================================================================

@register_service("payroll_run")
class PayrollRunService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True

        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False

        # Defer execution and access to PolicyEngine (Finance HR AccessPolicy)
        return None

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return Q(status=1)
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "payroll_run.all") or PolicyEngine.has_capability(context, "payroll.all"):
            return Q(status=1)
        return Q(pk__in=[])

    def before_create(self, context, data):
        _require_payroll_feature(context, "payroll_run")
        from .models import PayrollRun

        month = data.get("month")
        year = data.get("year")
        if not month or not year:
            raise ValueError("month and year are required for a payroll run.")

        # Check if completed run already exists for this month/year
        completed_run = PayrollRun.objects.filter(
            month=month,
            year=year,
            run_status__in=["Approved", "Paid"],
            status=1
        ).exists()

        if completed_run:
            raise ValueError(f"A payroll run for {month}/{year} is already Approved/Paid. Subsequent runs are blocked.")

        data["initiated_by_id"] = getattr(context.user, "id", None)
        data["run_status"] = "Draft"
        data["status"] = 1
        return data

    def before_update(self, context, instance, data):
        _require_payroll_feature(context, "payroll_run")
        new_status = data.get("run_status")
        now = timezone.now()

        # Enforce valid state transitions
        valid_transitions = {
            "Draft": ["Processing", "Computed"],
            "Processing": ["Computed", "Draft"],
            "Computed": ["Approved", "Draft"],
            "Approved": ["Paid"],
            "Paid": []
        }

        if new_status and new_status != instance.run_status:
            allowed = valid_transitions.get(instance.run_status, [])
            if new_status not in allowed:
                raise ValueError(f"Invalid state transition from {instance.run_status} to {new_status}.")

            if new_status == "Computed":
                import calendar
                import datetime
                import logging
                from decimal import Decimal
                from .engine import compute_payroll_for_employee, models_q_effective_to
                from .models import Payroll, SalaryStructure

                run_logger = logging.getLogger("payroll.run")
                last_day = calendar.monthrange(int(instance.year), int(instance.month))[1]
                month_start = datetime.date(int(instance.year), int(instance.month), 1)
                month_end = datetime.date(int(instance.year), int(instance.month), last_day)

                emp_ids = list(
                    SalaryStructure.objects.filter(
                        status=1,
                        effective_from__lte=month_end,
                    )
                    .filter(models_q_effective_to(month_start))
                    .values_list("employee_id", flat=True)
                    .distinct()
                )
                total_gross = Decimal("0.00")
                total_net = Decimal("0.00")
                processed = 0
                failed = 0
                for eid in emp_ids:
                    try:
                        calc = compute_payroll_for_employee(eid, instance.month, instance.year, context=context)
                        Payroll.objects.update_or_create(
                            employee_id=eid,
                            month=instance.month,
                            year=instance.year,
                            status=1,
                            defaults={
                                "payroll_run": instance,
                                "salary_structure": calc["salary_structure"],
                                "working_days": calc["working_days"],
                                "present_days": calc["present_days"],
                                "leave_days": calc["leave_days"],
                                "lop_days": calc["lop_days"],
                                "overtime_hours": calc["overtime_hours"],
                                "overtime_pay": calc["overtime_pay"],
                                "earned_breakdown": calc["earned_breakdown"],
                                "deduction_breakdown": calc["deduction_breakdown"],
                                "gross_salary": calc["gross_salary"],
                                "net_salary": calc["net_salary"],
                                "pf_employer_contribution": calc["pf_employer_contribution"],
                                "esi_employer_contribution": calc["esi_employer_contribution"],
                                "payroll_status": "Computed",
                                "processed_by_id": getattr(context.user, "id", None),
                                "processed_at": now,
                            },
                        )
                        total_gross += calc["gross_salary"]
                        total_net += calc["net_salary"]
                        processed += 1
                    except Exception:
                        run_logger.exception(
                            f"Payroll computation failed for employee #{eid} ({instance.month}/{instance.year})."
                        )
                        failed += 1
                data["total_employees"] = len(emp_ids)
                data["processed_count"] = processed
                data["failed_count"] = failed
                data["total_gross"] = total_gross
                data["total_net"] = total_net
            elif new_status == "Approved":
                data["approved_by_id"] = getattr(context.user, "id", None)
                data["approved_at"] = now
            elif new_status == "Paid":
                data["paid_at"] = now

        return data


# ============================================================================
# 3. PAYROLL (INDIVIDUAL PAYSLIP) SERVICE
# ============================================================================

@register_service("payroll")
class PayrollService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True

        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False

        # Defer payroll generation/modification/reading to PolicyEngine
        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return Q()

        from populate_core.policy.engine import PolicyEngine
        # Only roles with explicit .all capability see all payslips
        if PolicyEngine.has_capability(context, "payroll.all"):
            return Q(status=1)

        # Authenticated employees/managers only see their own payslips
        return Q(employee=context.user, status=1)

    def before_create(self, context, data):
        from .models import Payroll

        emp_id = data.get("employee") or data.get("employee_id") or data.get("employeeId")
        month = data.get("month")
        year = data.get("year")

        if not emp_id or not month or not year:
            raise ValueError("employee, month, and year are required.")

        data["employee_id"] = emp_id if not hasattr(emp_id, "id") else emp_id.id
        data["month"] = int(month)
        data["year"] = int(year)

        # Check existing payroll
        existing = Payroll.objects.filter(
            employee_id=data["employee_id"],
            month=data["month"],
            year=data["year"],
            status=1
        ).first()

        if existing and existing.payroll_status in ["Approved", "Paid"]:
            raise ValueError(f"Payroll for employee #{data['employee_id']} for {month}/{year} is already {existing.payroll_status}. Recomputation blocked.")

        from decimal import Decimal
        data["processed_by_id"] = getattr(context.user, "id", None)
        data["processed_at"] = timezone.now()
        # Server is source of truth: never trust client-supplied status or financial totals on create
        data.pop("payrollStatus", None)
        data["payroll_status"] = "Draft"
        data["gross_salary"] = Decimal("0.00")
        data["net_salary"] = Decimal("0.00")
        data["overtime_pay"] = Decimal("0.00")
        data["pf_employer_contribution"] = Decimal("0.00")
        data["esi_employer_contribution"] = Decimal("0.00")
        data["earned_breakdown"] = {}
        data["deduction_breakdown"] = {}
        data["status"] = 1
        return data

    def before_update(self, context, instance, data):
        if instance.payroll_status == "Paid":
            raise ValidationError("Cannot modify or transition a Paid payroll record.")

        # Frozen field protection: once Approved, financial & attendance figures cannot be edited
        if instance.payroll_status in ["Approved", "Paid"]:
            frozen_fields = [
                "gross_salary", "net_salary", "earned_breakdown", "deduction_breakdown",
                "working_days", "present_days", "lop_days", "leave_days",
                "overtime_hours", "overtime_pay",
                "pf_employer_contribution", "esi_employer_contribution",
            ]
            for f in frozen_fields:
                if f in data and str(data[f]) != str(getattr(instance, f, None)):
                    raise ValidationError(f"Field '{f}' is frozen because payroll is already {instance.payroll_status}.")

        valid_transitions = {
            "Draft": ["Processing", "Computed"],
            "Processing": ["Computed"],
            "Computed": ["Approved"],
            "Approved": ["Paid"],
            "Paid": [],
        }
        new_status = data.get("payroll_status")
        if new_status == "Computed" and instance.payroll_status in ("Draft", "Processing"):
            from .engine import compute_payroll_for_employee
            att_override = {
                k: data[k]
                for k in ("working_days", "present_days", "leave_days", "lop_days", "overtime_hours")
                if k in data
            }
            calc = compute_payroll_for_employee(
                instance.employee_id,
                instance.month,
                instance.year,
                attendance_override=att_override or None,
                context=context,
            )
            data["salary_structure"] = calc["salary_structure"]
            data["working_days"] = calc["working_days"]
            data["present_days"] = calc["present_days"]
            data["leave_days"] = calc["leave_days"]
            data["lop_days"] = calc["lop_days"]
            data["overtime_hours"] = calc["overtime_hours"]
            data["overtime_pay"] = calc["overtime_pay"]
            data["earned_breakdown"] = calc["earned_breakdown"]
            data["deduction_breakdown"] = calc["deduction_breakdown"]
            data["gross_salary"] = calc["gross_salary"]
            data["net_salary"] = calc["net_salary"]
            data["pf_employer_contribution"] = calc["pf_employer_contribution"]
            data["esi_employer_contribution"] = calc["esi_employer_contribution"]

        if new_status and new_status != instance.payroll_status:
            allowed = valid_transitions.get(instance.payroll_status, [])
            if new_status not in allowed:
                raise ValidationError(f"Invalid payroll status transition from {instance.payroll_status} to {new_status}.")
            now = timezone.now()
            if new_status == "Approved":
                data["approved_by_id"] = getattr(context.user, "id", None)
                data["approved_at"] = now
                data["frozen_at"] = now
            elif new_status == "Paid":
                data["paid_at"] = now

        return data


# ============================================================================
# 4. EXPENSE SERVICE
# ============================================================================

@register_service("expense")
class ExpenseService(BaseService):
    def check_permission(self, context):
        if context.is_superadmin:
            return True

        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False

        # Employees can submit reimbursement expenses
        if context.action == "create":
            return True

        # Defer approval/reimbursement updates and reads to PolicyEngine
        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return Q()

        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "expense.all"):
            return Q(status=1)

        # Employees see their own expenses; managers/team leads see their direct reports' expenses
        return (
            Q(employee=context.user)
            | Q(employee__professionalInfo__reporting_manager=context.user)
            | Q(employee__professionalInfo__team_lead=context.user)
        ) & Q(status=1)

    def before_create(self, context, data):
        _require_payroll_feature(context, "expense_claims")
        target_emp = data.get("employee") or data.get("employee_id") or data.get("employeeId")

        from populate_core.policy.engine import PolicyEngine
        has_manage = context.is_superadmin or PolicyEngine.has_capability(context, "expense.create")

        if not has_manage or not target_emp:
            emp_pk = context.user.id
        else:
            emp_pk = target_emp if not hasattr(target_emp, "id") else target_emp.id

        data["employee_id"] = emp_pk

        client_id = data.get("client") or data.get("client_id") or data.get("clientId")
        if not client_id:
            raise ValueError("client is required for expense entry.")
        data["client_id"] = client_id if not hasattr(client_id, "id") else client_id.id

        date_val = data.get("date")
        if not date_val:
            raise ValueError("date is required.")

        date_str = str(date_val)[:10]
        data["date"] = date_str
        data["expense_period"] = date_str[:7]  # 'YYYY-MM'

        # Auto-compute day_total from expenses list
        items = list(data.get("expenses") or [])
        total_amt = sum(float(it.get("amount", 0.0)) for it in items)
        data["day_total"] = round(total_amt, 2)
        data["total_expenses"] = len(items)

        data["expense_status"] = "pending"
        data["meta_status"] = "active"
        data["submitted_at"] = timezone.now()
        data["status"] = 1
        return data

    def before_update(self, context, instance, data):
        _require_payroll_feature(context, "expense_claims")
        new_status = data.get("expense_status")

        if new_status and new_status != instance.expense_status:
            now = timezone.now()
            if new_status == "approved":
                data["approved_by_id"] = context.user.id
                data["approved_at"] = now
            elif new_status == "rejected":
                data["rejected_by_id"] = context.user.id
                data["rejected_at"] = now
            elif new_status == "reimbursed":
                data["reimbursed_by_id"] = context.user.id
                data["reimbursed_at"] = now

        # Recompute day_total if expenses list is updated
        if "expenses" in data:
            items = list(data.get("expenses") or [])
            data["day_total"] = round(sum(float(it.get("amount", 0.0)) for it in items), 2)
            data["total_expenses"] = len(items)

        return data
