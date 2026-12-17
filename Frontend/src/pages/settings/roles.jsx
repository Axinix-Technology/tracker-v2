import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axiosInstance from "@api/axiosInstance";
import { usePermission } from "@context/permissionProvider";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import "../../styles/attendanceTheme.css";
import {
  ShieldCheck, Lock, Plus, Copy, Check, AlertTriangle,
  Users, ArrowRight, Loader2, SlidersHorizontal, EyeOff, Eye
} from "lucide-react";

const getCleanId = (id) => {
  if (!id) return "";
  if (typeof id === "string") return id;
  if (id.$oid) return id.$oid;
  if (id._id) return getCleanId(id._id);
  return String(id);
};

// Declarative business modules (zero /config/models 404 dependency)
const BUSINESS_MODULES = [
  {
    key: "attendance",
    label: "Attendance & Time",
    desc: "Daily punches, shift compliance, and team presence",
    models: ["attendances", "team_attendance"],
    supportsApprove: false,
    orgScopeCap: "attendance.all",
    sensitiveLock: {
      key: "gps",
      label: "GPS Punch Coordinates",
      capKey: "attendance.location.view",
      hiddenFields: ["location"],
    },
  },
  {
    key: "attendance",
    id: "leaves_reg",
    label: "Leaves & Regularizations",
    desc: "Leave requests, punch regularizations, WFH, and comp-off",
    models: ["leaves", "regularizations", "wfh_requests", "comp_off_requests", "pending_approvals"],
    supportsApprove: true,
    approveCaps: ["leave.approve", "pending_approvals:approve"],
    orgScopeCap: "attendance.all",
  },
  {
    key: "hr",
    id: "employees",
    label: "Employees & Directory",
    desc: "Staff profiles, reporting lines, and department assignments",
    models: ["employees"],
    supportsApprove: false,
    sensitiveLock: {
      key: "pii",
      label: "Government IDs & Personal Docs",
      hiddenFields: ["panNumber", "aadhaarNumber", "bankDetails", "emergencyContact"],
    },
  },
  {
    key: "payroll",
    label: "Payroll & Compensation",
    desc: "Salary structures, payslips, and deductions",
    models: ["payrolls", "salary_structures"],
    supportsApprove: true,
    sensitiveLock: {
      key: "salary",
      label: "Salary & Bank Details",
      hiddenFields: ["basicSalary", "netSalary", "bankAccount", "ifscCode"],
    },
  },
  {
    key: "projects",
    label: "Projects & Tasks",
    desc: "Task boards, assignments, and project timelines",
    models: ["projects", "tasks"],
    supportsApprove: false,
  },
  {
    key: "reports",
    label: "Reports & Exports",
    desc: "Attendance, payroll, and operational exports",
    models: ["reports"],
    supportsApprove: false,
  },
].map((m) => ({ ...m, id: m.id || m.key }));

const SCOPES = [
  { id: "none", label: "No Access", registry: null },
  { id: "own", label: "Own Only", registry: "isSelf" },
  { id: "team", label: "Direct Reports", registry: "isTeamMember" },
  { id: "org", label: "All Company", registry: "isHR" },
];

const STARTER_TEMPLATES = {
  employee: {
    name: "Employee Self-Service",
    desc: "Own attendance, own leaves, and own profile only.",
    modules: {
      attendance: { scope: "own", actions: ["read", "create", "update"], sensitiveOpen: false },
      leaves_reg: { scope: "own", actions: ["read", "create"], sensitiveOpen: false },
      employees: { scope: "own", actions: ["read"], sensitiveOpen: false },
      projects: { scope: "own", actions: ["read", "update"], sensitiveOpen: false },
    },
  },
  manager: {
    name: "Team Manager",
    desc: "Employee access + view & approve direct reports' attendance and leaves.",
    modules: {
      attendance: { scope: "team", actions: ["read", "create", "update"], sensitiveOpen: false },
      leaves_reg: { scope: "team", actions: ["read", "create", "approve"], sensitiveOpen: false },
      employees: { scope: "team", actions: ["read"], sensitiveOpen: false },
      projects: { scope: "team", actions: ["read", "create", "update"], sensitiveOpen: false },
      reports: { scope: "team", actions: ["read"], sensitiveOpen: false },
    },
  },
  hr: {
    name: "HR & Payroll Admin",
    desc: "Company-wide attendance muster, directory, leave policies, and exports.",
    modules: {
      attendance: { scope: "org", actions: ["read", "create", "update"], sensitiveOpen: true },
      leaves_reg: { scope: "org", actions: ["read", "create", "update", "approve"], sensitiveOpen: false },
      employees: { scope: "org", actions: ["read", "create", "update"], sensitiveOpen: true },
      payroll: { scope: "org", actions: ["read", "create", "update", "approve"], sensitiveOpen: true },
      reports: { scope: "org", actions: ["read"], sensitiveOpen: false },
    },
  },
};

const emptyConfig = () => {
  const cfg = {};
  BUSINESS_MODULES.forEach((m) => {
    cfg[m.id] = { scope: "none", actions: [], sensitiveOpen: false };
  });
  return cfg;
};

export default function UnifiedRolesPage() {
  const navigate = useNavigate();
  const { isSuperAdmin, refresh: refreshPermissions } = usePermission();
  const { isModuleEnabled, isHydrated } = useModuleAccess();

  const [roles, setRoles] = useState([]);
  const [capabilities, setCapabilities] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [activeUserCount, setActiveUserCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [baselineConfig, setBaselineConfig] = useState(emptyConfig);
  const [draftConfig, setDraftConfig] = useState(emptyConfig);

  // Create / Clone role inline state
  const [showNewRole, setShowNewRole] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [newRolePreset, setNewRolePreset] = useState("employee");
  const [creatingRole, setCreatingRole] = useState(false);
  const pendingPresetRef = useRef(null);

  const visibleModules = useMemo(
    () => BUSINESS_MODULES.filter((m) => !isHydrated || isModuleEnabled(m.key)),
    [isHydrated, isModuleEnabled]
  );

  const selectedRole = useMemo(
    () => roles.find((r) => getCleanId(r._id || r.id) === selectedRoleId) || null,
    [roles, selectedRoleId]
  );

  const isLockedSuperAdmin = Boolean(selectedRole?.is_superadmin || selectedRole?.isSuperAdmin);

  const loadSetup = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    try {
      const [rolesRes, capsRes] = await Promise.all([
        axiosInstance.post("/populate/read/roles", { limit: 200 }),
        axiosInstance.post("/populate/read/capabilities", { limit: 1000 }),
      ]);
      const normalizedRoles = (rolesRes.data?.data || []).map((r) => ({
        ...r,
        _id: getCleanId(r._id || r.id),
      }));
      setRoles(normalizedRoles);
      setCapabilities(capsRes.data?.data || []);
      if (normalizedRoles.length > 0 && !selectedRoleId) {
        const firstNonSa = normalizedRoles.find((r) => !(r.is_superadmin || r.isSuperAdmin));
        setSelectedRoleId((firstNonSa || normalizedRoles[0])._id);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load roles and capabilities.");
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, selectedRoleId]);

  useEffect(() => {
    loadSetup();
  }, [loadSetup]);

  // Load selected role policies & minimal blast-radius count (no PII)
  useEffect(() => {
    if (!isSuperAdmin || !selectedRoleId) return;
    const loadRoleState = async () => {
      try {
        const [polRes, usersRes] = await Promise.all([
          axiosInstance.post("/populate/read/access_policies", {
            filter: { role: selectedRoleId },
            limit: 500,
          }),
          axiosInstance.post("/populate/read/users", {
            filter: { role: selectedRoleId, status: 1 },
            fields: ["id"],
            limit: 500,
          }).catch(() => ({ data: { data: [] } })),
        ]);
        setActiveUserCount((usersRes.data?.data || []).length);

        const roleCapKeys = new Set(
          (selectedRole?.capabilities || [])
            .map((c) => (typeof c === "object" ? c.key : capabilities.find((x) => getCleanId(x._id || x.id) === String(c))?.key))
            .filter(Boolean)
        );
        const polMap = {};
        (polRes.data?.data || []).forEach((p) => {
          if (p.modelName) polMap[p.modelName.toLowerCase()] = p;
        });

        const parsed = emptyConfig();
        BUSINESS_MODULES.forEach((mod) => {
          const primaryModel = mod.models[0];
          const p = polMap[primaryModel];
          if (!p) return;
          const actMap = p.actions || {};
          const actions = Object.keys(actMap).filter((k) => actMap[k]);
          const reg = p.registry || {};
          let scope = "none";
          if (actions.length > 0) {
            if (mod.orgScopeCap && roleCapKeys.has(mod.orgScopeCap)) scope = "org";
            else if (reg.isHR) scope = "org";
            else if (reg.isTeamMember) scope = "team";
            else scope = "own";
          }
          const sensitiveOpen = mod.sensitiveLock?.capKey
            ? roleCapKeys.has(mod.sensitiveLock.capKey)
            : mod.sensitiveLock?.hiddenFields
            ? !mod.sensitiveLock.hiddenFields.some((f) => (p.forbiddenAccess?.read || []).includes(f))
            : false;

          parsed[mod.id] = { scope, actions, sensitiveOpen };
        });

        setBaselineConfig(parsed);
        if (pendingPresetRef.current) {
          const presetKey = pendingPresetRef.current;
          pendingPresetRef.current = null;
          const tpl = STARTER_TEMPLATES[presetKey];
          if (tpl) {
            const presetDraft = emptyConfig();
            visibleModules.forEach((m) => {
              if (tpl.modules[m.id]) {
                presetDraft[m.id] = { ...tpl.modules[m.id], actions: [...tpl.modules[m.id].actions] };
              }
            });
            setDraftConfig(presetDraft);
            return;
          }
        }
        setDraftConfig(JSON.parse(JSON.stringify(parsed)));
      } catch {
        setBaselineConfig(emptyConfig());
        setDraftConfig(emptyConfig());
      }
    };
    loadRoleState();
  }, [isSuperAdmin, selectedRoleId, selectedRole, capabilities]);

  // Compute plain-language diff & over-permissioning warnings
  const diffItems = useMemo(() => {
    const items = [];
    visibleModules.forEach((mod) => {
      const prev = baselineConfig[mod.id] || { scope: "none", actions: [], sensitiveOpen: false };
      const next = draftConfig[mod.id] || { scope: "none", actions: [], sensitiveOpen: false };
      if (prev.scope !== next.scope || JSON.stringify(prev.actions) !== JSON.stringify(next.actions) || prev.sensitiveOpen !== next.sensitiveOpen) {
        const scopeLabel = SCOPES.find((s) => s.id === next.scope)?.label || "No Access";
        items.push({
          modId: mod.id,
          label: mod.label,
          summary: next.scope === "none" ? "Access removed" : `${scopeLabel} · ${next.actions.join(", ") || "View"}`,
          warning:
            !isLockedSuperAdmin &&
            ((next.scope === "org" && (mod.id === "employees" || mod.id === "payroll")) || next.actions.includes("delete")),
        });
      }
    });
    return items;
  }, [visibleModules, baselineConfig, draftConfig, isLockedSuperAdmin]);

  const applyPreset = (presetKey) => {
    if (isLockedSuperAdmin) return;
    const tpl = STARTER_TEMPLATES[presetKey];
    if (!tpl) return;
    const next = emptyConfig();
    visibleModules.forEach((m) => {
      if (tpl.modules[m.id]) {
        next[m.id] = { ...tpl.modules[m.id], actions: [...tpl.modules[m.id].actions] };
      }
    });
    setDraftConfig(next);
    toast.success(`Applied "${tpl.name}" preset to draft. Review diff and click Save Changes.`);
  };

  const handleCreateRole = async (e) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    setCreatingRole(true);
    try {
      const res = await axiosInstance.post("/populate/create/roles", {
        name: newRoleName.trim(),
        is_superadmin: false,
        capabilities: [],
      });
      const created = res.data?.data;
      const newId = getCleanId(created?._id || created?.id);
      toast.success(`Created role "${newRoleName.trim()}"`);
      setShowNewRole(false);
      setNewRoleName("");
      await loadSetup();
      if (newId) {
        pendingPresetRef.current = newRolePreset;
        setSelectedRoleId(newId);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to create role.");
    } finally {
      setCreatingRole(false);
    }
  };

  const handleSave = async () => {
    if (!selectedRole || isLockedSuperAdmin || diffItems.length === 0) return;
    setSaving(true);
    const prevRoleCaps = (selectedRole.capabilities || []).map((c) => getCleanId(typeof c === "object" ? c._id || c.id : c));
    try {
      // Build deterministic access_policies + capability keys
      const policyRecords = [];
      const desiredCapKeys = new Set();

      visibleModules.forEach((mod) => {
        const cfg = draftConfig[mod.id] || { scope: "none", actions: [], sensitiveOpen: false };
        const activeActions = cfg.scope === "none" ? [] : cfg.actions;
        const registry = {};
        if (cfg.scope === "own") registry.isSelf = true;
        if (cfg.scope === "team") { registry.isSelf = true; registry.isTeamMember = true; }
        if (cfg.scope === "org") {
          registry.isHR = true;
          if (mod.orgScopeCap) desiredCapKeys.add(mod.orgScopeCap);
        }
        if (activeActions.includes("approve") && mod.approveCaps) {
          mod.approveCaps.forEach((ck) => desiredCapKeys.add(ck));
        }
        if (mod.sensitiveLock?.capKey && cfg.sensitiveOpen) {
          desiredCapKeys.add(mod.sensitiveLock.capKey);
        }

        const forbiddenRead = !cfg.sensitiveOpen && mod.sensitiveLock?.hiddenFields ? mod.sensitiveLock.hiddenFields : [];

        mod.models.forEach((modelName) => {
          const actionsObj = {};
          ["read", "create", "update", "delete", "approve"].forEach((a) => {
            actionsObj[a] = activeActions.includes(a);
          });
          policyRecords.push({
            role: selectedRoleId,
            modelName,
            actions: actionsObj,
            registry,
            forbiddenAccess: { read: forbiddenRead, create: [], update: forbiddenRead },
          });
        });
      });

      const capIds = capabilities
        .filter((c) => desiredCapKeys.has(c.key))
        .map((c) => getCleanId(c._id || c.id));

      // Step 1: Update role capabilities + bump permission_version
      await axiosInstance.put(`/populate/update/roles/${selectedRoleId}`, {
        capabilities: capIds,
        permission_version: Number(selectedRole.permission_version || 1) + 1,
      });

      // Step 2: Bulk-upsert access_policies (compensating rollback on failure)
      try {
        await axiosInstance.post("/populate/bulk-upsert/access_policies", {
          records: policyRecords,
        });
      } catch (polErr) {
        await axiosInstance.put(`/populate/update/roles/${selectedRoleId}`, {
          capabilities: prevRoleCaps,
        }).catch(() => {});
        throw polErr;
      }

      setBaselineConfig(JSON.parse(JSON.stringify(draftConfig)));
      await Promise.all([loadSetup(), refreshPermissions()]);
      toast.success(`Saved permissions for "${selectedRole.name}".`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Save failed. Previous role permissions were preserved.");
    } finally {
      setSaving(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div data-module="hr" data-attendance-theme="teal" className="h-full flex items-center justify-center bg-canvas text-ink p-4">
        <div className="max-w-md rounded-xl border border-hairline bg-surface p-5 text-center space-y-3" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <Lock size={28} className="mx-auto" style={{ color: "var(--att-warning)" }} />
          <h1 className="text-base font-semibold">SuperAdmin Access Required</h1>
          <p className="text-xs text-ink-muted max-w-[65ch] mx-auto">
            Only Workspace SuperAdmins can create roles or modify access policies.
          </p>
          <button
            type="button"
            onClick={() => navigate("/attendance")}
            className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Return to My Attendance
          </button>
        </div>
      </div>
    );
  }

  return (
    <div data-module="hr" data-attendance-theme="teal" className="h-full flex flex-col gap-4 overflow-y-auto bg-canvas text-ink p-2 sm:p-4 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-hairline-soft pb-3">
        <div>
          <p className="lmx-page-eyebrow mb-0">WORKSPACE ACCESS CONTROL</p>
          <h1 className="text-[19px] font-semibold text-ink flex items-center gap-2 tracking-tight">
            <ShieldCheck size={19} style={{ color: "var(--module-hr)" }} />
            Roles &amp; Access Setup
          </h1>
          <p className="text-xs text-ink-muted mt-0.5 max-w-[65ch]">
            Assign plain-language data scopes and sensitive field locks per role. Start from a least-privilege template to prevent leaks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewRole((v) => !v)}
            className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            <Plus size={14} /> New / Clone Role
          </button>
          <button
            type="button"
            onClick={() => navigate("/settings/role-permissions")}
            className="att-tx px-3 py-1.5 rounded-lg text-xs font-medium border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer inline-flex items-center gap-1.5"
          >
            <SlidersHorizontal size={13} /> Advanced Inspector
          </button>
        </div>
      </div>

      {/* Inline Create Role Panel */}
      {showNewRole && (
        <form onSubmit={handleCreateRole} className="rounded-xl border border-hairline bg-surface p-4 grid grid-cols-1 sm:grid-cols-[1fr_220px_auto] gap-3 items-end" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <div>
            <label htmlFor="new-role-name" className="block text-[11px] font-semibold text-ink mb-1">
              Role Name <span style={{ color: "var(--att-error)" }}>*</span>
            </label>
            <input
              id="new-role-name"
              type="text"
              required
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
              placeholder="Enter role title (e.g. Operations Lead)"
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-hairline bg-surface-1 text-ink outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-role-preset" className="block text-[11px] font-semibold text-ink mb-1">
              Starter Template
            </label>
            <select
              id="new-role-preset"
              value={newRolePreset}
              onChange={(e) => setNewRolePreset(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-hairline bg-surface-1 text-ink cursor-pointer"
            >
              {Object.entries(STARTER_TEMPLATES).map(([k, v]) => (
                <option key={k} value={k}>{v.name}</option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={creatingRole || !newRoleName.trim()}
            className="att-tx att-press px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            {creatingRole ? "Creating…" : "Create Role"}
          </button>
        </form>
      )}

      {/* Main Split: Role List + Unified Module Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4 items-start">
        {/* Role Sidebar */}
        <aside className="rounded-xl border border-hairline bg-surface p-3 space-y-2" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted px-1">Select Role</div>
          {loading ? (
            <div className="py-4 text-xs text-ink-muted flex items-center gap-2 px-1"><Loader2 size={14} className="animate-spin" /> Loading roles…</div>
          ) : (
            <div className="space-y-1">
              {roles.map((r) => {
                const selected = r._id === selectedRoleId;
                const isSa = Boolean(r.is_superadmin || r.isSuperAdmin);
                return (
                  <button
                    key={r._id}
                    type="button"
                    onClick={() => setSelectedRoleId(r._id)}
                    className="att-tx w-full text-left px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
                    style={{
                      background: selected ? "var(--module-hr-light)" : "transparent",
                      color: selected ? "var(--module-hr)" : "var(--att-ink)",
                      border: selected ? "2px solid var(--module-hr)" : "1px solid transparent",
                    }}
                  >
                    <span className="truncate">{r.name}</span>
                    {isSa ? <Lock size={12} aria-label="System SuperAdmin" /> : selected && <Check size={13} />}
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Configurator */}
        <div className="space-y-4">
          {/* Starter Presets Strip */}
          {selectedRole && (
            <div className="rounded-xl border border-hairline bg-surface p-3.5 flex flex-wrap items-center justify-between gap-3" style={{ boxShadow: "var(--att-shadow-sm)" }}>
              <div className="flex items-center gap-2 text-xs">
                <Users size={15} style={{ color: "var(--module-hr)" }} />
                <span>
                  Configuring <strong>{selectedRole.name}</strong> · Applies to <strong>{activeUserCount}</strong> active {activeUserCount === 1 ? "user" : "users"}
                </span>
              </div>
              {isLockedSuperAdmin ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold" style={{ background: "var(--att-warning-bg)", color: "var(--att-warning)" }}>
                  <Lock size={12} /> System SuperAdmin — Read-Only
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-ink-muted mr-1">Apply Preset:</span>
                  {Object.entries(STARTER_TEMPLATES).map(([k, tpl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => applyPreset(k)}
                      className="att-tx px-2.5 py-1 rounded-md text-[11px] font-semibold border border-hairline bg-surface-1 hover:border-[var(--module-hr)] cursor-pointer inline-flex items-center gap-1"
                    >
                      <Copy size={11} /> {tpl.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Module Cards */}
          <div className="space-y-3">
            {visibleModules.map((mod) => {
              const cfg = draftConfig[mod.id] || { scope: "none", actions: [], sensitiveOpen: false };
              const availableActions = mod.supportsApprove
                ? ["read", "create", "update", "approve", "delete"]
                : ["read", "create", "update", "delete"];
              const actionLabels = { read: "View", create: "Create", update: "Edit", approve: "Approve", delete: "Delete" };

              return (
                <div key={mod.id} className="rounded-xl border border-hairline bg-surface p-4 space-y-3" style={{ boxShadow: "var(--att-shadow-sm)" }}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">{mod.label}</h2>
                      <p className="text-xs text-ink-muted max-w-[65ch]">{mod.desc}</p>
                    </div>
                    {/* Atomic Scope Selector */}
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${mod.label} data scope`}>
                      {SCOPES.map((sc) => {
                        const active = cfg.scope === sc.id;
                        return (
                          <button
                            key={sc.id}
                            type="button"
                            disabled={isLockedSuperAdmin}
                            aria-pressed={active}
                            onClick={() => {
                              setDraftConfig((prev) => ({
                                ...prev,
                                [mod.id]: {
                                  ...prev[mod.id],
                                  scope: sc.id,
                                  actions: sc.id === "none" ? [] : prev[mod.id]?.actions?.length ? prev[mod.id].actions : ["read"],
                                },
                              }));
                            }}
                            className="att-tx inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            style={{
                              background: active ? "var(--module-hr-light)" : "var(--att-elevated)",
                              color: active ? "var(--module-hr)" : "var(--att-ink-muted)",
                              border: active ? "2px solid var(--module-hr)" : "1px solid var(--att-border)",
                            }}
                          >
                            {active && <Check size={11} />}
                            {sc.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Plain Actions + Sensitive Field Lock */}
                  {cfg.scope !== "none" && (
                    <div className="pt-2.5 border-t border-hairline-soft flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {availableActions.map((act) => {
                          const on = cfg.actions.includes(act);
                          const isDestructive = act === "delete";
                          return (
                            <button
                              key={act}
                              type="button"
                              disabled={isLockedSuperAdmin}
                              aria-pressed={on}
                              onClick={() => {
                                setDraftConfig((prev) => {
                                  const cur = prev[mod.id]?.actions || [];
                                  const nextActs = on ? cur.filter((x) => x !== act) : [...cur, act];
                                  return { ...prev, [mod.id]: { ...prev[mod.id], actions: nextActs } };
                                });
                              }}
                              className="att-tx inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              style={{
                                background: on ? (isDestructive ? "var(--att-error-bg)" : "var(--att-primary-600)") : "var(--att-surface)",
                                color: on ? (isDestructive ? "var(--att-error)" : "#FFFFFF") : "var(--att-ink-muted)",
                                border: "1px solid var(--att-border)",
                              }}
                            >
                              {on && <Check size={11} />}
                              {actionLabels[act]}
                            </button>
                          );
                        })}
                      </div>

                      {mod.sensitiveLock && (
                        <button
                          type="button"
                          disabled={isLockedSuperAdmin}
                          onClick={() => {
                            setDraftConfig((prev) => ({
                              ...prev,
                              [mod.id]: { ...prev[mod.id], sensitiveOpen: !prev[mod.id]?.sensitiveOpen },
                            }));
                          }}
                          className="att-tx inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer disabled:opacity-50"
                          style={
                            cfg.sensitiveOpen
                              ? { background: "var(--att-warning-bg)", borderColor: "var(--att-warning)", color: "var(--att-warning)" }
                              : { background: "var(--att-elevated)", borderColor: "var(--att-border)", color: "var(--att-ink-muted)" }
                          }
                        >
                          {cfg.sensitiveOpen ? <Eye size={12} /> : <EyeOff size={12} />}
                          {mod.sensitiveLock.label}: {cfg.sensitiveOpen ? "Visible" : "Hidden (Safe)"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Persistent Pre-Save Diff & Blast Radius Footer */}
      {!isLockedSuperAdmin && diffItems.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 border-t border-hairline bg-surface/95 backdrop-blur-md px-4 py-3" style={{ boxShadow: "0 -6px 20px rgba(15,27,29,0.1)" }}>
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-ink flex items-center gap-2 flex-wrap">
                <span>{diffItems.length} module {diffItems.length === 1 ? "change" : "changes"} staged for <strong>{selectedRole?.name}</strong> ({activeUserCount} active users)</span>
                {diffItems.some((d) => d.warning) && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold" style={{ background: "var(--att-warning-bg)", color: "var(--att-warning)" }}>
                    <AlertTriangle size={11} /> High-Privilege Scope / Delete
                  </span>
                )}
              </div>
              <p className="text-[11px] text-ink-muted truncate max-w-[65ch]">
                {diffItems.map((d) => `${d.label}: ${d.summary}`).join(" · ")}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDraftConfig(JSON.parse(JSON.stringify(baselineConfig)))}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-hairline bg-surface text-ink cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="att-tx att-press inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
              >
                {saving ? <Loader2 size={13} className="animate-spin" /> : <ArrowRight size={13} />}
                Save &amp; Apply Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
