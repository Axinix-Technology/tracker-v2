"""
Sidebar Route Scanner & Generator
=================================
Scans `Frontend/src/pages/**/*.jsx` and generates `scripts/playground/sidebar.json`.

Rules:
1. `pages/dashboard/index.jsx` -> `/dashboard`
2. `pages/attendance/check-in.jsx` -> `/attendance/check-in`
3. `pages/accounts/MonthlyReport.jsx` -> `/accounts/monthly-report` (CamelCase -> kebab-case)
4. Any path containing `[` or `]` (e.g. `[id]`, `[model]`, `[...all]`) is excluded.
5. Any `form.jsx` file is excluded (add/edit forms are navigated from list/detail pages).
6. Auth, topbar-utility, and dev/docs routes are excluded from the sidebar.
"""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
PAGES_DIR = REPO_ROOT / "Frontend" / "src" / "pages"
SIDEBAR_JSON_PATH = REPO_ROOT / "scripts" / "playground" / "sidebar.json"

EXCLUDED_ROUTES = {
    "/login",
    "/logout",
    "/forgot-password",
    "/reset-password",
    "/profile",
    "/search",
    "/academy",
    "/documentations",
    "/play-ground",
    "/populate-engine-documentation",
}

# Top-level module groups: key -> (title, iconName, order, default_main_route)
TOP_GROUPS: dict[str, tuple[str, str, int, str]] = {
    "dashboard": ("Dashboard", "MdDashboard", 1, "/dashboard"),
    "contributions": ("Contributions", "MdStars", 2, "/contributions/dashboard"),
    "feed": ("Feed", "MdRssFeed", 3, "/feed"),
    "messages": ("Messages", "MdChat", 4, "/messages"),
    "jarvis": ("J.A.R.V.I.S.", "MdAutoAwesome", 5, "/jarvis"),
    "accounts": ("Accounts", "MdAccountBalance", 6, "/accounts"),
    "attendance": ("Attendance", "MdEventAvailable", 7, "/attendance"),
    "assets": ("Assets", "MdDevices", 8, "#"),
    "crm": ("CRM", "MdBusinessCenter", 9, "/crm"),
    "hrms": ("HRMS", "MdBadge", 10, "/hrms"),
    "payroll": ("Payroll", "MdPayments", 11, "/payroll"),
    "tasks": ("Tasks", "MdTaskAlt", 12, "/tasks"),
    "tickets": ("Tickets", "MdConfirmationNumber", 13, "/tickets"),
    "teams": ("Teams", "MdGroups", 14, "/teams"),
    "policies": ("Policies", "MdPolicy", 15, "/policies"),
    "reports": ("Reports", "MdAssessment", 16, "/reports"),
    "settings": ("Settings", "MdSettings", 17, "#"),
    "master-data": ("Master Data", "MdStorage", 18, "#"),
}

TITLE_OVERRIDES: dict[str, str] = {
    "/dashboard/productivity": "Productivity",
    "/contributions": "All Contributions",
    "/contributions/dashboard": "Equity & Profit Share",
    "/contributions/add": "Add Work Status",
    "/contributions/follow-ups": "Follow-Up Radar",
    "/contributions/reports": "Contribution Reports",
    "/accounts": "Overview",
    "/accounts/dashboard": "Accounts Dashboard",
    "/accounts/reports": "Reports Overview",
    "/accounts/reports/expenses": "Expense Reports",
    "/accounts/reports/payments": "Payment Reports",
    "/accounts/reports/period-closures": "Period Closures",
    "/attendance": "Check In / Attendance",
    "/attendance/leaves/calendar": "Leave Calendar",
    "/attendance/policies": "Attendance Policies",
    "/assets/grn": "GRN",
    "/crm": "CRM Overview",
    "/crm/order-acknowledgement": "Order Acknowledgements",
    "/crm/ledger": "Client Ledger",
    "/crm/reports": "CRM Reports",
    "/hrms": "HRMS Overview",
    "/hrms/esi-return": "ESI Return",
    "/hrms/pf-ecr": "PF ECR",
    "/hrms/onboarding-sla": "Onboarding SLA",
    "/hrms/reports": "HRMS Reports",
    "/payroll": "Payroll Runs",
    "/payroll/dashboard": "Payroll Dashboard",
    "/payroll/travel-expenses": "Travel Expenses",
    "/tasks": "Task Board",
    "/tasks/clients-tasks": "Client Tasks",
    "/tasks/daily-tracker": "Daily Tracker",
    "/tasks/daily-tracker/add-daily-activity": "Add Daily Activity",
    "/tickets": "Ticket Queue",
    "/settings/sidebar-policy": "Sidebar Policy",
    "/settings/email-config": "Email Config",
    "/settings/external-integration": "External Integrations",
    "/master-data/hr-policies": "HR Policies",
    "/master-data/employees/exit": "Employee Exit",
    "/master-data/employees/org-chart": "Org Chart",
}

ICON_OVERRIDES: dict[str, str] = {
    "/dashboard/productivity": "MdTrendingUp",
    "/contributions": "MdListAlt",
    "/contributions/dashboard": "MdPieChart",
    "/contributions/add": "MdAddCircleOutline",
    "/contributions/follow-ups": "MdNotificationsActive",
    "/contributions/reports": "MdAssessment",
    "/accounts/dashboard": "MdDashboard",
    "/accounts/ledger": "MdBook",
    "/accounts/payments": "MdPayment",
    "/accounts/productivity": "MdTrendingUp",
    "/accounts/reports": "MdAssessment",
    "/attendance/leave-regularization": "MdEventNote",
    "/attendance/leaves/calendar": "MdCalendarMonth",
    "/attendance/monthly-summary": "MdCalendarViewMonth",
    "/attendance/pending-approvals": "MdPendingActions",
    "/attendance/policies": "MdRule",
    "/attendance/reports": "MdAssessment",
    "/attendance/shift-roster": "MdSchedule",
    "/crm/calendar": "MdCalendarToday",
    "/crm/contacts": "MdContacts",
    "/crm/opportunities": "MdTrendingUp",
    "/crm/quotations": "MdRequestQuote",
    "/crm/orders": "MdShoppingBag",
    "/crm/invoices": "MdReceiptLong",
    "/crm/payments": "MdPayment",
    "/crm/ledger": "MdAccountBalanceWallet",
    "/crm/reports": "MdAssessment",
    "/tasks/my-tasks": "MdChecklist",
    "/tasks/clients-tasks": "MdBusiness",
    "/tasks/daily-tracker": "MdToday",
    "/tasks/daily-tracker/add-daily-activity": "MdAddTask",
    "/tasks/activity-timeline": "MdTimeline",
    "/tasks/reports": "MdAssessment",
    "/tickets/my-tickets": "MdPerson",
    "/tickets/reports": "MdAssessment",
    "/payroll/dashboard": "MdDashboard",
    "/payroll/travel-expenses": "MdFlightTakeoff",
}


def to_kebab(segment: str) -> str:
    return re.sub(r"([a-z0-9])([A-Z])", r"\1-\2", segment).lower()


def stable_id(key: str) -> str:
    digest = hashlib.sha1(key.encode("utf-8")).hexdigest()[:24]
    return digest


def humanize_route(route: str, group_key: str) -> str:
    if route in TITLE_OVERRIDES:
        return TITLE_OVERRIDES[route]
    if route == f"/{group_key}":
        return "Overview"
    parts = [p for p in route.strip("/").split("/") if p]
    if parts and parts[0] == group_key and len(parts) > 1:
        parts = parts[1:]
    label = " ".join(w.capitalize() for w in "-".join(parts).split("-"))
    return label


def discover_routes(pages_dir: Path) -> list[str]:
    routes: set[str] = set()
    for path in sorted(pages_dir.rglob("*.jsx")):
        rel = path.relative_to(pages_dir).as_posix()
        if "[" in rel or "]" in rel:
            continue
        parts = rel[:-4].split("/")
        if parts[-1].lower() == "form":
            continue
        if parts[-1].lower() == "index":
            parts = parts[:-1]
        if not parts:
            continue
        kebab_parts = [to_kebab(p) for p in parts]
        route = "/" + "/".join(kebab_parts)
        if route in EXCLUDED_ROUTES:
            continue
        routes.add(route)
    return sorted(routes)


def load_existing_ids(sidebar_path: Path) -> tuple[dict[str, str], dict[str, str], dict[str, str]]:
    if not sidebar_path.exists():
        return {}, {}, {}
    try:
        items = json.loads(sidebar_path.read_text(encoding="utf-8"))
        parent_ids_by_title: dict[str, str] = {}
        parent_ids_by_route: dict[str, str] = {}
        child_ids: dict[str, str] = {}
        for it in items:
            if not it.get("_id"):
                continue
            route_key = (it.get("mainRoute") or "").lower()
            title_key = (it.get("title") or "").lower()
            if it.get("parentId") is None:
                if title_key:
                    parent_ids_by_title[title_key] = str(it["_id"])
                if route_key and route_key != "#":
                    parent_ids_by_route[route_key] = str(it["_id"])
            elif route_key and route_key != "#":
                child_ids[route_key] = str(it["_id"])
        return parent_ids_by_title, parent_ids_by_route, child_ids
    except Exception:
        return {}, {}, {}


def build_sidebar_items(
    routes: list[str],
    existing_parent_by_title: dict[str, str],
    existing_parent_by_route: dict[str, str],
    existing_child_ids: dict[str, str],
) -> list[dict[str, Any]]:
    grouped: dict[str, list[str]] = {}
    for route in routes:
        top = route.strip("/").split("/")[0]
        grouped.setdefault(top, []).append(route)

    output: list[dict[str, Any]] = []
    used_ids: set[str] = set()

    for group_key, child_routes in sorted(
        grouped.items(),
        key=lambda kv: (TOP_GROUPS.get(kv[0], ("", "", 999, ""))[2], kv[0]),
    ):
        title, icon_name, order, default_main = TOP_GROUPS.get(
            group_key,
            (group_key.replace("-", " ").title(), "MdFolder", 99, child_routes[0]),
        )

        # Single-page standalone route (no sub-routes)
        is_single = len(child_routes) == 1 and child_routes[0] == default_main and default_main != "#"
        parent_id = (
            existing_parent_by_title.get(title.lower())
            or (existing_parent_by_route.get(default_main.lower()) if default_main != "#" else None)
            or existing_parent_by_route.get(f"/{group_key}")
            or stable_id(f"parent:{group_key}")
        )
        if parent_id in used_ids:
            parent_id = stable_id(f"parent:{group_key}")
        used_ids.add(parent_id)

        parent_item: dict[str, Any] = {
            "_id": parent_id,
            "title": title,
            "icon": {"iconName": icon_name, "iconPackage": "react-icons/md"},
            "mainRoute": default_main,
            "order": order,
            "hasChildren": not is_single,
            "isParent": not is_single,
            "parentId": None,
            "isActive": True,
        }
        output.append(parent_item)

        if is_single:
            continue

        # Sort children: overview/root first, then alphabetical
        sorted_children = sorted(
            child_routes,
            key=lambda r: (0 if r == f"/{group_key}" else 1, r),
        )
        for idx, route in enumerate(sorted_children, start=1):
            child_id = existing_child_ids.get(route.lower()) or stable_id(f"child:{route}")
            if child_id in used_ids:
                child_id = stable_id(f"child:{route}")
            used_ids.add(child_id)
            child_icon = ICON_OVERRIDES.get(route, "MdDescription")
            output.append(
                {
                    "_id": child_id,
                    "title": humanize_route(route, group_key),
                    "icon": {"iconName": child_icon, "iconPackage": "react-icons/md"},
                    "mainRoute": route,
                    "order": idx,
                    "hasChildren": False,
                    "isParent": False,
                    "parentId": parent_id,
                    "isActive": True,
                }
            )

    return output


def main() -> None:
    routes = discover_routes(PAGES_DIR)
    existing_parent_by_title, existing_parent_by_route, existing_child_ids = load_existing_ids(SIDEBAR_JSON_PATH)
    items = build_sidebar_items(routes, existing_parent_by_title, existing_parent_by_route, existing_child_ids)
    SIDEBAR_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    SIDEBAR_JSON_PATH.write_text(json.dumps(items, indent=2) + "\n", encoding="utf-8")
    print(f"Discovered {len(routes)} routes -> wrote {len(items)} sidebar entries to {SIDEBAR_JSON_PATH}")


if __name__ == "__main__":
    main()
