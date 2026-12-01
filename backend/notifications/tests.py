from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from control_plane.licensing import ensure_test_tenant_and_license
from notifications.models import Notification
from users.models import Role

User = get_user_model()


class NotificationSecurityTestCase(TestCase):
    def setUp(self):
        self.role_emp, _ = Role.objects.get_or_create(
            name="Employee", defaults={"is_superadmin": False, "status": 1}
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

        # Seed notifications for Alice and Bob
        self.notif_alice = Notification.objects.create(
            recipient=self.alice,
            sender=self.bob,
            title="Hello Alice",
            message="Message for Alice only",
            is_read=False
        )

        self.notif_bob = Notification.objects.create(
            recipient=self.bob,
            sender=self.alice,
            title="Hello Bob",
            message="Message for Bob only",
            is_read=False
        )

    def test_recipient_isolation_on_read(self):
        self.client.force_authenticate(user=self.alice)
        res = self.client.post("/api/populate/read/notification/", {}, format="json")
        self.assertEqual(res.status_code, 200)
        items = res.data["data"]
        ids = [item["id"] for item in items]

        # Alice must see her notification and MUST NOT see Bob's notification
        self.assertIn(self.notif_alice.id, ids)
        self.assertNotIn(self.notif_bob.id, ids)

    def test_sender_spoofing_prevented_on_create(self):
        self.client.force_authenticate(user=self.alice)
        res = self.client.post(
            "/api/populate/create/notification/",
            {
                "recipient": self.bob.id,
                "sender": self.bob.id,  # Alice attempts to spoof sender as Bob
                "title": "Spoofed Notification",
                "message": "I am pretending to be Bob sending a message to Bob",
            },
            format="json"
        )
        self.assertEqual(res.status_code, 201)
        created_data = res.data["data"]
        notif_id = created_data[0]["id"] if isinstance(created_data, list) else created_data["id"]

        notif = Notification.objects.get(id=notif_id)
        # Sender must strictly be Alice, not the spoofed Bob
        self.assertEqual(notif.sender.id, self.alice.id)

    def test_cannot_update_another_users_notification(self):
        self.client.force_authenticate(user=self.alice)
        res = self.client.post(
            f"/api/populate/update/notification/{self.notif_bob.id}/",
            {"isRead": True},
            format="json"
        )
        # Scoped queryset returns 404 (does not exist in user's scope) or 403 Forbidden
        self.assertIn(res.status_code, (400, 403, 404))
        self.notif_bob.refresh_from_db()
        self.assertFalse(self.notif_bob.is_read)

    def test_can_update_own_notification(self):
        self.client.force_authenticate(user=self.alice)
        res = self.client.post(
            f"/api/populate/update/notification/{self.notif_alice.id}/",
            {"isRead": True},
            format="json"
        )
        self.assertEqual(res.status_code, 200)
        self.notif_alice.refresh_from_db()
        self.assertTrue(self.notif_alice.is_read)


class FCMHttpV1TestCase(TestCase):
    def test_fcm_v1_uses_oauth_and_v1_endpoint_with_mocked_transport(self):
        import io
        import json
        from unittest.mock import patch
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import rsa
        from populate_core.modules.notifications.fcm import FCMPushBackend
        from notifications.fcm_v1 import _TOKEN_CACHE

        _TOKEN_CACHE.update({"access_token": None, "expires_at": 0.0, "client_email": None})
        priv_pem = rsa.generate_private_key(public_exponent=65537, key_size=2048).private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption(),
        ).decode("utf-8")

        sa_json = json.dumps({
            "project_id": "axinix-staging-proj",
            "client_email": "fcm-test@axinix-staging-proj.iam.gserviceaccount.com",
            "private_key": priv_pem,
        })

        seen_requests = []

        class _FakeResp(io.BytesIO):
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False

        def _fake_urlopen(req, timeout=5):
            seen_requests.append((req.full_url, dict(req.header_items()), req.data.decode("utf-8")))
            if "oauth2.googleapis.com" in req.full_url:
                return _FakeResp(json.dumps({"access_token": "mock-oauth-tok", "expires_in": 3600}).encode("utf-8"))
            return _FakeResp(json.dumps({"name": "projects/axinix-staging-proj/messages/123"}).encode("utf-8"))

        with patch.dict("os.environ", {"FCM_SERVICE_ACCOUNT_JSON": sa_json}, clear=False):
            with patch("urllib.request.urlopen", side_effect=_fake_urlopen):
                res = FCMPushBackend.send_push_notification(
                    registration_tokens=["fcm-dev-tok-1"],
                    title="Release Ready",
                    body="v4.5.0 deployed",
                    data={"ticketId": 42},
                )

        self.assertEqual(res["status"], "success")
        self.assertEqual(len(seen_requests), 2)
        self.assertEqual(seen_requests[0][0], "https://oauth2.googleapis.com/token")
        self.assertEqual(seen_requests[1][0], "https://fcm.googleapis.com/v1/projects/axinix-staging-proj/messages:send")
        self.assertEqual(seen_requests[1][1].get("Authorization"), "Bearer mock-oauth-tok")
        sent_body = json.loads(seen_requests[1][2])
        self.assertEqual(sent_body["message"]["token"], "fcm-dev-tok-1")
        self.assertEqual(sent_body["message"]["data"], {"ticketId": "42"})

    def test_fcm_v1_skips_when_credentials_missing(self):
        from unittest.mock import patch
        from populate_core.modules.notifications.fcm import FCMPushBackend

        with patch.dict("os.environ", {"FCM_SERVICE_ACCOUNT_JSON": "", "GOOGLE_APPLICATION_CREDENTIALS": "", "FCM_PROJECT_ID": ""}, clear=False):
            res = FCMPushBackend.send_push_notification(["tok"], "Hi", "Body")
        self.assertEqual(res["status"], "skipped")
        self.assertEqual(res["reason"], "no_service_account")
