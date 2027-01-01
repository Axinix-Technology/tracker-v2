/**
 * Dashboard Engine — useDashboardSchema Hook
 *
 * Fetches the dashboard JSON schema for the current user's role.
 * In Phase 1: uses static JSON fixtures.
 * In Phase 5: fetches from the backend dashboard API.
 *
 * Also hydrates widgets with live data from /dashboard/stats.
 */
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '../../../context/authProvider';
import { useUserRole } from '../../../hooks/useUserRole';
import { usePermissions } from '../../../hooks/usePermissions';
import { useModuleAccess } from '../../../hooks/useModuleAccess';
import axiosInstance from '../../../api/axiosInstance';
import { hydrateWidgets, collectDataSources } from '../data/DataEngine';
import { fetchDashboardStats } from '../data/fetchDashboardStats';
import { DATA_STATUS } from '../registry/widgetManifest';

// Static fixtures — Phase 1 fallback for built-in roles only
import { getFixtureForRole } from '../fixtures/fixtureLoader';

export function useDashboardSchema(initialDateRange = { range: '7d' }) {
  const { user } = useAuth();
  const { userRole, loading: roleLoading } = useUserRole();
  const { can } = usePermissions();
  const { isModuleEnabled, isHydrated, enabledModules: rawEnabledModules } = useModuleAccess();
  const userId = user?.id || user?._id;
  const enabledKey = Array.isArray(rawEnabledModules) ? rawEnabledModules.join(',') : '';

  const enabledModules = useMemo(() => {
    if (!isHydrated) return null;
    const set = new Set(['core']);
    ['attendance', 'tasks', 'tickets', 'crm', 'payroll', 'assets', 'contributions'].forEach((m) => {
      if (isModuleEnabled(m)) set.add(m);
    });
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated, enabledKey]);

  const [dateRange, setDateRange] = useState(initialDateRange);
  const dateRangeRef = useRef(dateRange);
  dateRangeRef.current = dateRange;

  const [schema, setSchema] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [unassigned, setUnassigned] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Step 1: Load the dashboard schema (DB first, then built-in preset ONLY for built-in roles)
  const loadSchema = useCallback(async () => {
    if (!userRole) return null;

    try {
      const normalized = (userRole || '').toLowerCase().trim();
      const res = await axiosInstance.post('/populate/read/dashboard_schemas', {
        filter: { role: normalized },
        limit: 1,
      });
      const doc = res.data?.data?.[0];
      if (doc && Array.isArray(doc.widgets) && doc.widgets.length > 0) {
        return { ...doc, isCustom: true };
      }
    } catch {
      // Fall through to built-in preset check; returns null for custom/unassigned roles
    }

    return getFixtureForRole(userRole);
  }, [userRole]);

  // Combined two-phase load: resolve schema FIRST; only fetch data if a dashboard is assigned.
  const load = useCallback(async (rangeOverride) => {
    if (!userId || !userRole) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const dashSchema = await loadSchema();

      if (!dashSchema || !Array.isArray(dashSchema.widgets) || dashSchema.widgets.length === 0) {
        setSchema(null);
        setDashboardData(null);
        setUnassigned(true);
        setLoading(false);
        return;
      }

      setUnassigned(false);
      setSchema(dashSchema);

      const activeRange = rangeOverride || dateRangeRef.current;
      const activeSources = collectDataSources(dashSchema.widgets);

      let data = null;
      try {
        data = await fetchDashboardStats({
          ...activeRange,
          userId,
          enabledModules,
          can,
          activeSources,
        });
      } catch (err) {
        console.error('[DashboardEngine] Data fetch error:', err.message);
      }

      setDashboardData(data);
    } catch (err) {
      setError(err?.message || 'Failed to load dashboard layout');
    } finally {
      setLoading(false);
    }
  }, [userId, userRole, loadSchema, enabledModules, can]);

  useEffect(() => {
    load();
  }, [load]);

  // Step 3: Hydrate widgets with data (re-runs when data or schema changes)
  const hydratedSchema = useMemo(() => {
    if (!schema) return null;

    const hydrated = hydrateWidgets(
      schema.widgets || [],
      dashboardData,
      false, // not loading at this point
      error,
    );

    return {
      ...schema,
      widgets: hydrated,
    };
  }, [schema, dashboardData, error]);

  // While loading, return schema with loading-state widgets
  const displaySchema = useMemo(() => {
    if (loading && schema) {
      return {
        ...schema,
        widgets: (schema.widgets || []).map((w) => ({
          ...w,
          data: { status: DATA_STATUS.LOADING, payload: null },
        })),
      };
    }
    return hydratedSchema;
  }, [loading, schema, hydratedSchema]);

  return {
    schema: displaySchema,
    dashboardData,
    unassigned,
    dateRange,
    setDateRange: (newRange) => {
      setDateRange(newRange);
      load(newRange);
    },
    loading: loading || roleLoading,
    error,
    refresh: () => load(),
  };
}
