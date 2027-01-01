"""
Dynamic Tenant Database Provisioning & Rollback Service (Lean S0-03)
==================================================================
Creates isolated tenant databases (`tracker_<subdomain>`), registers DB aliases
dynamically in `django.db.connections.databases`, runs migrations, seeds initial
SuperAdmin Role/User/UserLogin/License, and performs compensating DDL rollback
on any failure.
"""

import copy
import logging
import os
import re
from typing import Any

from django.core.management import call_command
from django.db import connections
from django.utils import timezone
from populate_core.response.exceptions import ValidationError

logger = logging.getLogger("control_plane.provisioning")

DB_NAME_PATTERN = re.compile(r"^tracker_[a-z0-9_]{2,60}$")


def validate_database_name(database_name: str) -> str:
    clean = (database_name or "").strip()
    if not DB_NAME_PATTERN.match(clean):
        raise ValidationError(
            "Invalid tenant database name. Must match ^tracker_[a-z0-9_]{2,60}$.",
            code="INVALID_DATABASE_NAME",
            status_code=400,
        )
    return clean


def register_tenant_database(database_name: str) -> str:
    """Dynamically register a tenant DB alias in django.db.connections.databases."""
    if not database_name or database_name == "default":
        return "default"
    default_db_name = str(connections.databases.get("default", {}).get("NAME", "")).strip()
    if default_db_name and database_name == default_db_name:
        return "default"

    validate_database_name(database_name)
    if database_name in connections.databases:
        return database_name

    default_cfg = copy.deepcopy(connections.databases["default"])
    engine = default_cfg.get("ENGINE", "")
    if "sqlite3" in engine:
        base_name = str(default_cfg.get("NAME", "db.sqlite3"))
        if base_name == ":memory:":
            default_cfg["NAME"] = f"file:{database_name}?mode=memory&cache=shared"
        else:
            default_cfg["NAME"] = os.path.join(os.path.dirname(base_name), f"{database_name}.sqlite3")
    else:
        default_cfg["NAME"] = database_name

    connections.databases[database_name] = default_cfg
    return database_name


def unregister_tenant_database(database_name: str) -> None:
    if not database_name or database_name == "default":
        return
    try:
        if database_name in connections:
            connections[database_name].close()
    except Exception:
        pass
    connections.databases.pop(database_name, None)


def hydrate_active_tenant_databases() -> int:
    """Register all active tenant DBs into connections.databases on boot."""
    from control_plane.models import Tenant

    count = 0
    try:
        for db_name in (
            Tenant.objects.using("default")
            .filter(status__in=("Active", "Trial"), lifecycle_status=1)
            .values_list("database_name", flat=True)
        ):
            if db_name and db_name != "default" and DB_NAME_PATTERN.match(db_name):
                register_tenant_database(db_name)
                count += 1
    except Exception:
        logger.debug("Skipping tenant DB hydration (control_plane_tenants not ready yet).")
    return count


def _create_physical_database(database_name: str) -> None:
    validate_database_name(database_name)
    default_cfg = connections.databases["default"]
    engine = default_cfg.get("ENGINE", "")
    if "sqlite3" in engine:
        return
    with connections["default"].cursor() as cursor:
        cursor.execute(
            f"CREATE DATABASE IF NOT EXISTS `{database_name}` "
            "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
        )


def _drop_physical_database(database_name: str) -> None:
    validate_database_name(database_name)
    default_cfg = connections.databases["default"]
    engine = default_cfg.get("ENGINE", "")
    if "sqlite3" in engine:
        tenant_cfg = connections.databases.get(database_name, {})
        db_path = str(tenant_cfg.get("NAME", ""))
        unregister_tenant_database(database_name)
        if db_path and not db_path.startswith("file:") and os.path.exists(db_path):
            try:
                os.remove(db_path)
            except OSError:
                pass
        return

    unregister_tenant_database(database_name)
    with connections["default"].cursor() as cursor:
        cursor.execute(f"DROP DATABASE IF EXISTS `{database_name}`")


class TenantProvisioningService:
    @classmethod
    def provision(
        cls,
        tenant: Any,
        admin_email: str,
        admin_password: str,
        admin_first_name: str = "Admin",
        admin_last_name: str = "User",
        plan: str | None = None,
        seat_limit: int = 25,
        enabled_modules: list[str] | None = None,
        module_entitlements: dict[str, Any] | None = None,
        actor: str = "RootAdmin",
    ) -> Any:
        from control_plane.licensing import LicenseEnforcement
        from control_plane.models import ProvisioningRun, UserLogin
        from django.contrib.auth import get_user_model
        from users.models import Role

        db_name = validate_database_name(tenant.database_name)
        run = ProvisioningRun.objects.using("default").create(
            tenant=tenant,
            database_name=db_name,
            status="In Progress",
            steps_completed=[],
            initiated_by=actor,
        )
        steps: list[str] = []
        created_db = False

        try:
            _create_physical_database(db_name)
            created_db = True
            steps.append("create_database")

            register_tenant_database(db_name)
            steps.append("register_connection")

            call_command("migrate", database=db_name, interactive=False, verbosity=0)
            steps.append("run_migrations")

            super_role, _ = Role.objects.using(db_name).get_or_create(
                name="SuperAdmin",
                defaults={"is_superadmin": True, "status": 1},
            )
            UserModel = get_user_model()
            admin_user = UserModel(
                username=admin_email.strip().lower(),
                email=admin_email.strip().lower(),
                first_name=admin_first_name,
                last_name=admin_last_name,
                role=super_role,
                is_active=True,
                is_staff=True,
                is_superuser=True,
                status=1,
            )
            admin_user.set_password(admin_password)
            admin_user.save(using=db_name)
            steps.append("seed_tenant_admin")

            UserLogin.objects.using("default").update_or_create(
                email=admin_user.email,
                tenant=tenant,
                defaults={
                    "user_id": admin_user.id,
                    "is_superadmin": True,
                    "is_active": True,
                    "lifecycle_status": 1,
                },
            )
            steps.append("seed_user_login")

            LicenseEnforcement.issue_license(
                tenant=tenant,
                plan=plan or tenant.plan or "Standard",
                seat_limit=seat_limit,
                enabled_modules=enabled_modules if enabled_modules is not None else (tenant.enabled_modules or []),
                module_entitlements=module_entitlements,
                actor=actor,
            )
            steps.append("issue_license")

            tenant.status = "Active"
            tenant.save(using="default", update_fields=["status"])

            run.status = "Completed"
            run.steps_completed = steps
            run.completed_at = timezone.now()
            run.save(using="default")
            return run
        except Exception as exc:
            logger.exception("Provisioning failed for tenant %s: %s", tenant.tenant_id, exc)
            if created_db:
                try:
                    _drop_physical_database(db_name)
                except Exception:
                    logger.exception("Failed compensating DB drop for %s", db_name)
            else:
                unregister_tenant_database(db_name)

            run.status = "Failed"
            run.steps_completed = steps
            run.error_message = str(exc)
            run.completed_at = timezone.now()
            run.save(using="default")

            tenant.status = "Provisioning_Failed"
            tenant.save(using="default", update_fields=["status", "updated_at"])
            raise
