import datetime
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from control_plane.models import (
    BillingCycle,
    BundleRule,
    License,
    ModuleTier,
    TenantModuleSubscription,
)
from control_plane.tier_catalog import MODULE_TIER_CATALOG, normalize_tier


DEFAULT_CYCLES = [
    ("monthly", "Monthly", 30, 0),
    ("half_yearly", "6 Months Once", 180, 10),
    ("yearly", "Yearly Once", 365, 20),
]

DEFAULT_BUNDLES = [
    ("people_core", "People Core", ["hr_recruitment", "attendance"], 2, 12, False),
    ("pay_time", "Pay & Time", ["attendance", "payroll"], 2, 12, False),
    ("delivery_support", "Delivery & Support", ["tasks", "tickets_external"], 2, 12, False),
    ("tickets_combined", "Tickets Combined", ["tickets_internal", "tickets_external"], 2, 15, False),
    ("hrms_core_3", "3-Module HRMS Core", ["hr_recruitment", "attendance", "payroll"], 3, 18, False),
    ("revenue_support_3", "Revenue & Support", ["crm_billing", "tickets_external", "tasks"], 3, 18, False),
    ("service_ops_4", "4-Module Service Ops", ["tasks", "tickets_combined", "contributions", "feed"], 4, 20, False),
    ("full_suite", "Full Suite (All Modules)", [], 8, 28, False),
    ("cross_product_att", "Cross-Product Attendance Hub", ["attendance"], 1, 20, True),
]


class Command(BaseCommand):
    help = "Backfill ModuleTier, BillingCycle, BundleRule, and TenantModuleSubscription from MODULE_TIER_CATALOG & Licenses."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Preview backfill counts without writing to DB.")
        parser.add_argument("--rollback", action="store_true", help="Remove backfilled TenantModuleSubscription rows.")

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        rollback = options["rollback"]

        if rollback:
            count = TenantModuleSubscription.objects.using("default").count()
            if dry_run:
                self.stdout.write(f"[DRY-RUN] Would delete {count} TenantModuleSubscription rows.")
                return
            TenantModuleSubscription.objects.using("default").all().delete()
            self.stdout.write(f"[ROLLBACK] Deleted {count} TenantModuleSubscription rows.")
            return

        tier_rows = 0
        for mod_id, tiers in MODULE_TIER_CATALOG.items():
            for tier_key in tiers:
                tier_rows += 1

        licenses = list(License.objects.using("default").select_related("tenant").all())
        sub_plan = []
        for lic in licenses:
            seat_limit = max(25, int(lic.seat_limit or 25))
            ent_map = lic.module_entitlements or {}
            for mod_id in lic.enabled_modules or []:
                mod_ent = ent_map.get(mod_id) or {}
                tier = normalize_tier(mod_ent.get("tier") or lic.plan or "standard")
                storage_gb = int((mod_ent.get("limits") or {}).get("storage_limit_gb") or 15)
                exp_raw = mod_ent.get("expires_at")
                if exp_raw:
                    try:
                        exp_dt = datetime.datetime.fromisoformat(str(exp_raw))
                        if timezone.is_naive(exp_dt):
                            exp_dt = timezone.make_aware(exp_dt)
                    except Exception:
                        exp_dt = lic.expires_at
                else:
                    exp_dt = lic.expires_at
                sub_plan.append((lic.tenant, mod_id, tier, seat_limit, storage_gb, lic.status, lic.issued_at, exp_dt))

        if dry_run:
            self.stdout.write(
                f"[DRY-RUN] Would sync {tier_rows} ModuleTier rows, {len(DEFAULT_CYCLES)} BillingCycle rows, "
                f"{len(DEFAULT_BUNDLES)} BundleRule rows, and {len(sub_plan)} TenantModuleSubscription rows "
                f"across {len(licenses)} licenses."
            )
            return

        with transaction.atomic(using="default"):
            for mod_id, tiers in MODULE_TIER_CATALOG.items():
                for tier_key, tdef in tiers.items():
                    ModuleTier.objects.using("default").update_or_create(
                        module_id=mod_id,
                        tier=tier_key,
                        defaults={
                            "display_name": f"{mod_id.replace('_', ' ').title()} ({tier_key.title()})",
                            "base_seats": int(tdef.get("base_seats", 25)),
                            "extra_seat_inr": tdef.get("extra_seat_inr"),
                            "storage_limit_gb": int(tdef.get("storage_limit_gb", 15)),
                            "monthly_inr": tdef.get("monthly_inr"),
                            "half_yearly_inr": tdef.get("half_yearly_inr"),
                            "yearly_inr": tdef.get("yearly_inr"),
                            "setup_fee_inr": int(tdef.get("setup_fee_inr", 4999)),
                            "features": list(tdef.get("features") or []),
                            "is_active": True,
                        },
                    )
            for code, label, days, disc in DEFAULT_CYCLES:
                BillingCycle.objects.using("default").update_or_create(
                    code=code,
                    defaults={"label": label, "days": days, "discount_percent": disc, "is_active": True},
                )
            for code, name, mods, min_m, disc, is_cp in DEFAULT_BUNDLES:
                BundleRule.objects.using("default").update_or_create(
                    code=code,
                    defaults={
                        "name": name,
                        "module_ids": mods,
                        "min_modules": min_m,
                        "discount_percent": disc,
                        "is_cross_product": is_cp,
                        "is_active": True,
                    },
                )
            for tenant, mod_id, tier, seat_limit, storage_gb, status, started_at, exp_dt in sub_plan:
                TenantModuleSubscription.objects.using("default").update_or_create(
                    tenant=tenant,
                    module_id=mod_id,
                    defaults={
                        "tier": tier,
                        "seat_limit": seat_limit,
                        "storage_limit_gb": storage_gb,
                        "status": status,
                        "started_at": started_at,
                        "expires_at": exp_dt,
                    },
                )
        self.stdout.write(
            f"[BACKFILL] Synced {tier_rows} ModuleTier, {len(DEFAULT_CYCLES)} BillingCycle, "
            f"{len(DEFAULT_BUNDLES)} BundleRule, {len(sub_plan)} TenantModuleSubscription rows."
        )
