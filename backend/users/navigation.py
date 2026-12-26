"""
Navigation Menu Builder
=======================
Generates the hierarchical sidebar navigation tree tailored to user roles,
tenant module subscriptions, and permissions.
"""

import json
from pathlib import Path
from typing import List, Dict, Any

_CACHED_TREE = None

CONTRIBUTIONS_NAV = {
    "_id": "nav-contributions",
    "title": "Contributions",
    "icon": {
        "iconName": "MdStars",
        "iconPackage": "react-icons/md"
    },
    "mainRoute": "/contributions/dashboard",
    "order": 1,
    "hasChildren": True,
    "isParent": True,
    "children": [
        {
            "_id": "nav-contributions-dashboard",
            "title": "Equity & Profit Share",
            "icon": {
                "iconName": "MdPieChart",
                "iconPackage": "react-icons/md"
            },
            "mainRoute": "/contributions/dashboard",
            "order": 1,
            "hasChildren": False,
            "isParent": False,
            "parentId": "nav-contributions",
            "children": []
        },
        {
            "_id": "nav-contributions-add",
            "title": "Add Work Status",
            "icon": {
                "iconName": "MdAddCircleOutline",
                "iconPackage": "react-icons/md"
            },
            "mainRoute": "/contributions/add",
            "order": 2,
            "hasChildren": False,
            "isParent": False,
            "parentId": "nav-contributions",
            "children": []
        },
        {
            "_id": "nav-contributions-followups",
            "title": "Follow-Up Radar",
            "icon": {
                "iconName": "MdNotificationsActive",
                "iconPackage": "react-icons/md"
            },
            "mainRoute": "/contributions/follow-ups",
            "order": 3,
            "hasChildren": False,
            "isParent": False,
            "parentId": "nav-contributions",
            "children": []
        },
        {
            "_id": "nav-contributions-reports",
            "title": "Contribution Reports",
            "icon": {
                "iconName": "MdAssessment",
                "iconPackage": "react-icons/md"
            },
            "mainRoute": "/contributions/reports",
            "order": 4,
            "hasChildren": False,
            "isParent": False,
            "parentId": "nav-contributions",
            "children": []
        }
    ]
}

# Module mapping for top-level navigation roots
MODULE_KEY_MAP = {
    "contributions": "contributions",
    "attendance": "attendance",
    "payroll": "payroll",
    "crm": "crm",
    "tasks": "tasks",
    "tickets": "tickets",
    "accounts": "accounts",
    "assets": "assets",
    "hrms": "hrms",
}

EXCLUDED_TITLES = {"Logout", "Profile", "Search"}


def _load_base_tree() -> List[Dict[str, Any]]:
    global _CACHED_TREE
    if _CACHED_TREE is not None:
        return _CACHED_TREE

    sidebar_file = Path(__file__).resolve().parent.parent.parent / "scripts" / "playground" / "sidebar.json"
    if not sidebar_file.exists():
        # Fallback to local copy if path differences occur
        sidebar_file = Path("scripts/playground/sidebar.json")

    items = []
    if sidebar_file.exists():
        try:
            with open(sidebar_file, "r", encoding="utf-8") as f:
                items = json.load(f)
        except Exception:
            items = []

    id_map = {}
    for it in items:
        clean = dict(it)
        clean["children"] = []
        id_map[str(clean["_id"])] = clean

    raw_tree = []
    for it in items:
        node = id_map[str(it["_id"])]
        pid = it.get("parentId")
        if pid and str(pid) in id_map:
            id_map[str(pid)]["children"].append(node)
        elif not pid:
            raw_tree.append(node)

    # Sort each level by order (with cycle guard)
    def sort_level(nodes, visited=None):
        if visited is None:
            visited = set()
        nodes.sort(key=lambda x: x.get("order", 0))
        for n in nodes:
            nid = str(n.get("_id", ""))
            if nid and nid in visited:
                n["children"] = []
                continue
            if nid:
                visited.add(nid)
            if n.get("children"):
                sort_level(n["children"], visited)

    sort_level(raw_tree)

    # Filter out utility screens (Logout, Profile, Search) from sidebar
    filtered_tree = [node for node in raw_tree if node.get("title") not in EXCLUDED_TITLES]

    # Insert Contributions only if not already present in sidebar.json
    if not any((node.get("title") or "").lower() == "contributions" for node in filtered_tree):
        filtered_tree.insert(1, CONTRIBUTIONS_NAV)

    _CACHED_TREE = filtered_tree
    return _CACHED_TREE


MODULE_MODELS = {
    "attendance": {"attendance", "attendances", "leave", "leaves", "regularization", "regularizations", "wfh_request", "wfh_requests", "comp_off_request", "comp_off_requests"},
    "payroll": {"payroll", "payrolls", "salary_structure", "payslip"},
    "crm": {"lead", "leads", "client", "clients", "deal", "deals", "contact", "contacts"},
    "tasks": {"task", "tasks"},
    "tickets": {"ticket", "tickets"},
    "accounts": {"account", "accounts", "expense", "expenses", "payment", "payments"},
    "assets": {"asset", "assets"},
    "contributions": {"contribution", "contributions"},
    "hrms": {"employee", "employees", "department", "designation"},
}

ATTENDANCE_CHILD_REQUIREMENTS = {
    "/attendance": ({"attendance", "attendances"}, "read"),
    "/attendance/leave-regularization": ({"leave", "leaves", "regularization", "regularizations", "wfh_request", "wfh_requests", "comp_off_request", "comp_off_requests"}, "read"),
    "/attendance/leaves/calendar": ({"leave", "leaves", "holiday", "holidays"}, "read"),
    "/attendance/monthly-summary": ({"attendance", "attendances"}, "read"),
    "/attendance/pending-approvals": ({"pending_approvals", "team_attendance"}, "read"),
    "/attendance/policies": ({"attendance_policy", "attendance_policies"}, "create"),
    "/attendance/reports": ({"attendance", "attendances", "team_attendance"}, "report"),
    "/attendance/shift-roster": ({"shift_assignment", "shift_assignments"}, "create"),
}


def _has_any_action(policy_map: Dict[str, set], models: set, action: str) -> bool:
    for m in models:
        if action in policy_map.get(m, set()):
            return True
    return False


def get_user_navigation(
    user: Any,
    enabled_modules: List[str] = None,
    is_superadmin: bool = False,
    role_policy_map: Dict[str, set] = None,
) -> List[Dict[str, Any]]:
    """
    Returns filtered navigation nodes for the requesting user, tenant, and AccessPolicy.
    """
    base_tree = _load_base_tree()
    if enabled_modules is None:
        enabled_modules = []
    policy_map = role_policy_map or {}

    enabled_set = set()
    for m in enabled_modules:
        ml = str(m or "").lower().strip()
        if not ml:
            continue
        enabled_set.add(ml)
        if ml == "hr_recruitment":
            enabled_set.update(("hr", "recruitment"))
        elif ml == "crm_billing":
            enabled_set.update(("crm", "billing"))
        elif ml in ("tickets_internal", "tickets_external", "tickets_combined"):
            enabled_set.add("tickets")

    filtered = []
    for node in base_tree:
        title_lower = (node.get("title") or "").lower()
        route_lower = (node.get("mainRoute") or "").lower()

        # Personal core items always visible to authenticated users
        if title_lower in ("dashboard", "feed", "messages"):
            filtered.append(node)
            continue

        if is_superadmin:
            if title_lower in ("master data", "settings", "teams", "policies", "reports", "j.a.r.v.i.s."):
                filtered.append(node)
                continue
        else:
            if title_lower in ("master data", "settings"):
                if _has_any_action(policy_map, {"role", "roles", "sidebar", "sidebars", "access_policy", "access_policies"}, "read"):
                    filtered.append(node)
                continue
            if title_lower == "teams":
                if _has_any_action(policy_map, {"team", "teams"}, "read"):
                    filtered.append(node)
                continue
            if title_lower == "policies":
                if _has_any_action(policy_map, {"hr_policy", "hr_policies", "leave_policy", "leave_policies", "attendance_policy", "attendance_policies"}, "create"):
                    filtered.append(node)
                continue
            if title_lower == "reports":
                if any("report" in acts for acts in policy_map.values()):
                    filtered.append(node)
                continue
            if title_lower == "j.a.r.v.i.s.":
                continue

        # Check module matching
        matched_mod = None
        for mod, key in MODULE_KEY_MAP.items():
            if key in title_lower or key in route_lower or (key == "tasks" and route_lower == "/t"):
                matched_mod = mod
                break

        if not matched_mod or matched_mod not in enabled_set:
            continue

        if not is_superadmin:
            mod_models = MODULE_MODELS.get(matched_mod, {matched_mod})
            if not _has_any_action(policy_map, mod_models, "read"):
                continue

            if matched_mod == "attendance" and node.get("children"):
                allowed_children = []
                for child in node["children"]:
                    c_route = (child.get("mainRoute") or "").lower()
                    req = ATTENDANCE_CHILD_REQUIREMENTS.get(c_route)
                    if req is None or _has_any_action(policy_map, req[0], req[1]):
                        allowed_children.append(child)
                if not allowed_children:
                    continue
                node = {**node, "children": allowed_children}

        filtered.append(node)

    return filtered

