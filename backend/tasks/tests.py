import json
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from control_plane.models import Tenant, UserLogin
from control_plane.licensing import LicenseEnforcement
from users.models import Client, ProjectType, Role
from tasks.models import Task, TaskType


User = get_user_model()


class TaskFollowersAndArrayFieldsTest(TestCase):
    def setUp(self):
        self.tenant, _ = Tenant.objects.update_or_create(
            tenant_id="acme-tasks-test",
            defaults={
                "name": "Acme Test",
                "subdomain": "acme-tasks-test",
                "database_name": "default",
                "plan": "Standard",
                "status": "Active",
                "enabled_modules": ["tasks"],
            },
        )
        LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Standard",
            seat_limit=50,
            enabled_modules=["tasks"],
            actor="TestSetup",
        )
        self.super_role, _ = Role.objects.get_or_create(
            name="SuperAdmin Test",
            defaults={"is_superadmin": True},
        )
        self.admin = User.objects.create_user(
            username="admin_test",
            email="admin_test@example.com",
            password="pass",
            role=self.super_role,
            is_superuser=True,
        )
        self.admin.tenant_id = self.tenant.tenant_id
        UserLogin.objects.update_or_create(
            email=self.admin.email,
            defaults={"tenant": self.tenant, "user_id": self.admin.id, "is_superadmin": True},
        )
        self.ajay = User.objects.create_user(
            username="ajay_test",
            email="ajay_test@example.com",
            password="pass",
        )
        self.ruthran = User.objects.create_user(
            username="ruthran_test",
            email="ruthran_test@example.com",
            password="pass",
        )
        self.client_obj = Client.objects.create(name="Axinix Test Client", status=1)
        self.project_type = ProjectType.objects.create(name="Web Platform Test", status=1)
        self.task_type = TaskType.objects.create(name="Task Test", isActive=True, status=1)

        self.api = APIClient()
        self.api.force_authenticate(user=self.admin)
        self.headers = {"HTTP_X_TENANT_ID": self.tenant.tenant_id}

    def _base_payload(self, followers):
        return {
            "title": "Develop PM Module",
            "item_type": "Task",
            "clientId": self.client_obj.id,
            "projectTypeId": self.project_type.id,
            "taskTypeId": self.task_type.id,
            "assigneeId": self.ajay.id,
            "followers": followers,
            "tags": ["api", "release-1"],
            "checklist": [{"item": "Write tests", "completed": False}],
            "startDate": "2027-01-01",
            "endDate": "2027-01-08",
            "priorityLevel": "Medium",
            "complexity": "Medium",
            "storyPoints": 3,
            "estimatedHours": 5,
            "status": "Assigned",
        }

    def test_create_and_update_json_with_0_1_2_followers(self):
        # 0 followers
        res0 = self.api.post(
            "/api/populate/create/tasks/",
            data=self._base_payload([]),
            format="json",
            **self.headers,
        )
        self.assertIn(res0.status_code, (200, 201), res0.content)
        t0 = Task.objects.get(id=res0.json()["data"]["id"])
        self.assertEqual(list(t0.followers.values_list("id", flat=True)), [])
        self.assertEqual(t0.assigneeId_id, self.ajay.id)
        self.assertEqual(list(t0.assignedTo.values_list("id", flat=True)), [self.ajay.id])
        self.assertEqual(t0.tags, ["api", "release-1"])
        self.assertEqual(t0.checklist, [{"item": "Write tests", "completed": False}])

        # 1 follower
        res1 = self.api.post(
            "/api/populate/create/tasks/",
            data=self._base_payload([self.ruthran.id]),
            format="json",
            **self.headers,
        )
        self.assertIn(res1.status_code, (200, 201), res1.content)
        t1 = Task.objects.get(id=res1.json()["data"]["id"])
        self.assertEqual(list(t1.followers.values_list("id", flat=True)), [self.ruthran.id])

        # 2 followers (ajay assignee; ruthran + admin followers)
        expected_two = sorted([self.ruthran.id, self.admin.id])
        res2 = self.api.post(
            "/api/populate/create/tasks/",
            data=self._base_payload([self.ruthran.id, self.admin.id]),
            format="json",
            **self.headers,
        )
        self.assertIn(res2.status_code, (200, 201), res2.content)
        t2 = Task.objects.get(id=res2.json()["data"]["id"])
        self.assertEqual(sorted(t2.followers.values_list("id", flat=True)), expected_two)

        # Update followers 2 -> 1 -> 0 and update assignedTo/assigneeId, tags, checklist
        upd1 = self.api.post(
            f"/api/populate/update/tasks/{t2.id}/",
            data={
                "followers": [self.admin.id],
                "assigneeId": self.ruthran.id,
                "tags": ["updated"],
                "checklist": [{"item": "Verified", "completed": True}],
            },
            format="json",
            **self.headers,
        )
        self.assertEqual(upd1.status_code, 200, upd1.content)
        t2.refresh_from_db()
        self.assertEqual(list(t2.followers.values_list("id", flat=True)), [self.admin.id])
        self.assertEqual(t2.assigneeId_id, self.ruthran.id)
        self.assertEqual(list(t2.assignedTo.values_list("id", flat=True)), [self.ruthran.id])
        self.assertEqual(t2.tags, ["updated"])
        self.assertEqual(t2.checklist, [{"item": "Verified", "completed": True}])

        upd0 = self.api.post(
            f"/api/populate/update/tasks/{t2.id}/",
            data={"followers": []},
            format="json",
            **self.headers,
        )
        self.assertEqual(upd0.status_code, 200, upd0.content)
        self.assertEqual(list(t2.followers.values_list("id", flat=True)), [])

    def test_create_and_update_multipart_with_attachment_0_1_2_followers(self):
        def make_multipart(followers_list, extra=None):
            data = {
                "title": "Multipart Task",
                "item_type": "Task",
                "clientId": str(self.client_obj.id),
                "projectTypeId": str(self.project_type.id),
                "taskTypeId": str(self.task_type.id),
                "assigneeId": str(self.ajay.id),
                "followers": [str(f) for f in followers_list] if followers_list else [""],
                "tags": json.dumps(["mp-tag-1", "mp-tag-2"]),
                "checklist": json.dumps([{"item": "Check attachment", "completed": False}]),
                "startDate": "2027-01-01",
                "endDate": "2027-01-08",
                "priorityLevel": "Medium",
                "complexity": "Medium",
                "storyPoints": "2",
                "estimatedHours": "4",
                "status": "Assigned",
                "attachments": SimpleUploadedFile("spec.txt", b"hello", content_type="text/plain"),
            }
            if extra:
                data.update(extra)
            return data

        # 0 followers + attachment
        res0 = self.api.post("/api/populate/create/tasks/", data=make_multipart([]), format="multipart", **self.headers)
        self.assertIn(res0.status_code, (200, 201), res0.content)
        t0 = Task.objects.get(id=res0.json()["data"]["id"])
        self.assertEqual(list(t0.followers.values_list("id", flat=True)), [])
        self.assertEqual(t0.tags, ["mp-tag-1", "mp-tag-2"])
        self.assertEqual(t0.checklist, [{"item": "Check attachment", "completed": False}])

        # 1 follower + attachment
        res1 = self.api.post("/api/populate/create/tasks/", data=make_multipart([self.ruthran.id]), format="multipart", **self.headers)
        self.assertIn(res1.status_code, (200, 201), res1.content)
        t1 = Task.objects.get(id=res1.json()["data"]["id"])
        self.assertEqual(list(t1.followers.values_list("id", flat=True)), [self.ruthran.id])

        # 2 followers + attachment
        res2 = self.api.post(
            "/api/populate/create/tasks/",
            data=make_multipart([self.ruthran.id, self.admin.id]),
            format="multipart",
            **self.headers,
        )
        self.assertIn(res2.status_code, (200, 201), res2.content)
        t2 = Task.objects.get(id=res2.json()["data"]["id"])
        self.assertEqual(sorted(t2.followers.values_list("id", flat=True)), sorted([self.ruthran.id, self.admin.id]))

        # Multipart update -> 1 follower, updated tags & checklist
        upd1 = self.api.post(
            f"/api/populate/update/tasks/{t2.id}/",
            data={
                "followers": [str(self.admin.id)],
                "tags": json.dumps(["mp-updated"]),
                "checklist": json.dumps([{"item": "Done", "completed": True}]),
                "attachments": SimpleUploadedFile("spec2.txt", b"world", content_type="text/plain"),
            },
            format="multipart",
            **self.headers,
        )
        self.assertEqual(upd1.status_code, 200, upd1.content)
        t2.refresh_from_db()
        self.assertEqual(list(t2.followers.values_list("id", flat=True)), [self.admin.id])
        self.assertEqual(t2.tags, ["mp-updated"])
        self.assertEqual(t2.checklist, [{"item": "Done", "completed": True}])

    def test_m2m_validator_rejects_non_list(self):
        bad_payload = self._base_payload("not-a-list")
        res = self.api.post("/api/populate/create/tasks/", data=bad_payload, format="json", **self.headers)
        self.assertEqual(res.status_code, 400)
