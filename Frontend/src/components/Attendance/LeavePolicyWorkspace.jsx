import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { CalendarSync, ChevronRight, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { usePermissions } from "../../hooks/usePermissions";
import { getUserFriendlyError } from "../../utils/formatters";
import SlidingTabs from "../Common/SlidingTabs";
import LeavePolicyDrawer from "./LeavePolicyDrawer";
import LeaveTypeModal from "./LeaveTypeModal";
import LeaveRolloverModal from "./LeaveRolloverModal";
import "../../styles/attendanceTheme.css";

const fmtDate = (raw) => {
  if (!raw) return "—";
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime())
    ? "—"
    : dt.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
};

const fmtQuota = (val) => {
  if (val === null || val === undefined || val === "") return "Unlimited";
  const num = Number(val);
  if (Number.isNaN(num)) return "Unlimited";
  return num === 0 ? "None (0)" : `${num}d`;
};

const makeBlankPolicyDraft = (leaveTypes = []) => {
  const today = new Date().toISOString().slice(0, 10);
  const firstType = leaveTypes[0];
  return {
    id: null,
    name: "",
    description: "",
    effective_from: today,
    effective_to: "",
    version: 1,
    status: 1,
    sandwich_rule_enabled: false,
    applicable_roles: [],
    applicable_departments: [],
    applicable_designations: [],
    leaves_config: firstType
      ? [
          {
            leaveType: String(firstType.id ?? firstType._id),
            maxDaysPerYear:
              firstType.max_days_per_year !== undefined ? String(firstType.max_days_per_year) : "12",
            maxDaysPerMonth:
              firstType.max_days_per_month !== undefined ? String(firstType.max_days_per_month) : "2",
            carryForward: Boolean(firstType.carry_forward),
            carryForwardLimit: "",
            maxContinuousDays: "",
          },
        ]
      : [],
  };
};

export default function LeavePolicyWorkspace({ initialTab = "policies" }) {
  const { can, isSuperAdmin } = usePermissions();
  const canManagePolicies = Boolean(
    isSuperAdmin ||
      can("create", "leave_policies") ||
      can("update", "leave_policies") ||
      can("delete", "leave_policies")
  );
  const canManageTypes = Boolean(
    isSuperAdmin ||
      can("create", "leave_types") ||
      can("update", "leave_types") ||
      can("delete", "leave_types")
  );

  const [activeTab, setActiveTab] = useState(initialTab);
  const [policies, setPolicies] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [roles, setRoles] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [scopeFailed, setScopeFailed] = useState(false);

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Drawer & modal state (preserved across tab switches)
  const [policyDrawerOpen, setPolicyDrawerOpen] = useState(false);
  const [policyDraft, setPolicyDraft] = useState(null);
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState(null);
  const [quickTypeRowIdx, setQuickTypeRowIdx] = useState(null);
  const [rolloverOpen, setRolloverOpen] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [blockingWarning, setBlockingWarning] = useState("");

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setFetchError("");
    setBlockingWarning("");
    try {
      const [polRes, ltRes] = await Promise.all([
        axiosInstance.post("/populate/read/leave_policies", { limit: 200, sort: { created_at: -1 } }),
        axiosInstance.post("/populate/read/leave_types", { limit: 200, sort: { name: 1 } }),
      ]);
      setPolicies(polRes.data?.data || []);
      setLeaveTypes(ltRes.data?.data || []);
    } catch (err) {
      setFetchError(getUserFriendlyError(err, "Unable to load leave policies and types."));
    } finally {
      setLoading(false);
    }

    try {
      const [rRes, dRes, gRes] = await Promise.all([
        axiosInstance.post("/populate/read/roles", { limit: 200 }),
        axiosInstance.post("/populate/read/departments", { limit: 200 }),
        axiosInstance.post("/populate/read/designations", { limit: 200 }),
      ]);
      setRoles(rRes.data?.data || []);
      setDepartments(dRes.data?.data || []);
      setDesignations(gRes.data?.data || []);
      setScopeFailed(false);
    } catch {
      setScopeFailed(true);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const leaveTypeNameMap = useMemo(() => {
    const map = new Map();
    leaveTypes.forEach((lt) => {
      map.set(String(lt.id ?? lt._id), lt.name);
    });
    return map;
  }, [leaveTypes]);

  const filteredPolicies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return policies.filter((p) => {
      const active = Boolean(p.is_active ?? Number(p.status ?? 1) === 1);
      if (statusFilter === "active" && !active) return false;
      if (statusFilter === "inactive" && active) return false;
      if (q && !`${p.name || ""} ${p.description || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [policies, query, statusFilter]);

  const filteredTypes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return leaveTypes.filter((t) => {
      const active = Boolean(t.is_active ?? Number(t.status ?? 1) === 1);
      if (statusFilter === "active" && !active) return false;
      if (statusFilter === "inactive" && active) return false;
      if (q && !`${t.name || ""} ${t.description || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [leaveTypes, query, statusFilter]);

  const openNewPolicy = () => {
    setPolicyDraft(makeBlankPolicyDraft(leaveTypes));
    setPolicyDrawerOpen(true);
  };

  const openEditPolicy = (p) => {
    const cfg = Array.isArray(p.leaves_config) ? p.leaves_config : [];
    setPolicyDraft({
      id: p.id ?? p._id,
      name: p.name || "",
      description: p.description || "",
      effective_from: p.effective_from ? String(p.effective_from).slice(0, 10) : "",
      effective_to: p.effective_to ? String(p.effective_to).slice(0, 10) : "",
      version: p.version ?? 1,
      status: Number(p.status ?? 1) === 0 ? 0 : 1,
      sandwich_rule_enabled: Boolean(p.sandwich_rule_enabled),
      applicable_roles: Array.isArray(p.applicable_roles) ? p.applicable_roles : [],
      applicable_departments: Array.isArray(p.applicable_departments) ? p.applicable_departments : [],
      applicable_designations: Array.isArray(p.applicable_designations) ? p.applicable_designations : [],
      leaves_config: cfg.map((item) => {
        const rawLt = item.leaveType ?? item.leaveTypeId ?? item.leave_type_id ?? item.leave_type;
        const ltId = rawLt && typeof rawLt === "object" ? rawLt.id ?? rawLt._id : rawLt;
        const yr = item.maxDaysPerYear ?? item.max_days_per_year;
        const mo = item.maxDaysPerMonth ?? item.max_days_per_month;
        const cfLim = item.carryForwardLimit ?? item.carry_forward_limit;
        const maxCont = item.maxContinuousDays ?? item.max_continuous_days;
        return {
          leaveType: ltId !== null && ltId !== undefined ? String(ltId) : "",
          maxDaysPerYear: yr !== null && yr !== undefined ? String(yr) : "",
          maxDaysPerMonth: mo !== null && mo !== undefined ? String(mo) : "",
          carryForward: Boolean(item.carryForward ?? item.carry_forward),
          carryForwardLimit: cfLim !== null && cfLim !== undefined ? String(cfLim) : "",
          maxContinuousDays: maxCont !== null && maxCont !== undefined ? String(maxCont) : "",
        };
      }),
    });
    setPolicyDrawerOpen(true);
  };

  const findBlockingPolicies = (leaveType) => {
    const ltId = String(leaveType.id ?? leaveType._id);
    const ltName = (leaveType.name || "").trim().toLowerCase();
    return policies
      .filter((pol) => {
        const cfg = Array.isArray(pol.leaves_config) ? pol.leaves_config : [];
        return cfg.some((item) => {
          const rawLt = item.leaveType ?? item.leaveTypeId ?? item.leave_type_id ?? item.leave_type;
          const id = rawLt && typeof rawLt === "object" ? rawLt.id ?? rawLt._id : rawLt;
          const name = (item.leave_type_name ?? item.leaveName ?? item.name ?? "").trim().toLowerCase();
          return (id !== undefined && id !== null && String(id) === ltId) || (ltName && name === ltName);
        });
      })
      .map((pol) => pol.name);
  };

  const handleDeletePolicy = async (id) => {
    if (!canManagePolicies || deleting) return;
    setDeleting(true);
    try {
      await axiosInstance.delete(`/populate/delete/leave_policies/${id}`);
      toast.success("Leave policy removed");
      setConfirmDeleteId(null);
      await fetchAll();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to delete leave policy."));
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteLeaveType = async (lt) => {
    if (!canManageTypes || deleting) return;
    const blocking = findBlockingPolicies(lt);
    if (blocking.length > 0) {
      setConfirmDeleteId(null);
      setBlockingWarning(
        `Cannot delete "${lt.name}" because it is assigned in leave policy: ${blocking.join(", ")}. Remove it from those policies first.`
      );
      return;
    }

    setDeleting(true);
    setBlockingWarning("");
    try {
      await axiosInstance.delete(`/populate/delete/leave_types/${lt.id ?? lt._id}`);
      toast.success("Leave type removed");
      setConfirmDeleteId(null);
      await fetchAll();
    } catch (err) {
      const msg = getUserFriendlyError(err, "Unable to delete leave type.");
      setBlockingWarning(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const tabs = [
    { id: "policies", label: "Leave Policies", badge: policies.length },
    { id: "types", label: "Leave Types", badge: leaveTypes.length },
  ];

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5"
    >
      <div className="max-w-6xl mx-auto space-y-4">
        <header className="space-y-1.5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs leading-[18px] text-ink-muted">
            <Link to="/master-data/employees" className="hover:text-ink transition-colors">
              Master Data
            </Link>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">Leave Policies</span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[22px] leading-[28px] font-semibold tracking-tight text-ink">
                Leave Policies
              </h1>
              <p className="text-xs leading-[18px] text-ink-muted mt-0.5">
                Configure leave types, annual quotas, carry-forward caps, sandwich rules, and year-end rollover.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchAll}
                disabled={loading}
                aria-label="Refresh leave policies and types"
                className="p-2 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              </button>

              {canManagePolicies && (
                <button
                  type="button"
                  onClick={() => setRolloverOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-hairline bg-surface text-xs leading-[18px] font-medium text-ink hover:bg-surface-1 cursor-pointer"
                >
                  <CalendarSync size={14} aria-hidden="true" />
                  Year-End Rollover
                </button>
              )}

              {activeTab === "policies" && canManagePolicies && (
                <button
                  type="button"
                  onClick={openNewPolicy}
                  className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs leading-[18px] font-semibold cursor-pointer"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  <Plus size={14} aria-hidden="true" />
                  New Policy
                </button>
              )}

              {activeTab === "types" && canManageTypes && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingType(null);
                    setQuickTypeRowIdx(null);
                    setTypeModalOpen(true);
                  }}
                  className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs leading-[18px] font-semibold cursor-pointer"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  <Plus size={14} aria-hidden="true" />
                  New Leave Type
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Controls Bar: SlidingTabs + Status + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SlidingTabs
            tabs={tabs}
            value={activeTab}
            onChange={(tabId) => {
              setActiveTab(tabId);
              setConfirmDeleteId(null);
              setBlockingWarning("");
            }}
            ariaLabel="Leave configuration sections"
            size="sm"
          />

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-xs leading-[18px]">
              {[
                { id: "all", label: "All" },
                { id: "active", label: "Active" },
                { id: "inactive", label: "Inactive" },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    statusFilter === item.id
                      ? "font-semibold text-ink bg-surface border border-hairline"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search
                size={14}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={activeTab === "policies" ? "Search policies" : "Search leave types"}
                className="pl-8 pr-3 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none w-52"
              />
            </div>
          </div>
        </div>

        {blockingWarning && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs leading-[18px]"
            style={{
              borderColor: "var(--att-error)",
              background: "var(--att-error-soft)",
              color: "var(--att-error)",
            }}
          >
            <span>{blockingWarning}</span>
            <button
              type="button"
              onClick={() => setBlockingWarning("")}
              className="text-[11px] font-semibold underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main Table Surface */}
        <div className="bg-surface border border-hairline rounded-xl overflow-hidden shadow-xs">
          {loading ? (
            <div className="py-14 text-center text-xs leading-[18px] text-ink-muted">
              Loading leave configuration…
            </div>
          ) : fetchError ? (
            <div className="py-14 px-4 text-center space-y-2.5">
              <p className="text-sm leading-[20px] font-semibold text-ink">Unable to load leave configuration</p>
              <p className="text-xs leading-[18px] text-ink-muted max-w-md mx-auto">{fetchError}</p>
              <button
                type="button"
                onClick={fetchAll}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
              >
                Retry
              </button>
            </div>
          ) : activeTab === "policies" ? (
            filteredPolicies.length === 0 ? (
              <div className="py-14 px-4 text-center space-y-3">
                <p className="text-sm leading-[20px] font-semibold text-ink">
                  {policies.length === 0 ? "No leave policies yet" : "No policies match your filter"}
                </p>
                <p className="text-xs leading-[18px] text-ink-muted max-w-md mx-auto">
                  {policies.length === 0
                    ? "Create your first leave policy to define annual quotas, carry-forward caps, and sandwich rules."
                    : "Clear your search or switch status filter to All to see every leave policy."}
                </p>
                {policies.length === 0 && canManagePolicies && (
                  <button
                    type="button"
                    onClick={openNewPolicy}
                    className="att-tx att-press inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                  >
                    <Plus size={14} />
                    New Policy
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs leading-[18px] text-ink">
                  <thead className="bg-surface-1/60 border-b border-hairline text-[11px] leading-[16px] font-semibold text-ink-muted uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-3">Policy</th>
                      <th className="px-4 py-3">Quota & Carry-Forward</th>
                      <th className="px-4 py-3">Assigned Scope</th>
                      <th className="px-4 py-3">Effective</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-soft">
                    {filteredPolicies.map((p) => {
                      const pid = p.id ?? p._id;
                      const cfg = Array.isArray(p.leaves_config) ? p.leaves_config : [];
                      const isActive = Boolean(p.is_active ?? Number(p.status ?? 1) === 1);
                      const roleCount = Array.isArray(p.applicable_roles) ? p.applicable_roles.length : 0;
                      const deptCount = Array.isArray(p.applicable_departments) ? p.applicable_departments.length : 0;
                      const desgCount = Array.isArray(p.applicable_designations) ? p.applicable_designations.length : 0;
                      const totalScope = roleCount + deptCount + desgCount;

                      return (
                        <tr key={pid} className="hover:bg-surface-1/40 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-ink">{p.name}</span>
                              {p.sandwich_rule_enabled && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] leading-[14px] font-medium border border-hairline bg-canvas text-ink-muted">
                                  Sandwich On
                                </span>
                              )}
                            </div>
                            {p.description && (
                              <div className="text-[11px] leading-[16px] text-ink-muted mt-0.5 line-clamp-1">
                                {p.description}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            {cfg.length === 0 ? (
                              <span className="text-ink-muted">—</span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {cfg.slice(0, 3).map((item, i) => {
                                  const rawLt =
                                    item.leaveType ?? item.leaveTypeId ?? item.leave_type_id ?? item.leave_type;
                                  const ltId =
                                    rawLt && typeof rawLt === "object" ? rawLt.id ?? rawLt._id : rawLt;
                                  const ltName =
                                    item.leave_type_name ||
                                    item.leaveName ||
                                    leaveTypeNameMap.get(String(ltId)) ||
                                    `Type #${ltId}`;
                                  const yr = item.maxDaysPerYear ?? item.max_days_per_year;
                                  const cf = Boolean(item.carryForward ?? item.carry_forward);
                                  const cfLim = item.carryForwardLimit ?? item.carry_forward_limit;
                                  return (
                                    <span
                                      key={i}
                                      className="inline-flex items-center px-2 py-0.5 rounded-md border border-hairline bg-canvas text-[11px] leading-[16px] tabular-nums"
                                    >
                                      {ltName}: {fmtQuota(yr)}
                                      {cf ? ` · CF ${cfLim !== null && cfLim !== undefined && cfLim !== "" ? cfLim : "∞"}` : ""}
                                    </span>
                                  );
                                })}
                                {cfg.length > 3 && (
                                  <span className="text-[11px] leading-[16px] text-ink-muted self-center">
                                    +{cfg.length - 3} more
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-ink-muted tabular-nums">
                            {scopeFailed
                              ? "—"
                              : totalScope === 0
                              ? "All Employees"
                              : `${roleCount}R · ${deptCount}D · ${desgCount}G`}
                          </td>
                          <td className="px-4 py-3.5 text-ink-muted tabular-nums whitespace-nowrap">
                            {fmtDate(p.effective_from)}
                            {p.effective_to && ` – ${fmtDate(p.effective_to)}`}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center gap-1.5 text-xs text-ink">
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{
                                  background: isActive ? "var(--att-primary-600)" : "var(--att-border-strong)",
                                }}
                                aria-hidden="true"
                              />
                              {isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            {canManagePolicies ? (
                              confirmDeleteId === `pol-${pid}` ? (
                                <span className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={deleting}
                                    onClick={() => handleDeletePolicy(pid)}
                                    className="text-xs font-semibold cursor-pointer"
                                    style={{ color: "var(--att-error)" }}
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="text-xs text-ink-muted hover:text-ink cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => openEditPolicy(p)}
                                    className="text-xs font-medium cursor-pointer hover:underline underline-offset-4"
                                    style={{ color: "var(--att-primary-600)" }}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete ${p.name}`}
                                    onClick={() => setConfirmDeleteId(`pol-${pid}`)}
                                    className="text-ink-muted hover:text-ink cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </span>
                              )
                            ) : (
                              <span className="text-ink-muted">Read only</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : filteredTypes.length === 0 ? (
            <div className="py-14 px-4 text-center space-y-3">
              <p className="text-sm leading-[20px] font-semibold text-ink">
                {leaveTypes.length === 0 ? "No leave types yet" : "No leave types match your filter"}
              </p>
              <p className="text-xs leading-[18px] text-ink-muted max-w-md mx-auto">
                {leaveTypes.length === 0
                  ? "Create your first leave category (such as Casual Leave, Sick Leave, or Privilege Leave)."
                  : "Clear your search or switch status filter to All."}
              </p>
              {leaveTypes.length === 0 && canManageTypes && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingType(null);
                    setQuickTypeRowIdx(null);
                    setTypeModalOpen(true);
                  }}
                  className="att-tx att-press inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  <Plus size={14} />
                  New Leave Type
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs leading-[18px] text-ink">
                <thead className="bg-surface-1/60 border-b border-hairline text-[11px] leading-[16px] font-semibold text-ink-muted uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3">Leave Type</th>
                    <th className="px-4 py-3">Annual Quota</th>
                    <th className="px-4 py-3">Monthly Cap</th>
                    <th className="px-4 py-3">Carry-Forward</th>
                    <th className="px-4 py-3">Approval</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline-soft">
                  {filteredTypes.map((lt) => {
                    const tid = lt.id ?? lt._id;
                    const isActive = Boolean(lt.is_active ?? Number(lt.status ?? 1) === 1);
                    return (
                      <tr key={tid} className="hover:bg-surface-1/40 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-ink">{lt.name}</div>
                          {lt.description && (
                            <div className="text-[11px] leading-[16px] text-ink-muted mt-0.5 line-clamp-1">
                              {lt.description}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 tabular-nums text-ink-muted">
                          {fmtQuota(lt.max_days_per_year)}
                        </td>
                        <td className="px-4 py-3.5 tabular-nums text-ink-muted">
                          {fmtQuota(lt.max_days_per_month)}
                        </td>
                        <td className="px-4 py-3.5 text-ink-muted">
                          {lt.carry_forward ? "Allowed" : "Lapses"}
                        </td>
                        <td className="px-4 py-3.5 text-ink-muted">
                          {lt.requires_approval !== false ? "Manager" : "Auto"}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5 text-xs text-ink">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{
                                background: isActive ? "var(--att-primary-600)" : "var(--att-border-strong)",
                              }}
                              aria-hidden="true"
                            />
                            {isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {canManageTypes ? (
                            confirmDeleteId === `lt-${tid}` ? (
                              <span className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={deleting}
                                  onClick={() => handleDeleteLeaveType(lt)}
                                  className="text-xs font-semibold cursor-pointer"
                                  style={{ color: "var(--att-error)" }}
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-xs text-ink-muted hover:text-ink cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingType(lt);
                                    setQuickTypeRowIdx(null);
                                    setTypeModalOpen(true);
                                  }}
                                  className="text-xs font-medium cursor-pointer hover:underline underline-offset-4"
                                  style={{ color: "var(--att-primary-600)" }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${lt.name}`}
                                  onClick={() => setConfirmDeleteId(`lt-${tid}`)}
                                  className="text-ink-muted hover:text-ink cursor-pointer"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </span>
                            )
                          ) : (
                            <span className="text-ink-muted">Read only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <LeavePolicyDrawer
        open={policyDrawerOpen}
        draft={policyDraft}
        setDraft={setPolicyDraft}
        leaveTypes={leaveTypes}
        roles={roles}
        departments={departments}
        designations={designations}
        onClose={() => setPolicyDrawerOpen(false)}
        onSaved={fetchAll}
        onOpenQuickLeaveType={(rowIdx = null) => {
          setEditingType(null);
          setQuickTypeRowIdx(rowIdx);
          setTypeModalOpen(true);
        }}
      />

      <LeaveTypeModal
        open={typeModalOpen}
        initialType={editingType}
        onClose={() => setTypeModalOpen(false)}
        onSaved={async (savedType) => {
          await fetchAll();
          const newId = savedType?.id ?? savedType?._id;
          if (newId && policyDrawerOpen) {
            setPolicyDraft((prev) => {
              if (!prev) return prev;
              const list = Array.isArray(prev.leaves_config) ? [...prev.leaves_config] : [];
              if (quickTypeRowIdx !== null && list[quickTypeRowIdx]) {
                list[quickTypeRowIdx] = {
                  ...list[quickTypeRowIdx],
                  leaveType: String(newId),
                };
              } else {
                list.push({
                  leaveType: String(newId),
                  maxDaysPerYear:
                    savedType.max_days_per_year !== undefined ? String(savedType.max_days_per_year) : "12",
                  maxDaysPerMonth:
                    savedType.max_days_per_month !== undefined ? String(savedType.max_days_per_month) : "2",
                  carryForward: Boolean(savedType.carry_forward),
                  carryForwardLimit: "",
                  maxContinuousDays: "",
                });
              }
              return { ...prev, leaves_config: list };
            });
          }
          setQuickTypeRowIdx(null);
        }}
      />

      <LeaveRolloverModal open={rolloverOpen} onClose={() => setRolloverOpen(false)} />
    </div>
  );
}
