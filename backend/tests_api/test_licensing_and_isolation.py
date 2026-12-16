import datetime
from django.test import TestCase, TransactionTestCase, override_settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import connections
from django.utils import timezone
from rest_framework.test import APIClient
import jwt

from control_plane.models import License, PlatformRole, PlatformUser, Tenant, UserLogin
from control_plane.licensing import LicenseEnforcement, get_signing_private_key
from populate_core.models import AuditLog
from populate_core.pipeline.context import current_tenant_db_var, current_tenant_id_var
from tasks.models import Task
from users.models import Role

User = get_user_model()


class LicensingLifecycleAndFailuresTestCase(TestCase):
    """
    Tests every license lifecycle endpoint and failure path:
    - issue (201), activate (200), validate/heartbeat (200), renew (200),
      upgrade (200), suspend (200), revoke (200), deactivate (200)
    - missing license, expired grace (read-only), expired hard-lock,
      revoked, suspended, over seat limit, forged token, replayed token,
      clock-skew tolerance, non-populate endpoint gating, and audit logs.
    """

    def setUp(self):
        self.root_role, _ = PlatformRole.objects.get_or_create(
            role_id="root_admin",
            defaults={"name": "Root Admin", "is_root_admin": True, "permissions": {"*": ["*"]}},
        )
        self.root_user = PlatformUser.objects.create(
            username="lic_root",
            email="lic_root@axinix.com",
            role=self.root_role,
            is_active=True,
        )
        self.root_user.set_password("RootPass@2026!")
        self.root_user.save()
        self.root_user.plane = "platform"
        self.root_user.is_root_admin = True

        self.tenant = Tenant.objects.create(
            tenant_id="org-alpha",
            name="Org Alpha",
            subdomain="alpha",
            database_name="default",
            plan="Standard",
            status="Active",
            enabled_modules=["tasks", "contributions"],
            settings={"ai_enabled": True},
        )
        self.super_role, _ = Role.objects.get_or_create(name="SuperAdmin", defaults={"is_superadmin": True, "status": 1})
        self.alpha_admin = User.objects.create_user(
            username="alpha_admin",
            email="admin@alpha.test",
            password="AlphaPass@2026!",
            role=self.super_role,
        )
        UserLogin.objects.create(
            email=self.alpha_admin.email,
            tenant=self.tenant,
            user_id=self.alpha_admin.id,
            is_superadmin=True,
            is_active=True,
        )
        self.alpha_admin.plane = "client"
        self.alpha_admin.tenant_id = "org-alpha"
        self.alpha_admin.is_super_admin = True

        self.client = APIClient()

    def test_missing_license_blocks_protected_routes_fail_closed(self):
        self.client.force_authenticate(user=self.alpha_admin)
        res_pop = self.client.get("/api/populate/read/tasks")
        self.assertEqual(res_pop.status_code, 403)
        self.assertEqual(res_pop.data["error"]["code"], "LICENSE_MISSING")

        res_ai = self.client.post("/api/contributions/ai-parse/", {"text": "Built API"}, format="json")
        self.assertEqual(res_ai.status_code, 403)
        self.assertEqual(res_ai.data["error"]["code"], "LICENSE_MISSING")

    def test_full_lifecycle_issue_activate_heartbeat_upgrade_renew_suspend_deactivate_revoke(self):
        # 1. Issue (201)
        self.client.force_authenticate(user=self.root_user)
        res_issue = self.client.post(
            "/api/platform/licenses/issue/",
            {
                "tenant_id": "org-alpha",
                "plan": "Standard",
                "seat_limit": 2,
                "enabled_modules": ["tasks", "contributions"],
                "valid_days": 30,
                "grace_period_days": 7,
            },
            format="json",
        )
        self.assertEqual(res_issue.status_code, 201)
        token_v1 = res_issue.data["data"]["signedToken"]
        self.assertTrue(token_v1)
        self.assertEqual(res_issue.data["data"]["seatLimit"], 2)

        # 2. Client activates license (200)
        self.client.force_authenticate(user=self.alpha_admin)
        res_act = self.client.post("/api/platform/licenses/activate/", {"signed_token": token_v1}, format="json")
        self.assertEqual(res_act.status_code, 200)

        # 3. Validate / Heartbeat (200) and non-populate route allowed
        res_hb = self.client.post("/api/platform/licenses/heartbeat/", {"signed_token": token_v1}, format="json")
        self.assertEqual(res_hb.status_code, 200)
        res_ai = self.client.post("/api/contributions/ai-parse/", {"text": "Fixed backend API"}, format="json")
        self.assertEqual(res_ai.status_code, 200)

        # 4. Seat limit enforcement (currently 1 user; creating 2nd succeeds, 3rd rejected 403 SEAT_LIMIT_EXCEEDED)
        res_u2 = self.client.post(
            "/api/populate/create/user",
            {"username": "alpha_u2", "email": "u2@alpha.test", "password": "UserPass@2026!"},
            format="json",
        )
        self.assertEqual(res_u2.status_code, 201)
        res_u3 = self.client.post(
            "/api/populate/create/user",
            {"username": "alpha_u3", "email": "u3@alpha.test", "password": "UserPass@2026!"},
            format="json",
        )
        self.assertEqual(res_u3.status_code, 403)
        self.assertEqual(res_u3.data["error"]["code"], "SEAT_LIMIT_EXCEEDED")

        # 5. Upgrade (200) rotates token_version & unlocks payroll + higher seats
        self.client.force_authenticate(user=self.root_user)
        res_upg = self.client.post(
            "/api/platform/licenses/upgrade/",
            {"tenant_id": "org-alpha", "plan": "Enterprise", "seat_limit": 5, "enabled_modules": ["tasks", "payroll"]},
            format="json",
        )
        self.assertEqual(res_upg.status_code, 200)
        token_v2 = res_upg.data["data"]["signedToken"]
        self.assertNotEqual(token_v1, token_v2)

        # 6. Replay of superseded token_v1 is rejected (403 LICENSE_TOKEN_REPLAYED)
        self.client.force_authenticate(user=self.alpha_admin)
        res_replay = self.client.post("/api/platform/licenses/activate/", {"signed_token": token_v1}, format="json")
        self.assertEqual(res_replay.status_code, 403)
        self.assertEqual(res_replay.data["error"]["code"], "LICENSE_TOKEN_REPLAYED")

        # 7. Renew (200)
        self.client.force_authenticate(user=self.root_user)
        res_ren = self.client.post("/api/platform/licenses/renew/", {"tenant_id": "org-alpha", "extend_days": 365}, format="json")
        self.assertEqual(res_ren.status_code, 200)

        # 8. Suspend (200) -> Client blocked (403 LICENSE_SUSPENDED)
        res_susp = self.client.post("/api/platform/licenses/suspend/", {"tenant_id": "org-alpha", "reason": "Non-payment"}, format="json")
        self.assertEqual(res_susp.status_code, 200)
        self.client.force_authenticate(user=self.alpha_admin)
        self.assertEqual(self.client.get("/api/populate/read/tasks").status_code, 403)

        # 9. Deactivate (200) -> Client blocked (403 LICENSE_DEACTIVATED)
        self.client.force_authenticate(user=self.root_user)
        res_deact = self.client.post("/api/platform/licenses/deactivate/", {"tenant_id": "org-alpha"}, format="json")
        self.assertEqual(res_deact.status_code, 200)

        # 10. Revoke (200) -> Permanent revocation, cannot renew
        res_rev = self.client.post("/api/platform/licenses/revoke/", {"tenant_id": "org-alpha", "reason": "Fraud"}, format="json")
        self.assertEqual(res_rev.status_code, 200)
        res_ren_after = self.client.post("/api/platform/licenses/renew/", {"tenant_id": "org-alpha", "extend_days": 30}, format="json")
        self.assertEqual(res_ren_after.status_code, 403)
        self.assertEqual(res_ren_after.data["error"]["code"], "LICENSE_REVOKED")

        # Audit logs recorded for license lifecycle
        self.assertGreaterEqual(AuditLog.objects.filter(entity="license").count(), 5)

    def test_fail_closed_when_production_signing_keys_missing(self):
        import sys
        from unittest.mock import patch
        from control_plane.licensing import get_signing_private_key, get_verification_public_key
        from populate_core.response.exceptions import AuthorizationError

        with override_settings(DEBUG=False, TESTING=False, LICENSE_SIGNING_PRIVATE_KEY="", LICENSE_PUBLIC_KEY=""):
            with patch.dict("os.environ", {"LICENSE_SIGNING_PRIVATE_KEY": "", "LICENSE_PUBLIC_KEY": ""}, clear=False):
                with patch.object(sys, "argv", ["gunicorn"]):
                    with self.assertRaises(AuthorizationError) as ctx1:
                        get_signing_private_key()
                    self.assertEqual(ctx1.exception.code, "LICENSE_SIGNING_KEY_MISSING")
                    with self.assertRaises(AuthorizationError) as ctx2:
                        get_verification_public_key()
                    self.assertEqual(ctx2.exception.code, "LICENSE_VERIFICATION_KEY_MISSING")

    def test_forged_token_rejected(self):
        LicenseEnforcement.issue_license(tenant=self.tenant, enabled_modules=["tasks"])
        forged = jwt.encode({"sub": "org-alpha", "jti": "fake", "ver": 1, "exp": 9999999999}, "wrong-secret", algorithm="HS256")
        self.client.force_authenticate(user=self.alpha_admin)
        res = self.client.post("/api/platform/licenses/activate/", {"signed_token": forged}, format="json")
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.data["error"]["code"], "LICENSE_TOKEN_INVALID")

    def test_grace_read_only_mode_and_hard_lock_on_expiry_and_clock_skew(self):
        lic = LicenseEnforcement.issue_license(tenant=self.tenant, enabled_modules=["tasks"], grace_period_days=7)
        self.client.force_authenticate(user=self.alpha_admin)

        # Clock skew tolerance: expired 120s ago (< 300s leeway) -> still writable
        lic.expires_at = timezone.now() - datetime.timedelta(seconds=120)
        lic.grace_until = lic.expires_at + datetime.timedelta(days=7)
        lic.save()
        res_skew = self.client.post("/api/populate/create/task", {"title": "Within skew"}, format="json")
        self.assertEqual(res_skew.status_code, 201)

        # Grace period (expired 2 days ago, within 7-day grace) -> Reads allowed, writes blocked (403 LICENSE_EXPIRED_READ_ONLY)
        lic.expires_at = timezone.now() - datetime.timedelta(days=2)
        lic.grace_until = lic.expires_at + datetime.timedelta(days=7)
        lic.save()
        res_read = self.client.get("/api/populate/read/tasks")
        self.assertEqual(res_read.status_code, 200)
        res_write = self.client.post("/api/populate/create/task", {"title": "Blocked write"}, format="json")
        self.assertEqual(res_write.status_code, 403)
        self.assertEqual(res_write.data["error"]["code"], "LICENSE_EXPIRED_READ_ONLY")

        # Hard expired (past grace) -> Reads & writes locked (403 LICENSE_EXPIRED), data still preserved
        lic.expires_at = timezone.now() - datetime.timedelta(days=15)
        lic.grace_until = timezone.now() - datetime.timedelta(days=8)
        lic.save()
        res_locked = self.client.get("/api/populate/read/tasks")
        self.assertEqual(res_locked.status_code, 403)
        self.assertEqual(res_locked.data["error"]["code"], "LICENSE_EXPIRED")
        self.assertEqual(Task.objects.filter(title="Within skew").count(), 1)


class MultiTenantIsolationTestCase(TestCase):
    """Tests cross-tenant spoofing rejection and physical DB router isolation."""

    def setUp(self):
        self.super_role, _ = Role.objects.get_or_create(name="SuperAdmin", defaults={"is_superadmin": True, "status": 1})
        self.tenant_a = Tenant.objects.create(
            tenant_id="tenant-a",
            name="Tenant A",
            subdomain="tenanta",
            database_name="tracker_tenanta",
            status="Active",
            enabled_modules=["tasks"],
        )
        self.tenant_b = Tenant.objects.create(
            tenant_id="tenant-b",
            name="Tenant B",
            subdomain="tenantb",
            database_name="tracker_tenantb",
            status="Active",
            enabled_modules=["tasks", "payroll"],
        )
        LicenseEnforcement.issue_license(tenant=self.tenant_a, enabled_modules=["tasks"])
        LicenseEnforcement.issue_license(tenant=self.tenant_b, enabled_modules=["tasks", "payroll"])

        self.user_a = User.objects.create_user(username="user_a", email="a@tenanta.test", password="PassA@2026!", role=self.super_role)
        UserLogin.objects.create(email=self.user_a.email, tenant=self.tenant_a, user_id=self.user_a.id, is_superadmin=True, is_active=True)

        self.client = APIClient()

    def test_cross_tenant_header_spoofing_blocked(self):
        # Login as Tenant A to obtain real JWT
        res_login = self.client.post("/api/auth/login/", {"username": "user_a", "password": "PassA@2026!"}, format="json")
        self.assertEqual(res_login.status_code, 200)
        jwt_a = res_login.data["accessToken"]

        # Attempt to spoof Tenant B headers while carrying Tenant A's JWT -> 403 CROSS_TENANT_ACCESS_DENIED
        res_spoof = self.client.get(
            "/api/populate/read/salary_structure",
            HTTP_AUTHORIZATION=f"Bearer {jwt_a}",
            HTTP_X_TENANT_ID="tenant-b",
            HTTP_X_TENANT_SLUG="tenantb",
        )
        self.assertEqual(res_spoof.status_code, 403)
        self.assertEqual(res_spoof.data["error"]["code"], "CROSS_TENANT_ACCESS_DENIED")

        # Also blocked on /api/auth/me/context/ and /api/auth/license/status/
        res_ctx = self.client.get(
            "/api/auth/me/context/",
            HTTP_AUTHORIZATION=f"Bearer {jwt_a}",
            HTTP_X_TENANT_ID="tenant-b",
        )
        self.assertEqual(res_ctx.status_code, 403)
        self.assertEqual(res_ctx.data["error"]["code"], "CROSS_TENANT_ACCESS_DENIED")

    def test_tenant_database_router_routes_to_isolated_tenant_db(self):
        from populate_core.router import TenantDatabaseRouter, TenantDatabaseUnboundError

        router = TenantDatabaseRouter()
        with override_settings(
            POPULATE_CONFIG={
                "ENABLE_TENANT": True,
                "ENFORCE_TENANT_ISOLATION": True,
                "SHARED_APPS": ["control_plane", "populate_core", "auth", "contenttypes", "sessions", "authtoken", "admin"],
            }
        ):
            # Shared control plane models always route to default
            self.assertEqual(router.db_for_read(Tenant), "default")
            self.assertEqual(router.db_for_write(License), "default")

            # Unbound tenant context fails closed
            tok = current_tenant_db_var.set("")
            try:
                with self.assertRaises(TenantDatabaseUnboundError):
                    router.db_for_read(Task)
            finally:
                current_tenant_db_var.reset(tok)

            # Bound tenant DB routes strictly to that tenant's physical DB alias
            tok_a = current_tenant_db_var.set("tracker_tenanta")
            try:
                self.assertEqual(router.db_for_read(Task), "tracker_tenanta")
                self.assertEqual(router.db_for_write(Task), "tracker_tenanta")
            finally:
                current_tenant_db_var.reset(tok_a)

    def test_server_side_excel_export_endpoint(self):
        # Unauthenticated export rejected (401/403)
        res_unauth = self.client.post("/api/export/excel/", {"data": [{"a": 1}]}, format="json")
        self.assertIn(res_unauth.status_code, (401, 403))

        # Licensed tenant export returns valid OOXML .xlsx binary
        self.client.force_authenticate(user=self.user_a)
        self.user_a.plane = "client"
        self.user_a.tenant_id = "tenant-a"
        res_ok = self.client.post(
            "/api/export/excel/",
            {
                "model": "task",
                "filename": "audit_export",
                "sheetName": "Tasks",
                "columns": [{"header": "Title", "key": "title"}, {"header": "Formula", "key": "formula"}],
                "data": [{"title": "Release Audit", "formula": "=CMD|'/C calc'!A0"}],
            },
            format="json",
        )
        self.assertEqual(res_ok.status_code, 200)
        self.assertEqual(
            res_ok["Content-Type"],
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        self.assertTrue(res_ok.content.startswith(b"PK\x03\x04"))
        self.assertIn("attachment; filename=\"audit_export_", res_ok["Content-Disposition"])
        import io, zipfile
        with zipfile.ZipFile(io.BytesIO(res_ok.content)) as zf:
            sheet_xml = zf.read("xl/worksheets/sheet1.xml").decode("utf-8")
        self.assertIn("'=CMD|", sheet_xml)
