"""
Declarative Module Tier & Pricing Catalog (Workhub ERP)
=======================================================
Single source of truth for per-module tiers, feature keys, S3 quotas, and
25-employee base-slab INR pricing (per docs/research/licensing_strategy_market_research.md).
Zero hardcoded `if tier == ...` checks in business services: services call
`require_feature(context, module_id, feature_key)` and let this catalog resolve.
"""

from decimal import Decimal, ROUND_HALF_UP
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

# Cumulative feature sets for `tasks` module (Stage 1)
_TASKS_STD_FEATURES: tuple[str, ...] = (
    "task_board",
    "subtasks",
    "checklists",
)
_TASKS_PRO_FEATURES: tuple[str, ...] = _TASKS_STD_FEATURES + (
    "time_tracker",
    "daily_activity",
    "sprints",
)
_TASKS_SCALE_FEATURES: tuple[str, ...] = _TASKS_PRO_FEATURES + (
    "gantt",
    "milestones",
    "task_queue",
    "task_snapshots",
)
_TASKS_GROWTH_FEATURES: tuple[str, ...] = _TASKS_SCALE_FEATURES + (
    "velocity_analytics",
    "cross_project_dependencies",
)
_TASKS_CUSTOM_FEATURES: tuple[str, ...] = _TASKS_GROWTH_FEATURES + (
    "custom_workflows",
)

# Cumulative feature sets for `tickets` module (Stage 2)
_TICKETS_STD_FEATURES: tuple[str, ...] = (
    "ticket_queue",
    "ticket_categories",
    "ticket_portal",
    "internal_desk",
    "external_desk",
)
_TICKETS_PRO_FEATURES: tuple[str, ...] = _TICKETS_STD_FEATURES + (
    "sla_timers",
    "escalation_alerts",
    "ticket_routing",
)
_TICKETS_SCALE_FEATURES: tuple[str, ...] = _TICKETS_PRO_FEATURES + (
    "ticket_to_task",
    "csat",
    "ticket_audit_history",
)
_TICKETS_GROWTH_FEATURES: tuple[str, ...] = _TICKETS_SCALE_FEATURES + (
    "sla_analytics",
    "multi_brand_portals",
)
_TICKETS_CUSTOM_FEATURES: tuple[str, ...] = _TICKETS_GROWTH_FEATURES + (
    "custom_sla_workflows",
)

# Cumulative feature sets for `hr_recruitment` unified commercial SKU (Stage 3)
_HR_REC_STD_FEATURES: tuple[str, ...] = (
    "employee_dossiers",
    "org_chart",
    "job_openings",
    "candidate_pipeline",
)
_HR_REC_PRO_FEATURES: tuple[str, ...] = _HR_REC_STD_FEATURES + (
    "document_vault",
    "interview_scorecards",
    "offer_letters",
)
_HR_REC_SCALE_FEATURES: tuple[str, ...] = _HR_REC_PRO_FEATURES + (
    "candidate_conversion",
    "onboarding",
    "lifecycle_history",
    "hr_policies",
)
_HR_REC_GROWTH_FEATURES: tuple[str, ...] = _HR_REC_SCALE_FEATURES + (
    "recruitment_analytics",
    "policy_acknowledgments",
    "user_override",
)
_HR_REC_CUSTOM_FEATURES: tuple[str, ...] = _HR_REC_GROWTH_FEATURES + (
    "custom_hr_workflows",
)

# Cumulative feature sets for `payroll` module (Stage 4 — India-first PF/ESI/PT/TDS)
_PAYROLL_STD_FEATURES: tuple[str, ...] = (
    "salary_structure",
    "digital_payslips",
    "payroll_ess",
)
_PAYROLL_PRO_FEATURES: tuple[str, ...] = _PAYROLL_STD_FEATURES + (
    "payroll_run",
    "expense_claims",
)
_PAYROLL_SCALE_FEATURES: tuple[str, ...] = _PAYROLL_PRO_FEATURES + (
    "salary_versioning",
    "statutory_exports",
)
_PAYROLL_GROWTH_FEATURES: tuple[str, ...] = _PAYROLL_SCALE_FEATURES + (
    "payroll_analytics",
)
_PAYROLL_CUSTOM_FEATURES: tuple[str, ...] = _PAYROLL_GROWTH_FEATURES + (
    "custom_payroll_formulas",
)

# Cumulative feature sets for `crm_billing` unified commercial SKU (Stage 5)
_CRM_BILLING_STD_FEATURES: tuple[str, ...] = (
    "contacts",
    "leads",
    "quotations",
    "invoices",
)
_CRM_BILLING_PRO_FEATURES: tuple[str, ...] = _CRM_BILLING_STD_FEATURES + (
    "crm_deals",
    "crm_meetings",
    "quote_revisions",
    "order_acknowledgements",
    "payment_receipts",
)
_CRM_BILLING_SCALE_FEATURES: tuple[str, ...] = _CRM_BILLING_PRO_FEATURES + (
    "lead_scoring",
    "crm_to_quote",
    "payment_journals",
)
_CRM_BILLING_GROWTH_FEATURES: tuple[str, ...] = _CRM_BILLING_SCALE_FEATURES + (
    "crm_forecasting",
    "client_ledger",
    "period_closure",
)
_CRM_BILLING_CUSTOM_FEATURES: tuple[str, ...] = _CRM_BILLING_GROWTH_FEATURES + (
    "custom_q2c_workflows",
)

# Cumulative feature sets for `assets` module (Stage 6)
_ASSETS_STD_FEATURES: tuple[str, ...] = (
    "asset_registry",
    "asset_categories",
    "asset_allocations",
)
_ASSETS_PRO_FEATURES: tuple[str, ...] = _ASSETS_STD_FEATURES + (
    "asset_audit_trail",
    "asset_repairs",
    "asset_incidents",
    "asset_vendors",
)
_ASSETS_SCALE_FEATURES: tuple[str, ...] = _ASSETS_PRO_FEATURES + (
    "asset_depreciation",
    "asset_invoices",
    "asset_payments",
    "asset_purchases",
    "asset_stock_ledger",
)
_ASSETS_GROWTH_FEATURES: tuple[str, ...] = _ASSETS_SCALE_FEATURES + (
    "asset_analytics",
)
_ASSETS_CUSTOM_FEATURES: tuple[str, ...] = _ASSETS_GROWTH_FEATURES + (
    "custom_asset_workflows",
)

# Cumulative feature sets for `feed` module (Stage 7)
_FEED_STD_FEATURES: tuple[str, ...] = (
    "feed_posts",
    "feed_channels",
    "media_sharing",
    "team_messages",
)
_FEED_PRO_FEATURES: tuple[str, ...] = _FEED_STD_FEATURES + (
    "feed_moderation",
    "feed_read_receipts",
    "feed_recognition",
)
_FEED_SCALE_FEATURES: tuple[str, ...] = _FEED_PRO_FEATURES + (
    "feed_external_channels",
)
_FEED_GROWTH_FEATURES: tuple[str, ...] = _FEED_SCALE_FEATURES + (
    "feed_analytics",
)
_FEED_CUSTOM_FEATURES: tuple[str, ...] = _FEED_GROWTH_FEATURES + (
    "custom_feed_workflows",
)

# Cumulative feature sets for `contributions` module (Stage 8)
_CONTRIB_STD_FEATURES: tuple[str, ...] = (
    "daily_work_log",
    "manual_contributions",
)
_CONTRIB_PRO_FEATURES: tuple[str, ...] = _CONTRIB_STD_FEATURES + (
    "six_factor_weighting",
    "contribution_factors",
)
_CONTRIB_SCALE_FEATURES: tuple[str, ...] = _CONTRIB_PRO_FEATURES + (
    "stalled_activity_radar",
    "three_way_matrix",
)
_CONTRIB_GROWTH_FEATURES: tuple[str, ...] = _CONTRIB_SCALE_FEATURES + (
    "equity_simulator",
    "profit_pool_export",
)
_CONTRIB_CUSTOM_FEATURES: tuple[str, ...] = _CONTRIB_GROWTH_FEATURES + (
    "custom_equity_formulas",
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
    "tasks": {
        "standard": {
            "features": list(_TASKS_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 110,
            "storage_limit_gb": 15,
            "monthly_inr": 3999,
            "half_yearly_inr": 21599,
            "yearly_inr": 38399,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_TASKS_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 150,
            "storage_limit_gb": 25,
            "monthly_inr": 5499,
            "half_yearly_inr": 29699,
            "yearly_inr": 52799,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_TASKS_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 195,
            "storage_limit_gb": 50,
            "monthly_inr": 7199,
            "half_yearly_inr": 38899,
            "yearly_inr": 69099,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_TASKS_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 250,
            "storage_limit_gb": 100,
            "monthly_inr": 8999,
            "half_yearly_inr": 48599,
            "yearly_inr": 86399,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_TASKS_CUSTOM_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": None,
            "storage_limit_gb": 100,
            "monthly_inr": None,
            "half_yearly_inr": None,
            "yearly_inr": None,
            "setup_fee_inr": 4999,
        },
    },
    "tickets_internal": {
        "standard": {
            "features": list(_TICKETS_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 75,
            "storage_limit_gb": 15,
            "monthly_inr": 2999,
            "half_yearly_inr": 16199,
            "yearly_inr": 28799,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_TICKETS_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 105,
            "storage_limit_gb": 25,
            "monthly_inr": 4199,
            "half_yearly_inr": 22699,
            "yearly_inr": 40299,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_TICKETS_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 140,
            "storage_limit_gb": 50,
            "monthly_inr": 5499,
            "half_yearly_inr": 29699,
            "yearly_inr": 52799,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_TICKETS_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 180,
            "storage_limit_gb": 100,
            "monthly_inr": 6999,
            "half_yearly_inr": 37799,
            "yearly_inr": 67199,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_TICKETS_CUSTOM_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": None,
            "storage_limit_gb": 100,
            "monthly_inr": None,
            "half_yearly_inr": None,
            "yearly_inr": None,
            "setup_fee_inr": 4999,
        },
    },
    "tickets_external": {
        "standard": {
            "features": list(_TICKETS_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 125,
            "storage_limit_gb": 15,
            "monthly_inr": 4499,
            "half_yearly_inr": 24299,
            "yearly_inr": 43199,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_TICKETS_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 175,
            "storage_limit_gb": 25,
            "monthly_inr": 6299,
            "half_yearly_inr": 33999,
            "yearly_inr": 60499,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_TICKETS_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 225,
            "storage_limit_gb": 50,
            "monthly_inr": 7999,
            "half_yearly_inr": 43199,
            "yearly_inr": 76799,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_TICKETS_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 285,
            "storage_limit_gb": 100,
            "monthly_inr": 9999,
            "half_yearly_inr": 53999,
            "yearly_inr": 95999,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_TICKETS_CUSTOM_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": None,
            "storage_limit_gb": 100,
            "monthly_inr": None,
            "half_yearly_inr": None,
            "yearly_inr": None,
            "setup_fee_inr": 4999,
        },
    },
    "tickets_combined": {
        "standard": {
            "features": list(_TICKETS_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 170,
            "storage_limit_gb": 15,
            "monthly_inr": 6399,
            "half_yearly_inr": 34599,
            "yearly_inr": 61199,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_TICKETS_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 240,
            "storage_limit_gb": 25,
            "monthly_inr": 8899,
            "half_yearly_inr": 48099,
            "yearly_inr": 85699,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_TICKETS_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 310,
            "storage_limit_gb": 50,
            "monthly_inr": 11499,
            "half_yearly_inr": 61899,
            "yearly_inr": 110199,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_TICKETS_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 395,
            "storage_limit_gb": 100,
            "monthly_inr": 14499,
            "half_yearly_inr": 78099,
            "yearly_inr": 138699,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_TICKETS_CUSTOM_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": None,
            "storage_limit_gb": 100,
            "monthly_inr": None,
            "half_yearly_inr": None,
            "yearly_inr": None,
            "setup_fee_inr": 4999,
        },
    },
    "tickets": {
        "standard": {
            "features": list(_TICKETS_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 55,
            "storage_limit_gb": 15,
            "monthly_inr": 2999,
            "half_yearly_inr": 16199,
            "yearly_inr": 28799,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_TICKETS_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 75,
            "storage_limit_gb": 25,
            "monthly_inr": 4199,
            "half_yearly_inr": 22699,
            "yearly_inr": 40299,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_TICKETS_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 100,
            "storage_limit_gb": 50,
            "monthly_inr": 5499,
            "half_yearly_inr": 29699,
            "yearly_inr": 52799,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_TICKETS_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 125,
            "storage_limit_gb": 100,
            "monthly_inr": 6999,
            "half_yearly_inr": 37799,
            "yearly_inr": 67199,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_TICKETS_CUSTOM_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": None,
            "storage_limit_gb": 100,
            "monthly_inr": None,
            "half_yearly_inr": None,
            "yearly_inr": None,
            "setup_fee_inr": 4999,
        },
    },
    "hr_recruitment": {
        "standard": {
            "features": list(_HR_REC_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 55,
            "storage_limit_gb": 15,
            "monthly_inr": 2999,
            "half_yearly_inr": 16199,
            "yearly_inr": 28799,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_HR_REC_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 75,
            "storage_limit_gb": 25,
            "monthly_inr": 4199,
            "half_yearly_inr": 22699,
            "yearly_inr": 40299,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_HR_REC_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 100,
            "storage_limit_gb": 50,
            "monthly_inr": 5499,
            "half_yearly_inr": 29699,
            "yearly_inr": 52799,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_HR_REC_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 125,
            "storage_limit_gb": 100,
            "monthly_inr": 6999,
            "half_yearly_inr": 37799,
            "yearly_inr": 67199,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_HR_REC_CUSTOM_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": None,
            "storage_limit_gb": 100,
            "monthly_inr": None,
            "half_yearly_inr": None,
            "yearly_inr": None,
            "setup_fee_inr": 4999,
        },
    },
    "payroll": {
        "standard": {
            "features": list(_PAYROLL_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 75,
            "storage_limit_gb": 15,
            "monthly_inr": 3499,
            "half_yearly_inr": 18899,
            "yearly_inr": 33599,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_PAYROLL_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 105,
            "storage_limit_gb": 25,
            "monthly_inr": 4899,
            "half_yearly_inr": 26499,
            "yearly_inr": 46999,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_PAYROLL_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 135,
            "storage_limit_gb": 50,
            "monthly_inr": 6299,
            "half_yearly_inr": 33999,
            "yearly_inr": 60499,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_PAYROLL_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 170,
            "storage_limit_gb": 100,
            "monthly_inr": 7999,
            "half_yearly_inr": 43199,
            "yearly_inr": 76799,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_PAYROLL_CUSTOM_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": None,
            "storage_limit_gb": 100,
            "monthly_inr": None,
            "half_yearly_inr": None,
            "yearly_inr": None,
            "setup_fee_inr": 4999,
        },
    },
    "crm_billing": {
        "standard": {
            "features": list(_CRM_BILLING_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 200,
            "storage_limit_gb": 15,
            "monthly_inr": 6999,
            "half_yearly_inr": 37799,
            "yearly_inr": 67199,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_CRM_BILLING_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 280,
            "storage_limit_gb": 25,
            "monthly_inr": 9799,
            "half_yearly_inr": 52899,
            "yearly_inr": 94099,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_CRM_BILLING_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 360,
            "storage_limit_gb": 50,
            "monthly_inr": 12599,
            "half_yearly_inr": 67999,
            "yearly_inr": 120999,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_CRM_BILLING_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 460,
            "storage_limit_gb": 100,
            "monthly_inr": 15999,
            "half_yearly_inr": 86399,
            "yearly_inr": 153599,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_CRM_BILLING_CUSTOM_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": None,
            "storage_limit_gb": 100,
            "monthly_inr": None,
            "half_yearly_inr": None,
            "yearly_inr": None,
            "setup_fee_inr": 4999,
        },
    },
    "assets": {
        "standard": {
            "features": list(_ASSETS_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 50,
            "storage_limit_gb": 15,
            "monthly_inr": 2699,
            "half_yearly_inr": 14599,
            "yearly_inr": 25899,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_ASSETS_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 70,
            "storage_limit_gb": 25,
            "monthly_inr": 3799,
            "half_yearly_inr": 20499,
            "yearly_inr": 36499,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_ASSETS_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 90,
            "storage_limit_gb": 50,
            "monthly_inr": 4899,
            "half_yearly_inr": 26499,
            "yearly_inr": 46999,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_ASSETS_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 120,
            "storage_limit_gb": 100,
            "monthly_inr": 6299,
            "half_yearly_inr": 33999,
            "yearly_inr": 60499,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_ASSETS_CUSTOM_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": None,
            "storage_limit_gb": 100,
            "monthly_inr": None,
            "half_yearly_inr": None,
            "yearly_inr": None,
            "setup_fee_inr": 4999,
        },
    },
    "feed": {
        "standard": {
            "features": list(_FEED_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 40,
            "storage_limit_gb": 15,
            "monthly_inr": 2299,
            "half_yearly_inr": 12399,
            "yearly_inr": 21999,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_FEED_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 55,
            "storage_limit_gb": 25,
            "monthly_inr": 3199,
            "half_yearly_inr": 17299,
            "yearly_inr": 30699,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_FEED_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 70,
            "storage_limit_gb": 50,
            "monthly_inr": 3499,
            "half_yearly_inr": 18899,
            "yearly_inr": 33599,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_FEED_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 90,
            "storage_limit_gb": 100,
            "monthly_inr": 4499,
            "half_yearly_inr": 24299,
            "yearly_inr": 43199,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_FEED_CUSTOM_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": None,
            "storage_limit_gb": 100,
            "monthly_inr": None,
            "half_yearly_inr": None,
            "yearly_inr": None,
            "setup_fee_inr": 4999,
        },
    },
    "contributions": {
        "standard": {
            "features": list(_CONTRIB_STD_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 80,
            "storage_limit_gb": 15,
            "monthly_inr": 3499,
            "half_yearly_inr": 18899,
            "yearly_inr": 33599,
            "setup_fee_inr": 4999,
        },
        "professional": {
            "features": list(_CONTRIB_PRO_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 110,
            "storage_limit_gb": 25,
            "monthly_inr": 4899,
            "half_yearly_inr": 26499,
            "yearly_inr": 46999,
            "setup_fee_inr": 4999,
        },
        "scale": {
            "features": list(_CONTRIB_SCALE_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 145,
            "storage_limit_gb": 50,
            "monthly_inr": 6299,
            "half_yearly_inr": 33999,
            "yearly_inr": 60499,
            "setup_fee_inr": 4999,
        },
        "growth": {
            "features": list(_CONTRIB_GROWTH_FEATURES),
            "base_seats": 25,
            "extra_seat_inr": 185,
            "storage_limit_gb": 100,
            "monthly_inr": 7999,
            "half_yearly_inr": 43199,
            "yearly_inr": 76799,
            "setup_fee_inr": 4999,
        },
        "customization": {
            "features": list(_CONTRIB_CUSTOM_FEATURES),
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
    candidate_keys = [clean_mod]
    if clean_mod == "tickets":
        candidate_keys = ["tickets", "tickets_combined", "tickets_external", "tickets_internal"]
    elif clean_mod in ("hr", "recruitment"):
        candidate_keys = [clean_mod, "hr_recruitment"]
    elif clean_mod in ("crm", "billing"):
        candidate_keys = [clean_mod, "crm_billing"]

    if isinstance(raw_map, dict):
        for cand in candidate_keys:
            if cand in raw_map and isinstance(raw_map[cand], dict):
                entry = raw_map[cand]
                tier = normalize_tier(entry.get("tier") or getattr(license_obj, "plan", "standard"))
                features = entry.get("features")
                if features is None:
                    features = get_tier_definition(cand, tier).get("features", [])
                return {
                    "tier": tier,
                    "features": list(features),
                    "limits": dict(entry.get("limits") or {}),
                    "expires_at": entry.get("expires_at"),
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
        "expires_at": None,
    }


_CYCLE_PRICE_MAP: dict[int, tuple[str, int]] = {
    30: ("monthly_inr", 1),
    180: ("half_yearly_inr", 6),
    365: ("yearly_inr", 12),
}
GST_RATE = Decimal("0.18")


def _q2(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def calculate_module_quote(
    module_id: str,
    tier: str,
    seats: int = 25,
    billing_cycle_days: int = 30,
    include_setup_fee: bool = True,
) -> dict[str, Any]:
    """
    Pricing-as-Code deterministic INR quote calculator (25-employee base slab + extra seats + 18% GST).
    """
    clean_mod = (module_id or "").strip().lower()
    clean_tier = normalize_tier(tier)
    if clean_mod not in MODULE_TIER_CATALOG:
        raise ValueError(f"Unknown module '{module_id}' in pricing catalog.")

    if billing_cycle_days not in _CYCLE_PRICE_MAP:
        raise ValueError("billing_cycle_days must be one of 30, 180, or 365.")

    tier_def = get_tier_definition(clean_mod, clean_tier)
    price_key, months = _CYCLE_PRICE_MAP[billing_cycle_days]
    raw_base = tier_def.get(price_key)
    raw_extra = tier_def.get("extra_seat_inr")
    if raw_base is None or raw_extra is None:
        raise ValueError(f"Tier '{clean_tier}' for '{clean_mod}' requires custom pricing.")

    base_seats = int(tier_def.get("base_seats", 25))
    seat_count = max(1, int(seats or base_seats))
    extra_seats = max(0, seat_count - base_seats)

    base_price = _q2(Decimal(str(raw_base)))
    extra_seat_total = _q2(Decimal(str(raw_extra)) * Decimal(extra_seats) * Decimal(months))
    setup_fee = _q2(Decimal(str(tier_def.get("setup_fee_inr", 0)))) if include_setup_fee else Decimal("0.00")

    subtotal = _q2(base_price + extra_seat_total + setup_fee)
    gst_amount = _q2(subtotal * GST_RATE)
    total = _q2(subtotal + gst_amount)

    return {
        "module_id": clean_mod,
        "tier": clean_tier,
        "seats": seat_count,
        "base_seats": base_seats,
        "extra_seats": extra_seats,
        "billing_cycle_days": billing_cycle_days,
        "currency": "INR",
        "base_price_inr": base_price,
        "extra_seat_price_inr": extra_seat_total,
        "setup_fee_inr": setup_fee,
        "subtotal_inr": subtotal,
        "gst_inr": gst_amount,
        "total_inr": total,
    }


def calculate_bundle_quote(
    modules: list[tuple[str, str]],
    seats: int = 25,
    billing_cycle_days: int = 30,
    include_setup_fee: bool = True,
    is_cross_product: bool = False,
) -> dict[str, Any]:
    """
    Calculate a multi-module bundle quote applying Blueprint v3 discounts:
    - 2 modules: 12% off
    - 3 modules: 18% off
    - 4+ modules (below full suite): 20% off
    - Full suite (>= 8 modules): 28% off
    - Cross-product Attendance Hub connector: 20% off (with 0 extra setup fee)
    """
    if not modules:
        raise ValueError("At least one module is required.")

    raw_base = Decimal("0.00")
    raw_extra = Decimal("0.00")
    effective_seats = max(25, int(seats or 25))
    for mod_id, tier in modules:
        q = calculate_module_quote(
            mod_id,
            tier,
            seats=effective_seats,
            billing_cycle_days=billing_cycle_days,
            include_setup_fee=False,
        )
        raw_base += q["base_price_inr"]
        raw_extra += q["extra_seat_price_inr"]

    count = len(modules)
    if is_cross_product and count == 1 and modules[0][0].lower() == "attendance":
        discount_pct = 20
        setup_fee = Decimal("0.00")
    else:
        if count >= 8:
            discount_pct = 28
        elif count >= 4:
            discount_pct = 20
        elif count == 3:
            discount_pct = 18
        elif count == 2:
            discount_pct = 12
        else:
            discount_pct = 0
        setup_fee = Decimal("4999.00") if include_setup_fee else Decimal("0.00")

    factor = Decimal(100 - discount_pct) / Decimal(100)
    discounted_base = _q2(raw_base * factor)
    discounted_extra = _q2(raw_extra * factor)
    subtotal = _q2(discounted_base + discounted_extra + setup_fee)
    gst = _q2(subtotal * GST_RATE)
    total = _q2(subtotal + gst)

    return {
        "modules": [{"module_id": m.lower(), "tier": normalize_tier(t)} for m, t in modules],
        "seats": effective_seats,
        "billing_cycle_days": billing_cycle_days,
        "discount_percent": discount_pct,
        "raw_base_inr": _q2(raw_base),
        "discounted_base_inr": discounted_base,
        "discounted_extra_seat_inr": discounted_extra,
        "setup_fee_inr": setup_fee,
        "subtotal_inr": subtotal,
        "gst_inr": gst,
        "total_inr": total,
    }
