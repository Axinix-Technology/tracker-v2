# Dual-Layer Navigation Caching & Signal Invalidation

## Purpose
Establishes the enterprise dual-layer caching pattern for database-driven navigation menus, company profiles, and static system metadata. Eliminates redundant network round-trips on layout initialization, achieves instant 0ms first-render without layout shift, and leverages backend Django signals for cache invalidation.

## When to use
- Dynamic database-driven sidebar menus (`Sidebar.jsx` / `sidebar.jsx`).
- Company profile, branding, and branch metadata (`company` / `general_settings`).
- Any hierarchical navigation tree evaluated through RBAC and AccessPolicies.

## Scope and assumptions
- Frontend: React / Vite SPA reading from `localStorage` cache before making background re-validation queries.
- Backend: Django with `populate_core`, `users.models.Company`, and `populate_core.models.Sidebar`.

## Prerequisites
- User session / role ID is available from `AuthProvider` (`roleId`).
- Django cache backend configured in `settings.py` (LocMemCache or Redis).

## Procedure

### 1. Frontend SWR Cache Implementation (`Frontend/src/utils/navigationCache.js`)
Store normalized navigation structures in `localStorage` scoped by tenant and role:
```javascript
const NAV_PREFIX = 'axinix_sidebar_nav_';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export function getCachedSidebar(scopeKey = 'anon') {
  try {
    const raw = localStorage.getItem(`${NAV_PREFIX}${scopeKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.data)) return null;
    if (Date.now() - (parsed.cachedAt || 0) > CACHE_TTL_MS) return null;
    return parsed.data;
  } catch (_) {
    return null;
  }
}

export function setCachedSidebar(scopeKey = 'anon', data = []) {
  try {
    localStorage.setItem(
      `${NAV_PREFIX}${scopeKey}`,
      JSON.stringify({ cachedAt: Date.now(), data })
    );
  } catch (_) {}
}
```

### 2. Immediate 0ms Component Hydration (`Sidebar`)
Initialize component state directly from the synchronous `localStorage` reader using a tenant+role-scoped key:
```javascript
const scopeKey = `${tenantId || 'default'}_${user?.role_id || user?.role?.id || (user?.is_superadmin ? 'superadmin' : 'anon')}`;
const cachedNav = getCachedSidebar(scopeKey);

// Instant 0ms hydration: zero skeleton flicker if cache exists
const [navItems, setNavItems] = useState(cachedNav || []);
const [loading, setLoading] = useState(!cachedNav);
```

### 3. Background Re-validation & Stale Refresh
Fetch fresh data quietly in `useEffect`. If the API response differs from the cached state, update component state and write the new payload to cache.

### 4. Backend Signal Invalidation (`backend/users/signals.py`)
Attach Django `post_save` and `post_delete` signals to `Sidebar` and `Company` models:
```python
import time
from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from django.core.cache import cache
from users.models import Company

try:
    from populate_core.models import Sidebar
except ImportError:
    Sidebar = None

SIDEBAR_CACHE_VERSION_KEY = "axinix_sidebar_version"
COMPANY_CACHE_VERSION_KEY = "axinix_company_version"

def bump_sidebar_version():
    cache.set(SIDEBAR_CACHE_VERSION_KEY, int(time.time()), timeout=None)

if Sidebar is not None:
    @receiver([post_save, post_delete], sender=Sidebar)
    def on_sidebar_mutated(sender, instance, **kwargs):
        bump_sidebar_version()

@receiver([post_save, post_delete], sender=Company)
def on_company_mutated(sender, instance, **kwargs):
    cache.set(COMPANY_CACHE_VERSION_KEY, int(time.time()), timeout=None)
```

Register the signals in `users/apps.py` inside `ready()`:
```python
class UsersConfig(AppConfig):
    name = 'users'
    def ready(self):
        import users.services  # noqa: F401
        import users.signals   # noqa: F401
```

## Verification
1. Reload the application with DevTools Network tab open.
2. Verify that the Sidebar and Company profile render instantly with 0ms visual delay.
3. Edit a navigation menu item or company profile.
4. Verify that the background revalidation picks up the updated tree seamlessly without layout stutter.

## Code references
- [`Frontend/src/layouts/sidebar.jsx`](../../../Frontend/src/layouts/sidebar.jsx)
- [`Frontend/src/context/permissionProvider.jsx`](../../../Frontend/src/context/permissionProvider.jsx)
- [`backend/users/apps.py`](../../../backend/users/apps.py)

## Related modules
- [Core Module Brain](../../Core/MODULE_BRAIN.md)
- [Frontend Core Module Brain](../../Frontend_Core/MODULE_BRAIN.md)
