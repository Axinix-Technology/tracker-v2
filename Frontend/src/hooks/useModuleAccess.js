import { useCallback, useMemo } from 'react';
import { useTenant } from '../context/TenantContext';

/**
 * Custom React hook checking tenant module entitlements and subscription lifecycle status.
 * Provides: isModuleEnabled(moduleId), enabledModules, subscription, tenantId, tenantSlug.
 */
export function useModuleAccess() {
  const { tenantId, tenantSlug, enabledModules = [], moduleEntitlements = {}, subscription, isHydrated = false } = useTenant() || {};

  const expandedModules = useMemo(() => {
    const out = new Set();
    (enabledModules || []).forEach((raw) => {
      const m = String(raw || '').toLowerCase().trim();
      if (!m) return;
      out.add(m);
      if (m === 'hr_recruitment') {
        out.add('hr');
        out.add('recruitment');
      }
      if (m === 'crm_billing') {
        out.add('crm');
        out.add('billing');
      }
      if (m === 'tickets_internal' || m === 'tickets_external' || m === 'tickets_combined') {
        out.add('tickets');
      }
    });
    return out;
  }, [enabledModules]);

  const isModuleEnabled = useCallback((moduleId) => {
    if (!moduleId || ['core', 'feed'].includes(moduleId.toLowerCase())) return true;
    if (!isHydrated || !Array.isArray(enabledModules) || enabledModules.length === 0) return false;
    const target = moduleId.toLowerCase();
    if (expandedModules.has(target)) return true;
    if (target === 'hr_recruitment' && (expandedModules.has('hr') || expandedModules.has('recruitment'))) return true;
    if (target === 'crm_billing' && (expandedModules.has('crm') || expandedModules.has('billing'))) return true;
    return false;
  }, [isHydrated, enabledModules, expandedModules]);

  const _resolveEntitlement = useCallback((key) => (
    moduleEntitlements?.[key] ||
    ((key === 'hr' || key === 'recruitment') ? moduleEntitlements?.hr_recruitment : null) ||
    ((key === 'crm' || key === 'billing') ? moduleEntitlements?.crm_billing : null) ||
    (key === 'tickets'
      ? (moduleEntitlements?.tickets_combined || moduleEntitlements?.tickets_external || moduleEntitlements?.tickets_internal)
      : null)
  ), [moduleEntitlements]);

  const getModuleTier = useCallback((moduleId) => {
    if (!moduleId) return 'standard';
    const key = moduleId.toLowerCase();
    return (
      _resolveEntitlement(key)?.tier ||
      subscription?.plan?.toLowerCase() ||
      'standard'
    );
  }, [_resolveEntitlement, subscription?.plan]);

  const isFeatureEnabled = useCallback((moduleId, featureKey) => {
    if (!isModuleEnabled(moduleId)) return false;
    if (!featureKey) return true;
    const key = moduleId.toLowerCase();
    const ent = _resolveEntitlement(key);
    if (!ent || !Array.isArray(ent.features)) return false;
    return ent.features.includes(featureKey);
  }, [isModuleEnabled, _resolveEntitlement]);

  const subscriptionStatus = (subscription?.status || (isHydrated ? 'MISSING' : 'LOADING')).toUpperCase();

  return useMemo(() => ({
    isModuleEnabled,
    isFeatureEnabled,
    getModuleTier,
    enabledModules,
    moduleEntitlements,
    subscriptionStatus,
    subscription,
    isHydrated,
    tenantId,
    tenantSlug
  }), [
    isModuleEnabled,
    isFeatureEnabled,
    getModuleTier,
    enabledModules,
    moduleEntitlements,
    subscriptionStatus,
    subscription,
    isHydrated,
    tenantId,
    tenantSlug,
  ]);
}

export default useModuleAccess;
