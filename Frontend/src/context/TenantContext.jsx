/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./authProvider";

export const TenantContext = createContext();

export const TenantProvider = ({ children }) => {
  const { user } = useAuth();
  const [tenantId, setTenantId] = useState(() => localStorage.getItem("x-tenant-id") || "default");
  const [tenantSlug, setTenantSlug] = useState(() => localStorage.getItem("x-tenant-slug") || "admin");
  const [enabledModules, setEnabledModules] = useState([]);
  const [moduleEntitlements, setModuleEntitlements] = useState({});
  const [subscription, setSubscription] = useState(null);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    if (!user) {
      setEnabledModules([]);
      setModuleEntitlements({});
      setSubscription(null);
      setIsHydrated(false);
      return;
    }
    if (user?.tenantId) {
      setTenantId(user.tenantId);
      localStorage.setItem("x-tenant-id", user.tenantId);
    }
    if (user?.tenantSlug) {
      setTenantSlug(user.tenantSlug);
      localStorage.setItem("x-tenant-slug", user.tenantSlug);
    }
  }, [user]);

  const updateTenantState = (info) => {
    if (info?.tenantId) {
      setTenantId(info.tenantId);
      localStorage.setItem("x-tenant-id", info.tenantId);
    }
    if (info?.tenantSlug) {
      setTenantSlug(info.tenantSlug);
      localStorage.setItem("x-tenant-slug", info.tenantSlug);
    }
    if (Array.isArray(info?.enabledModules)) {
      setEnabledModules(info.enabledModules);
      setIsHydrated(true);
    }
    if (info?.moduleEntitlements || info?.subscription?.moduleEntitlements) {
      setModuleEntitlements(info.moduleEntitlements || info.subscription.moduleEntitlements || {});
    }
    if (info?.subscription !== undefined) {
      setSubscription(info.subscription);
      setIsHydrated(true);
    }
  };

  return (
    <TenantContext.Provider
      value={{
        tenantId,
        tenantSlug,
        enabledModules,
        moduleEntitlements,
        subscription,
        isHydrated,
        updateTenantState
      }}
    >
      {children}
    </TenantContext.Provider>
  );
};

export const useTenant = () => useContext(TenantContext);
