import { useTenant } from '../context/TenantContext';

/**
 * Custom React hook checking tenant module entitlements and subscription lifecycle status.
 * Provides: isModuleEnabled(moduleId), subscription, tenantId, tenantSlug.
 */
export function useModuleAccess() {
  const { tenantId, tenantSlug, enabledModules = [], moduleEntitlements = {}, subscription, isHydrated = false } = useTenant() || {};

  const _expandModules = (mods) => {
    const out = new Set();
    (mods || []).forEach((raw) => {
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
  };

  const isModuleEnabled = (moduleId) => {
    if (!moduleId || ['core', 'feed'].includes(moduleId.toLowerCase())) return true;
    if (!isHydrated || !Array.isArray(enabledModules) || enabledModules.length === 0) return false;
    const expanded = _expandModules(enabledModules);
    const target = moduleId.toLowerCase();
    if (expanded.has(target)) return true;
    if (target === 'hr_recruitment' && (expanded.has('hr') || expanded.has('recruitment'))) return true;
    if (target === 'crm_billing' && (expanded.has('crm') || expanded.has('billing'))) return true;
    return false;
  };

  const _resolveEntitlement = (key) => (
    moduleEntitlements?.[key] ||
    ((key === 'hr' || key === 'recruitment') ? moduleEntitlements?.hr_recruitment : null) ||
    ((key === 'crm' || key === 'billing') ? moduleEntitlements?.crm_billing : null) ||
    (key === 'tickets'
      ? (moduleEntitlements?.tickets_combined || moduleEntitlements?.tickets_external || moduleEntitlements?.tickets_internal)
      : null)
  );

  const getModuleTier = (moduleId) => {
    if (!moduleId) return 'standard';
    const key = moduleId.toLowerCase();
    return (
      _resolveEntitlement(key)?.tier ||
      subscription?.plan?.toLowerCase() ||
      'standard'
    );
  };

  const isFeatureEnabled = (moduleId, featureKey) => {
    if (!isModuleEnabled(moduleId)) return false;
    if (!featureKey) return true;
    const key = moduleId.toLowerCase();
    const ent = _resolveEntitlement(key);
    if (!ent || !Array.isArray(ent.features)) return false;
    return ent.features.includes(featureKey);
  };

  const subscriptionStatus = (subscription?.status || (isHydrated ? 'MISSING' : 'LOADING')).toUpperCase();

  return {
    isModuleEnabled,
    isFeatureEnabled,
    getModuleTier,
    moduleEntitlements,
    subscriptionStatus,
    subscription,
    isHydrated,
    tenantId,
    tenantSlug
  };
}

export default useModuleAccess;
