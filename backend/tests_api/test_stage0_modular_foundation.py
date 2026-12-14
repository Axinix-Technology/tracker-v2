from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from populate_core.registry.model_registry import ModelRegistry
from populate_core.response.exceptions import AuthorizationError, ValidationError
from rest_framework.test import APIClient

from populate_core.models import AuditLog
from control_plane.licensing import LicenseEnforcement, require_feature
from control_plane.models import ProvisioningRun, Tenant
from control_plane.provisioning import TenantProvisioningService, validate_database_name
from control_plane.registry import (
    CLIENT_BUSINESS_MODULES,
    CLIENT_CORE_MODELS,
    PLATFORM_MODELS,
    get_module_for_model,
)
from users.models import Role
from users.signals import get_context_version


class Stage0RegistryInvariantTests(TestCase):
    """S0-04: Zero unmapped models and zero overlaps across registry sets."""

    def test_registry_sets_are_pairwise_disjoint(self):
        self.assertEqual(PLATFORM_MODELS & CLIENT_CORE_MODELS, set())
        for mod_key, mod_models in CLIENT_BUSINESS_MODULES.items():
            self.assertEqual(PLATFORM_MODELS & mod_models, set(), f"Overlap with platform in {mod_key}")
            self.assertEqual(CLIENT_CORE_MODELS & mod_models, set(), f"Overlap with core in {mod_key}")
            for other_key, other_models in CLIENT_BUSINESS_MODULES.items():
                if mod_key != other_key:
                    self.assertEqual(mod_models & other_models, set(), f"Overlap {mod_key} vs {other_key}")

    def test_canonical_homes_and_zero_unmapped_models(self):
        self.assertEqual(get_module_for_model("hr_policy"), "core")
        self.assertEqual(get_module_for_model("comments_thread"), "tasks")
        unmapped = [m for m in ModelRegistry.get_all().keys() if get_module_for_model(m) is None]
        self.assertEqual(unmapped, [], f"Unmapped registered models: {unmapped}")


class Stage0TierMatrixAndPropagationTests(TestCase):
    """S0-06, S0-07, S0-10: Tier toggle matrix, instant propagation, and seat limits."""

    def setUp(self):
        self.tenant = Tenant.objects.create(
            tenant_id="pilot-co",
            name="Pilot Co",
            subdomain="pilotco",
            database_name="default",
            plan="Standard",
            status="Active",
            enabled_modules=[],
        )
        LicenseEnforcement.issue_license(
            tenant=self.tenant,
            plan="Standard",
            seat_limit=2,
            enabled_modules=[],
            actor="TestSuite",
        )
        self.ctx = SimpleNamespace(tenant_id=self.tenant.tenant_id)

    def test_attendance_tier_toggle_matrix(self):
        # M1: Core Only -> 403 MODULE_NOT_SUBSCRIBED
        with self.assertRaises(AuthorizationError) as cm:
            require_feature(self.ctx, "attendance", "check_in_out")
        self.assertEqual(cm.exception.code, "MODULE_NOT_SUBSCRIBED")

        # M2: Attendance Standard -> Std OK, Pro/Scale -> 403 FEATURE_NOT_ENTITLED
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Standard", enabled_modules=["attendance"], actor="TestSuite"
        )
        require_feature(self.ctx, "attendance", "check_in_out")
        with self.assertRaises(AuthorizationError) as cm_pro:
            require_feature(self.ctx, "attendance", "shift_rosters")
        self.assertEqual(cm_pro.exception.code, "FEATURE_NOT_ENTITLED")

        # M3: Attendance Professional -> Pro OK, Scale -> 403 FEATURE_NOT_ENTITLED
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Professional", enabled_modules=["attendance"], actor="TestSuite"
        )
        require_feature(self.ctx, "attendance", "shift_rosters")
        with self.assertRaises(AuthorizationError) as cm_scale:
            require_feature(self.ctx, "attendance", "comp_off")
        self.assertEqual(cm_scale.exception.code, "FEATURE_NOT_ENTITLED")

        # M3b: Attendance Scale -> Scale OK
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Scale", enabled_modules=["attendance"], actor="TestSuite"
        )
        require_feature(self.ctx, "attendance", "comp_off")

        # M5: Downgrade -> immediate 403 + context version bumped + before/after audit
        ver_before = get_context_version(self.tenant.tenant_id)
        LicenseEnforcement.upgrade_license(
            tenant=self.tenant, plan="Standard", enabled_modules=[], actor="TestSuite"
        )
        ver_after = get_context_version(self.tenant.tenant_id)
        self.assertGreater(ver_after, ver_before)
        with self.assertRaises(AuthorizationError) as cm_down:
            require_feature(self.ctx, "attendance", "check_in_out")
        self.assertEqual(cm_down.exception.code, "MODULE_NOT_SUBSCRIBED")
        self.assertTrue(
            AuditLog.objects.filter(action="LICENSE_UPGRADE", entity="license").exists()
        )

    def test_seat_limit_enforced_with_lock(self):
        with self.assertRaises(AuthorizationError) as cm:
            LicenseEnforcement.validate_access(tenant=self.tenant, action="create", model_name="user", seat_increment=3)
        self.assertEqual(cm.exception.code, "SEAT_LIMIT_EXCEEDED")


class Stage0ProvisioningAndExportTests(TestCase):
    """S0-03 & S0-05: Provisioning validation/rollback and ServerExcelExportView gating."""

    def test_validate_database_name_allowlist(self):
        self.assertEqual(validate_database_name("tracker_acme_01"), "tracker_acme_01")
        with self.assertRaises(ValidationError):
            validate_database_name("tracker_bad; DROP DATABASE mysql;--")

    def test_provisioning_rollback_on_migration_failure(self):
        tenant = Tenant.objects.create(
            tenant_id="fail-co",
            name="Fail Co",
            subdomain="failco",
            database_name="tracker_fail_co",
            plan="Standard",
            status="Provisioning",
            enabled_modules=["attendance"],
        )
        with patch("control_plane.provisioning.call_command", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                TenantProvisioningService.provision(
                    tenant=tenant,
                    admin_email="admin@failco.com",
                    admin_password="Password123!",
                )
        tenant.refresh_from_db()
        run = ProvisioningRun.objects.filter(tenant=tenant).first()
        self.assertEqual(tenant.status, "Provisioning_Failed")
        self.assertEqual(run.status, "Failed")

    def test_export_requires_entitled_model(self):
        tenant = Tenant.objects.create(
            tenant_id="exp-co",
            name="Export Co",
            subdomain="expco",
            database_name="default",
            plan="Standard",
            status="Active",
            enabled_modules=["attendance"],
        )
        LicenseEnforcement.issue_license(
            tenant=tenant, plan="Standard", seat_limit=25, enabled_modules=["attendance"], actor="TestSuite"
        )
        role, _ = Role.objects.get_or_create(name="SuperAdmin", defaults={"is_superadmin": True, "status": 1})
        User = get_user_model()
        user = User.objects.create_user(username="exp@expco.com", email="exp@expco.com", password="Password123!", role=role)
        user.plane = "client"
        user.tenant_id = tenant.tenant_id

        client = APIClient()
        client.force_authenticate(user=user)

        resp_missing = client.post("/api/export/excel/", {"data": [{"a": 1}]}, format="json")
        self.assertEqual(resp_missing.status_code, 400)

        resp_forbidden = client.post("/api/export/excel/", {"model": "payroll", "data": [{"a": 1}]}, format="json")
        self.assertEqual(resp_forbidden.status_code, 403)

        resp_ok = client.post("/api/export/excel/", {"model": "attendance", "data": [{"employee": "A"}]}, format="json")
        self.assertEqual(resp_ok.status_code, 200)
