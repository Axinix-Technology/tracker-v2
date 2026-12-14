import { useTenant } from '../context/TenantContext';

/**
 * Custom React hook checking tenant module entitlements and subscription lifecycle status.
 * Provides: isModuleEnabled(moduleId), subscription, tenantId, tenantSlug.
 */
export function useModuleAccess() {
  const { tenantId, tenantSlug, enabledModules = ['*'], moduleEntitlements = {}, subscription } = useTenant();

  const isModuleEnabled = (moduleId) => {
    if (!moduleId || moduleId.toLowerCase() === 'core') return true;
    if (!enabledModules || enabledModules.includes('*')) return true;
    return enabledModules.map((m) => m.toLowerCase()).includes(moduleId.toLowerCase());
  };

  const getModuleTier = (moduleId) => {
    if (!moduleId) return 'standard';
    const key = moduleId.toLowerCase();
    return moduleEntitlements?.[key]?.tier || subscription?.plan?.toLowerCase() || 'standard';
  };

  const isFeatureEnabled = (moduleId, featureKey) => {
    if (!isModuleEnabled(moduleId)) return false;
    if (!featureKey) return true;
    if (!enabledModules || enabledModules.includes('*')) return true;
    const key = moduleId.toLowerCase();
    const ent = moduleEntitlements?.[key];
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
