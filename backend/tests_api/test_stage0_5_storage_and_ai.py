from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import RequestFactory, TestCase
from populate_core.response.exceptions import AuthorizationError, ValidationError
from rest_framework.test import APIClient

from control_plane.hardening import ApiHardeningMiddleware
from control_plane.licensing import LicenseEnforcement, is_ai_enabled, require_ai_access
from control_plane.models import Tenant
from control_plane.storage import (
    BYTES_PER_GB,
    build_tenant_storage_key,
    check_storage_quota,
    get_tenant_storage_limit_bytes,
    record_storage_usage,
)
from users.models import Role


class Stage05StorageIsolationTests(TestCase):
    """S0-08: S3 prefix isolation & per-tenant storage metering."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="acme-storage",
            name="Acme Storage",
            subdomain="acmestorage",
            database_name="default",
            plan="Professional",
            status="Active",
            enabled_modules=["attendance"],
        )
        LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Professional",
            seat_limit=25,
            enabled_modules=["attendance"],
            module_entitlements={
                "attendance": {
                    "tier": "professional",
                    "features": ["check_in_out", "shift_rosters"],
                    "limits": {"base_seats": 25, "storage_limit_gb": 25},
                }
            },
        )

    def test_storage_key_always_prefixes_tenant_and_rejects_traversal(self):
        key = build_tenant_storage_key("acme-storage", "tickets", "ticket_attachment", "secret.pdf", subdir="42")
        self.assertTrue(key.startswith("tenants/acme-storage/tickets/ticket_attachment/42/"))
        self.assertTrue(key.endswith("_secret.pdf"))

        with self.assertRaises(ValidationError):
            build_tenant_storage_key("../other", "tickets", "ticket_attachment", "ok.pdf")
        with self.assertRaises(ValidationError):
            build_tenant_storage_key("acme-storage", "tickets/../etc", "ticket_attachment", "ok.pdf")
        with self.assertRaises(ValidationError):
            build_tenant_storage_key("acme-storage", "tickets", "ticket_attachment", "../evil.pdf")
        with self.assertRaises(ValidationError):
            build_tenant_storage_key("acme-storage", "tickets", "ticket_attachment", "../../secret.pdf")

    def test_storage_quota_resolution_and_metering(self):
        self.assertEqual(get_tenant_storage_limit_bytes(self.tenant), 25 * BYTES_PER_GB)

        self.tenant.settings = {"storage_limit_bytes": 1000}
        self.tenant.save(update_fields=["settings"])

        self.assertEqual(check_storage_quota(self.tenant, 600), 400)
        record_storage_usage(self.tenant, 600)
        self.assertEqual(self.tenant.storage_used_bytes, 600)

        with self.assertRaises(AuthorizationError) as ctx:
            check_storage_quota(self.tenant, 500)
        self.assertEqual(ctx.exception.code, "STORAGE_QUOTA_EXCEEDED")

        record_storage_usage(self.tenant, -9999)
        self.assertEqual(self.tenant.storage_used_bytes, 0)

    def test_middleware_blocks_upload_exceeding_storage_quota(self):
        self.tenant.settings = {"storage_limit_bytes": 100}
        self.tenant.storage_used_bytes = 90
        self.tenant.save(update_fields=["settings", "storage_used_bytes"])

        rf = RequestFactory()
        upload = SimpleUploadedFile("report.txt", b"x" * 20, content_type="text/plain")
        req = rf.post("/api/populate/create/ticket_attachment", data={"file": upload})
        req.tenant = self.tenant
        req.user = SimpleNamespace(is_authenticated=True, tenant_id=self.tenant.tenant_id)

        mw = ApiHardeningMiddleware(lambda r: None)
        resp = mw.process_request(req)
        self.assertIsNotNone(resp)
        self.assertEqual(resp.status_code, 403)
        self.assertIn(b"STORAGE_QUOTA_EXCEEDED", resp.content)

    def test_middleware_blocks_jwt_upload_without_prebound_tenant(self):
        import jwt as pyjwt
        from django.conf import settings

        self.tenant.settings = {"storage_limit_bytes": 100}
        self.tenant.storage_used_bytes = 90
        self.tenant.save(update_fields=["settings", "storage_used_bytes"])

        token = pyjwt.encode({"user_id": 1, "tenant_id": self.tenant.tenant_id}, settings.SECRET_KEY, algorithm="HS256")
        rf = RequestFactory()
        upload = SimpleUploadedFile("report.txt", b"x" * 20, content_type="text/plain")
        req = rf.post("/api/populate/create/ticket_attachment", data={"file": upload}, HTTP_AUTHORIZATION=f"Bearer {token}")

        mw = ApiHardeningMiddleware(lambda r: None)
        resp = mw.process_request(req)
        self.assertIsNotNone(resp)
        self.assertEqual(resp.status_code, 403)
        self.assertIn(b"STORAGE_QUOTA_EXCEEDED", resp.content)


class Stage05AIIsolationTests(TestCase):
    """S0-09: Per-tenant AI-isolation flag."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="ai-co",
            name="AI Co",
            subdomain="aico",
            database_name="default",
            plan="Standard",
            status="Active",
            enabled_modules=["contributions"],
            settings={},
        )
        LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Standard",
            seat_limit=10,
            enabled_modules=["contributions"],
        )
        role = Role.objects.create(name="Member", is_superadmin=True)
        User = get_user_model()
        self.user = User.objects.create_user(
            username="ai_user",
            email="ai@example.com",
            password="pass",
            role=role,
        )
        self.user.tenant_id = self.tenant.tenant_id

    def test_ai_disabled_by_default_and_blocks_endpoint(self):
        self.assertFalse(is_ai_enabled(self.tenant))
        with self.assertRaises(AuthorizationError) as ctx:
            require_ai_access(self.tenant)
        self.assertEqual(ctx.exception.code, "FEATURE_NOT_ENTITLED")

        client = APIClient()
        client.force_authenticate(user=self.user)
        resp = client.post("/api/contributions/ai-parse/", {"text": "Built backend APIs today"}, format="json")
        self.assertEqual(resp.status_code, 403)
        self.assertEqual(resp.json()["error"]["code"], "FEATURE_NOT_ENTITLED")

    def test_ai_enabled_via_tenant_settings_allows_endpoint(self):
        self.tenant.settings = {"ai_enabled": True}
        self.tenant.save(update_fields=["settings"])
        self.assertTrue(is_ai_enabled(self.tenant))

        client = APIClient()
        client.force_authenticate(user=self.user)
        resp = client.post("/api/contributions/ai-parse/", {"text": "Built backend APIs today"}, format="json")
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.json()["success"])
