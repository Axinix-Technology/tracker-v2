import { useTenant } from '../context/TenantContext';

/**
 * Custom React hook checking tenant module entitlements and subscription lifecycle status.
 * Provides: isModuleEnabled(moduleId), subscription, tenantId, tenantSlug.
 */
export function useModuleAccess() {
  const { tenantId, tenantSlug, enabledModules = ['*'], moduleEntitlements = {}, subscription } = useTenant();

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
    });
    return out;
  };

  const isModuleEnabled = (moduleId) => {
    if (!moduleId || moduleId.toLowerCase() === 'core') return true;
    if (!enabledModules || enabledModules.includes('*')) return true;
    const expanded = _expandModules(enabledModules);
    const target = moduleId.toLowerCase();
    if (expanded.has(target)) return true;
    if (target === 'hr_recruitment' && (expanded.has('hr') || expanded.has('recruitment'))) return true;
    if (target === 'crm_billing' && (expanded.has('crm') || expanded.has('billing'))) return true;
    return false;
  };

  const getModuleTier = (moduleId) => {
    if (!moduleId) return 'standard';
    const key = moduleId.toLowerCase();
    return (
      moduleEntitlements?.[key]?.tier ||
      ((key === 'hr' || key === 'recruitment') ? moduleEntitlements?.hr_recruitment?.tier : null) ||
      ((key === 'crm' || key === 'billing') ? moduleEntitlements?.crm_billing?.tier : null) ||
      subscription?.plan?.toLowerCase() ||
      'standard'
    );
  };

  const isFeatureEnabled = (moduleId, featureKey) => {
    if (!isModuleEnabled(moduleId)) return false;
    if (!featureKey) return true;
    if (!enabledModules || enabledModules.includes('*')) return true;
    const key = moduleId.toLowerCase();
    const ent =
      moduleEntitlements?.[key] ||
      ((key === 'hr' || key === 'recruitment') ? moduleEntitlements?.hr_recruitment : null) ||
      ((key === 'crm' || key === 'billing') ? moduleEntitlements?.crm_billing : null);
    if (!ent || !Array.isArray(ent.features)) return true;
    return ent.features.includes(featureKey);
  };

  const subscriptionStatus = (subscription?.status || 'ACTIVE').toUpperCase();

  return {
    isModuleEnabled,
    isFeatureEnabled,
    getModuleTier,
    moduleEntitlements,
    subscriptionStatus,
    subscription,
    tenantId,
    tenantSlug
  };
}

export default useModuleAccess;
