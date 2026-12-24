import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axiosInstance from "../../../api/axiosInstance";
import { entityFormPath } from "../../../utils/formRoutes";
import { leave_policiesConfig } from "../../../components/MasterData/configs/leave-policies";
import { usePermissions } from "../../../hooks/usePermissions";
import { getUserFriendlyError } from "../../../utils/formatters";
import "../../../styles/attendanceTheme.css";
import { ChevronRight, Plus, RefreshCw, Search, Trash2 } from "lucide-react";

const fmtDate = (raw) => {
  if (!raw) return "—";
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
  }
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? "—" : dt.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
};

const normalizeLeaveItems = (policy) => {
  const list = policy.leaves_config ?? policy.leaves ?? [];
  return Array.isArray(list) ? list : [];
};

export default function LeavePoliciesIndex() {
  const navigate = useNavigate();
  const { can, isSuperAdmin } = usePermissions();
  const canManage = Boolean(
    isSuperAdmin ||
      can("create", "leave_policies") ||
      can("update", "leave_policies") ||
      can("delete", "leave_policies")
  );
  const basePath = leave_policiesConfig.basePath;

  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "active" | "inactive"
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchPolicies = useCallback(async () => {
    setLoading(true);
    setFetchError("");
    try {
      const res = await axiosInstance.post("/populate/read/leave_policies", {
        limit: 200,
        sort: { created_at: -1 },
      });
      setPolicies(res.data?.data || []);
    } catch (err) {
      setFetchError(getUserFriendlyError(err, "Unable to load leave policies right now."));
      setPolicies([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPolicies();
  }, [fetchPolicies]);

  const handleDelete = async (policyId) => {
    if (!canManage || deleting) return;
    setDeleting(true);
    try {
      await axiosInstance.delete(`/populate/delete/leave_policies/${policyId}`);
      toast.success("Leave policy removed");
      setConfirmDeleteId(null);
      await fetchPolicies();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to delete leave policy"));
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return policies.filter((p) => {
      const active = Boolean(p.is_active ?? (Number(p.status ?? 1) === 1));
      if (statusFilter === "active" && !active) return false;
      if (statusFilter === "inactive" && active) return false;
      if (q && !`${p.name || ""} ${p.description || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [policies, query, statusFilter]);

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5"
    >
      <div className="max-w-5xl mx-auto space-y-5">
        <header className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-ink-muted">
            <span>Master Data</span>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">Leave policies</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[22px] font-semibold tracking-tight text-ink">Leave policies</h1>
              <p className="text-xs text-ink-muted mt-0.5">
                Define leave quotas, carry-forward rules, and effective dates.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchPolicies}
                disabled={loading}
                aria-label="Refresh leave policies"
                className="p-2 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              </button>
              {canManage && (
                <button
                  type="button"
                  onClick={() => navigate(entityFormPath(basePath))}
                  className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  <Plus size={14} aria-hidden="true" />
                  New policy
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Quiet Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 text-xs">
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
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search policies"
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-hairline bg-surface text-ink outline-none w-52"
            />
          </div>
        </div>

        {/* Single Clean Policy Table */}
        <div className="bg-surface border border-hairline rounded-xl overflow-hidden">
          {loading ? (
            <div className="py-16 text-center text-xs text-ink-muted">Loading leave policies…</div>
          ) : fetchError ? (
            <div className="py-14 px-4 text-center space-y-2.5">
              <p className="text-sm font-semibold text-ink">Unable to load leave policies</p>
              <p className="text-xs text-ink-muted max-w-md mx-auto">{fetchError}</p>
              <button
                type="button"
                onClick={fetchPolicies}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
              >
                Retry
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 px-4 text-center space-y-2">
              <p className="text-sm font-semibold text-ink">
                {policies.length === 0 ? "No leave policies yet" : "No policies match your filter"}
              </p>
              <p className="text-xs text-ink-muted max-w-md mx-auto">
                {policies.length === 0
                  ? "Create your first leave policy to define annual quotas and rules."
                  : "Clear your search or select All to see every leave policy."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-ink">
                <thead className="bg-surface-1/60 border-b border-hairline text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3">Policy</th>
                    <th className="px-4 py-3">Leave types</th>
                    <th className="px-4 py-3">Effective</th>
                    <th className="px-4 py-3">Version</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline-soft">
                  {filtered.map((p) => {
                    const pid = p.id ?? p._id;
                    const items = normalizeLeaveItems(p);
                    const isActive = Boolean(p.is_active ?? (Number(p.status ?? 1) === 1));
                    return (
                      <tr key={pid} className="hover:bg-surface-1/40 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-ink">{p.name}</div>
                          {p.description && (
                            <div className="text-[11px] text-ink-muted mt-0.5 line-clamp-1">{p.description}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-ink-muted tabular-nums">{items.length}</td>
                        <td className="px-4 py-3.5 text-ink-muted tabular-nums whitespace-nowrap">
                          {fmtDate(p.effective_from || p.effectiveFrom)}
                          {(p.effective_to || p.effectiveTo) && ` – ${fmtDate(p.effective_to || p.effectiveTo)}`}
                        </td>
                        <td className="px-4 py-3.5 text-ink-muted tabular-nums">v{p.version ?? 1}</td>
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
                          {canManage ? (
                            confirmDeleteId === pid ? (
                              <span className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={deleting}
                                  onClick={() => handleDelete(pid)}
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
                                  onClick={() => navigate(entityFormPath(basePath, pid))}
                                  className="text-xs font-medium cursor-pointer hover:underline underline-offset-4"
                                  style={{ color: "var(--att-primary-600)" }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${p.name}`}
                                  onClick={() => setConfirmDeleteId(pid)}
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
    </div>
  );
}
