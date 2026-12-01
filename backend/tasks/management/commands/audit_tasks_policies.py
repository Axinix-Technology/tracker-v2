from django.core.management.base import BaseCommand
from populate_core.models import AccessPolicy
from users.models import Role


TASKS_MODEL_GROUPS = [
    ("task", ["task", "tasks"]),
    ("sprint", ["sprint", "sprints"]),
    ("daily_activity", ["daily_activity", "daily_activities", "dailyactivity"]),
    ("time_tracker_session", ["time_tracker_session", "time_tracker_sessions", "timetrackersession"]),
    ("todo", ["todo", "todos"]),
    ("comments_thread", ["comments_thread", "comments_threads", "commentsthread"]),
    ("employee_task_queue", ["employee_task_queue", "employee_task_queues", "employeetaskqueue"]),
    ("employee_task_queue_request", ["employee_task_queue_request", "employee_task_queue_requests", "employeetaskqueuerequest"]),
    ("task_type", ["task_type", "task_types", "tasktypes"]),
    ("milestone", ["milestone", "milestones"]),
]


class Command(BaseCommand):
    help = "Read-only audit of access_policies rows for all tasks models by role and effective get_policy_scope."

    def handle(self, *args, **options):
        roles = list(Role.objects.all().order_by("id"))
        all_names = [alias for _, aliases in TASKS_MODEL_GROUPS for alias in aliases]

        self.stdout.write("=== Tasks AccessPolicy Audit (Read-Only) ===")
        self.stdout.write(f"Roles found: {len(roles)} | Tasks models: {len(TASKS_MODEL_GROUPS)}\n")

        daily_read_roles = []
        for role in roles:
            self.stdout.write(f"Role #{role.id}: {role.name} (is_superadmin={role.is_superadmin})")
            if role.is_superadmin:
                self.stdout.write("  -> Effective scope: ALL (superadmin bypass; todo remains owner-only on single-item/write)\n")
                continue

            policies = {
                p.model_name: p
                for p in AccessPolicy.objects.filter(
                    role_id=role.id, model_name__in=all_names, status=1
                )
            }
            for canonical, aliases in TASKS_MODEL_GROUPS:
                pol = next((policies[a] for a in aliases if a in policies), None)
                if not pol:
                    scope = "DENIED (no active AccessPolicy)"
                    actions = []
                    matched_name = canonical
                else:
                    matched_name = pol.model_name
                    actions = pol.actions or []
                    has_all = "all" in actions or "*" in actions
                    has_read = "read" in actions or has_all
                    if not has_read:
                        scope = "DENIED (no read action)"
                    elif canonical == "todo":
                        scope = "self only (owner-only for everyone)"
                    elif canonical == "time_tracker_session":
                        scope = "all" if has_all else "self only (rate/cost hidden)"
                    elif canonical in ("task", "comments_thread"):
                        scope = "all" if has_all else "self + followers + direct-report team"
                    elif canonical in ("employee_task_queue", "employee_task_queue_request"):
                        scope = "all" if has_all else "self + direct-report team"
                    elif canonical == "daily_activity":
                        if has_all:
                            scope = "all"
                        else:
                            scope = "self + assigned + direct-report team"
                            daily_read_roles.append(f"Role #{role.id} ({role.name})")
                    else:
                        scope = "all (master/planning data)"
                self.stdout.write(f"  - {matched_name:28s} actions={actions} -> scope={scope}")
            self.stdout.write("")

        if daily_read_roles:
            self.stdout.write("DEPLOY BLOCKER CHECK (daily_activity.read -> daily_activity.all):")
            for r in daily_read_roles:
                self.stdout.write(f"  ! {r} has daily_activity.read without .all; add 'all' ONLY if org-wide daily_activity visibility is intended.")
        else:
            self.stdout.write("DEPLOY BLOCKER CHECK: No non-superadmin roles hold daily_activity.read without .all in this DB.")
