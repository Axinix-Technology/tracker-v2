from django.core.management.base import BaseCommand
from populate_core.models import AccessPolicy
from users.models import Role


PAYROLL_MODEL_GROUPS = [
    ("salary_structure", ["salary_structure", "salary_structures", "salarystructure"]),
    ("payroll_run", ["payroll_run", "payroll_runs", "payrollrun"]),
    ("payroll", ["payroll", "payrolls", "payslip", "payslips"]),
    ("expense", ["expense", "expenses"]),
]


class Command(BaseCommand):
    help = "Read-only audit of access_policies rows for all payroll models by role and effective get_policy_scope."

    def handle(self, *args, **options):
        roles = list(Role.objects.all().order_by("id"))
        all_names = [alias for _, aliases in PAYROLL_MODEL_GROUPS for alias in aliases]

        self.stdout.write("=== Payroll AccessPolicy Audit (Read-Only) ===")
        self.stdout.write(f"Roles found: {len(roles)} | Payroll models: {len(PAYROLL_MODEL_GROUPS)}\n")

        for role in roles:
            self.stdout.write(f"Role #{role.id}: {role.name} (is_superadmin={role.is_superadmin})")
            if role.is_superadmin:
                self.stdout.write("  -> Effective scope: ALL (superadmin bypass within subscribed payroll module)\n")
                continue

            policies = {
                p.model_name: p
                for p in AccessPolicy.objects.filter(
                    role_id=role.id, model_name__in=all_names, status=1
                )
            }
            for canonical, aliases in PAYROLL_MODEL_GROUPS:
                pol = next((policies[a] for a in aliases if a in policies), None)
                if not pol:
                    scope = "DENIED (no active AccessPolicy)"
                    actions = []
                    matched_name = canonical
                else:
                    matched_name = pol.model_name
                    actions = pol.actions or []
                    if "all" in actions or "*" in actions:
                        scope = "all"
                    elif "read" in actions:
                        if canonical == "expense":
                            scope = "self + team (reporting_manager/team_lead)"
                        elif canonical == "payroll_run":
                            scope = "all (org-level batch run; restrict via AccessPolicy)"
                        else:
                            scope = "self only (never team)"
                    else:
                        scope = "DENIED (no read action)"
                self.stdout.write(f"  - {matched_name:24s} actions={actions} -> scope={scope}")
            self.stdout.write("")
