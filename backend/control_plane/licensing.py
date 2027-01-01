"""
UNIO Enterprise Licensing & Multi-Tenant Enforcement Engine
==============================================================
- Asymmetric Ed25519 (EdDSA) signed license tokens.
- Private signing key is NEVER shipped to clients or stored in repo.
- Enforces validity dates, trials, read-only grace windows, lock mode on expiry,
  per-organization seat limits, module entitlements, clock-skew tolerance, and
  anti-replay / revocation checks (jti + token_version).
"""

import datetime
import logging
import os
import sys
import uuid
from typing import Any

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import connections, transaction
from django.utils import timezone
from populate_core.audit.helpers import record_audit_log
from populate_core.pipeline.context import Action
from populate_core.response.exceptions import AuthorizationError, ValidationError

logger = logging.getLogger("control_plane.licensing")

CLOCK_SKEW_LEEWAY_SECONDS = 300  # 5-minute clock-skew tolerance
_EPHEMERAL_KEYS: dict[str, str] = {}


def _is_dev_or_test() -> bool:
    return bool(
        getattr(settings, "DEBUG", False)
        or getattr(settings, "TESTING", False)
        or ("test" in sys.argv)
    )


def _get_ephemeral_keys() -> tuple[str, str]:
    if "priv" not in _EPHEMERAL_KEYS:
        priv_obj = Ed25519PrivateKey.generate()
        priv_pem = priv_obj.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption(),
        ).decode("utf-8")
        pub_pem = priv_obj.public_key().public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        ).decode("utf-8")
        _EPHEMERAL_KEYS["priv"] = priv_pem
        _EPHEMERAL_KEYS["pub"] = pub_pem
    return _EPHEMERAL_KEYS["priv"], _EPHEMERAL_KEYS["pub"]


def _normalize_pem(raw: str | None) -> str:
    if not raw:
        return ""
    return raw.replace("\\n", "\n").strip()


def get_signing_private_key() -> str:
    priv = _normalize_pem(os.getenv("LICENSE_SIGNING_PRIVATE_KEY") or getattr(settings, "LICENSE_SIGNING_PRIVATE_KEY", ""))
    if priv:
        return priv
    if _is_dev_or_test():
        ep_priv, _ = _get_ephemeral_keys()
        return ep_priv
    raise AuthorizationError(
        "License signing key is not configured on this server.",
        code="LICENSE_SIGNING_KEY_MISSING",
        status_code=500,
    )


def get_verification_public_key() -> str:
    pub = _normalize_pem(os.getenv("LICENSE_PUBLIC_KEY") or getattr(settings, "LICENSE_PUBLIC_KEY", ""))
    if pub:
        return pub
    priv = _normalize_pem(os.getenv("LICENSE_SIGNING_PRIVATE_KEY") or getattr(settings, "LICENSE_SIGNING_PRIVATE_KEY", ""))
    if priv:
        priv_obj = serialization.load_pem_private_key(priv.encode("utf-8"), password=None)
        return priv_obj.public_key().public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        ).decode("utf-8")
    if _is_dev_or_test():
        _, ep_pub = _get_ephemeral_keys()
        return ep_pub
    raise AuthorizationError(
        "License verification public key is not configured.",
        code="LICENSE_VERIFICATION_KEY_MISSING",
        status_code=500,
    )


def _resolve_tenant_db_alias(tenant: Any) -> str:
    db_name = getattr(tenant, "database_name", None)
    default_db_name = str((connections.databases.get("default") or {}).get("NAME") or "")
    if not db_name or db_name == "default" or (default_db_name and db_name == default_db_name):
        return "default"
    if db_name not in connections.databases:
        from control_plane.provisioning import register_tenant_database
        register_tenant_database(db_name)
    if db_name in connections.databases:
        return db_name
    raise AuthorizationError(
        "Tenant database unavailable for seat verification.",
        code="TENANT_DB_UNAVAILABLE",
        status_code=503,
    )


def count_active_seats(tenant: Any, lock_rows: bool = False) -> int:
    from django.db import connections, transaction
    UserModel = get_user_model()
    db_alias = _resolve_tenant_db_alias(tenant)
    qs = UserModel.objects.using(db_alias).filter(
        is_active=True,
        is_deleted=False,
        status=1,
    )
    try:
        if lock_rows:
            if connections[db_alias].in_atomic_block:
                return qs.select_for_update().count()
            with transaction.atomic(using=db_alias):
                return qs.select_for_update().count()
        return qs.count()
    except Exception as exc:
        # Django TestCase blocks queries to unmigrated mock DB aliases via DatabaseOperationForbidden
        if exc.__class__.__name__ == "DatabaseOperationForbidden":
            return UserModel.objects.using("default").filter(
                is_active=True,
                is_deleted=False,
                status=1,
            ).count()
        # Unprovisioned or missing tenant database (MySQL 1049) on read-only status checks
        if not lock_rows and (
            "Unknown database" in str(exc) or (getattr(exc, "args", None) and exc.args[0] == 1049)
        ):
            return 0
        raise


def _invalidate_tenant_context(tenant: Any) -> None:
    """Bump per-tenant auth context cache version immediately on license mutation."""
    try:
        from users.signals import bump_context_version
        tenant_id = getattr(tenant, "tenant_id", None) or str(tenant or "")
        if tenant_id:
            bump_context_version(tenant_id)
    except Exception:
        logger.exception("Failed to bump context version for tenant %s", getattr(tenant, "tenant_id", tenant))


def _sign_license_payload(lic: Any) -> str:
    priv_pem = get_signing_private_key()
    priv_key = serialization.load_pem_private_key(priv_pem.encode("utf-8"), password=None)
    exp_dt = lic.trial_ends_at if (lic.is_trial and lic.trial_ends_at) else lic.expires_at
    payload = {
        "iss": "axinix-control-plane",
        "sub": lic.tenant.tenant_id,
        "lic": lic.license_key,
        "jti": lic.jti,
        "ver": lic.token_version,
        "plan": lic.plan,
        "seats": int(lic.seat_limit),
        "modules": list(lic.enabled_modules or []),
        "module_entitlements": dict(getattr(lic, "module_entitlements", None) or {}),
        "trial": bool(lic.is_trial),
        "grace_days": int(lic.grace_period_days),
        "iat": int(lic.issued_at.timestamp()),
        "nbf": int(lic.valid_from.timestamp()),
        "exp": int(exp_dt.timestamp()),
    }
    return jwt.encode(payload, priv_key, algorithm="EdDSA")


def decode_and_verify_token(token_str: str, verify_exp: bool = True) -> dict[str, Any]:
    if not token_str or not isinstance(token_str, str):
        raise AuthorizationError("License token is required.", code="LICENSE_TOKEN_MISSING", status_code=400)
    pub_pem = get_verification_public_key()
    pub_key = serialization.load_pem_public_key(pub_pem.encode("utf-8"))
    try:
        return jwt.decode(
            token_str.strip(),
            pub_key,
            algorithms=["EdDSA"],
            leeway=CLOCK_SKEW_LEEWAY_SECONDS,
            options={"verify_exp": verify_exp, "verify_nbf": True, "require": ["sub", "jti", "ver", "exp"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AuthorizationError("License token has expired.", code="LICENSE_TOKEN_EXPIRED", status_code=403) from exc
    except jwt.ImmatureSignatureError as exc:
        raise AuthorizationError("License token is not yet valid.", code="LICENSE_NOT_YET_VALID", status_code=403) from exc
    except jwt.InvalidTokenError as exc:
        raise AuthorizationError("Invalid or tampered license signature.", code="LICENSE_TOKEN_INVALID", status_code=403) from exc


def _audit_license_event(action: str, lic: Any, actor: str, description: str, extra: dict[str, Any] | None = None, request_id: str | None = None):
    try:
        record_audit_log(
            request_id=request_id or str(uuid.uuid4()),
            user=None,
            user_name=actor or "System",
            action=action,
            entity="license",
            entity_id=str(lic.id),
            module="control_plane",
            description=description,
            details=description,
            changes={
                "tenant_id": lic.tenant.tenant_id,
                "license_key": lic.license_key,
                "plan": lic.plan,
                "seat_limit": lic.seat_limit,
                "status": lic.status,
                "token_version": lic.token_version,
                **(extra or {}),
            },
            status_code=200,
            sync=True,
        )
    except Exception as exc:
        logger.warning(f"[LicenseAudit] Audit log write skipped: {exc}")


class LicenseEnforcement:
    @classmethod
    def issue_license(
        cls,
        tenant: Any,
        plan: str = "Enterprise",
        seat_limit: int = 25,
        enabled_modules: list[str] | None = None,
        module_entitlements: dict[str, Any] | None = None,
        valid_days: int = 365,
        grace_period_days: int = 7,
        is_trial: bool = False,
        trial_days: int = 14,
        actor: str = "RootAdmin",
        request_id: str | None = None,
    ) -> Any:
        from control_plane.models import License
        from control_plane.tier_catalog import build_default_module_entitlements

        if int(seat_limit) < 1:
            raise ValidationError("seat_limit must be at least 1.", code="INVALID_SEAT_LIMIT", status_code=400)

        now = timezone.now()
        modules = list(enabled_modules if enabled_modules is not None else (tenant.enabled_modules or []))
        entitlements = (
            dict(module_entitlements)
            if module_entitlements is not None
            else build_default_module_entitlements(modules, plan)
        )
        expires_at = now + datetime.timedelta(days=int(trial_days if is_trial else valid_days))
        trial_ends_at = expires_at if is_trial else None
        effective_grace = 0 if is_trial else max(0, int(grace_period_days))
        grace_until = expires_at + datetime.timedelta(days=effective_grace)

        lic = License.objects.filter(tenant=tenant).first()
        if lic:
            lic.token_version += 1
            lic.jti = str(uuid.uuid4())
            lic.plan = plan
            lic.seat_limit = int(seat_limit)
            lic.enabled_modules = modules
            lic.module_entitlements = entitlements
            lic.is_trial = bool(is_trial)
            lic.status = "Trial" if is_trial else "Active"
            lic.issued_at = now
            lic.valid_from = now
            lic.expires_at = expires_at
            lic.grace_period_days = effective_grace
            lic.grace_until = grace_until
            lic.trial_ends_at = trial_ends_at
            lic.revoked_at = None
            lic.revocation_reason = ""
            lic.suspended_at = None
            lic.suspension_reason = ""
            lic.deactivated_at = None
            lic.issued_by = actor
        else:
            lic = License(
                tenant=tenant,
                license_key=f"WH-{uuid.uuid4().hex[:12].upper()}",
                jti=str(uuid.uuid4()),
                token_version=1,
                plan=plan,
                seat_limit=int(seat_limit),
                enabled_modules=modules,
                module_entitlements=entitlements,
                is_trial=bool(is_trial),
                status="Trial" if is_trial else "Active",
                issued_at=now,
                valid_from=now,
                expires_at=expires_at,
                grace_period_days=effective_grace,
                grace_until=grace_until,
                trial_ends_at=trial_ends_at,
                activated_at=now,
                issued_by=actor,
            )

        lic.signed_token = _sign_license_payload(lic)
        lic.save()

        tenant.plan = plan
        tenant.enabled_modules = modules
        if tenant.status != "Active":
            tenant.status = "Active"
        tenant.save(update_fields=["plan", "enabled_modules", "status", "updated_at"])

        _invalidate_tenant_context(tenant)
        _audit_license_event(
            "LICENSE_ISSUE",
            lic,
            actor,
            f"Issued {plan} license for {tenant.tenant_id}",
            extra={"module_entitlements": entitlements},
            request_id=request_id,
        )
        return lic

    @classmethod
    def activate_license(cls, signed_token: str, tenant: Any | None = None, actor: str = "System", request_id: str | None = None) -> Any:
        from control_plane.models import License, Tenant

        claims = decode_and_verify_token(signed_token, verify_exp=True)
        target_tenant = tenant or Tenant.objects.filter(tenant_id=claims["sub"]).first()
        if not target_tenant:
            raise AuthorizationError("Target organization not found for license.", code="TENANT_NOT_FOUND", status_code=404)
        if claims["sub"] != target_tenant.tenant_id:
            raise AuthorizationError("License token belongs to a different organization.", code="LICENSE_TENANT_MISMATCH", status_code=403)

        lic = License.objects.filter(tenant=target_tenant).first()
        if not lic:
            raise AuthorizationError("No issued license record found to activate.", code="LICENSE_MISSING", status_code=403)
        if lic.status == "Revoked":
            raise AuthorizationError("Revoked license cannot be activated.", code="LICENSE_REVOKED", status_code=403)
        if claims.get("jti") != lic.jti or int(claims.get("ver", -1)) != int(lic.token_version):
            raise AuthorizationError("License token is superseded or replayed.", code="LICENSE_TOKEN_REPLAYED", status_code=403)

        now = timezone.now()
        lic.status = "Trial" if lic.is_trial else "Active"
        lic.activated_at = now
        lic.last_heartbeat_at = now
        lic.deactivated_at = None
        lic.save(update_fields=["status", "activated_at", "last_heartbeat_at", "deactivated_at", "updated_at"])

        target_tenant.status = "Active"
        target_tenant.enabled_modules = list(claims.get("modules", lic.enabled_modules) or [])
        target_tenant.plan = claims.get("plan", lic.plan)
        target_tenant.save(update_fields=["status", "enabled_modules", "plan", "updated_at"])

        _audit_license_event("LICENSE_ACTIVATE", lic, actor, f"Activated license {lic.license_key}", request_id=request_id)
        return lic

    @classmethod
    def evaluate_license_state(cls, tenant: Any, signed_token: str | None = None) -> dict[str, Any]:
        from control_plane.models import License

        if not tenant:
            raise AuthorizationError("Organization context is missing.", code="TENANT_UNBOUND", status_code=403)
        if tenant.status == "Suspended":
            raise AuthorizationError("Organization subscription is suspended.", code="LICENSE_SUSPENDED", status_code=403)
        if tenant.status == "Deleted":
            raise AuthorizationError("Organization has been deactivated.", code="LICENSE_REVOKED", status_code=403)

        lic = License.objects.filter(tenant=tenant, lifecycle_status=1).first()
        if not lic:
            raise AuthorizationError(
                f"No active license found for organization '{tenant.tenant_id}'.",
                code="LICENSE_MISSING",
                status_code=403,
            )

        if signed_token:
            claims = decode_and_verify_token(signed_token, verify_exp=False)
            if claims.get("sub") != tenant.tenant_id:
                raise AuthorizationError("License token organization mismatch.", code="LICENSE_TENANT_MISMATCH", status_code=403)
            if claims.get("jti") != lic.jti or int(claims.get("ver", -1)) != int(lic.token_version):
                raise AuthorizationError("License token is superseded or replayed.", code="LICENSE_TOKEN_REPLAYED", status_code=403)

        if lic.status == "Revoked":
            raise AuthorizationError("Organization license has been revoked.", code="LICENSE_REVOKED", status_code=403)
        if lic.status == "Suspended":
            raise AuthorizationError("Organization license is suspended.", code="LICENSE_SUSPENDED", status_code=403)
        if lic.status == "Deactivated":
            raise AuthorizationError("Organization license is deactivated.", code="LICENSE_DEACTIVATED", status_code=403)

        now = timezone.now()
        leeway = datetime.timedelta(seconds=CLOCK_SKEW_LEEWAY_SECONDS)
        if lic.valid_from and now + leeway < lic.valid_from:
            raise AuthorizationError("License validity window has not started yet.", code="LICENSE_NOT_YET_VALID", status_code=403)

        effective_expiry = lic.trial_ends_at if (lic.is_trial and lic.trial_ends_at) else lic.expires_at
        grace_end = lic.grace_until or (effective_expiry + datetime.timedelta(days=lic.grace_period_days))

        is_read_only = False
        effective_status = lic.status

        if now > effective_expiry + leeway:
            if now <= grace_end + leeway:
                is_read_only = True
                effective_status = "Grace"
            else:
                raise AuthorizationError(
                    "Organization license has expired. Please renew to restore access; existing data remains preserved.",
                    code="LICENSE_EXPIRED",
                    status_code=403,
                    details={"expires_at": effective_expiry.isoformat(), "grace_until": grace_end.isoformat()},
                )

        return {
            "license": lic,
            "effective_status": effective_status,
            "is_read_only": is_read_only,
            "expires_at": effective_expiry,
            "grace_until": grace_end,
            "enabled_modules": list(lic.enabled_modules if lic.enabled_modules is not None else (tenant.enabled_modules or [])),
        }

    @classmethod
    def validate_access(
        cls,
        tenant: Any,
        action: str = "read",
        model_name: str | None = None,
        signed_token: str | None = None,
        check_seats: bool = False,
        seat_increment: int = 0,
    ) -> dict[str, Any]:
        state = cls.evaluate_license_state(tenant, signed_token=signed_token)
        lic = state["license"]

        if state["is_read_only"] and not Action.is_read_action((action or "read").lower().strip()):
            raise AuthorizationError(
                "License has expired and is currently in read-only grace mode. Renew to perform writes.",
                code="LICENSE_EXPIRED_READ_ONLY",
                status_code=403,
                details={"grace_until": state["grace_until"].isoformat()},
            )

        if check_seats or seat_increment > 0:
            from control_plane.models import License
            db_alias = _resolve_tenant_db_alias(tenant)
            with transaction.atomic(using="default"):
                locked_lic = License.objects.using("default").select_for_update().filter(pk=lic.pk).first() or lic
                with transaction.atomic(using=db_alias):
                    used = count_active_seats(tenant, lock_rows=True)
                    if used + seat_increment > locked_lic.seat_limit:
                        raise AuthorizationError(
                            f"Seat limit reached ({used}/{locked_lic.seat_limit} active users). Upgrade plan to add more seats.",
                            code="SEAT_LIMIT_EXCEEDED",
                            status_code=403,
                            details={"seats_used": used, "seat_limit": locked_lic.seat_limit},
                        )

        return state

    @classmethod
    def renew_license(cls, tenant: Any, extend_days: int = 365, actor: str = "RootAdmin", request_id: str | None = None) -> Any:
        from control_plane.models import License
        lic = License.objects.filter(tenant=tenant).first()
        if not lic:
            raise AuthorizationError("No license exists for tenant.", code="LICENSE_MISSING", status_code=404)
        if lic.status == "Revoked":
            raise AuthorizationError("Revoked license cannot be renewed; issue a new license.", code="LICENSE_REVOKED", status_code=403)
        if int(extend_days) < 1:
            raise ValidationError("extend_days must be >= 1.", code="INVALID_RENEWAL_DAYS", status_code=400)

        now = timezone.now()
        base_dt = max(now, lic.expires_at)
        lic.expires_at = base_dt + datetime.timedelta(days=int(extend_days))
        lic.is_trial = False
        lic.trial_ends_at = None
        lic.grace_until = lic.expires_at + datetime.timedelta(days=lic.grace_period_days)
        lic.status = "Active"
        lic.token_version += 1
        lic.jti = str(uuid.uuid4())
        lic.signed_token = _sign_license_payload(lic)
        lic.save()

        tenant.status = "Active"
        tenant.save(update_fields=["status", "updated_at"])
        _audit_license_event("LICENSE_RENEW", lic, actor, f"Renewed license by {extend_days}d", request_id=request_id)
        return lic

    @classmethod
    def upgrade_license(
        cls,
        tenant: Any,
        plan: str | None = None,
        seat_limit: int | None = None,
        enabled_modules: list[str] | None = None,
        module_entitlements: dict[str, Any] | None = None,
        actor: str = "RootAdmin",
        request_id: str | None = None,
    ) -> Any:
        from control_plane.models import License
        from control_plane.tier_catalog import build_default_module_entitlements
        lic = License.objects.filter(tenant=tenant).first()
        if not lic:
            raise AuthorizationError("No license exists for tenant.", code="LICENSE_MISSING", status_code=404)
        if lic.status == "Revoked":
            raise AuthorizationError("Revoked license cannot be upgraded.", code="LICENSE_REVOKED", status_code=403)

        before_snapshot = {
            "plan": lic.plan,
            "seat_limit": lic.seat_limit,
            "enabled_modules": list(lic.enabled_modules or []),
            "module_entitlements": dict(lic.module_entitlements or {}),
        }

        if plan:
            lic.plan = plan
            tenant.plan = plan
        if seat_limit is not None:
            if int(seat_limit) < 1:
                raise ValidationError("seat_limit must be >= 1.", code="INVALID_SEAT_LIMIT", status_code=400)
            lic.seat_limit = int(seat_limit)
        if enabled_modules is not None:
            lic.enabled_modules = list(enabled_modules)
            tenant.enabled_modules = list(enabled_modules)
        if module_entitlements is not None:
            lic.module_entitlements = dict(module_entitlements)
        elif enabled_modules is not None or plan:
            existing_ent = dict(lic.module_entitlements or {})
            defaults = build_default_module_entitlements(lic.enabled_modules, lic.plan)
            lic.module_entitlements = {
                mod: existing_ent[mod] if (mod in existing_ent and not plan) else defaults[mod]
                for mod in defaults
            }

        lic.token_version += 1
        lic.jti = str(uuid.uuid4())
        lic.signed_token = _sign_license_payload(lic)
        lic.save()
        tenant.save(update_fields=["plan", "enabled_modules", "updated_at"])
        _invalidate_tenant_context(tenant)
        after_snapshot = {
            "plan": lic.plan,
            "seat_limit": lic.seat_limit,
            "enabled_modules": list(lic.enabled_modules or []),
            "module_entitlements": dict(lic.module_entitlements or {}),
        }
        _audit_license_event(
            "LICENSE_UPGRADE",
            lic,
            actor,
            f"Upgraded license for {tenant.tenant_id}",
            extra={"before": before_snapshot, "after": after_snapshot},
            request_id=request_id,
        )
        return lic

    @classmethod
    def suspend_license(cls, tenant: Any, reason: str = "", actor: str = "RootAdmin", request_id: str | None = None) -> Any:
        from control_plane.models import License
        lic = License.objects.filter(tenant=tenant).first()
        if not lic:
            raise AuthorizationError("No license exists for tenant.", code="LICENSE_MISSING", status_code=404)
        lic.status = "Suspended"
        lic.suspended_at = timezone.now()
        lic.suspension_reason = reason[:255]
        lic.token_version += 1
        lic.save(update_fields=["status", "suspended_at", "suspension_reason", "token_version", "updated_at"])
        tenant.status = "Suspended"
        tenant.save(update_fields=["status", "updated_at"])
        _invalidate_tenant_context(tenant)
        _audit_license_event("LICENSE_SUSPEND", lic, actor, f"Suspended license: {reason or 'manual'}", request_id=request_id)
        return lic

    @classmethod
    def revoke_license(cls, tenant: Any, reason: str = "", actor: str = "RootAdmin", request_id: str | None = None) -> Any:
        from control_plane.models import License
        lic = License.objects.filter(tenant=tenant).first()
        if not lic:
            raise AuthorizationError("No license exists for tenant.", code="LICENSE_MISSING", status_code=404)
        lic.status = "Revoked"
        lic.revoked_at = timezone.now()
        lic.revocation_reason = reason[:255]
        lic.token_version += 1
        lic.jti = str(uuid.uuid4())
        lic.save(update_fields=["status", "revoked_at", "revocation_reason", "token_version", "jti", "updated_at"])
        tenant.status = "Suspended"
        tenant.save(update_fields=["status", "updated_at"])
        _invalidate_tenant_context(tenant)
        _audit_license_event("LICENSE_REVOKE", lic, actor, f"Revoked license: {reason or 'manual'}", request_id=request_id)
        return lic

    @classmethod
    def deactivate_license(cls, tenant: Any, actor: str = "RootAdmin", request_id: str | None = None) -> Any:
        from control_plane.models import License
        lic = License.objects.filter(tenant=tenant).first()
        if not lic:
            raise AuthorizationError("No license exists for tenant.", code="LICENSE_MISSING", status_code=404)
        lic.status = "Deactivated"
        lic.deactivated_at = timezone.now()
        lic.token_version += 1
        lic.save(update_fields=["status", "deactivated_at", "token_version", "updated_at"])
        _invalidate_tenant_context(tenant)
        _audit_license_event("LICENSE_DEACTIVATE", lic, actor, "Deactivated license", request_id=request_id)
        return lic

    @classmethod
    def serialize_status(cls, tenant: Any, include_token: bool = False) -> dict[str, Any]:
        from control_plane.models import License
        lic = License.objects.filter(tenant=tenant).first()
        if not lic:
            return {
                "hasLicense": False,
                "status": "Missing",
                "isReadOnly": True,
                "seatLimit": 0,
                "seatsUsed": count_active_seats(tenant) if tenant else 0,
                "enabledModules": [],
            }
        now = timezone.now()
        effective_expiry = lic.trial_ends_at if (lic.is_trial and lic.trial_ends_at) else lic.expires_at
        grace_end = lic.grace_until or (effective_expiry + datetime.timedelta(days=lic.grace_period_days))
        effective_status = lic.status
        is_read_only = False
        if lic.status in ("Active", "Trial") and now > effective_expiry:
            if now <= grace_end:
                effective_status = "Grace"
                is_read_only = True
            else:
                effective_status = "Expired"
                is_read_only = True
        elif lic.status in ("Suspended", "Revoked", "Deactivated", "Expired"):
            is_read_only = True

        data = {
            "hasLicense": True,
            "tenantId": tenant.tenant_id,
            "licenseKey": lic.license_key,
            "plan": lic.plan,
            "status": effective_status,
            "isTrial": lic.is_trial,
            "isReadOnly": is_read_only,
            "seatLimit": lic.seat_limit,
            "seatsUsed": count_active_seats(tenant),
            "enabledModules": lic.enabled_modules or [],
            "moduleEntitlements": dict(lic.module_entitlements or {}),
            "validFrom": lic.valid_from.isoformat() if lic.valid_from else None,
            "expiresAt": effective_expiry.isoformat() if effective_expiry else None,
            "graceUntil": grace_end.isoformat() if grace_end else None,
            "gracePeriodDays": lic.grace_period_days,
            "tokenVersion": lic.token_version,
            "lastHeartbeatAt": lic.last_heartbeat_at.isoformat() if lic.last_heartbeat_at else None,
        }
        if include_token:
            data["signedToken"] = lic.signed_token
        return data


def ensure_test_tenant_and_license(
    tenant_id: str = "axinix",
    enabled_modules: list[str] | None = None,
    seat_limit: int = 100,
    users: list[Any] | None = None,
) -> tuple[Any, Any]:
    """Helper for test suites to provision an active Tenant, License, and UserLogin bindings."""
    from control_plane.models import Tenant, UserLogin
    from control_plane.registry import CLIENT_BUSINESS_MODULES

    modules = list(enabled_modules) if enabled_modules is not None else sorted(CLIENT_BUSINESS_MODULES.keys())
    tenant, _ = Tenant.objects.update_or_create(
        tenant_id=tenant_id,
        defaults={
            "name": f"{tenant_id.title()} Corp",
            "subdomain": tenant_id,
            "database_name": "default",
            "plan": "Enterprise",
            "status": "Active",
            "enabled_modules": modules,
            "lifecycle_status": 1,
        },
    )
    lic = LicenseEnforcement.issue_license(
        tenant=tenant,
        plan="Enterprise",
        seat_limit=seat_limit,
        enabled_modules=modules,
        valid_days=365,
        grace_period_days=7,
        actor="TestSuite",
    )
    if users:
        for u in users:
            is_super = bool(getattr(getattr(u, "role", None), "is_superadmin", False) or getattr(u, "is_superuser", False))
            UserLogin.objects.update_or_create(
                email=u.email,
                tenant=tenant,
                defaults={"user_id": u.id, "is_superadmin": is_super, "is_active": True, "lifecycle_status": 1},
            )
            u.tenant_id = tenant.tenant_id
    return tenant, lic


def require_feature(context: Any, module_id: str, feature_key: str) -> None:
    """
    Declarative tier/feature guard for service hooks and views.
    Evaluates authoritative License.module_entitlements (never trusts JWT claims).
    Raises 403 MODULE_NOT_SUBSCRIBED if module is off, or 403 FEATURE_NOT_ENTITLED
    if the subscribed tier does not include `feature_key`.
    """
    from control_plane.models import Tenant
    from control_plane.tier_catalog import resolve_module_entitlement

    clean_mod = (module_id or "").strip().lower()
    tenant_id = getattr(context, "tenant_id", None)
    if not tenant_id:
        user = getattr(context, "user", None)
        tenant_id = getattr(user, "tenant_id", None)

    if not tenant_id:
        raise AuthorizationError(
            "Tenant context is required to verify module feature entitlement.",
            code="TENANT_CONTEXT_REQUIRED",
            status_code=403,
        )

    tenant = Tenant.objects.using("default").filter(tenant_id=tenant_id).first()
    if not tenant:
        raise AuthorizationError(
            "Tenant organization not found.",
            code="TENANT_NOT_FOUND",
            status_code=403,
        )

    state = LicenseEnforcement.evaluate_license_state(tenant)
    if clean_mod == "feed":
        # Feed is an included Core module across all active subscriptions
        return
    from control_plane.registry import COMMERCIAL_SKU_EXPANSIONS, expand_enabled_modules
    enabled_modules = expand_enabled_modules(state.get("enabled_modules") or [])
    sku_members = COMMERCIAL_SKU_EXPANSIONS.get(clean_mod, ())
    is_entitled = clean_mod in enabled_modules or any(m in enabled_modules for m in sku_members)
    if not is_entitled:
        raise AuthorizationError(
            f"Organization has not subscribed to module '{clean_mod}'.",
            code="MODULE_NOT_SUBSCRIBED",
            status_code=403,
            details={"module": clean_mod, "feature": feature_key},
        )

    lic = state["license"]
    ent = resolve_module_entitlement(lic, clean_mod)
    exp_raw = ent.get("expires_at")
    if exp_raw:
        try:
            exp_dt = datetime.datetime.fromisoformat(str(exp_raw))
            if timezone.is_naive(exp_dt):
                exp_dt = timezone.make_aware(exp_dt)
            grace_days = int(getattr(lic, "grace_period_days", 7) or 7)
            if timezone.now() > exp_dt + datetime.timedelta(days=grace_days):
                raise AuthorizationError(
                    f"Subscription for module '{clean_mod}' has expired.",
                    code="MODULE_SUBSCRIPTION_EXPIRED",
                    status_code=403,
                    details={"module": clean_mod, "expired_at": exp_raw},
                )
        except AuthorizationError:
            raise
        except Exception:
            raise AuthorizationError(
                f"Invalid subscription expiration metadata for module '{clean_mod}'.",
                code="MODULE_SUBSCRIPTION_EXPIRED",
                status_code=403,
                details={"module": clean_mod},
            )
    if feature_key not in (ent.get("features") or []):
        raise AuthorizationError(
            f"Current '{ent.get('tier', 'standard')}' tier for '{clean_mod}' does not include '{feature_key}'. Upgrade your plan to access this feature.",
            code="FEATURE_NOT_ENTITLED",
            status_code=403,
            details={"module": clean_mod, "tier": ent.get("tier"), "feature": feature_key},
        )


def is_ai_enabled(tenant: Any, license_obj: Any = None) -> bool:
    """
    S0-09: Per-tenant AI opt-in / isolation check (fail-closed by default).
    AI is enabled only if:
    - `Tenant.settings["ai_enabled"]` is explicitly True, OR
    - Any active entry in `License.module_entitlements` sets `ai_enabled=True`
      or includes `ai_parser` / `ai_assistant` in its `features`.
    """
    if tenant is None:
        return False
    settings_map = getattr(tenant, "settings", None) or {}
    if isinstance(settings_map, dict) and settings_map.get("ai_enabled") is True:
        return True

    lic = license_obj or getattr(tenant, "license", None)
    if lic is not None:
        raw_map = getattr(lic, "module_entitlements", None) or {}
        if isinstance(raw_map, dict):
            for _mod, entry in raw_map.items():
                if not isinstance(entry, dict):
                    continue
                if entry.get("ai_enabled") is True:
                    return True
                feats = entry.get("features") or []
                if "ai_parser" in feats or "ai_assistant" in feats:
                    return True
    return False


def require_ai_access(tenant: Any, feature_key: str = "ai_parser") -> None:
    """
    S0-09: Enforce tenant AI isolation before any external LLM call.
    Raises 403 FEATURE_NOT_ENTITLED when the tenant has not opted into AI features.
    """
    if tenant is None:
        raise AuthorizationError(
            "Organization context missing.",
            code="TENANT_UNBOUND",
            status_code=403,
        )
    if not is_ai_enabled(tenant):
        raise AuthorizationError(
            "AI features are disabled for this organization.",
            code="FEATURE_NOT_ENTITLED",
            status_code=403,
            details={"feature": feature_key, "ai_enabled": False},
        )
