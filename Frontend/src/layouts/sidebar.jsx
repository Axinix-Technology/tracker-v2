import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { Icon } from "@iconify/react";
import { Search, Sparkles } from "lucide-react";
import routes from "~react-pages";
import { usePermission } from "../context/permissionProvider";
import { triggerReleaseNotesModal, getLatestRelease } from "../services/releaseNotesService";
import { preloadRouteByPath } from "../utils/routePreloader";

const getIconifyName = (iconName) => {
  if (!iconName) return "ic:baseline-help-outline";
  if (iconName.includes(":")) return iconName;

  if (iconName.startsWith("Md")) {
    const kebabCase = iconName.substring(2)
      .replace(/([A-Z])/g, "-$1")
      .replace(/([0-9]+)/g, "-$1")
      .toLowerCase()
      .replace(/^-/, "");
    return `ic:baseline-${kebabCase}`;
  }
  return "ic:baseline-help-outline";
};

const Sidebar = ({ isOpen, onClose, onOpen }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { navigation, loading: permLoading } = usePermission();
  const [expandedItems, setExpandedItems] = useState(new Set());
  const [isHovered, setIsHovered] = useState(false);
  const [menuQuery, setMenuQuery] = useState("");
  const hoverPrefetchRef = useRef(null);

  const handleLinkHoverStart = (routePath) => {
    if (!routePath || routePath === '#') return;
    clearTimeout(hoverPrefetchRef.current);
    hoverPrefetchRef.current = setTimeout(() => {
      preloadRouteByPath(routes, routePath);
    }, 55);
  };

  const handleLinkHoverEnd = () => {
    clearTimeout(hoverPrefetchRef.current);
  };

  // On desktop, the sidebar is expanded if it is pinned open OR hovered
  // On mobile, it's expanded only when isOpen is true (and it slides in)
  const isExpandedView = isOpen || isHovered;

  // Navigation comes pre-filtered from the backend context builder.
  // Ensure Create Task (/tasks/create-tasks) is visible under Tasks when the Tasks module is present.
  const navItems = useMemo(() => {
    if (!Array.isArray(navigation)) return navigation;
    return navigation.map((item) => {
      const isTasksGroup =
        item.mainRoute === "/tasks" ||
        String(item.title || "").toLowerCase() === "tasks";
      if (!isTasksGroup || !Array.isArray(item.children)) return item;
      const hasCreateTask = item.children.some(
        (c) =>
          c.mainRoute === "/tasks/create-tasks" ||
          c.mainRoute === "tasks/create-tasks" ||
          c.mainRoute === "/tasks/form"
      );
      if (hasCreateTask) return item;
      const createEntry = {
        _id: "tasks-create-task",
        title: "Create Task",
        mainRoute: "/tasks/create-tasks",
        icon: "MdAddTask",
      };
      const boardIdx = item.children.findIndex(
        (c) => c.mainRoute === "/tasks" || c.mainRoute === "tasks"
      );
      const nextChildren = [...item.children];
      nextChildren.splice(boardIdx >= 0 ? boardIdx + 1 : 0, 0, createEntry);
      return { ...item, children: nextChildren };
    });
  }, [navigation]);

  const filteredNavItems = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    if (!q || !Array.isArray(navItems)) return navItems;
    const matchTree = (items) =>
      items.reduce((acc, item) => {
        const selfMatch = String(item.title || "").toLowerCase().includes(q);
        const childMatches = item.children?.length ? matchTree(item.children) : [];
        if (selfMatch || childMatches.length > 0) {
          acc.push(selfMatch ? item : { ...item, children: childMatches });
        }
        return acc;
      }, []);
    return matchTree(navItems);
  }, [navItems, menuQuery]);

  const tenantSlug = localStorage.getItem("x-tenant-slug") || "admin";

  const getTenantRoute = (route) => {
    if (!route || route === '#') return '#';
    const clean = route.startsWith('/') ? route : `/${route}`;
    if (tenantSlug) {
      if (clean.startsWith(`/${tenantSlug}/`) || clean === `/${tenantSlug}`) {
        return clean;
      }
      return `/${tenantSlug}${clean}`;
    }
    return clean;
  };

  // Helper to find ancestor ID path for any navigation node
  const findAncestorIds = (items, targetId, currentPath = []) => {
    if (!items || !Array.isArray(items)) return null;
    for (const item of items) {
      if (item._id === targetId) {
        return [...currentPath, item._id];
      }
      if (item.children && item.children.length > 0) {
        const found = findAncestorIds(item.children, targetId, [...currentPath, item._id]);
        if (found) return found;
      }
    }
    return null;
  };

  // Auto-expand parent items when location changes to an active child route, auto-closing unrelated parents
  useEffect(() => {
    if (!navItems || navItems.length === 0) return;

    const currentPath = location.pathname;

    const findActiveItemAncestors = (items, currentAncestors = []) => {
      for (const node of items) {
        const tenantRoute = getTenantRoute(node.mainRoute);
        const isMatch = node.mainRoute === currentPath ||
          tenantRoute === currentPath ||
          (tenantSlug && currentPath.replace(`/${tenantSlug}`, '') === node.mainRoute);

        if (isMatch) {
          return currentAncestors;
        }

        if (node.children && node.children.length > 0) {
          const found = findActiveItemAncestors(node.children, [...currentAncestors, node._id]);
          if (found) return found;
        }
      }
      return null;
    };

    const activeAncestors = findActiveItemAncestors(navItems);
    if (activeAncestors && activeAncestors.length > 0) {
      setExpandedItems(new Set(activeAncestors));
    }
  }, [location.pathname, navItems, tenantSlug]);

  const toggleExpanded = (itemId) => {
    // Only allow toggling if sidebar is expanded
    if (!isExpandedView) return;

    if (expandedItems.has(itemId)) {
      // User clicked already-open item: collapse it and its descendants
      const newExpanded = new Set();
      const ancestorPath = findAncestorIds(navItems, itemId) || [];
      ancestorPath.forEach(id => {
        if (id !== itemId) newExpanded.add(id);
      });
      setExpandedItems(newExpanded);
    } else {
      // Accordion restriction: Open the newly clicked parent item's ancestor path and auto-close all other open parents
      const ancestorPath = findAncestorIds(navItems, itemId) || [itemId];
      setExpandedItems(new Set(ancestorPath));
    }
  };

  const handleNavigation = (item) => {
    if (item.hasChildren || (item.children && item.children.length > 0)) {
      if (isExpandedView) {
        toggleExpanded(item._id);
      } else {
        // If collapsed and has children, maybe open the sidebar automatically
        if (onOpen) onOpen();
      }
    } else {
      window.__navStartTime = performance.now();
      const targetRoute = getTenantRoute(item.mainRoute);
      window.__targetRoute = targetRoute || item.title || 'Page';
      navigate(targetRoute);
    }
  };

  const activeModuleTheme = useMemo(() => {
    const cleanPath = tenantSlug
      ? location.pathname.replace(new RegExp(`^/${tenantSlug}`), "")
      : location.pathname;
    if (cleanPath.startsWith("/tasks") || cleanPath.startsWith("/projects")) {
      return {
        bg: "#1B1642",
        surface: "#28215C",
        border: "#342B75",
        active: "#4B3FA3",
        focus: "#7C70D8",
      };
    }
    if (cleanPath.startsWith("/attendance")) {
      return {
        bg: "#042F32",
        surface: "#0C4448",
        border: "#0C464A",
        active: "#1E818A",
        focus: "#2FA4AE",
      };
    }
    if (cleanPath.startsWith("/tickets")) {
      return {
        bg: "#360A18",
        surface: "#4D1225",
        border: "#611A31",
        active: "#E11D48",
        focus: "#FB7185",
      };
    }
    if (cleanPath.startsWith("/payroll") || cleanPath.startsWith("/accounts")) {
      return {
        bg: "#052B1F",
        surface: "#0C4030",
        border: "#12523E",
        active: "#059669",
        focus: "#34D399",
      };
    }
    if (cleanPath.startsWith("/crm")) {
      return {
        bg: "#0E2042",
        surface: "#18305E",
        border: "#22417A",
        active: "#2563EB",
        focus: "#60A5FA",
      };
    }
    if (cleanPath.startsWith("/hrms") || cleanPath.startsWith("/policies")) {
      return {
        bg: "#231247",
        surface: "#331D63",
        border: "#442880",
        active: "#7C3AED",
        focus: "#A78BFA",
      };
    }
    if (cleanPath.startsWith("/assets")) {
      return {
        bg: "#2B1C08",
        surface: "#402A0E",
        border: "#543814",
        active: "#D97706",
        focus: "#FBBF24",
      };
    }
    return {
      bg: "#0F172A",
      surface: "#1E293B",
      border: "#334155",
      active: "#4B3FA3",
      focus: "#7C70D8",
    };
  }, [location.pathname, tenantSlug]);

  const renderNavItem = (item, level = 0) => {
    const isChild = level > 0;
    const iconName = getIconifyName(item.icon?.iconName);
    const tenantRoute = getTenantRoute(item.mainRoute);
    const isActive = location.pathname === item.mainRoute ||
      location.pathname === tenantRoute ||
      (tenantSlug && location.pathname.replace(`/${tenantSlug}`, '') === item.mainRoute);
    const isExpanded = expandedItems.has(item._id);
    const hasChildren = item.children && item.children.length > 0;

    const contentClass = `
      flex items-center gap-2.5 px-3 py-2 rounded-xl cursor-pointer
      transition-colors duration-150 mx-2.5
      ${level === 1 ? "ml-6 text-[13px]" : level > 1 ? "ml-9 text-xs" : "text-[13.5px]"}
      ${isActive ? "font-semibold text-white shadow-xs" : "text-white/75 hover:text-white hover:bg-white/10"}
    `;

    const contentStyle = isActive ? { backgroundColor: activeModuleTheme.active } : undefined;

    const InnerContent = (
      <>
        <Icon
          icon={iconName}
          className={`flex-shrink-0 ${isChild ? "text-sm" : "text-lg"}`}
          style={{ color: isActive ? "#FFFFFF" : "rgba(255,255,255,0.68)" }}
        />

        {/* Text and chevron only visible when expanded */}
        <div className={`flex items-center flex-1 overflow-hidden transition-all duration-300 ${isExpandedView ? 'opacity-100 w-auto' : 'opacity-0 w-0'}`}>
          <span className="flex-1 truncate whitespace-nowrap">{item.title}</span>
          {hasChildren && (
            <Icon
              icon="ic:baseline-expand-more"
              className={`text-base flex-shrink-0 transition-transform duration-200 text-white/65 ${isExpanded ? "rotate-180" : ""}`}
            />
          )}
        </div>
      </>
    );

    return (
      <div key={item._id} className="w-full">
        {hasChildren ? (
          <div
            onClick={() => handleNavigation(item)}
            title={!isExpandedView ? item.title : undefined}
            className={contentClass}
            style={contentStyle}
          >
            {InnerContent}
          </div>
        ) : (
          <Link
            to={getTenantRoute(item.mainRoute)}
            onClick={() => {
              window.__navStartTime = performance.now();
              window.__targetRoute = getTenantRoute(item.mainRoute) || item.title || "Page";
            }}
            onMouseEnter={() => handleLinkHoverStart(item.mainRoute)}
            onMouseLeave={handleLinkHoverEnd}
            title={!isExpandedView ? item.title : undefined}
            className={contentClass}
            style={contentStyle}
          >
            {InnerContent}
          </Link>
        )}

        {/* Submenu */}
        <div
          className={`
            overflow-hidden transition-all duration-300 ease-in-out
            ${hasChildren && (isExpanded || menuQuery.trim().length > 0) && isExpandedView ? 'max-h-[2000px] mt-0.5 opacity-100' : 'max-h-0 opacity-0'}
          `}
        >
          <div className="space-y-0.5 pb-1">
            {item.children?.map(child => renderNavItem(child, level + 1))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <aside
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ backgroundColor: activeModuleTheme.bg, borderColor: activeModuleTheme.border }}
      className={`
        fixed lg:relative inset-y-0 left-0 z-40
        h-screen flex flex-col flex-shrink-0
        border-r text-white
        transition-all duration-200 ease-out overflow-hidden
        ${isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        ${isExpandedView ? "w-[238px]" : "w-[56px]"}
      `}
    >
      {/* Brand */}
      <div
        className={`flex items-center px-4 h-[60px] flex-shrink-0 ${isExpandedView ? "justify-between" : "justify-center"
          }`}
      >
        <div className="flex items-center gap-2.5 overflow-hidden">
          {!isExpandedView && (
            <div
              className="h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: activeModuleTheme.active }}
            >
              <span className="text-white font-bold text-sm">U</span>
            </div>
          )}
          <span
            className={`font-bold text-[22px] text-white tracking-tight whitespace-nowrap transition-opacity duration-300 ${isExpandedView ? "opacity-100" : "opacity-0 hidden"
              }`}
          >
            UNIO
          </span>
        </div>

        {isExpandedView && (
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 lg:hidden flex-shrink-0"
            aria-label="Close sidebar"
          >
            <Icon icon="ic:baseline-close" className="text-lg" />
          </button>
        )}
      </div>

      {/* Search in menu (matches Figma) */}
      {isExpandedView && (
        <div className="px-3.5 pb-3">
          <div className="relative">
            <input
              type="text"
              value={menuQuery}
              onChange={(e) => setMenuQuery(e.target.value)}
              placeholder="Search in menu"
              style={{ backgroundColor: activeModuleTheme.surface }}
              className="w-full pl-3.5 pr-8 py-2 rounded-full text-xs text-white placeholder:text-white/55 border border-white/15 focus:outline-none focus:border-white/40"
            />
            <Search className="h-3.5 w-3.5 text-white/60 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 py-2 space-y-1 overflow-y-auto overflow-x-hidden scrollbar-hide">
        {permLoading ? (
          <div className="px-3 py-6 flex flex-col items-center gap-2">
            <div className="h-5 w-5 border-2 border-white/20 border-t-[#2FA4AE] rounded-full animate-spin flex-shrink-0" />
            <p className={`text-xs text-white/60 whitespace-nowrap transition-opacity duration-300 ${isExpandedView ? "opacity-100" : "opacity-0 hidden"}`}>Loading menu…</p>
          </div>
        ) : filteredNavItems.length === 0 ? (
          <div className={`px-3 py-6 flex flex-col items-center gap-1 transition-opacity duration-300 ${isExpandedView ? "opacity-100" : "opacity-0"}`}>
            <p className="text-xs text-white/55 text-center">No matching menu items</p>
          </div>
        ) : (
          filteredNavItems.map(item => renderNavItem(item))
        )}
      </nav>

      {/* Footer */}
      <div
        className={`h-12 flex items-center border-t border-white/10 flex-shrink-0 ${isExpandedView ? "px-3.5 justify-between" : "justify-center"
          }`}
      >
        <span
          className={`text-[11px] text-white/50 whitespace-nowrap transition-opacity duration-300 ${isExpandedView ? "opacity-100" : "opacity-0 hidden"
            }`}
        >
          © {new Date().getFullYear()} UNIO
        </span>

        {/* Release Version Trigger */}
        <button
          type="button"
          onClick={() => triggerReleaseNotesModal()}
          title="View What's New / Release Notes"
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[10px] font-semibold text-white/85 hover:text-white border border-white/15 transition-colors cursor-pointer ${isExpandedView ? "opacity-100" : "px-1.5 py-0.5 text-[9px]"
            }`}
          style={{ backgroundColor: activeModuleTheme.surface }}
        >
          <Sparkles className="h-2.5 w-2.5 text-[#5CC8CF]" />
          <span>v{getLatestRelease()?.version || '3.1.8'}</span>
        </button>
      </div>
    </aside>);
};

export default Sidebar;
