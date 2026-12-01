/**
 * Idle & hover-intent route preloader for ~react-pages lazy routes.
 * Mitigates Vite unbundled waterfall and dynamic import navigation lag.
 */
const preloadedPaths = new Set();

function normalizeRoutePath(path = '') {
  return String(path).replace(/^\/+/, '').replace(/\/+$/, '').toLowerCase();
}

function preloadRouteEntry(route) {
  if (!route) return;
  try {
    if (typeof route.preload === 'function') {
      route.preload();
    } else if (typeof route.element?.type?._init === 'function' && route.element?.type?._payload) {
      route.element.type._init(route.element.type._payload);
    } else if (typeof route.element?.type?._load === 'function') {
      route.element.type._load();
    }
  } catch {
    // Best-effort preload; ignore dynamic import errors
  }
}

export function preloadRouteByPath(routeList = [], targetPath = '') {
  const cleanTarget = normalizeRoutePath(targetPath);
  if (!cleanTarget || preloadedPaths.has(cleanTarget)) return;

  const segments = cleanTarget.split('/');
  const withoutTenant = segments.length > 1 ? segments.slice(1).join('/') : cleanTarget;

  const match = routeList.find((r) => {
    const rPath = normalizeRoutePath(r.path || '');
    return rPath === cleanTarget || rPath === withoutTenant;
  });

  if (match) {
    preloadedPaths.add(cleanTarget);
    preloadRouteEntry(match);
  }
}

export function scheduleIdleRoutePreload(routeList = []) {
  if (typeof window === 'undefined' || !Array.isArray(routeList) || routeList.length === 0) return () => {};

  const queue = routeList.filter((r) => r.path && !r.path.includes('*') && !r.path.includes(':')).slice(0, 25);
  let cancelled = false;

  const runBatch = (deadline) => {
    if (cancelled) return;
    while (!cancelled && queue.length > 0 && (!deadline || deadline.timeRemaining() > 5)) {
      const route = queue.shift();
      const key = normalizeRoutePath(route.path);
      if (!preloadedPaths.has(key)) {
        preloadedPaths.add(key);
        preloadRouteEntry(route);
      }
    }
    if (!cancelled && queue.length > 0) {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(runBatch, { timeout: 2000 });
      } else {
        setTimeout(() => runBatch(null), 150);
      }
    }
  };

  const timer = setTimeout(() => {
    if (cancelled) return;
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(runBatch, { timeout: 2000 });
    } else {
      runBatch(null);
    }
  }, 800);

  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}
