"""
Phase 1 Security Validation Experiment — ExternalIntegration & X-Integration-Key
==============================================================================
Exercises the real middleware, CORS callback, and Populate 10-stage pipeline
against worst-case attack vectors without modifying populate_core.
"""

from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import RequestFactory, TestCase
from rest_framework.test import APIClient

from control_plane.apps import _cors_allow_external_integrations
from control_plane.licensing import LicenseEnforcement
from control_plane.middleware import TenantIsolationMiddleware
from control_plane.models import ExternalIntegration, Tenant, UserLogin
from control_plane.services import ExternalIntegrationService
from populate_core.pipeline.context import RequestContext


class ExternalIntegrationSecurityExperiment(TestCase):
    def setUp(self):
        User = get_user_model()
        self.tenant_a = Tenant.objects.create(
            tenant_id="sec_tenant_a",
            name="Tenant A Corp",
            subdomain="tenant-a",
            database_name="default",
            status="Active",
            enabled_modules=["attendance", "hr_recruitment", "crm_billing"],
        )
        LicenseEnforcement.issue_license(
            tenant=self.tenant_a,
            plan="Enterprise",
            seat_limit=50,
            enabled_modules=["attendance", "hr_recruitment", "crm_billing"],
        )
        self.tenant_b = Tenant.objects.create(
            tenant_id="sec_tenant_b",
            name="Tenant B Corp",
            subdomain="tenant-b",
            database_name="sec_tenant_b_db",
            status="Active",
            enabled_modules=["attendance"],
        )
        self.admin_a = User.objects.create_user(
            username="sec_admin_a",
            email="admin@tenant-a.example.com",
            password="StrongPassword!123",
            is_superuser=True,
            is_staff=True,
        )
        UserLogin.objects.create(
            email=self.admin_a.email,
            tenant=self.tenant_a,
            user_id=self.admin_a.id,
            is_superadmin=True,
            is_active=True,
        )
        self.rf = RequestFactory()
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin_a)

    def _ctx(self, action="read", tenant_id=None, is_root=False):
        return RequestContext(
            action=action,
            model_name="external_integration",
            user=SimpleNamespace(is_authenticated=True, is_root_admin=is_root, is_superadmin=True),
            tenant_id=tenant_id,
        )

    def test_01_create_rejects_missing_tenant_no_first_fallback(self):
        svc = ExternalIntegrationService()
        ctx = self._ctx(action="create", tenant_id="default", is_root=False)
        with self.assertRaises(Exception) as err:
            svc.before_create(ctx, {"website_base_url": "https://attacker.example.com"})
        self.assertIn("TENANT_REQUIRED", str(getattr(err.exception, "code", err.exception)))

    def test_02_policy_scope_fails_closed_on_missing_or_default_tenant(self):
        ExternalIntegration.objects.create(
            tenant=self.tenant_a,
            website_name="Site A",
            website_base_url="https://tenant-a.example.com",
            api_key="axn_ext_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        )
        svc = ExternalIntegrationService()
        for bad_tid in (None, "", "default", "admin"):
            qs = ExternalIntegration.objects.filter(svc.get_policy_scope(self._ctx(tenant_id=bad_tid, is_root=False)))
            self.assertEqual(qs.count(), 0, f"Leaked rows for tenant_id={bad_tid!r}")

        qs_a = ExternalIntegration.objects.filter(svc.get_policy_scope(self._ctx(tenant_id="sec_tenant_a")))
        self.assertEqual(qs_a.count(), 1)
        qs_b = ExternalIntegration.objects.filter(svc.get_policy_scope(self._ctx(tenant_id="sec_tenant_b")))
        self.assertEqual(qs_b.count(), 0)

    def test_03_api_lifecycle_one_time_reveal_masking_and_rotation(self):
        # 1. Create with attacker-supplied api_key -> must ignore & generate server key
        create_res = self.client.post(
            "/api/populate/create/external_integration",
            {
                "website_name": "Tenant A Web",
                "website_base_url": "https://tenant-a.example.com",
                "allowed_origins": ["https://tenant-a.example.com"],
                "api_key": "attacker_chosen_key_1234567890",
            },
            format="json",
            HTTP_X_TENANT_ID="sec_tenant_a",
        )
        self.assertEqual(create_res.status_code, 201, create_res.data)
        created = create_res.data["data"]
        first_key = created.get("one_time_api_key")
        self.assertTrue(first_key and first_key.startswith("axn_ext_"))
        self.assertNotEqual(first_key, "attacker_chosen_key_1234567890")
        self.assertNotIn("api_key", created)
        self.assertNotIn("api_key_hash", created)
        self.assertTrue(created.get("api_key_prefix", "").startswith("axn_ext_"))

        # Verify DB never stores plaintext key
        row = ExternalIntegration.objects.get(pk=created["id"])
        self.assertTrue(row.api_key.startswith("sha256:"))
        self.assertNotEqual(row.api_key, first_key)
        self.assertEqual(row.api_key_hash, ExternalIntegration.hash_api_key(first_key))

        # 2. Subsequent READ must never leak plaintext key or hash
        read_res = self.client.post(
            "/api/populate/read/external_integration",
            {"limit": 10},
            format="json",
            HTTP_X_TENANT_ID="sec_tenant_a",
        )
        self.assertEqual(read_res.status_code, 200, read_res.data)
        records = read_res.data["data"]
        self.assertEqual(len(records), 1)
        rec = records[0]
        self.assertNotIn("api_key", rec)
        self.assertNotIn("api_key_hash", rec)
        self.assertNotIn("one_time_api_key", rec)
        self.assertEqual(rec["api_key_prefix"], row.api_key_prefix)

        # 3. Direct UPDATE attempting to overwrite api_key must be ignored
        old_hash = row.api_key_hash
        upd_res = self.client.put(
            f"/api/populate/update/external_integration/{row.id}",
            {"api_key": "injected_overwrite_key_1234567890", "website_name": "Tenant A Updated"},
            format="json",
            HTTP_X_TENANT_ID="sec_tenant_a",
        )
        self.assertEqual(upd_res.status_code, 200, upd_res.data)
        row.refresh_from_db()
        self.assertEqual(row.api_key_hash, old_hash)
        self.assertEqual(row.website_name, "Tenant A Updated")

        # 4. ROTATE key -> returns new one_time_api_key once, invalidates old key
        rot_res = self.client.put(
            f"/api/populate/update/external_integration/{row.id}",
            {"regenerate_key": True},
            format="json",
            HTTP_X_TENANT_ID="sec_tenant_a",
        )
        self.assertEqual(rot_res.status_code, 200, rot_res.data)
        second_key = rot_res.data["data"].get("one_time_api_key")
        self.assertTrue(second_key and second_key.startswith("axn_ext_"))
        self.assertNotEqual(second_key, first_key)

        # 5. Middleware accepts NEW key and rejects OLD key
        mw = TenantIsolationMiddleware(lambda req: SimpleNamespace(status_code=200, integration=req.external_integration))
        req_old = self.rf.post("/api/attendance/biometric/punch/", HTTP_X_INTEGRATION_KEY=first_key)
        self.assertEqual(mw(req_old).status_code, 401)

        req_new = self.rf.post("/api/attendance/biometric/punch/", HTTP_X_INTEGRATION_KEY=second_key)
        resp_new = mw(req_new)
        self.assertEqual(resp_new.status_code, 200)
        self.assertEqual(resp_new.integration.pk, row.pk)

    def test_04_middleware_format_origin_and_cors_prefix_attacks(self):
        raw_key = "axn_ext_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
        ExternalIntegration.objects.create(
            tenant=self.tenant_a,
            website_name="Site A",
            website_base_url="https://tenant-a.example.com",
            allowed_origins=["https://tenant-a.example.com"],
            api_key=raw_key,
        )
        mw = TenantIsolationMiddleware(lambda req: SimpleNamespace(status_code=200))

        # Short/empty/whitespace keys fail with 401 BEFORE DB lookup
        with patch("control_plane.models.ExternalIntegration.objects") as mock_mgr:
            for bad_key in ("", "short", "bad key with spaces 123456"):
                res = mw(self.rf.post("/api/attendance/biometric/punch/", HTTP_X_INTEGRATION_KEY=bad_key))
                self.assertEqual(res.status_code, 401)
            mock_mgr.using.assert_not_called()

        # Origin spoof & prefix attacks rejected with 403
        for bad_origin in ("https://evil.example.com", "https://tenant-a.example", "https://"):
            res = mw(
                self.rf.post(
                    "/api/attendance/biometric/punch/",
                    HTTP_X_INTEGRATION_KEY=raw_key,
                    HTTP_ORIGIN=bad_origin,
                )
            )
            self.assertEqual(res.status_code, 403, f"Origin bypass for {bad_origin!r}")

        # Exact allowed origin passes
        res_ok = mw(
            self.rf.post(
                "/api/attendance/biometric/punch/",
                HTTP_X_INTEGRATION_KEY=raw_key,
                HTTP_ORIGIN="https://tenant-a.example.com",
            )
        )
        self.assertEqual(res_ok.status_code, 200)

        # CORS dynamic callback rejects prefix attacks and allows exact match
        self.assertFalse(
            _cors_allow_external_integrations(None, self.rf.get("/", HTTP_ORIGIN="https://tenant-a.example"))
        )
        self.assertFalse(
            _cors_allow_external_integrations(None, self.rf.get("/", HTTP_ORIGIN="https://"))
        )
        self.assertTrue(
            _cors_allow_external_integrations(None, self.rf.get("/", HTTP_ORIGIN="https://tenant-a.example.com"))
        )

    def test_05_orm_save_auto_hashes_legacy_plaintext_key(self):
        legacy = ExternalIntegration.objects.create(
            tenant=self.tenant_a,
            website_name="Legacy Site",
            website_base_url="https://legacy.example.com",
            api_key="ext_legacy_test_key_1234567890",
        )
        legacy.refresh_from_db()
        self.assertTrue(legacy.api_key.startswith("sha256:"))
        self.assertEqual(legacy.api_key_hash, ExternalIntegration.hash_api_key("ext_legacy_test_key_1234567890"))
        self.assertTrue(legacy.api_key_prefix.startswith("ext_legacy"))

    def test_06_string_false_regenerate_key_and_origin_validation(self):
        row = ExternalIntegration.objects.create(
            tenant=self.tenant_a,
            website_name="Safe Site",
            website_base_url="https://safe.example.com",
            allowed_origins=["https://safe.example.com"],
            api_key="axn_ext_cccccccccccccccccccccccccccccccc",
        )
        old_hash = row.api_key_hash
        # String "false" MUST NOT rotate the live API key.
        res = self.client.put(
            f"/api/populate/update/external_integration/{row.id}",
            {"regenerate_key": "false", "website_name": "Safe Site 2"},
            format="json",
            HTTP_X_TENANT_ID="sec_tenant_a",
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertNotIn("one_time_api_key", res.data["data"])
        row.refresh_from_db()
        self.assertEqual(row.api_key_hash, old_hash)

        # Wildcard origin rejected with 400
        bad_origin = self.client.put(
            f"/api/populate/update/external_integration/{row.id}",
            {"allowed_origins": ["https://*.example.com"]},
            format="json",
            HTTP_X_TENANT_ID="sec_tenant_a",
        )
        self.assertEqual(bad_origin.status_code, 400)

        # Suspended tenant & inactive integration rejected by middleware
        mw = TenantIsolationMiddleware(lambda req: SimpleNamespace(status_code=200))
        raw_key = "axn_ext_cccccccccccccccccccccccccccccccc"
        self.assertEqual(
            mw(self.rf.post("/api/attendance/biometric/punch/", HTTP_X_INTEGRATION_KEY=raw_key, HTTP_ORIGIN="https://safe.example.com.evil.com")).status_code,
            403,
        )
        self.assertEqual(
            mw(self.rf.post("/api/attendance/biometric/punch/", HTTP_X_INTEGRATION_KEY=raw_key, HTTP_ORIGIN="http://safe.example.com")).status_code,
            403,
        )
        row.is_active = False
        row.save(update_fields=["is_active"])
        self.assertEqual(mw(self.rf.post("/api/attendance/biometric/punch/", HTTP_X_INTEGRATION_KEY=raw_key)).status_code, 401)
        row.is_active = True
        row.save(update_fields=["is_active"])
        self.tenant_a.status = "Suspended"
        self.tenant_a.save(update_fields=["status"])
        self.assertEqual(mw(self.rf.post("/api/attendance/biometric/punch/", HTTP_X_INTEGRATION_KEY=raw_key)).status_code, 403)
        self.assertFalse(
            _cors_allow_external_integrations(None, self.rf.get("/", HTTP_ORIGIN="https://safe.example.com"))
        )
