from django.test import TestCase
from django.contrib.auth import get_user_model
from django.test.utils import CaptureQueriesContext
from django.db import connection
from rest_framework.test import APIClient

from tasks.models import (
    Task,
    TimeTrackerSession,
    EmployeeTaskQueue,
    EmployeeTaskQueueRequest,
    CommentsThread,
    Todo,
    DailyActivity,
)
from notifications.models import Notification
from control_plane.licensing import ensure_test_tenant_and_license, LicenseEnforcement
from control_plane.models import Tenant, UserLogin
from populate_core.models import AccessPolicy
from users.models import Role, ProfessionalInfo

User = get_user_model()


class TasksAuthAndScopeP0TestCase(TestCase):
    """Reproduces and verifies F-TASK-001: PolicyEngine enforcement, scoping, comments/mentions, todos, and query count."""

    def setUp(self):
        self.role_emp, _ = Role.objects.get_or_create(
            name="TaskEmp", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_mgr, _ = Role.objects.get_or_create(
            name="TaskMgr", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_no_policy, _ = Role.objects.get_or_create(
            name="TaskNoPolicy", defaults={"is_superadmin": False, "status": 1}
        )
        self.role_admin, _ = Role.objects.get_or_create(
            name="TaskAdmin", defaults={"is_superadmin": True, "status": 1}
        )

        for model_name in (
            "task",
            "time_tracker_session",
            "employee_task_queue",
            "employee_task_queue_request",
            "comments_thread",
            "todo",
            "daily_activity",
        ):
            AccessPolicy.objects.update_or_create(
                role_id=self.role_emp.id,
                model_name=model_name,
                defaults={"actions": ["read", "create", "update", "delete"], "conditions": {}, "status": 1},
            )
            AccessPolicy.objects.update_or_create(
                role_id=self.role_mgr.id,
                model_name=model_name,
                defaults={"actions": ["read", "create", "update", "delete"], "conditions": {}, "status": 1},
            )

        self.emp_a = User.objects.create_user(
            username="tsk_emp_a", email="tsk_emp_a@acme.test", password="Pass@123", role=self.role_emp
        )
        self.emp_b = User.objects.create_user(
            username="tsk_emp_b", email="tsk_emp_b@acme.test", password="Pass@123", role=self.role_emp
        )
        self.emp_c = User.objects.create_user(
            username="tsk_emp_c", email="tsk_emp_c@acme.test", password="Pass@123", role=self.role_emp
        )
        self.manager = User.objects.create_user(
            username="tsk_mgr", email="tsk_mgr@acme.test", password="Pass@123", role=self.role_mgr
        )
        self.no_policy_user = User.objects.create_user(
            username="tsk_nopol", email="tsk_nopol@acme.test", password="Pass@123", role=self.role_no_policy
        )
        self.admin = User.objects.create_user(
            username="tsk_admin", email="tsk_admin@acme.test", password="Pass@123", role=self.role_admin
        )

        # emp_b reports to manager; emp_a and emp_c do not
        ProfessionalInfo.objects.update_or_create(
            user=self.emp_b, defaults={"reporting_manager": self.manager}
        )

        ensure_test_tenant_and_license(
            tenant_id="acme-tasks",
            enabled_modules=["tasks"],
            users=[self.emp_a, self.emp_b, self.emp_c, self.manager, self.no_policy_user, self.admin],
        )

        self.other_tenant_user = User.objects.create_user(
            username="beta_tsk", email="beta_tsk@beta.test", password="Pass@123", role=self.role_admin
        )
        self.beta_tenant, _ = Tenant.objects.update_or_create(
            tenant_id="beta-tasks",
            defaults={
                "name": "Beta Tasks Corp",
                "subdomain": "beta-tasks",
                "database_name": "tracker_beta_tasks",
                "plan": "Standard",
                "status": "Active",
                "enabled_modules": ["tasks"],
            },
        )
        LicenseEnforcement.issue_license(
            tenant=self.beta_tenant,
            plan="Standard",
            seat_limit=50,
            enabled_modules=["tasks"],
            actor="TestSetup",
        )
        UserLogin.objects.update_or_create(
            email=self.other_tenant_user.email,
            defaults={"tenant": self.beta_tenant, "user_id": self.other_tenant_user.id, "is_superadmin": True},
        )

        self.task_a = Task.objects.create(title="Task A", task_key="AXN-9001", assigneeId=self.emp_a, createdBy=self.emp_a)
        self.task_b = Task.objects.create(title="Task B", task_key="AXN-9002", assigneeId=self.emp_b, createdBy=self.emp_b)
        self.task_b.followers.add(self.emp_c)
        self.task_b_followers = Task.objects.create(title="Task B 2 Followers", task_key="AXN-9003", assigneeId=self.emp_a, createdBy=self.emp_a)
        self.task_b_followers.followers.add(self.emp_a, self.emp_c)

        self.thread_a = CommentsThread.objects.create(taskId=self.task_a, comments=[])
        self.thread_b = CommentsThread.objects.create(taskId=self.task_b, comments=[])

        self.sess_a = TimeTrackerSession.objects.create(taskId=self.task_a, userId=self.emp_a)
        self.sess_b = TimeTrackerSession.objects.create(taskId=self.task_b, userId=self.emp_b)

        self.todo_a = Todo.objects.create(employeeId=self.emp_a, text="Todo A")
        self.todo_b = Todo.objects.create(employeeId=self.emp_b, text="Todo B")

        self.queue_a = EmployeeTaskQueue.objects.create(employeeId=self.emp_a, queue=[self.task_a.id])
        self.queue_b = EmployeeTaskQueue.objects.create(employeeId=self.emp_b, queue=[self.task_b.id])

        self.qreq_a = EmployeeTaskQueueRequest.objects.create(employeeId=self.emp_a, taskId=self.task_a)
        self.qreq_b = EmployeeTaskQueueRequest.objects.create(employeeId=self.emp_b, taskId=self.task_b)

        self.da_a = DailyActivity.objects.create(user=self.emp_a, activity="Worked on A")
        self.da_b = DailyActivity.objects.create(user=self.emp_b, activity="Worked on B")
        self.da_c = DailyActivity.objects.create(user=self.emp_c, activity="Worked on C")

    def _client(self, user, tenant_id="acme-tasks"):
        c = APIClient()
        c.force_authenticate(user=user)
        user.tenant_id = tenant_id
        return c

    def test_user_without_access_policy_is_denied(self):
        c = self._client(self.no_policy_user)
        for model in ("tasks", "time_tracker_sessions", "todos", "comments_threads", "daily_activities"):
            res = c.post(f"/api/populate/read/{model}", {"limit": 10}, format="json", HTTP_X_TENANT_ID="acme-tasks")
            self.assertEqual(res.status_code, 403, f"Expected 403 for {model} without AccessPolicy")

    def test_employee_a_cannot_read_update_delete_b_records_and_no_follower_duplicates(self):
        c = self._client(self.emp_a)
        res = c.post("/api/populate/read/tasks", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-tasks")
        self.assertEqual(res.status_code, 200)
        ids = [r["id"] for r in res.data.get("data", [])]
        # task_b_followers has 2 followers (emp_a and emp_c) and must appear ONCE
        self.assertEqual(sorted(ids), sorted([self.task_a.id, self.task_b_followers.id]))
        self.assertNotIn(self.task_b.id, ids)

        # Fetch by ID of B's task -> 403/404
        res_id = c.get(f"/api/populate/read/tasks/{self.task_b.id}", HTTP_X_TENANT_ID="acme-tasks")
        self.assertIn(res_id.status_code, (403, 404))

        # Update / delete B's task -> 403/404
        res_upd = c.put(f"/api/populate/update/tasks/{self.task_b.id}", {"title": "Hacked"}, format="json", HTTP_X_TENANT_ID="acme-tasks")
        self.assertIn(res_upd.status_code, (403, 404))
        res_del = c.delete(f"/api/populate/delete/tasks/{self.task_b.id}", HTTP_X_TENANT_ID="acme-tasks")
        self.assertIn(res_del.status_code, (403, 404))

    def test_todos_owner_only_even_for_admin_and_time_sessions_private(self):
        # Non-superadmin Admin role with todo.all gets 200 and [] (owner-only)
        role_task_admin, _ = Role.objects.get_or_create(
            name="TaskAllAdmin", defaults={"is_superadmin": False, "status": 1}
        )
        AccessPolicy.objects.update_or_create(
            role_id=role_task_admin.id,
            model_name="todo",
            defaults={"actions": ["read", "create", "update", "delete", "all"], "conditions": {}, "status": 1},
        )
        task_admin = User.objects.create_user(
            username="tsk_all_adm", email="tsk_all_adm@acme.test", password="Pass@123", role=role_task_admin
        )
        ensure_test_tenant_and_license(
            tenant_id="acme-tasks",
            enabled_modules=["tasks"],
            users=[task_admin],
        )
        c_task_admin = self._client(task_admin)
        res_todos = c_task_admin.post("/api/populate/read/todos", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-tasks")
        self.assertEqual(res_todos.status_code, 200)
        self.assertEqual({r["id"] for r in res_todos.data.get("data", [])}, set())

        # Even superadmin cannot update or delete another user's todo
        c_super = self._client(self.admin)
        res_super_upd = c_super.put(
            f"/api/populate/update/todos/{self.todo_a.id}",
            {"text": "Tampered"},
            format="json",
            HTTP_X_TENANT_ID="acme-tasks",
        )
        self.assertEqual(res_super_upd.status_code, 403)

        c_mgr = self._client(self.manager)
        res_sess = c_mgr.post("/api/populate/read/time_tracker_sessions", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-tasks")
        self.assertEqual(res_sess.status_code, 200)
        self.assertEqual({r["id"] for r in res_sess.data.get("data", [])}, set())

    def test_comments_and_mentions_inherit_parent_task_visibility(self):
        c_a = self._client(self.emp_a)
        res_threads = c_a.post("/api/populate/read/comments_threads", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-tasks")
        self.assertEqual(res_threads.status_code, 200)
        self.assertNotIn(self.thread_b.id, {r["id"] for r in res_threads.data.get("data", [])})

        # emp_a cannot post comment to thread_b (parent task_b is invisible to emp_a)
        res_post = c_a.put(
            f"/api/populate/update/comments_threads/{self.thread_b.id}",
            {"comments": [{"text": "hello @tsk_emp_a"}]},
            format="json",
            HTTP_X_TENANT_ID="acme-tasks",
        )
        self.assertIn(res_post.status_code, (403, 404))

        # Mentioning emp_a on task_b (by emp_b) must NOT send task_b's title to emp_a
        c_b = self._client(self.emp_b)
        with self.captureOnCommitCallbacks(execute=True):
            c_b.put(
                f"/api/populate/update/comments_threads/{self.thread_b.id}",
                {"comments": [{"text": "ping @tsk_emp_a @tsk_emp_c"}]},
                format="json",
                HTTP_X_TENANT_ID="acme-tasks",
            )
        self.assertFalse(Notification.objects.filter(recipient=self.emp_a, type="comment_mention").exists())
        self.assertTrue(Notification.objects.filter(recipient=self.emp_c, type="comment_mention").exists())

    def test_manager_sees_team_only_for_tasks_queues_and_daily_activity(self):
        c_mgr = self._client(self.manager)
        res_t = c_mgr.post("/api/populate/read/tasks", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-tasks")
        self.assertEqual({r["id"] for r in res_t.data.get("data", [])}, {self.task_b.id})

        res_q = c_mgr.post("/api/populate/read/employee_task_queues", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-tasks")
        self.assertEqual({r["id"] for r in res_q.data.get("data", [])}, {self.queue_b.id})

        res_qr = c_mgr.post("/api/populate/read/employee_task_queue_requests", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-tasks")
        self.assertEqual({r["id"] for r in res_qr.data.get("data", [])}, {self.qreq_b.id})

        # daily_activity.read must NOT grant org-wide access anymore
        res_da = c_mgr.post("/api/populate/read/daily_activities", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-tasks")
        self.assertEqual({r["id"] for r in res_da.data.get("data", [])}, {self.da_b.id})

    def test_cross_tenant_returns_403_and_100_task_list_query_count(self):
        c_beta = self._client(self.other_tenant_user, tenant_id="beta-tasks")
        self.other_tenant_user._cross_tenant_mismatch = True
        res = c_beta.post("/api/populate/read/tasks", {"limit": 50}, format="json", HTTP_X_TENANT_ID="acme-tasks")
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.data.get("data", []), [])

        # Create 100 tasks for emp_a and measure query count
        bulk = [Task(title=f"Bulk {i}", task_key=f"AXN-{9100+i}", assigneeId=self.emp_a, createdBy=self.emp_a) for i in range(100)]
        Task.objects.bulk_create(bulk)
        c_a = self._client(self.emp_a)
        with CaptureQueriesContext(connection) as ctx:
            res_100 = c_a.post("/api/populate/read/tasks", {"limit": 100}, format="json", HTTP_X_TENANT_ID="acme-tasks")
        self.assertEqual(res_100.status_code, 200)
        self.assertEqual(len(res_100.data.get("data", [])), 100)
        # Constant query count (well below N+1)
        self.assertLess(len(ctx), 25, f"Too many queries for 100-task list: {len(ctx)}")
