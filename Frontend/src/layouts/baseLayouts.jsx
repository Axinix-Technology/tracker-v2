import { useState, useEffect, useCallback, useMemo, memo, useRef, lazy, Suspense } from "react";
import { useRoutes, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "../context/authProvider.jsx";
import { usePermission } from "../context/permissionProvider.jsx";
import routes from "~react-pages";
import Sidebar from "./sidebar.jsx";
import TopNavBar from "./topNavBar.jsx";
import PlatformAdminLayout from "./PlatformAdminLayout.jsx";
import ModernLoader from "../components/Common/ModernLoader.jsx";
import { ErrorBoundary } from "../components/ErrorBoundary.jsx";
import SeoHead from "../components/SeoHead.jsx";
import LicenseLockedScreen from "../components/Common/LicenseLockedScreen.jsx";
import ModuleGuard from "../components/ModuleGuard.jsx";
import JarvisWidget from "../components/Jarvis/JarvisWidget.jsx";
import ReleaseNotesModal from "../components/Common/ReleaseNotesModal.jsx";
import { PageTransition } from "../components/ui/index.js";
import { scheduleIdleRoutePreload } from "../utils/routePreloader.js";

const Login = lazy(() => import("../pages/login.jsx"));
const PlatformAdminLogin = lazy(() => import("../platformAdmin/login.jsx"));
const ForgotPassword = lazy(() => import("../pages/forgotPassword.jsx"));
const ResetPassword = lazy(() => import("../pages/resetPassword.jsx"));
const AcademyLayout = lazy(() => import("../pages/academy/index.jsx"));

// Memoized static layout components
const MemoSidebar = memo(Sidebar);
const MemoTopNavBar = memo(TopNavBar);

// Isolated navigation timing logger (non-blocking — never pauses page transitions)
const NavigationLoader = memo(() => {
  const location = useLocation();
  const prevPathname = useRef(location.pathname);

  useEffect(() => {
    if (location.pathname !== prevPathname.current) {
      if (import.meta.env.DEV && window.__navStartTime) {
        const routeName = window.__targetRoute || location.pathname;
        const startTime = window.__navStartTime;
        requestAnimationFrame(() => {
          const elapsed = (performance.now() - startTime).toFixed(2);
          console.log(
            `%c⏱️ [Navigation Logger] %c"${routeName}" %crendered in %c${elapsed} ms`,
            "color: #8B5CF6; font-weight: bold;",
            "color: #0EA5E9; font-weight: bold;",
            "color: #64748B;",
            "color: #10B981; font-weight: bold;"
          );
          delete window.__navStartTime;
          delete window.__targetRoute;
        });
      }
      prevPathname.current = location.pathname;
    }
  }, [location.pathname]);

  return null;
});

const BaseLayout = () => {
  const location = useLocation();
  const { user, loading, logout } = useAuth();
  const { license, refresh } = usePermission();
  const tenantSlug = user?.tenantSlug || localStorage.getItem("x-tenant-slug") || "admin";

  const tenantRoutes = useMemo(() => {
    const expanded = [];
    for (const r of routes) {
      expanded.push(r);
      if (r.path) {
        if (r.path.startsWith("admin/")) {
          const subPath = r.path.replace(/^admin\//, "");
          // Standalone Platform Admin routes without tenant slug
          expanded.push({
            ...r,
            path: `platform-admin/${subPath}`,
          });
          // Backward compatible tenant-prefixed routes
          expanded.push({
            ...r,
            path: `/:tenantSlug/${subPath}`,
          });
        } else {
          expanded.push({
            ...r,
            path: `/:tenantSlug/${r.path}`,
          });
        }
      }
    }
    return expanded;
  }, []);

  const activeRouteGate = useMemo(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    const modIndex = tenantSlug && segments[0] === tenantSlug ? 1 : 0;
    const modSegment = (segments[modIndex] || '').toLowerCase();
    const subSegment = (segments[modIndex + 1] || '').toLowerCase();
    if (modSegment === 'attendance') {
      return {
        module: 'attendance',
        feature: subSegment === 'shift-roster' ? 'shift_rosters' : null,
      };
    }
    return null;
  }, [location.pathname, tenantSlug]);

  const element = useRoutes(tenantRoutes);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const derivedTitle = useMemo(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    const raw = segments[segments.length - 1] || 'Dashboard';
    return raw.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }, [location.pathname]);

  // Stable callbacks — declared at the top before any early returns to respect the Rules of Hooks
  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), []);
  const handleOpenSidebar = useCallback(() => setSidebarOpen(true), []);
  const handleToggleSidebar = useCallback(() => setSidebarOpen((prev) => !prev), []);

  // Auto-collapse on mobile
  useEffect(() => {
    const mql = window.matchMedia("(max-width: 1023px)");
    const handler = (e) => setSidebarOpen(!e.matches);
    handler(mql);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, []);

  // Close mobile overlay on navigation
  useEffect(() => {
    if (window.innerWidth < 1024) setSidebarOpen(false);
  }, [location.pathname]);

  // Schedule idle route chunk preloading after hydration
  useEffect(() => {
    if (!user) return undefined;
    return scheduleIdleRoutePreload(routes);
  }, [user]);

  const authPaths = ["/login", "/forgot-password", "/reset-password"];
  const platformAuthPaths = ["/platform-admin/login"];
  const publicPaths = [...authPaths, ...platformAuthPaths, "/academy"];
  const isPlatformAdminRoute = location.pathname.startsWith('/platform-admin');
  const isPlatformUser = Boolean(
    user && (
      user.plane === "platform" ||
      user.userType === "platform_admin" ||
      user.userType === "global_admin" ||
      user.isGlobalAdmin ||
      user.isRootAdmin
    )
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-canvas">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <p className="text-[13px] text-ink-muted">Loading...</p>
        </div>
      </div>
    );
  }

  // If user is already authenticated and visits an auth page, redirect immediately to dashboard/landing
  if (user && (authPaths.includes(location.pathname) || platformAuthPaths.includes(location.pathname))) {
    const landingPath = isPlatformUser ? `/platform-admin/tenant-management` : `/${tenantSlug}/dashboard`;
    return <Navigate to={landingPath} replace />;
  }

  if (location.pathname === "/platform-admin/login") {
    return <Suspense fallback={<ModernLoader />}><PlatformAdminLogin /></Suspense>;
  }
  if (location.pathname === "/login") return <Suspense fallback={<ModernLoader />}><Login /></Suspense>;
  if (location.pathname === "/forgot-password") return <Suspense fallback={<ModernLoader />}><ForgotPassword /></Suspense>;
  if (location.pathname === "/reset-password") return <Suspense fallback={<ModernLoader />}><ResetPassword /></Suspense>;
  if (location.pathname === "/academy") return <Suspense fallback={<ModernLoader />}><AcademyLayout /></Suspense>;

  if (!user && !publicPaths.includes(location.pathname)) {
    return <Navigate to={isPlatformAdminRoute ? "/platform-admin/login" : "/login"} replace />;
  }

  if (user && isPlatformAdminRoute && !isPlatformUser) {
    return <Navigate to={`/${tenantSlug}/dashboard`} replace />;
  }

  if (user && !isPlatformAdminRoute) {
    const isTenantPrefixed = location.pathname.startsWith(`/${tenantSlug}/`) || location.pathname === `/${tenantSlug}`;
    if (!isTenantPrefixed) {
      if (location.pathname === "/" || location.pathname === "/dashboard" || location.pathname === "/dashboard/") {
        const landingPath = isPlatformUser ? `/platform-admin/tenant-management` : `/${tenantSlug}/dashboard`;
        return <Navigate to={landingPath} replace />;
      }
      return <Navigate to={`/${tenantSlug}${location.pathname.startsWith('/') ? '' : '/'}${location.pathname}${location.search}`} replace />;
    }
  }

  if (isPlatformAdminRoute) {
    return <PlatformAdminLayout fallbackElement={element} />;
  }

  const licStatus = (license?.status || "").toLowerCase();
  const isLocked = ["expired", "suspended", "revoked", "deactivated", "missing"].includes(licStatus);
  const isGraceReadOnly = licStatus === "grace";

  if (user && isLocked) {
    return (
      <LicenseLockedScreen
        license={license}
        tenantSlug={tenantSlug}
        onRefresh={refresh}
        onLogout={logout}
      />
    );
  }

  return (
    <div className="lmx-app-shell print:!block print:!h-auto print:!overflow-visible">
      <SeoHead title={derivedTitle} />
      {/* NavigationLoader manages its own location subscription — BaseLayout stays stable */}
      <NavigationLoader />

      {sidebarOpen && (
        <div
          className="fixed inset-0 tracker-overlay z-30 lg:hidden"
          onClick={handleCloseSidebar}
          aria-hidden
        />
      )}

      <div className="print:hidden">
        <MemoSidebar
          isOpen={sidebarOpen}
          onClose={handleCloseSidebar}
          onOpen={handleOpenSidebar}
        />
      </div>

      <div
        className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden transition-all duration-300 print:!overflow-visible print:!block print:!h-auto"
        style={{ marginLeft: 0 }}
      >
        <div className="print:hidden">
          <MemoTopNavBar onToggleSidebar={handleToggleSidebar} sidebarOpen={sidebarOpen} />
        </div>
        {user && isGraceReadOnly && (
          <div
            role="status"
            className="px-4 py-2 text-xs font-medium bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)] border-b border-[var(--tracker-warning)]/30 flex items-center justify-between"
          >
            <span>
              <strong>Read-Only Grace Mode:</strong> License expired. Writes are disabled until renewed (grace ends {license?.graceUntil ? new Date(license.graceUntil).toLocaleDateString() : 'soon'}).
            </span>
          </div>
        )}
        <main className="flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto bg-canvas relative print:!overflow-visible print:!h-auto">
          <div className="lmx-content flex-1 min-h-0 min-w-0 flex flex-col print:!p-0 print:!max-w-none print:!overflow-visible">
            <ErrorBoundary key={location.pathname}>
              <PageTransition>
                {activeRouteGate ? (
                  <ModuleGuard module={activeRouteGate.module} feature={activeRouteGate.feature}>
                    {element}
                  </ModuleGuard>
                ) : (
                  element
                )}
              </PageTransition>
            </ErrorBoundary>
          </div>
        </main>
      </div>

      {/* Global Jarvis AI Assistant Widget */}
      {/* <JarvisWidget /> */}

      {/* Global What's New / Release Notes Modal */}
      <ReleaseNotesModal />
    </div>
  );
};

export default BaseLayout;
