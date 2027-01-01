import types
from unittest.mock import MagicMock, patch
from django.test import SimpleTestCase
from populate_core.response.exceptions import AuthorizationError, ValidationError
from tasks.services import TaskService


def _make_context(user_id, is_superadmin=False):
    user = types.SimpleNamespace(
        id=user_id,
        is_authenticated=True,
        is_superadmin=is_superadmin,
        first_name="User",
        last_name=str(user_id),
        username=f"user{user_id}",
        email=f"user{user_id}@example.com",
    )
    return types.SimpleNamespace(user=user, is_superadmin=is_superadmin, metadata={})


def _make_instance(status="Done", creator_id=10, assignee_id=20):
    inst = MagicMock()
    inst.id = 99
    inst.status = status
    inst.item_type = "Task"
    inst.createdBy_id = creator_id
    inst.assigneeId_id = assignee_id
    inst.priorityLevel = "Medium"
    inst.startDate = None
    inst.endDate = None
    inst.clientId_id = None
    inst.projectTypeId_id = None
    inst.parentTask_id = None
    inst.sprintId_id = None
    inst.milestoneId_id = None
    inst.linkedTicketId_id = None
    inst.ticket_snapshot = None
    inst.stageHistory = [{"stage": status, "enteredAt": "2027-01-01T10:00:00+00:00", "duration": 0}]
    inst.assignedTo.filter.return_value.exists.return_value = False
    return inst


class TaskReopenTests(SimpleTestCase):
    FLAGS = {
        "terminal_keys": {"Done", "Closed"},
        "reported_done_keys": {"In Review"},
        "blocked_keys": {"Blocked"},
        "on_hold_keys": {"On Hold"},
    }

    @patch("tasks.services._is_send_back_via_mapping", return_value=False)
    @patch("tasks.services._get_task_workflow_flags", return_value=FLAGS)
    @patch("tasks.services.PolicyEngine.has_capability", return_value=False)
    def test_creator_can_reopen_with_comment(self, _cap, _flags, _map):
        svc = TaskService()
        ctx = _make_context(user_id=10, is_superadmin=False)
        inst = _make_instance(status="Done", creator_id=10, assignee_id=20)
        out = svc.before_update(ctx, inst, {"status": "In Progress", "statusComment": "Needs regression fix"})
        self.assertEqual(out["status"], "In Progress")
        self.assertTrue(out["stageHistory"][-1].get("reopened"))
        self.assertEqual(out["stageHistory"][-1].get("comment"), "Needs regression fix")

    @patch("tasks.services._is_send_back_via_mapping", return_value=False)
    @patch("tasks.services._get_task_workflow_flags", return_value=FLAGS)
    @patch("tasks.services.PolicyEngine.has_capability", return_value=False)
    def test_superadmin_can_reopen_with_comment(self, _cap, _flags, _map):
        svc = TaskService()
        ctx = _make_context(user_id=1, is_superadmin=True)
        inst = _make_instance(status="Done", creator_id=10, assignee_id=20)
        out = svc.before_update(ctx, inst, {"status": "To Do", "statusComment": "Admin reopen"})
        self.assertEqual(out["status"], "To Do")
        self.assertTrue(out["stageHistory"][-1].get("reopened"))

    @patch("tasks.services._is_send_back_via_mapping", return_value=False)
    @patch("tasks.services._get_task_workflow_flags", return_value=FLAGS)
    @patch("tasks.services.PolicyEngine.has_capability", return_value=False)
    def test_assignee_cannot_reopen(self, _cap, _flags, _map):
        svc = TaskService()
        ctx = _make_context(user_id=20, is_superadmin=False)
        inst = _make_instance(status="Done", creator_id=10, assignee_id=20)
        with self.assertRaises(AuthorizationError):
            svc.before_update(ctx, inst, {"status": "In Progress", "statusComment": "Trying to reopen"})

    @patch("tasks.services._is_send_back_via_mapping", return_value=False)
    @patch("tasks.services._get_task_workflow_flags", return_value=FLAGS)
    @patch("tasks.services.PolicyEngine.has_capability", return_value=False)
    def test_reopen_requires_comment(self, _cap, _flags, _map):
        svc = TaskService()
        ctx = _make_context(user_id=10, is_superadmin=False)
        inst = _make_instance(status="Done", creator_id=10, assignee_id=20)
        with self.assertRaises(ValidationError):
            svc.before_update(ctx, inst, {"status": "In Progress", "statusComment": "   "})

    @patch("tasks.services._is_send_back_via_mapping", return_value=False)
    @patch("tasks.services._get_task_workflow_flags", return_value=FLAGS)
    @patch("tasks.services.PolicyEngine.has_capability", return_value=False)
    def test_move_between_terminal_statuses_is_not_reopen(self, _cap, _flags, _map):
        svc = TaskService()
        ctx = _make_context(user_id=10, is_superadmin=False)
        inst = _make_instance(status="Done", creator_id=10, assignee_id=20)
        out = svc.before_update(ctx, inst, {"status": "Closed"})
        self.assertEqual(out["status"], "Closed")
        self.assertNotIn("reopened", out["stageHistory"][-1])
