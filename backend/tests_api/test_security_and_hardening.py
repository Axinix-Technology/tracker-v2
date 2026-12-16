from django.test import TestCase, override_settings
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from control_plane.licensing import ensure_test_tenant_and_license
from users.models import Role

User = get_user_model()


class CrossOriginAuthAndCorsTestCase(TestCase):
    """Validates cross-origin login, CORS preflight, and untrusted origin rejection."""

    def setUp(self):
        self.role_super, _ = Role.objects.get_or_create(
            name="SuperAdmin", defaults={"is_superadmin": True, "status": 1}
        )
        self.user = User.objects.create_user(
            username="cors_admin",
            email="cors@axinix.test",
            password="CorsPass@2026!",
            role=self.role_super,
        )
        ensure_test_tenant_and_license(tenant_id="axinix", users=[self.user])
        self.client = APIClient()

    def test_cross_origin_preflight_and_login_flow(self):
        # 1. Allowed Workhub origin preflight
        res_opt = self.client.options(
            "/api/auth/login/",
            HTTP_ORIGIN="https://workhub.axinixtechnologies.com",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS="authorization,content-type,x-tenant-id",
            HTTP_HOST="api.axinixtechnologies.com",
        )
        self.assertEqual(res_opt.status_code, 200)
        self.assertEqual(
            res_opt.get("Access-Control-Allow-Origin"),
            "https://workhub.axinixtechnologies.com",
        )
        self.assertEqual(res_opt.get("Access-Control-Allow-Credentials"), "true")

        # 2. Untrusted origin must NOT receive Access-Control-Allow-Origin
        res_evil = self.client.options(
            "/api/auth/login/",
            HTTP_ORIGIN="https://evil.example.com",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
        )
        self.assertIsNone(res_evil.get("Access-Control-Allow-Origin"))

        # 3. Cross-origin POST login succeeds and returns Bearer JWT
        res_login = self.client.post(
            "/api/auth/login/",
            {"username": "cors_admin", "password": "CorsPass@2026!"},
            format="json",
            HTTP_ORIGIN="https://workhub.axinixtechnologies.com",
            HTTP_HOST="api.axinixtechnologies.com",
        )
        self.assertEqual(res_login.status_code, 200)
        self.assertEqual(
            res_login.get("Access-Control-Allow-Origin"),
            "https://workhub.axinixtechnologies.com",
        )
        token = res_login.data["accessToken"]

        # 4. Subsequent cross-origin authenticated request with Bearer JWT succeeds
        res_ctx = self.client.get(
            "/api/auth/me/context/",
            HTTP_AUTHORIZATION=f"Bearer {token}",
            HTTP_ORIGIN="https://workhub.axinixtechnologies.com",
            HTTP_HOST="api.axinixtechnologies.com",
        )
        self.assertEqual(res_ctx.status_code, 200)
        self.assertTrue(res_ctx.data["success"])


class ApiHardeningTests(TestCase):
    """Tests PATCH partial updates, ETag 412/409 concurrency, idempotency, mass-assignment, throttling, upload limits, and SQLi/XSS probes."""

    def setUp(self):
        from django.core.cache import cache
        from populate_core.models import AccessPolicy

        cache.clear()
        self.role_super, _ = Role.objects.get_or_create(
            name="SuperAdmin", defaults={"is_superadmin": True, "status": 1}
        )
        self.role_emp, _ = Role.objects.get_or_create(
            name="Employee", defaults={"is_superadmin": False, "status": 1}
        )
        for model_name in [
            "task", "tasks", "ticket", "tickets", "notification", "notifications",
            "asset", "assets", "feed_post", "leave", "expense", "invoice", "lead",
            "job_opening", "work_contribution",
        ]:
            AccessPolicy.objects.get_or_create(
                role=self.role_emp,
                model_name=model_name,
                defaults={
                    "actions": ["read", "create", "update", "bulk-create", "bulk-update"],
                    "allow_access": {"read": ["*"], "create": ["*"], "update": ["*"], "bulk-create": ["*"], "bulk-update": ["*"]},
                    "status": 1,
                },
            )

        self.admin = User.objects.create_user(
            username="hard_admin", email="hard_admin@axinix.test", password="Pass@2026!", role=self.role_super
        )
        self.emp = User.objects.create_user(
            username="hard_emp", email="hard_emp@axinix.test", password="Pass@2026!", role=self.role_emp
        )
        self.tenant, self.lic = ensure_test_tenant_and_license(
            tenant_id="axinix",
            users=[self.admin, self.emp],
            enabled_modules=["tasks", "tickets", "notifications", "assets", "feed", "attendance", "payroll", "billing", "crm", "recruitment", "contributions", "hr"],
        )
        self.client = APIClient()

    def test_patch_partial_update_and_optimistic_concurrency_412_409(self):
        from tasks.models import Task

        self.client.force_authenticate(user=self.admin)
        res_create = self.client.post(
            "/api/populate/create/task/",
            {"title": "Initial Title", "userStory": "Keep This UserStory"},
            format="json",
        )
        self.assertEqual(res_create.status_code, 201)
        task_id = res_create.data["data"]["id"]

        # GET single record emits ETag header
        res_get = self.client.get(f"/api/populate/read/task/{task_id}/")
        self.assertEqual(res_get.status_code, 200)
        etag = res_get.get("ETag")
        self.assertTrue(etag and etag.startswith('W/"'))

        # Stale If-Match triggers 412 Precondition Failed
        res_412 = self.client.patch(
            f"/api/populate/update/task/{task_id}/",
            {"title": "Should Fail"},
            format="json",
            HTTP_IF_MATCH='W/"stale-etag-000"',
        )
        self.assertEqual(res_412.status_code, 412)

        # Stale expected_updated_at triggers 409 Conflict
        res_409 = self.client.patch(
            f"/api/populate/update/task/{task_id}/",
            {"title": "Should Conflict", "expected_updated_at": "2000-01-01T00:00:00+00:00"},
            format="json",
        )
        self.assertEqual(res_409.status_code, 409)

        # Valid If-Match PATCH updates ONLY supplied field, preserving userStory
        res_ok = self.client.patch(
            f"/api/populate/update/task/{task_id}/",
            {"title": "Patched Title"},
            format="json",
            HTTP_IF_MATCH=etag,
        )
        self.assertEqual(res_ok.status_code, 200)
        t = Task.objects.get(id=task_id)
        self.assertEqual(t.title, "Patched Title")
        self.assertEqual(t.userStory, "Keep This UserStory")

    def test_idempotency_keys_on_license_activate_and_bulk_create(self):
        from tasks.models import Task

        self.client.force_authenticate(user=self.admin)
        # 1. License activation idempotency
        r1 = self.client.post(
            "/api/platform/licenses/activate/",
            {"signed_token": self.lic.signed_token},
            format="json",
            HTTP_IDEMPOTENCY_KEY="act-key-1",
        )
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.get("X-Idempotent-Replayed"), "false")

        r2 = self.client.post(
            "/api/platform/licenses/activate/",
            {"signed_token": self.lic.signed_token},
            format="json",
            HTTP_IDEMPOTENCY_KEY="act-key-1",
        )
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.get("X-Idempotent-Replayed"), "true")

        # 2. Bulk-create idempotency (second call replays without duplicating Task rows)
        b1 = self.client.post(
            "/api/populate/bulk-create/task/",
            [{"title": "Idempotent Bulk Task"}],
            format="json",
            HTTP_IDEMPOTENCY_KEY="bulk-key-1",
        )
        self.assertEqual(b1.status_code, 201)
        self.assertEqual(Task.objects.filter(title="Idempotent Bulk Task").count(), 1)

        b2 = self.client.post(
            "/api/populate/bulk-create/task/",
            [{"title": "Idempotent Bulk Task"}],
            format="json",
            HTTP_IDEMPOTENCY_KEY="bulk-key-1",
        )
        self.assertEqual(b2.status_code, 201)
        self.assertEqual(b2.get("X-Idempotent-Replayed"), "true")
        self.assertEqual(Task.objects.filter(title="Idempotent Bulk Task").count(), 1)

    def test_mass_assignment_blocked_across_registered_apps(self):
        self.client.force_authenticate(user=self.emp)
        app_samples = [
            ("user", {"username": "x", "role": self.role_super.id}),
            ("task", {"title": "Hack", "is_superadmin": True}),
            ("ticket", {"title": "Hack", "tenant_id": "other-org"}),
            ("notification", {"title": "Hack", "is_superuser": True}),
            ("asset", {"name": "Hack", "is_admin": True}),
            ("feed_post", {"content": "Hack", "is_staff": True}),
            ("leave", {"reason": "Hack", "license_key": "FAKE"}),
            ("expense", {"title": "Hack", "organization": 99}),
            ("invoice", {"title": "Hack", "token_version": 999}),
            ("lead", {"name": "Hack", "is_root_admin": True}),
            ("job_opening", {"title": "Hack", "signed_token": "forged"}),
            ("work_contribution", {"summary": "Hack", "isSuperAdmin": True}),
        ]
        for model_name, payload in app_samples:
            res = self.client.post(f"/api/populate/create/{model_name}/", payload, format="json")
            self.assertEqual(res.status_code, 403, f"Expected 403 mass-assignment block on {model_name}, got {res.status_code}")

        # Bulk-create mass-assignment also blocked
        res_bulk = self.client.post(
            "/api/populate/bulk-create/task/",
            [{"title": "Bulk Hack", "is_superadmin": True}],
            format="json",
        )
        self.assertEqual(res_bulk.status_code, 403)

    def test_rate_limiting_on_login_change_password_and_licenses(self):
        from django.core.cache import cache
        from rest_framework.throttling import ScopedRateThrottle

        cache.clear()
        orig_rates = dict(ScopedRateThrottle.THROTTLE_RATES)
        ScopedRateThrottle.THROTTLE_RATES = {**orig_rates, "auth_login": "2/min", "auth_password": "2/min", "license_ops": "2/min"}
        try:
            # 1. Login throttle
            for _ in range(2):
                self.client.post("/api/auth/login/", {"username": "hard_admin", "password": "wrong"}, format="json")
            r_login = self.client.post("/api/auth/login/", {"username": "hard_admin", "password": "wrong"}, format="json")
            self.assertEqual(r_login.status_code, 429)

            # 2. Change-password throttle
            self.client.force_authenticate(user=self.admin)
            for _ in range(2):
                self.client.post("/api/auth/change-password/", {"old_password": "x", "new_password": "y"}, format="json")
            r_pw = self.client.post("/api/auth/change-password/", {"old_password": "x", "new_password": "y"}, format="json")
            self.assertEqual(r_pw.status_code, 429)

            # 3. License ops throttle
            for _ in range(2):
                self.client.post("/api/platform/licenses/heartbeat/", {}, format="json")
            r_lic = self.client.post("/api/platform/licenses/heartbeat/", {}, format="json")
            self.assertEqual(r_lic.status_code, 429)
        finally:
            ScopedRateThrottle.THROTTLE_RATES = orig_rates

    def test_upload_type_limit_and_sqli_xss_filter_probes(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        self.client.force_authenticate(user=self.admin)
        # Executable upload blocked
        bad_file = SimpleUploadedFile("payload.exe", b"MZ-binary", content_type="application/octet-stream")
        res_up = self.client.post("/api/populate/create/task/", {"file": bad_file}, format="multipart")
        self.assertEqual(res_up.status_code, 400)
        self.assertEqual(res_up.json()["error"]["code"], "INVALID_UPLOAD_TYPE")

        # SQLi & XSS probes in Populate filters return safe 200/400 (never 500 or table drop)
        for probe in ["1' OR '1'='1", "'; DROP TABLE tasks_task;--", "<script>alert(1)</script>"]:
            res_probe = self.client.post(
                "/api/populate/read/tasks/",
                {"filter": {"title__icontains": probe}},
                format="json",
            )
            self.assertIn(res_probe.status_code, (200, 400))

    def test_health_and_version_endpoints_unauthenticated(self):
        self.client.force_authenticate(user=None)
        r_health = self.client.get("/api/health/")
        self.assertEqual(r_health.status_code, 200)
        self.assertEqual(r_health.data["status"], "healthy")
        self.assertEqual(r_health.data["database"], "ok")
        self.assertEqual(r_health.data["cache"], "ok")

        r_ver = self.client.get("/api/version/")
        self.assertEqual(r_ver.status_code, 200)
        import json
        from pathlib import Path
        from django.conf import settings as dj_settings
        ver_data = json.loads((Path(dj_settings.BASE_DIR).parent / "version.json").read_text(encoding="utf-8"))
        self.assertEqual(r_ver.data["version"], ver_data["version"])

