/**
 * Dual-layer SWR localStorage cache for navigation tree & company branding.
 * Scoped by tenant + role to prevent cross-tenant or cross-role leakage.
 */
const NAV_PREFIX = 'axinix_sidebar_nav_v1_';
const COMPANY_PREFIX = 'axinix_company_profile_v1_';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export function getNavCacheScope(user) {
  const tenantId = user?.tenantId || localStorage.getItem('x-tenant-id') || localStorage.getItem('x-tenant-slug') || 'default';
  const roleId = user?.role?.id || user?.role?._id || user?.roleId || (user?.isSuperAdmin || user?.is_superadmin ? 'superadmin' : 'anon');
  return `${tenantId}_${roleId}`;
}

export function getCachedSidebar(scopeKey = 'default_anon') {
  try {
    const raw = localStorage.getItem(`${NAV_PREFIX}${scopeKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.data)) return null;
    if (Date.now() - (parsed.cachedAt || 0) > CACHE_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCachedSidebar(scopeKey = 'default_anon', data = []) {
  try {
    localStorage.setItem(
      `${NAV_PREFIX}${scopeKey}`,
      JSON.stringify({ cachedAt: Date.now(), data })
    );
  } catch {
    // Ignore quota errors
  }
}

export function clearCachedSidebar() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(NAV_PREFIX)) {
        localStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function getCachedCompany(tenantKey = 'default') {
  try {
    const raw = localStorage.getItem(`${COMPANY_PREFIX}${tenantKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.data !== 'object') return null;
    if (Date.now() - (parsed.cachedAt || 0) > CACHE_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCachedCompany(tenantKey = 'default', data = {}) {
  try {
    localStorage.setItem(
      `${COMPANY_PREFIX}${tenantKey}`,
      JSON.stringify({ cachedAt: Date.now(), data })
    );
  } catch {
    // Ignore quota errors
  }
}
