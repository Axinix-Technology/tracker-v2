import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axiosInstance from "@api/axiosInstance";
import { usePermission } from "@context/permissionProvider";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import "../../styles/attendanceTheme.css";
import {
  ShieldCheck,
  Lock,
  Plus,
  Copy,
  Check,
  AlertTriangle,
  Users,
  ArrowRight,
  Loader2,
  EyeOff,
  Eye,
  Search,
  ChevronDown,
  ChevronRight,
  Trash2,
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
    models: [
      "leaves",
      "regularizations",
      "wfh_requests",
      "comp_off_requests",
      "overtime_requests",
      "shift_swap_requests",
      "pending_approvals",
    ],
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
    key: "attendance",
    id: "reports",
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
  { id: "branch", label: "Branch", registry: "isBranch" },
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

const MODEL_NAME_VARIANTS = {
  attendances: ["attendances", "attendance"],
  leaves: ["leaves", "leave"],
  employees: ["employees", "employee", "user", "users"],
  payrolls: ["payrolls", "payroll"],
  projects: ["projects", "project"],
  reports: ["reports", "report"],
};

function parsePoliciesToConfig(policyList = [], roleCapKeys = new Set()) {
  const polMap = {};
  policyList.forEach((p) => {
    const mName = p.model_name || p.modelName;
    if (mName) polMap[String(mName).toLowerCase()] = p;
  });

  const parsed = emptyConfig();
  BUSINESS_MODULES.forEach((mod) => {
    const primaryModel = mod.models[0];
    const candidates = MODEL_NAME_VARIANTS[primaryModel] || [primaryModel];
    const p = candidates.map((k) => polMap[k]).find(Boolean);
    if (!p) return;
    const actMap = p.actions || {};
    const actions = Object.keys(actMap).filter((k) => actMap[k]);
    const reg = p.registry || {};
    let scope = "none";
    if (actions.length > 0) {
      if (mod.orgScopeCap && roleCapKeys.has(mod.orgScopeCap)) scope = "org";
      else if (reg.isHR) scope = "org";
      else if (reg.isBranch) scope = "branch";
      else if (reg.isTeamMember) scope = "team";
      else scope = "own";
    }
    const forbiddenObj = p.forbidden_access || p.forbiddenAccess || {};
    const sensitiveOpen = mod.sensitiveLock?.capKey
      ? roleCapKeys.has(mod.sensitiveLock.capKey)
      : mod.sensitiveLock?.hiddenFields
        ? !mod.sensitiveLock.hiddenFields.some((f) => (forbiddenObj.read || []).includes(f))
        : false;

    parsed[mod.id] = { scope, actions, sensitiveOpen };
  });
  return parsed;
}

export default function UnifiedRolesPage() {
  const navigate = useNavigate();
  const { isSuperAdmin, refresh: refreshPermissions } = usePermission();
  const { isModuleEnabled, isHydrated } = useModuleAccess();

  const [roles, setRoles] = useState([]);
  const [capabilities, setCapabilities] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [roleSearch, setRoleSearch] = useState("");
  const [activeUserCount, setActiveUserCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [baselineConfig, setBaselineConfig] = useState(emptyConfig);
  const [draftConfig, setDraftConfig] = useState(emptyConfig);
  const [existingPolicyIdMap, setExistingPolicyIdMap] = useState({});
  const [expandedModules, setExpandedModules] = useState(() => {
    const init = {};
    BUSINESS_MODULES.forEach((m) => {
      init[m.id] = true;
    });
    return init;
  });

  // Unsaved-edits guard modal
  const [pendingSwitchRoleId, setPendingSwitchRoleId] = useState(null);

  // Create / Clone role inline state
  const [showNewRole, setShowNewRole] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [newRolePreset, setNewRolePreset] = useState("employee");
  const [creatingRole, setCreatingRole] = useState(false);
  const [deletingRole, setDeletingRole] = useState(false);
  const pendingTemplateConfigRef = useRef(null);

  const visibleModules = useMemo(
    () => BUSINESS_MODULES.filter((m) => !isHydrated || isModuleEnabled(m.key)),
    [isHydrated, isModuleEnabled]
  );

  const filteredRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter((r) => String(r.name || "").toLowerCase().includes(q));
  }, [roles, roleSearch]);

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

  const buildRoleCapKeySet = useCallback(
    (roleObj) =>
      new Set(
        (roleObj?.capabilities || [])
          .map((c) =>
            typeof c === "object"
              ? c.key
              : capabilities.find((x) => getCleanId(x._id || x.id) === String(c))?.key
          )
          .filter(Boolean)
      ),
    [capabilities]
  );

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
          axiosInstance
            .post("/populate/read/users", {
              filter: { role: selectedRoleId, status: 1 },
              fields: ["id"],
              limit: 500,
            })
            .catch(() => ({ data: { data: [] } })),
        ]);
        setActiveUserCount((usersRes.data?.data || []).length);

        const polList = polRes.data?.data || [];
        const idMap = {};
        polList.forEach((p) => {
          const mName = String(p.model_name || p.modelName || "").toLowerCase();
          const pid = p.id ?? p._id;
          if (mName && pid) idMap[mName] = pid;
        });
        setExistingPolicyIdMap(idMap);

        const roleCapKeys = buildRoleCapKeySet(selectedRole);
        const parsed = parsePoliciesToConfig(polList, roleCapKeys);
        setBaselineConfig(parsed);

        if (pendingTemplateConfigRef.current) {
          const clonedDraft = pendingTemplateConfigRef.current;
          pendingTemplateConfigRef.current = null;
          setDraftConfig(clonedDraft);
          return;
        }
        setDraftConfig(JSON.parse(JSON.stringify(parsed)));
      } catch {
        setBaselineConfig(emptyConfig());
        setDraftConfig(emptyConfig());
      }
    };
    loadRoleState();
  }, [isSuperAdmin, selectedRoleId, selectedRole, buildRoleCapKeySet]);

  const diffItems = useMemo(() => {
    const items = [];
    visibleModules.forEach((mod) => {
      const prev = baselineConfig[mod.id] || { scope: "none", actions: [], sensitiveOpen: false };
      const next = draftConfig[mod.id] || { scope: "none", actions: [], sensitiveOpen: false };
      if (
        prev.scope !== next.scope ||
        JSON.stringify(prev.actions) !== JSON.stringify(next.actions) ||
        prev.sensitiveOpen !== next.sensitiveOpen
      ) {
        const scopeLabel = SCOPES.find((s) => s.id === next.scope)?.label || "No Access";
        items.push({
          modId: mod.id,
          label: mod.label,
          summary:
            next.scope === "none"
              ? "Access removed"
              : `${scopeLabel} · ${next.actions.join(", ") || "View"}`,
          warning:
            !isLockedSuperAdmin &&
            ((next.scope === "org" && (mod.id === "employees" || mod.id === "payroll")) ||
              next.actions.includes("delete")),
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
    toast.success(`Applied "${tpl.name}" preset to draft.`);
  };

  const handleSelectRole = (nextId) => {
    if (nextId === selectedRoleId) return;
    if (!isLockedSuperAdmin && diffItems.length > 0) {
      setPendingSwitchRoleId(nextId);
      return;
    }
    setSelectedRoleId(nextId);
  };

  const handleCreateRole = async (e) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    setCreatingRole(true);
    try {
      let starterDraft = null;
      if (newRolePreset.startsWith("copy:")) {
        const copyRoleId = newRolePreset.slice(5);
        const sourceRole = roles.find((r) => r._id === copyRoleId);
        const polRes = await axiosInstance.post("/populate/read/access_policies", {
          filter: { role: copyRoleId },
          limit: 500,
        });
        starterDraft = parsePoliciesToConfig(
          polRes.data?.data || [],
          buildRoleCapKeySet(sourceRole)
        );
      } else {
        const tpl = STARTER_TEMPLATES[newRolePreset];
        if (tpl) {
          starterDraft = emptyConfig();
          visibleModules.forEach((m) => {
            if (tpl.modules[m.id]) {
              starterDraft[m.id] = {
                ...tpl.modules[m.id],
                actions: [...tpl.modules[m.id].actions],
              };
            }
          });
        }
      }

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
        pendingTemplateConfigRef.current = starterDraft;
        setSelectedRoleId(newId);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to create role.");
    } finally {
      setCreatingRole(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!selectedRole || isLockedSuperAdmin || activeUserCount > 0 || deletingRole) return;
    if (!window.confirm(`Delete role "${selectedRole.name}"?`)) return;
    setDeletingRole(true);
    try {
      await axiosInstance.delete(`/populate/delete/roles/${selectedRoleId}`);
      toast.success(`Deleted role "${selectedRole.name}"`);
      setSelectedRoleId("");
      await loadSetup();
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to delete role.");
    } finally {
      setDeletingRole(false);
    }
  };

  const handleSave = async () => {
    if (!selectedRole || isLockedSuperAdmin || diffItems.length === 0) return false;
    setSaving(true);
    const prevRoleCaps = (selectedRole.capabilities || []).map((c) =>
      getCleanId(typeof c === "object" ? c._id || c.id : c)
    );
    try {
      const policyRecords = [];
      const desiredCapKeys = new Set();

      const reportsEnabled =
        (draftConfig.reports?.scope || "none") !== "none" &&
        (draftConfig.reports?.actions || []).includes("read");

      visibleModules.forEach((mod) => {
        const cfg = draftConfig[mod.id] || { scope: "none", actions: [], sensitiveOpen: false };
        const activeActions = cfg.scope === "none" ? [] : cfg.actions;
        const registry = {};
        if (cfg.scope === "own") registry.isSelf = true;
        if (cfg.scope === "team") {
          registry.isSelf = true;
          registry.isTeamMember = true;
        }
        if (cfg.scope === "branch") {
          registry.isSelf = true;
          registry.isBranch = true;
        }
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

        const forbiddenRead =
          !cfg.sensitiveOpen && mod.sensitiveLock?.hiddenFields ? mod.sensitiveLock.hiddenFields : [];

        mod.models.forEach((modelName) => {
          const actionsObj = {};
          ["read", "create", "update", "delete", "approve"].forEach((a) => {
            actionsObj[a] = activeActions.includes(a);
          });
          if (reportsEnabled && ["attendances", "team_attendance", "reports"].includes(modelName)) {
            actionsObj.report = true;
          }
          const existingId =
            existingPolicyIdMap[String(modelName).toLowerCase()] ||
            (MODEL_NAME_VARIANTS[modelName] || []).map((k) => existingPolicyIdMap[k]).find(Boolean);
          policyRecords.push({
            ...(existingId ? { id: existingId } : {}),
            role: Number(selectedRoleId) || selectedRoleId,
            model_name: modelName,
            actions: actionsObj,
            registry,
            forbidden_access: { read: forbiddenRead, create: [], update: forbiddenRead },
          });
        });
      });

      const capIds = capabilities
        .filter((c) => desiredCapKeys.has(c.key))
        .map((c) => getCleanId(c._id || c.id));

      await axiosInstance.put(`/populate/update/roles/${selectedRoleId}`, {
        capabilities: capIds,
        permission_version: Number(selectedRole.permission_version || 1) + 1,
      });

      try {
        await axiosInstance.post("/populate/bulk-upsert/access_policies", policyRecords);
      } catch (polErr) {
        await axiosInstance
          .put(`/populate/update/roles/${selectedRoleId}`, {
            capabilities: prevRoleCaps,
          })
          .catch(() => {});
        throw polErr;
      }

      setBaselineConfig(JSON.parse(JSON.stringify(draftConfig)));
      await Promise.all([loadSetup(), refreshPermissions()]);
      toast.success(`Saved permissions for "${selectedRole.name}".`);
      return true;
    } catch (err) {
      toast.error(err.response?.data?.message || "Save failed. Previous role permissions were preserved.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const allExpanded = visibleModules.every((m) => expandedModules[m.id]);
  const toggleAllAccordions = () => {
    const nextVal = !allExpanded;
    const next = {};
    visibleModules.forEach((m) => {
      next[m.id] = nextVal;
    });
    setExpandedModules(next);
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
    <div data-module="hr" data-attendance-theme="teal" className="h-full flex flex-col gap-3.5 overflow-y-auto bg-canvas text-ink p-2 sm:p-4 pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline-soft pb-3">
        <div>
          <h1 className="text-[19px] font-semibold text-ink flex items-center gap-2 tracking-tight leading-[1.25]">
            <ShieldCheck size={18} style={{ color: "var(--att-primary-600)" }} />
            Roles &amp; Permissions
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleAllAccordions}
            className="att-tx px-3 py-1.5 rounded-lg text-xs font-medium border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
          >
            {allExpanded ? "Collapse All" : "Expand All"}
          </button>
          <button
            type="button"
            onClick={() => setShowNewRole((v) => !v)}
            className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            <Plus size={14} /> New Role
          </button>
        </div>
      </div>

      {/* Inline Create / Clone Role Panel */}
      {showNewRole && (
        <form onSubmit={handleCreateRole} className="rounded-xl border border-hairline bg-surface p-4 grid grid-cols-1 sm:grid-cols-[1fr_240px_auto] gap-3 items-end" style={{ boxShadow: "var(--att-shadow-sm)" }}>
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
              Copy Permissions From
            </label>
            <select
              id="new-role-preset"
              value={newRolePreset}
              onChange={(e) => setNewRolePreset(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-hairline bg-surface-1 text-ink cursor-pointer"
            >
              <optgroup label="Starter Templates">
                {Object.entries(STARTER_TEMPLATES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.name}
                  </option>
                ))}
              </optgroup>
              {roles.filter((r) => !(r.is_superadmin || r.isSuperAdmin)).length > 0 && (
                <optgroup label="Existing Roles">
                  {roles
                    .filter((r) => !(r.is_superadmin || r.isSuperAdmin))
                    .map((r) => (
                      <option key={r._id} value={`copy:${r._id}`}>
                        Copy: {r.name}
                      </option>
                    ))}
                </optgroup>
              )}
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

      {/* Main Split: Searchable Role List + Module Accordions */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4 items-start">
        <aside className="rounded-xl border border-hairline bg-surface p-3 space-y-2.5" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              placeholder="Search roles…"
              value={roleSearch}
              onChange={(e) => setRoleSearch(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-hairline bg-surface-1 text-ink placeholder:text-ink-muted outline-none"
            />
          </div>

          {loading ? (
            <div className="py-4 text-xs text-ink-muted flex items-center gap-2 px-1">
              <Loader2 size={14} className="animate-spin" /> Loading roles…
            </div>
          ) : filteredRoles.length === 0 ? (
            <p className="py-3 text-xs text-ink-muted px-1">No roles match "{roleSearch}".</p>
          ) : (
            <div className="space-y-1">
              {filteredRoles.map((r) => {
                const selected = r._id === selectedRoleId;
                const isSa = Boolean(r.is_superadmin || r.isSuperAdmin);
                const hasDirty = selected && !isSa && diffItems.length > 0;
                return (
                  <button
                    key={r._id}
                    type="button"
                    onClick={() => handleSelectRole(r._id)}
                    className="att-tx w-full text-left px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
                    style={{
                      background: selected ? "var(--att-primary-50)" : "transparent",
                      color: selected ? "var(--att-primary-600)" : "var(--att-text-primary)",
                      border: selected ? "1px solid var(--att-primary-600)" : "1px solid transparent",
                    }}
                  >
                    <span className="truncate flex items-center gap-1.5">
                      <span>{r.name}</span>
                      {hasDirty && (
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ background: "var(--att-warning)" }}
                          title="Unsaved changes"
                        />
                      )}
                    </span>
                    {isSa ? <Lock size={12} aria-label="System SuperAdmin" /> : selected && <Check size={13} />}
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <div className="space-y-3">
          {selectedRole && (
            <div className="rounded-xl border border-hairline bg-surface p-3.5 flex flex-wrap items-center justify-between gap-3" style={{ boxShadow: "var(--att-shadow-sm)" }}>
              <div className="flex items-center gap-2 text-xs flex-wrap">
                <Users size={15} style={{ color: "var(--att-primary-600)" }} />
                <span>
                  <strong>{selectedRole.name}</strong> ·{" "}
                  {activeUserCount === 0 ? (
                    <span className="text-ink-muted">No employees assigned yet</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate("/master-data/employees")}
                      className="underline font-semibold cursor-pointer"
                      style={{ color: "var(--att-primary-600)" }}
                    >
                      Affects {activeUserCount} active {activeUserCount === 1 ? "employee" : "employees"}
                    </button>
                  )}
                </span>
              </div>

              {isLockedSuperAdmin ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold" style={{ background: "var(--att-warning-bg)", color: "var(--att-warning)" }}>
                  <Lock size={12} /> System Role — Read-Only
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {Object.entries(STARTER_TEMPLATES).map(([k, tpl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => applyPreset(k)}
                      className="att-tx px-2.5 py-1 rounded-md text-[11px] font-medium border border-hairline bg-surface-1 hover:bg-surface cursor-pointer inline-flex items-center gap-1 text-ink"
                    >
                      <Copy size={11} /> {tpl.name}
                    </button>
                  ))}
                  {activeUserCount === 0 ? (
                    <button
                      type="button"
                      disabled={deletingRole}
                      onClick={handleDeleteRole}
                      className="att-tx px-2.5 py-1 rounded-md text-[11px] font-medium border border-hairline bg-surface hover:bg-surface-1 cursor-pointer inline-flex items-center gap-1"
                      style={{ color: "var(--att-error)" }}
                    >
                      <Trash2 size={11} /> Delete Role
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate("/master-data/employees")}
                      title={`Assigned to ${activeUserCount} employees — reassign before deleting`}
                      className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer"
                    >
                      Reassign {activeUserCount} to delete
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Module Accordions */}
          <div className="space-y-2.5">
            {visibleModules.map((mod) => {
              const cfg = draftConfig[mod.id] || { scope: "none", actions: [], sensitiveOpen: false };
              const availableActions = mod.supportsApprove
                ? ["read", "create", "update", "approve", "delete"]
                : ["read", "create", "update", "delete"];
              const actionLabels = { read: "View", create: "Create", update: "Edit", approve: "Approve", delete: "Delete" };
              const isExpanded = Boolean(expandedModules[mod.id]);
              const scopeLabel = SCOPES.find((s) => s.id === cfg.scope)?.label || "No Access";
              const summaryText =
                cfg.scope === "none"
                  ? "No Access"
                  : `${scopeLabel} · ${cfg.actions.length} ${cfg.actions.length === 1 ? "action" : "actions"}`;
              const hasView = cfg.actions.includes("read");

              return (
                <div key={mod.id} className="rounded-xl border border-hairline bg-surface overflow-hidden" style={{ boxShadow: "var(--att-shadow-sm)" }}>
                  <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedModules((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))
                      }
                      className="flex items-center gap-2 text-left cursor-pointer min-w-0"
                    >
                      {isExpanded ? <ChevronDown size={15} className="text-ink-muted flex-shrink-0" /> : <ChevronRight size={15} className="text-ink-muted flex-shrink-0" />}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-sm font-semibold text-ink leading-[1.25]">{mod.label}</h2>
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-medium"
                            style={
                              cfg.scope === "none"
                                ? { background: "var(--att-elevated)", color: "var(--att-text-muted)" }
                                : { background: "var(--att-primary-50)", color: "var(--att-primary-600)" }
                            }
                          >
                            {summaryText}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted max-w-[65ch] leading-[1.4]">{mod.desc}</p>
                      </div>
                    </button>

                    <div className="flex flex-wrap gap-1" role="group" aria-label={`${mod.label} data scope`}>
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
                                  actions:
                                    sc.id === "none"
                                      ? []
                                      : prev[mod.id]?.actions?.length
                                        ? prev[mod.id].actions
                                        : ["read"],
                                },
                              }));
                            }}
                            className="att-tx inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            style={{
                              background: active ? "var(--att-primary-50)" : "var(--att-elevated)",
                              color: active ? "var(--att-primary-600)" : "var(--att-text-muted)",
                              border: active ? "1px solid var(--att-primary-600)" : "1px solid var(--att-border)",
                            }}
                          >
                            {active && <Check size={11} />}
                            {sc.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isExpanded && cfg.scope !== "none" && (
                    <div className="px-4 py-2.5 border-t border-hairline-soft bg-surface-1/30 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {availableActions.map((act) => {
                          const on = cfg.actions.includes(act);
                          const isDestructive = act === "delete";
                          const disabledDependent = act !== "read" && !hasView;
                          return (
                            <button
                              key={act}
                              type="button"
                              disabled={isLockedSuperAdmin || disabledDependent}
                              title={disabledDependent ? "Enable View first" : undefined}
                              aria-pressed={on}
                              onClick={() => {
                                setDraftConfig((prev) => {
                                  const cur = prev[mod.id]?.actions || [];
                                  let nextActs;
                                  if (act === "read" && on) {
                                    nextActs = [];
                                  } else {
                                    nextActs = on ? cur.filter((x) => x !== act) : [...cur, act];
                                  }
                                  return { ...prev, [mod.id]: { ...prev[mod.id], actions: nextActs } };
                                });
                              }}
                              className="att-tx inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                              style={{
                                background: on
                                  ? isDestructive
                                    ? "var(--att-error-bg)"
                                    : "var(--att-primary-600)"
                                  : "var(--att-surface)",
                                color: on ? (isDestructive ? "var(--att-error)" : "#FFFFFF") : "var(--att-text-muted)",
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
                              : { background: "var(--att-elevated)", borderColor: "var(--att-border)", color: "var(--att-text-muted)" }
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
                <span>
                  {diffItems.length} module {diffItems.length === 1 ? "change" : "changes"} staged for{" "}
                  <strong>{selectedRole?.name}</strong> (
                  {activeUserCount === 0 ? "No employees assigned yet" : `Affects ${activeUserCount} active employees`})
                </span>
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

      {/* Unsaved Edits Switch Guard Modal */}
      {pendingSwitchRoleId &&
        createPortal(
          <div
            data-module="hr"
            data-attendance-theme="teal"
            role="dialog"
            aria-modal="true"
            aria-label="Unsaved permission changes"
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
            onClick={() => setPendingSwitchRoleId(null)}
          >
            <div
              className="w-full max-w-sm rounded-xl border border-hairline bg-surface p-5 space-y-4 text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-base font-semibold text-ink leading-[1.25]">Unsaved Changes</h2>
              <p className="text-ink-muted leading-[1.45]">
                You have {diffItems.length} unsaved module {diffItems.length === 1 ? "change" : "changes"} on{" "}
                <strong>{selectedRole?.name}</strong>.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-hairline-soft">
                <button
                  type="button"
                  onClick={() => setPendingSwitchRoleId(null)}
                  className="px-3 py-1.5 rounded-lg border border-hairline bg-surface text-ink cursor-pointer"
                >
                  Stay
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextId = pendingSwitchRoleId;
                    setPendingSwitchRoleId(null);
                    setSelectedRoleId(nextId);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-hairline bg-surface-1 text-ink cursor-pointer"
                >
                  Discard &amp; Switch
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    const nextId = pendingSwitchRoleId;
                    const ok = await handleSave();
                    if (ok) {
                      setPendingSwitchRoleId(null);
                      setSelectedRoleId(nextId);
                    }
                  }}
                  className="att-tx att-press px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  Save &amp; Switch
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
