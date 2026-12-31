/**
 * Dashboard Engine — Fixture Loader
 *
 * Resolves static dashboard JSON schemas based on role name.
 * This is the Phase 1 fallback. In Phase 5, this is replaced by
 * a fetch to /api/dashboard/schema/:roleId.
 *
 * One role = one dashboard (confirmed requirement).
 */
import adminDashboard from './admin-dashboard.json';
import managerDashboard from './manager-dashboard.json';
import employeeDashboard from './employee-dashboard.json';

/** Role name → fixture mapping (only built-in system presets) */
const FIXTURE_MAP = {
  'super admin': adminDashboard,
  superadmin: adminDashboard,
  admin: adminDashboard,
  manager: managerDashboard,
  employee: employeeDashboard,
};

export const PRESET_TEMPLATES = [
  { id: 'admin', label: 'Executive / HR Admin', description: 'Org-wide pulse, approvals, health & action queue', schema: adminDashboard },
  { id: 'manager', label: 'Manager / Team Lead', description: 'Team pulse, approvals, team grid & action queue', schema: managerDashboard },
  { id: 'employee', label: 'Employee Self-Service', description: 'My day shift arc, priority tasks & leave balance', schema: employeeDashboard },
];

/**
 * Get the built-in dashboard fixture for a role name.
 * Returns null for custom/unassigned roles so login never blindly loads
 * unauthorized widgets or fires backup API calls.
 *
 * @param {string} roleName - lowercase role name
 * @returns {Object|null} dashboard schema or null
 */
export function getFixtureForRole(roleName) {
  if (!roleName) return null;
  const normalized = String(roleName).toLowerCase().trim();
  return FIXTURE_MAP[normalized] || FIXTURE_MAP[normalized.replace(/\s+/g, '')] || null;
}
