/**
 * Dashboard Engine — Fixture Loader
 *
 * Resolves static dashboard JSON schemas based on role name.
 * This is the Phase 1 fallback. In Phase 5, this is replaced by
 * a fetch to /api/dashboard/schema/:roleId.
 *
 * One role = one dashboard (confirmed requirement).
 */
import {
  ATTENDANCE_LAYER_1_EMPLOYEE,
  ATTENDANCE_LAYER_2_MANAGER,
  ATTENDANCE_LAYER_3_ADMIN,
} from './attendance-presets';

/** Role name → fixture mapping (only built-in progressive Attendance presets) */
const FIXTURE_MAP = {
  'super admin': ATTENDANCE_LAYER_3_ADMIN,
  superadmin: ATTENDANCE_LAYER_3_ADMIN,
  admin: ATTENDANCE_LAYER_3_ADMIN,
  manager: ATTENDANCE_LAYER_2_MANAGER,
  employee: ATTENDANCE_LAYER_1_EMPLOYEE,
};

export const PRESET_TEMPLATES = [
  { id: 'att-l1', label: 'Attendance L1 — Employee Self-Service', description: 'My Shift, Month at a Glance, Weekly Hours, My Requests & Time Off', schema: ATTENDANCE_LAYER_1_EMPLOYEE },
  { id: 'att-l2', label: 'Attendance L2 — Team Manager', description: 'Employee Shift Bar + Team Pulse, KPIs, Team Roster & Approvals', schema: ATTENDANCE_LAYER_2_MANAGER },
  { id: 'att-l3', label: 'Attendance L3 — HR & Compliance', description: 'Employee Shift Bar + Org Pulse, KPIs, Trend Chart & HR Queue', schema: ATTENDANCE_LAYER_3_ADMIN },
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
