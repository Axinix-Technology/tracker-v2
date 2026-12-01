import datetime
import threading
from decimal import Decimal
from django.db import close_old_connections
from django.test import TestCase, TransactionTestCase
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from tasks.models import Task, TimeTrackerSession
from payroll.models import SalaryStructure
from control_plane.licensing import ensure_test_tenant_and_license
from populate_core.models import AccessPolicy
from users.models import Role

User = get_user_model()


class TasksIntegrityP1TestCase(TestCase):
    """Reproduces and verifies F-TASK-003: ancestor cycle walk, timer server timestamps/rates, and field hiding."""

    def setUp(self):
        self.role_emp, _ = Role.objects.get_or_create(
            name="TaskP1Emp", defaults={"is_superadmin": False, "status": 1}
        )
        for model_name in ("task", "time_tracker_session"):
            AccessPolicy.objects.update_or_create(
                role_id=self.role_emp.id,
                model_name=model_name,
                defaults={"actions": ["read", "create", "update", "delete"], "conditions": {}, "status": 1},
            )
        self.emp = User.objects.create_user(
            username="tsk_p1_emp", email="tsk_p1_emp@acme.test", password="Pass@123", role=self.role_emp
        )
        ensure_test_tenant_and_license(
            tenant_id="acme-tasks-p1",
            enabled_modules=["tasks", "payroll"],
            users=[self.emp],
        )
        SalaryStructure.objects.create(
            employee=self.emp,
            ctc=Decimal("1920000.00"),  # 1920000 / (12 * 160) = 1000.00/hr
            effective_from=datetime.date(2026, 1, 1),
        )

    def _client(self):
        c = APIClient()
        c.force_authenticate(user=self.emp)
        self.emp.tenant_id = "acme-tasks-p1"
        return c

    def test_parent_task_multi_hop_cycle_rejected(self):
        a = Task.objects.create(title="A", task_key="AXN-801", assigneeId=self.emp, createdBy=self.emp)
        b = Task.objects.create(title="B", task_key="AXN-802", parentTask=a, assigneeId=self.emp, createdBy=self.emp)
        c_task = Task.objects.create(title="C", task_key="AXN-803", parentTask=b, assigneeId=self.emp, createdBy=self.emp)

        client = self._client()
        # Setting A.parentTask = C creates A -> B -> C -> A cycle
        res = client.put(
            f"/api/populate/update/tasks/{a.id}",
            {"parentTask_id": c_task.id},
            format="json",
            HTTP_X_TENANT_ID="acme-tasks-p1",
        )
        self.assertEqual(res.status_code, 400)
        a.refresh_from_db()
        self.assertIsNone(a.parentTask_id)

    def test_time_tracker_ignores_client_start_time_and_rate_and_hides_cost_from_non_approver(self):
        t = Task.objects.create(title="Timer Task", task_key="AXN-804", assigneeId=self.emp, createdBy=self.emp)
        client = self._client()
        fake_start = "2020-01-01T00:00:00Z"
        before = timezone.now()
        res = client.post(
            "/api/populate/create/time_tracker_sessions",
            {"taskId": t.id, "userId": self.emp.id, "startTime": fake_start, "employeeHourlyRate": 99999.0},
            format="json",
            HTTP_X_TENANT_ID="acme-tasks-p1",
        )
        self.assertIn(res.status_code, (200, 201), f"Timer create failed: {res.data}")
        sess = TimeTrackerSession.objects.get(taskId=t, userId=self.emp)
        self.assertGreaterEqual(sess.startTime, before - datetime.timedelta(seconds=5))
        self.assertEqual(round(sess.employeeHourlyRate, 2), 1000.0)

        # Non-approver read must not expose employeeHourlyRate or productionCost
        res_read = client.post(
            "/api/populate/read/time_tracker_sessions",
            {"filter": {"id": sess.id}},
            format="json",
            HTTP_X_TENANT_ID="acme-tasks-p1",
        )
        self.assertEqual(res_read.status_code, 200)
        row = res_read.data["data"][0]
        self.assertNotIn("employeeHourlyRate", row)
        self.assertNotIn("productionCost", row)

    def test_tenant_task_key_prefix_validation_and_non_rewrite(self):
        from django.core.exceptions import ValidationError as DjangoValidationError
        from control_plane.models import Tenant

        t_obj = Tenant.objects.get(tenant_id="acme-tasks-p1")
        self.assertEqual(t_obj.task_key_prefix, "AXN")

        # Invalid prefix rejected by model validator
        t_obj.task_key_prefix = "bad-prefix!"
        with self.assertRaises(DjangoValidationError):
            t_obj.clean_fields(exclude=["settings"])

        # Valid prefix update does not rewrite existing keys
        existing = Task.objects.create(tenant_id="acme-tasks-p1", title="Old Key", task_key="AXN-10", createdBy=self.emp)
        t_obj.task_key_prefix = "WRK"
        t_obj.clean_fields(exclude=["settings"])
        t_obj.save()

        client = self._client()
        res = client.post(
            "/api/populate/create/tasks",
            {"title": "New Prefix Task"},
            format="json",
            HTTP_X_TENANT_ID="acme-tasks-p1",
        )
        self.assertIn(res.status_code, (200, 201))
        self.assertEqual(res.data["data"]["task_key"], "WRK-11")
        existing.refresh_from_db()
        self.assertEqual(existing.task_key, "AXN-10")

    def test_tasks_only_tenant_loads_all_tasks_models_with_zero_403s_and_registry_models_exist(self):
        from control_plane.licensing import LicenseEnforcement
        from control_plane.models import Tenant, UserLogin
        from control_plane.registry import CLIENT_BUSINESS_MODULES
        from populate_core.registry import ModelRegistry

        # 1. Registry-vs-models consistency check
        for model_name in CLIENT_BUSINESS_MODULES["tasks"]:
            meta = ModelRegistry.get(model_name)
            self.assertIsNotNone(meta, f"Model '{model_name}' in CLIENT_BUSINESS_MODULES['tasks'] is not registered!")

        # 2. Tasks-only tenant can read every Tasks model with zero 403 MODULE_NOT_SUBSCRIBED
        role_all, _ = Role.objects.get_or_create(name="TasksOnlyAll", defaults={"is_superadmin": False, "status": 1})
        for model_name in CLIENT_BUSINESS_MODULES["tasks"]:
            AccessPolicy.objects.update_or_create(
                role_id=role_all.id,
                model_name=model_name,
                defaults={"actions": ["read", "create", "update", "delete", "all"], "conditions": {}, "status": 1},
            )
        user_only = User.objects.create_user(
            username="tsk_only_u", email="tsk_only_u@acme.test", password="Pass@123", role=role_all
        )
        tenant, _ = Tenant.objects.update_or_create(
            tenant_id="tasks-only-co",
            defaults={
                "name": "Tasks Only Co",
                "subdomain": "tasks-only-co",
                "database_name": "tracker_tasks_only_co",
                "plan": "Standard",
                "status": "Active",
                "enabled_modules": ["tasks"],
            },
        )
        LicenseEnforcement.issue_license(
            tenant=tenant, plan="Standard", seat_limit=50, enabled_modules=["tasks"], actor="TestSetup"
        )
        UserLogin.objects.update_or_create(
            email=user_only.email,
            defaults={"tenant": tenant, "user_id": user_only.id, "is_superadmin": False},
        )

        c = APIClient()
        c.force_authenticate(user=user_only)
        user_only.tenant_id = "tasks-only-co"
        for endpoint in (
            "tasks",
            "comments_threads",
            "sprints",
            "task_types",
            "daily_activities",
            "employee_task_queues",
            "employee_task_queue_requests",
            "time_tracker_sessions",
            "todos",
            "milestones",
        ):
            res = c.post(f"/api/populate/read/{endpoint}", {"limit": 10}, format="json", HTTP_X_TENANT_ID="tasks-only-co")
            self.assertEqual(res.status_code, 200, f"Expected 200 for {endpoint} on tasks-only tenant, got {res.status_code}: {res.data}")

    def test_seed_workhub_modules_preserves_custom_tasks_price_currency_and_is_active(self):
        from django.core.management import call_command
        from control_plane.models import Module

        Module.objects.update_or_create(
            module_id="tasks",
            defaults={
                "name": "Custom Tasks",
                "category": "Operations",
                "price_per_user_monthly": Decimal("75.00"),
                "currency": "USD",
                "is_active": False,
                "lifecycle_status": 1,
            },
        )
        call_command("seed_workhub_modules")
        mod = Module.objects.get(module_id="tasks")
        self.assertEqual(mod.price_per_user_monthly, Decimal("75.00"))
        self.assertEqual(mod.currency, "USD")
        self.assertFalse(mod.is_active)

    def test_time_tracker_rate_and_cost_are_decimal_fields(self):
        from django.db import models as dj_models
        rate_field = TimeTrackerSession._meta.get_field("employeeHourlyRate")
        cost_field = TimeTrackerSession._meta.get_field("productionCost")
        self.assertIsInstance(rate_field, dj_models.DecimalField)
        self.assertIsInstance(cost_field, dj_models.DecimalField)


class TaskKeyConcurrencyP1TestCase(TransactionTestCase):
    """Real MySQL concurrency test: 4 concurrent Task creates produce unique sequential keys starting after highest existing."""

    def setUp(self):
        self.role_admin, _ = Role.objects.get_or_create(
            name="TaskConcAdmin", defaults={"is_superadmin": True, "status": 1}
        )
        self.admin = User.objects.create_user(
            username="tsk_conc_adm", email="tsk_conc_adm@acme.test", password="Pass@123", role=self.role_admin
        )
        ensure_test_tenant_and_license(
            tenant_id="acme-tasks-conc",
            enabled_modules=["tasks"],
            users=[self.admin],
        )
        # Highest existing task number is 200 (even though only 1 row exists)
        Task.objects.create(tenant_id="acme-tasks-conc", title="Existing 200", task_key="AXN-200", createdBy=self.admin)

    def test_concurrent_task_creates_generate_unique_sequential_keys(self):
        barrier = threading.Barrier(4)
        results = []
        errors = []
        lock = threading.Lock()

        def worker(idx):
            close_old_connections()
            try:
                client = APIClient()
                client.force_authenticate(user=self.admin)
                self.admin.tenant_id = "acme-tasks-conc"
                barrier.wait(timeout=10)
                res = client.post(
                    "/api/populate/create/tasks",
                    {"title": f"Concurrent Task {idx}"},
                    format="json",
                    HTTP_X_TENANT_ID="acme-tasks-conc",
                )
                with lock:
                    results.append((res.status_code, res.data))
            except Exception as exc:
                with lock:
                    errors.append(repr(exc))
            finally:
                close_old_connections()

        threads = [threading.Thread(target=worker, args=(i,)) for i in range(4)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=20)

        self.assertEqual(errors, [])
        self.assertTrue(all(code in (200, 201) for code, _ in results), f"Unexpected statuses: {results}")
        keys = sorted(
            Task.objects.filter(title__startswith="Concurrent Task").values_list("task_key", flat=True),
            key=lambda k: int(k.split("-")[1]),
        )
        self.assertEqual(keys, ["AXN-201", "AXN-202", "AXN-203", "AXN-204"])
