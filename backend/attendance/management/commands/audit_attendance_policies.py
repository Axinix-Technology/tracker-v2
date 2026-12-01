from django.core.management.base import BaseCommand
from control_plane.registry import CLIENT_BUSINESS_MODULES
from populate_core.models import AccessPolicy
from users.models import Role


class Command(BaseCommand):
    help = "Read-only audit of access_policies rows for all attendance models by role and effective get_policy_scope."

    def handle(self, *args, **options):
        attendance_models = sorted(CLIENT_BUSINESS_MODULES["attendance"])
        roles = list(Role.objects.all().order_by("id"))

        self.stdout.write("=== Attendance AccessPolicy Audit (Read-Only) ===")
        self.stdout.write(f"Roles found: {len(roles)} | Attendance models: {len(attendance_models)}\n")

        for role in roles:
            self.stdout.write(f"Role #{role.id}: {role.name} (is_superadmin={role.is_superadmin})")
            if role.is_superadmin:
                self.stdout.write("  -> Effective scope: ALL (superadmin bypass within subscribed attendance module)\n")
                continue

            policies = {
                p.model_name: p
                for p in AccessPolicy.objects.filter(
                    role_id=role.id, model_name__in=attendance_models, status=1
                )
            }
            for model_name in attendance_models:
                pol = policies.get(model_name)
                if not pol:
                    scope = "DENIED (no active AccessPolicy)"
                    actions = []
                else:
                    actions = pol.actions or []
                    if model_name == "attendance":
                        if "all" in actions or "*" in actions:
                            scope = "all"
                        elif "read" in actions:
                            scope = "self + team (reporting_manager/team_lead)"
                        else:
                            scope = "DENIED (no read action)"
                    else:
                        scope = "policy-evaluated" if actions else "DENIED (empty actions)"
                self.stdout.write(f"  - {model_name:24s} actions={actions} -> scope={scope}")
            self.stdout.write("")
