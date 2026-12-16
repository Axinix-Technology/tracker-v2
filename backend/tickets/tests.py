from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from users.models import Role
from populate_core.models import AccessPolicy
from tickets.models import Ticket, TicketComment, TicketParticipant, TicketStatusHistory
from tasks.models import Task
from control_plane.licensing import ensure_test_tenant_and_license

User = get_user_model()


class TicketLifecycleAndSecurityTestCase(TestCase):
    def setUp(self):
        self.role_emp, _ = Role.objects.get_or_create(
            name="Employee", defaults={"is_superadmin": False, "status": 1}
        )
        for m_name in (
            "ticket",
            "ticket_comment",
            "ticket_attachment",
            "ticket_activity_log",
            "ticket_participant",
            "ticket_status_history",
        ):
            AccessPolicy.objects.get_or_create(
                role=self.role_emp,
                model_name=m_name,
                defaults={"actions": ["read", "create", "update"], "status": 1},
            )

        self.alice = User.objects.create_user(
            username="alice",
            email="alice@example.com",
            password="AlicePassword123!",
            role=self.role_emp
        )

        self.bob = User.objects.create_user(
            username="bob",
            email="bob@example.com",
            password="BobPassword123!",
            role=self.role_emp
        )

        ensure_test_tenant_and_license(tenant_id="axinix", users=[self.alice, self.bob])

        self.client = APIClient()

    def test_ticket_creation_and_creator_anti_spoofing(self):
        self.client.force_authenticate(user=self.alice)
        res = self.client.post(
            "/api/populate/create/ticket/",
            {
                "title": "Bug in billing portal",
                "description": "Invoices not generating PDF",
                "priority": "High",
                "created_by": self.bob.id,  # Spoofing attempt
            },
            format="json"
        )
        self.assertEqual(res.status_code, 201)
        data = res.data["data"]
        ticket_id = data[0]["id"] if isinstance(data, list) else data["id"]

        ticket = Ticket.objects.get(id=ticket_id)
        # Anti-spoofing: Creator must strictly be Alice, ignoring Bob
        self.assertEqual(ticket.created_by.id, self.alice.id)
        self.assertTrue(ticket.ticket_id.startswith("TCK-"))
        self.assertEqual(ticket.ticket_status, "Open")

        # Initial status history and participant checks
        history = TicketStatusHistory.objects.filter(ticket=ticket)
        self.assertEqual(history.count(), 1)
        self.assertEqual(history.first().to_status, "Open")

        self.assertTrue(
            TicketParticipant.objects.filter(ticket=ticket, user=self.alice, role="creator").exists()
        )

    def test_status_transition_records_duration_and_history(self):
        self.client.force_authenticate(user=self.alice)
        ticket = Ticket.objects.create(
            title="Database performance issue",
            ticket_status="Open",
            created_by=self.alice
        )
        TicketStatusHistory.objects.create(
            ticket=ticket,
            from_status=None,
            to_status="Open",
            changed_by=self.alice,
            duration_seconds=0
        )

        # Transition status to "In Progress"
        res = self.client.post(
            f"/api/populate/update/ticket/{ticket.id}/",
            {"ticket_status": "In Progress"},
            format="json"
        )
        self.assertEqual(res.status_code, 200)

        histories = TicketStatusHistory.objects.filter(ticket=ticket).order_by("id")
        self.assertEqual(histories.count(), 2)

        latest_history = histories.last()
        self.assertEqual(latest_history.from_status, "Open")
        self.assertEqual(latest_history.to_status, "In Progress")
        self.assertEqual(latest_history.changed_by.id, self.alice.id)

    def test_unrelated_edit_does_not_duplicate_status_history(self):
        self.client.force_authenticate(user=self.alice)
        ticket = Ticket.objects.create(
            title="UI Alignment glitch",
            ticket_status="Open",
            priority="Low",
            created_by=self.alice
        )
        TicketStatusHistory.objects.create(
            ticket=ticket,
            from_status=None,
            to_status="Open",
            changed_by=self.alice,
            duration_seconds=0
        )

        initial_history_count = TicketStatusHistory.objects.filter(ticket=ticket).count()

        # Update description and priority only (no status change)
        res = self.client.post(
            f"/api/populate/update/ticket/{ticket.id}/",
            {
                "description": "Updated detail about button margin.",
                "priority": "High"
            },
            format="json"
        )
        self.assertEqual(res.status_code, 200)

        # History count must NOT increase
        after_history_count = TicketStatusHistory.objects.filter(ticket=ticket).count()
        self.assertEqual(initial_history_count, after_history_count)

    def test_comment_author_anti_spoofing(self):
        self.client.force_authenticate(user=self.alice)
        ticket = Ticket.objects.create(
            title="Server slow response",
            ticket_status="Open",
            created_by=self.alice
        )

        res = self.client.post(
            "/api/populate/create/ticket_comment/",
            {
                "ticket": ticket.id,
                "content": "Looking into the Redis cache stats now.",
                "author": self.bob.id,  # Alice attempts to spoof Bob as author
            },
            format="json"
        )
        self.assertEqual(res.status_code, 201)
        comment_id = res.data["data"][0]["id"] if isinstance(res.data["data"], list) else res.data["data"]["id"]

        comment = TicketComment.objects.get(id=comment_id)
        self.assertEqual(comment.author.id, self.alice.id)

    def test_bi_directional_task_sync_on_resolve(self):
        self.client.force_authenticate(user=self.alice)
        task = Task.objects.create(
            title="Investigate billing discrepancy",
            status="In Progress",
            progress=40,
            createdBy=self.alice
        )
        ticket = Ticket.objects.create(
            title="Billing discrepancy ticket",
            ticket_status="In Progress",
            created_by=self.alice,
            linked_task=task
        )

        # Resolve the ticket (execute on_commit callbacks registered for bi-directional task sync)
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                f"/api/populate/update/ticket/{ticket.id}/",
                {"ticket_status": "Resolved"},
                format="json"
            )
        self.assertEqual(res.status_code, 200)

        ticket.refresh_from_db()
        self.assertEqual(ticket.ticket_status, "Resolved")
        self.assertIsNotNone(ticket.resolved_at)

        task.refresh_from_db()
        self.assertEqual(task.status, "Done")
        self.assertEqual(task.progress, 100)

    def test_push_task_sync_creates_linked_task_and_bidirectional_status_sync(self):
        AccessPolicy.objects.get_or_create(
            role=self.role_emp,
            model_name="task",
            defaults={"actions": ["read", "create", "update"], "status": 1},
        )
        self.client.force_authenticate(user=self.alice)
        ticket = Ticket.objects.create(
            title="Checkout button unresponsive",
            ticket_status="Open",
            priority="High",
            created_by=self.alice,
            assignee=self.bob,
        )

        # Convert ticket to task via pushTaskSync
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                f"/api/populate/update/ticket/{ticket.id}/",
                {"pushTaskSync": True},
                format="json",
            )
        self.assertEqual(res.status_code, 200)
        ticket.refresh_from_db()
        self.assertIsNotNone(ticket.linked_task)
        task = ticket.linked_task
        self.assertTrue(task.isFromTicket)
        self.assertEqual(task.linkedTicketId_id, ticket.id)
        self.assertEqual(task.status, "To Do")

        # Update Task status -> In Review -> syncs Ticket to Review
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                f"/api/populate/update/task/{task.id}/",
                {"status": "In Review"},
                format="json",
            )
        self.assertEqual(res.status_code, 200)
        ticket.refresh_from_db()
        self.assertEqual(ticket.ticket_status, "Review")

        # Update Ticket status -> Testing -> syncs Task to Testing
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                f"/api/populate/update/ticket/{ticket.id}/",
                {"ticket_status": "Testing"},
                format="json",
            )
        self.assertEqual(res.status_code, 200)
        task.refresh_from_db()
        self.assertEqual(task.status, "Testing")

    def test_task_based_due_date_approval_flow(self):
        role_mgr, _ = Role.objects.get_or_create(
            name="Manager", defaults={"is_superadmin": False, "status": 1}
        )
        AccessPolicy.objects.get_or_create(
            role=role_mgr,
            model_name="ticket",
            defaults={"actions": ["read", "create", "update", "all", "approve_due_date"], "status": 1},
        )
        manager = User.objects.create_user(
            username="manager_approver",
            email="mgr@example.com",
            password="MgrPassword123!",
            role=role_mgr,
        )
        ensure_test_tenant_and_license(tenant_id="axinix", users=[manager])

        task = Task.objects.create(
            title="Linked SLA task",
            status="In Progress",
            createdBy=self.alice,
        )
        ticket = Ticket.objects.create(
            title="SLA Ticket",
            ticket_status="In Progress",
            created_by=self.alice,
            assignee=self.bob,
            linked_task=task,
        )

        # Assignee (Bob) proposes a new due date -> becomes Pending
        self.client.force_authenticate(user=self.bob)
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                f"/api/populate/update/ticket/{ticket.id}/",
                {"due_date": "2026-12-20"},
                format="json",
            )
        self.assertEqual(res.status_code, 200)
        ticket.refresh_from_db()
        self.assertIsNone(ticket.due_date)
        self.assertEqual(str(ticket.proposed_due_date), "2026-12-20")
        self.assertEqual(ticket.due_date_approval_status, "Pending")

        # Assignee (Bob) and Creator without role capability (Alice) cannot approve (403)
        res = self.client.post(
            f"/api/populate/update/ticket/{ticket.id}/",
            {"due_date_action": "approve"},
            format="json",
        )
        self.assertEqual(res.status_code, 403)

        self.client.force_authenticate(user=self.alice)
        res = self.client.post(
            f"/api/populate/update/ticket/{ticket.id}/",
            {"due_date_action": "approve"},
            format="json",
        )
        self.assertEqual(res.status_code, 403)

        # Role with ticket.approve_due_date (Manager) approves -> updates Ticket.due_date and syncs Task.endDate
        self.client.force_authenticate(user=manager)
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                f"/api/populate/update/ticket/{ticket.id}/",
                {"due_date_action": "approve"},
                format="json",
            )
        self.assertEqual(res.status_code, 200)
        ticket.refresh_from_db()
        task.refresh_from_db()
        self.assertEqual(str(ticket.due_date), "2026-12-20")
        self.assertIsNone(ticket.proposed_due_date)
        self.assertEqual(ticket.due_date_approval_status, "Approved")
        self.assertEqual(str(task.endDate), "2026-12-20")

        # Manager proposes another date on linked task ticket -> Pending -> Reject
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                f"/api/populate/update/ticket/{ticket.id}/",
                {"due_date": "2026-12-31"},
                format="json",
            )
        self.assertEqual(res.status_code, 200)
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                f"/api/populate/update/ticket/{ticket.id}/",
                {"due_date_action": "reject", "due_date_rejection_reason": "Too late for release"},
                format="json",
            )
        self.assertEqual(res.status_code, 200)
        ticket.refresh_from_db()
        self.assertEqual(str(ticket.due_date), "2026-12-20")
        self.assertIsNone(ticket.proposed_due_date)
        self.assertEqual(ticket.due_date_approval_status, "Rejected")
        self.assertEqual(ticket.due_date_rejection_reason, "Too late for release")
