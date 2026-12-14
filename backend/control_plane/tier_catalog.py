"""
Declarative Module Tier & Pricing Catalog (Workhub ERP)
=======================================================
Single source of truth for per-module tiers, feature keys, S3 quotas, and
25-employee base-slab INR pricing (per docs/research/licensing_strategy_market_research.md).
Zero hardcoded `if tier == ...` checks in business services: services call
`require_feature(context, module_id, feature_key)` and let this catalog resolve.
"""

from typing import Any

# Ordered tier ladder from lowest to highest capability
TIER_ORDER: tuple[str, ...] = (
    "standard",
    "professional",
    "scale",
    "growth",
    "customization",
)

# Cumulative feature sets per module & tier
_ATTENDANCE_STD_FEATURES: tuple[str, ...] = (
    "check_in_out",
    "basic_leave",
    "holiday_calendar",
    "attendance_export",
)
_ATTENDANCE_PRO_FEATURES: tuple[str, ...] = _ATTENDANCE_STD_FEATURES + (
    "shift_rosters",
    "wfh",
    "regularization",
    "multi_tier_leave",
)
_ATTENDANCE_SCALE_FEATURES: tuple[str, ...] = _ATTENDANCE_PRO_FEATURES + (
    "attendance_policies",
    "comp_off",
    "holiday_overrides",
    "short_permissions",
)
_ATTENDANCE_GROWTH_FEATURES: tuple[str, ...] = _ATTENDANCE_SCALE_FEATURES + (
    "biometric_sync",
    "geo_fencing",
    "multi_branch_analytics",
)
_ATTENDANCE_CUSTOM_FEATURES: tuple[str, ...] = _ATTENDANCE_GROWTH_FEATURES + (
    "custom_formulas",
    "erp_connector",
)

MODULE_TIER_CATALOG: dict[str, dict[str, dict[str, Any]]] = {
    "attendance": {
        "standard": {
            "features": list(_ATTENDANCE_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 55,
            "storage_limit_gb": 15,
            "monthly_inr": 2799,
            "half_yearly_inr": 15099,
            "yearly_inr": 26799,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_ATTENDANCE_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 75,
            "storage_limit_gb": 25,
            "monthly_inr": 3899,
            "half_yearly_inr": 20999,
            "yearly_inr": 37399,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_ATTENDANCE_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 100,
            "storage_limit_gb": 50,
            "monthly_inr": 4999,
            "half_yearly_inr": 26999,
            "yearly_inr": 47999,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_ATTENDANCE_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 125,
            "storage_limit_gb": 100,
            "monthly_inr": 6499,
            "half_yearly_inr": 35099,
            "yearly_inr": 62399,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_ATTENDANCE_CUSTOM_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": None,
            "storage_limit_gb": 100,
            "monthly_inr": None,
            "half_yearly_inr": None,
            "yearly_inr": None,
            "setup_fee_inr": 4999,
        },
    },
}

LEGACY_PLAN_TO_TIER: dict[str, str] = {
    "standard": "standard",
    "starter": "standard",
    "basic": "standard",
    "professional": "professional",
    "pro": "professional",
    "scale": "scale",
    "growth": "growth",
    "enterprise": "growth",
    "customization": "customization",
    "custom": "customization",
}


def normalize_tier(plan_or_tier: str | None) -> str:
    clean = (plan_or_tier or "standard").strip().lower()
    return LEGACY_PLAN_TO_TIER.get(clean, "standard")


def get_tier_definition(module_id: str, tier: str | None) -> dict[str, Any]:
    clean_mod = (module_id or "").strip().lower()
    clean_tier = normalize_tier(tier)
    mod_tiers = MODULE_TIER_CATALOG.get(clean_mod)
    if not mod_tiers:
        return {"features": [], "base_seats": 25, "storage_limit_gb": 15}
    return dict(mod_tiers.get(clean_tier) or mod_tiers.get("standard") or {})


def build_default_module_entitlements(
    enabled_modules: list[str] | None,
    default_plan_or_tier: str | None = "standard",
) -> dict[str, dict[str, Any]]:
    tier = normalize_tier(default_plan_or_tier)
    entitlements: dict[str, dict[str, Any]] = {}
    for mod in enabled_modules or []:
        clean_mod = (mod or "").strip().lower()
        if not clean_mod:
            continue
        tier_def = get_tier_definition(clean_mod, tier)
        entitlements[clean_mod] = {
            "tier": tier,
            "features": list(tier_def.get("features", [])),
            "limits": {
                "base_seats": tier_def.get("base_seats", 25),
                "storage_limit_gb": tier_def.get("storage_limit_gb", 15),
            },
        }
    return entitlements


def resolve_module_entitlement(license_obj: Any, module_id: str) -> dict[str, Any]:
    clean_mod = (module_id or "").strip().lower()
    raw_map = getattr(license_obj, "module_entitlements", None) or {}
    if isinstance(raw_map, dict) and clean_mod in raw_map and isinstance(raw_map[clean_mod], dict):
        entry = raw_map[clean_mod]
        tier = normalize_tier(entry.get("tier") or getattr(license_obj, "plan", "standard"))
        features = entry.get("features")
        if features is None:
            features = get_tier_definition(clean_mod, tier).get("features", [])
        return {
            "tier": tier,
            "features": list(features),
            "limits": dict(entry.get("limits") or {}),
        }

    # Legacy fallback: resolve via License.plan -> never silently grant Customization/Enterprise
    tier = normalize_tier(getattr(license_obj, "plan", "standard"))
    tier_def = get_tier_definition(clean_mod, tier)
    return {
        "tier": tier,
        "features": list(tier_def.get("features", [])),
        "limits": {
            "base_seats": tier_def.get("base_seats", 25),
            "storage_limit_gb": tier_def.get("storage_limit_gb", 15),
        },
    }
