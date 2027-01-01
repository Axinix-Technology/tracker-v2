import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Search,
} from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import { getUserFriendlyError } from "../../utils/formatters";
import AuditDiffDrawer from "./AuditDiffDrawer";
import "../../styles/attendanceTheme.css";

const addDaysStr = (ymd, delta) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
};

const daysBetween = (a, b) => {
  if (!a || !b) return 0;
  return Math.round((new Date(b) - new Date(a)) / 86400000);
};

const fmtEntity = (raw) =>
  String(raw || "record")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

const fmtTimestamp = (raw) => {
  if (!raw) return "—";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return String(raw).slice(0, 16);
  return dt.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
};

const summarizeChanges = (entry) => {
  if (entry.description) return entry.description;
  const ch = entry.changes;
  if (!ch || typeof ch !== "object") return `${fmtEntity(entry.action)} ${fmtEntity(entry.entity)}`;
  if (ch.before && ch.after && typeof ch.before === "object" && typeof ch.after === "object") {
    const diffs = Object.keys(ch.after)
      .filter((k) => JSON.stringify(ch.before[k]) !== JSON.stringify(ch.after[k]))
      .slice(0, 2)
      .map((k) => `${k}: ${ch.before[k] ?? "—"} → ${ch.after[k] ?? "—"}`);
    if (diffs.length > 0) return diffs.join(" · ");
  }
  const keys = Object.keys(ch).slice(0, 3);
  return keys.length > 0 ? `Updated: ${keys.join(", ")}` : `${fmtEntity(entry.action)} ${fmtEntity(entry.entity)}`;
};

export default function AuditLogWorkspace({ initialModule = "all" }) {
  const { tenantSlug } = useParams();
  const tenantPrefix = tenantSlug ? `/${tenantSlug}` : "";
  const todayStr = new Date().toISOString().slice(0, 10);
  const { isModuleEnabled, isHydrated } = useModuleAccess();

  const licensedModules = useMemo(() => {
    const all = [
      { id: "all", label: "All Modules" },
      { id: "attendance", label: "Attendance", key: "attendance" },
      { id: "projects", label: "Projects", key: "projects" },
      { id: "crm", label: "CRM", key: "crm" },
      { id: "payroll", label: "Payroll", key: "payroll" },
      { id: "tickets", label: "Support / Tickets", key: "tickets" },
      { id: "users", label: "Users & Access", key: null },
    ];
    return all.filter((m) => !m.key || !isHydrated || isModuleEnabled(m.key));
  }, [isHydrated, isModuleEnabled]);

  const [fromDate, setFromDate] = useState(() => addDaysStr(todayStr, -6));
  const [toDate, setToDate] = useState(todayStr);
  const [moduleFilter, setModuleFilter] = useState(initialModule || "all");
  const [actionFilter, setActionFilter] = useState("all");
  const [manualOnly, setManualOnly] = useState(true);
  const [query, setQuery] = useState("");

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [expandedBatchIds, setExpandedBatchIds] = useState({});

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setFetchError("");
    try {
      const filter = {};
      if (fromDate) filter.created_at__gte = `${fromDate}T00:00:00`;
      if (toDate) filter.created_at__lte = `${toDate}T23:59:59`;
      const res = await axiosInstance.post("/populate/read/audit_logs", {
        limit: 400,
        filter,
        sort: { created_at: -1, id: -1 },
      });
      setLogs(res.data?.data || []);
    } catch (err) {
      setFetchError(getUserFriendlyError(err, "Unable to load audit logs."));
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const enrichedLogs = useMemo(() => {
    return logs.map((l) => {
      const actorLabel = l.user_name || (l.user ? `User #${l.user}` : "System Job");
      const actionRaw = String(l.action || l.method || "").toLowerCase();
      const actionLabel = fmtEntity(actionRaw || "event");
      const entityLabel = fmtEntity(l.entity);
      const summary = summarizeChanges(l);
      const mod = String(l.module || "").toLowerCase();
      const reason =
        (l.changes && typeof l.changes === "object" && (l.changes.reason || l.changes.correction_reason)) ||
        l.details ||
        "";

      return {
        ...l,
        actorLabel,
        actionRaw,
        actionLabel,
        entityLabel,
        moduleNorm: mod,
        summary,
        reason: typeof reason === "string" ? reason : "",
        timestampLabel: fmtTimestamp(l.created_at),
      };
    });
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedLogs.filter((l) => {
      if (manualOnly && (l.actionRaw === "read" || l.actionRaw === "get")) return false;
      if (moduleFilter !== "all") {
        const modMatch =
          l.moduleNorm === moduleFilter ||
          (moduleFilter === "attendance" &&
            ["attendance", "leave", "holiday", "shift", "regularization", "permission", "overtime"].some(
              (k) => String(l.entity || "").toLowerCase().includes(k) || l.moduleNorm.includes(k)
            ));
        if (!modMatch) return false;
      }
      if (actionFilter !== "all" && !l.actionRaw.includes(actionFilter)) return false;
      if (
        q &&
        !`${l.actorLabel} ${l.entityLabel} ${l.entity_id || ""} ${l.summary} ${l.reason}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [enrichedLogs, manualOnly, moduleFilter, actionFilter, query]);

  // Collapse identical bulk runs (same actor + action + entity + minute with >= 3 rows)
  const displayItems = useMemo(() => {
    const items = [];
    let i = 0;
    while (i < filteredLogs.length) {
      const cur = filteredLogs[i];
      const curMin = String(cur.created_at || "").slice(0, 16);
      const group = [cur];
      let j = i + 1;
      while (j < filteredLogs.length) {
        const nxt = filteredLogs[j];
        const nxtMin = String(nxt.created_at || "").slice(0, 16);
        if (
          nxt.actorLabel === cur.actorLabel &&
          nxt.actionRaw === cur.actionRaw &&
          nxt.entity === cur.entity &&
          nxtMin === curMin
        ) {
          group.push(nxt);
          j += 1;
        } else {
          break;
        }
      }
      if (group.length >= 3) {
        items.push({
          isBatch: true,
          batchId: `batch-${cur.id}`,
          lead: cur,
          rows: group,
        });
      } else {
        group.forEach((r) => items.push({ isBatch: false, row: r }));
      }
      i = j;
    }
    return items;
  }, [filteredLogs]);

  const selectedIndex = useMemo(
    () => filteredLogs.findIndex((r) => r.id === selectedId),
    [filteredLogs, selectedId]
  );

  const selectedEntry = selectedIndex >= 0 ? filteredLogs[selectedIndex] : null;
  const wideRangeDays = daysBetween(fromDate, toDate);

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5"
    >
      <div className="max-w-6xl mx-auto space-y-4">
        <header className="space-y-1.5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs leading-[18px] text-ink-muted">
            <Link to={`${tenantPrefix}/settings/general`} className="hover:text-ink transition-colors">
              Settings
            </Link>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">Audit Log</span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[22px] leading-[28px] font-semibold tracking-tight text-ink">
                Audit Log
              </h1>
              <p className="text-xs leading-[18px] text-ink-muted mt-0.5">
                Read-only change history across punches, policies, leave balances, approvals, and payroll locks.
              </p>
            </div>

            <button
              type="button"
              onClick={fetchLogs}
              disabled={loading}
              aria-label="Refresh audit log"
              className="p-2 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </header>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Audit from date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
            />
            <span className="text-xs text-ink-muted">to</span>
            <input
              type="date"
              aria-label="Audit to date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
            />

            <select
              aria-label="Filter by module"
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none"
            >
              {licensedModules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by action"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none"
            >
              <option value="all">All Actions</option>
              <option value="create">Create</option>
              <option value="update">Update</option>
              <option value="delete">Delete</option>
              <option value="export">Export</option>
            </select>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-hairline bg-surface text-xs text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={manualOnly}
                onChange={(e) => setManualOnly(e.target.checked)}
              />
              <span>Mutations only</span>
            </label>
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
              placeholder="Search actor, record, reason"
              className="pl-8 pr-3 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none w-56"
            />
          </div>
        </div>

        {wideRangeDays > 90 && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-xl border text-xs"
            style={{
              borderColor: "var(--att-warning)",
              background: "var(--att-warning-soft)",
              color: "var(--att-warning)",
            }}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle size={14} />
              <span>Date range exceeds 90 days ({wideRangeDays} days). Narrowing improves speed.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setFromDate(addDaysStr(todayStr, -6));
                setToDate(todayStr);
              }}
              className="underline font-semibold cursor-pointer text-ink"
            >
              Switch to Last 7 days
            </button>
          </div>
        )}

        {/* Read-Only Audit Table */}
        <div className="bg-surface border border-hairline rounded-xl overflow-hidden shadow-xs">
          {loading ? (
            <div className="py-14 text-center text-xs text-ink-muted">
              Loading audit trail…
            </div>
          ) : fetchError ? (
            <div className="py-14 px-4 text-center space-y-2.5">
              <p className="text-sm font-semibold text-ink">Unable to load audit log</p>
              <p className="text-xs text-ink-muted max-w-md mx-auto">{fetchError}</p>
              <button
                type="button"
                onClick={() => {
                  setFromDate(addDaysStr(todayStr, -6));
                  setToDate(todayStr);
                  fetchLogs();
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
              >
                Switch to Last 7 days &amp; Retry
              </button>
            </div>
          ) : displayItems.length === 0 ? (
            <div className="py-14 px-4 text-center space-y-2">
              <p className="text-sm font-semibold text-ink">No matching changes</p>
              <p className="text-xs text-ink-muted">
                No audit events match your current date range and filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs leading-[18px] text-ink">
                <thead className="bg-surface-1/60 border-b border-hairline text-[11px] leading-[16px] font-semibold text-ink-muted uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target Record</th>
                    <th className="px-4 py-3">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline-soft">
                  {displayItems.map((item) => {
                    if (item.isBatch) {
                      const expanded = Boolean(expandedBatchIds[item.batchId]);
                      const lead = item.lead;
                      return (
                        <>
                          <tr
                            key={item.batchId}
                            onClick={() =>
                              setExpandedBatchIds((prev) => ({
                                ...prev,
                                [item.batchId]: !prev[item.batchId],
                              }))
                            }
                            className="bg-canvas/40 hover:bg-surface-1/40 cursor-pointer"
                          >
                            <td className="px-4 py-3 tabular-nums whitespace-nowrap text-ink-muted">
                              {lead.timestampLabel}
                            </td>
                            <td className="px-4 py-3 font-medium">{lead.actorLabel}</td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-0.5 rounded border border-hairline bg-surface text-[11px]">
                                Bulk {lead.actionLabel}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-ink-muted">{lead.entityLabel}</td>
                            <td className="px-4 py-3 font-medium flex items-center justify-between gap-2">
                              <span>
                                {lead.actionLabel} {lead.entityLabel} · {item.rows.length} records
                              </span>
                              <ChevronDown
                                size={13}
                                className={expanded ? "rotate-180 transition-transform" : "transition-transform"}
                              />
                            </td>
                          </tr>
                          {expanded &&
                            item.rows.map((r) => (
                              <tr
                                key={r.id}
                                onClick={() => {
                                  setSelectedId(r.id);
                                  setDrawerOpen(true);
                                }}
                                className="hover:bg-surface-1/40 cursor-pointer"
                              >
                                <td className="px-4 py-2.5 pl-8 tabular-nums text-ink-muted">
                                  {r.timestampLabel}
                                </td>
                                <td className="px-4 py-2.5 text-ink-muted">{r.actorLabel}</td>
                                <td className="px-4 py-2.5">{r.actionLabel}</td>
                                <td className="px-4 py-2.5 tabular-nums">
                                  {r.entityLabel} {r.entity_id ? `#${r.entity_id}` : ""}
                                </td>
                                <td className="px-4 py-2.5">
                                  <div>{r.summary}</div>
                                  {r.reason && (
                                    <div className="text-[11px] text-ink-muted mt-0.5">
                                      Reason: {r.reason}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                        </>
                      );
                    }

                    const r = item.row;
                    return (
                      <tr
                        key={r.id}
                        onClick={() => {
                          setSelectedId(r.id);
                          setDrawerOpen(true);
                        }}
                        className="hover:bg-surface-1/40 transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3 tabular-nums whitespace-nowrap text-ink-muted">
                          {r.timestampLabel}
                        </td>
                        <td className="px-4 py-3 font-medium text-ink">{r.actorLabel}</td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded border border-hairline bg-canvas text-[11px]">
                            {r.actionLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-ink-muted">
                          {r.entityLabel} {r.entity_id ? `#${r.entity_id}` : ""}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-ink">{r.summary}</div>
                          {r.reason && (
                            <div className="text-[11px] leading-[16px] text-ink-muted mt-0.5">
                              Reason: {r.reason}
                            </div>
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

      <AuditDiffDrawer
        open={drawerOpen}
        entry={selectedEntry}
        hasPrev={selectedIndex > 0}
        hasNext={selectedIndex >= 0 && selectedIndex < filteredLogs.length - 1}
        onPrev={() => {
          if (selectedIndex > 0) setSelectedId(filteredLogs[selectedIndex - 1].id);
        }}
        onNext={() => {
          if (selectedIndex >= 0 && selectedIndex < filteredLogs.length - 1) {
            setSelectedId(filteredLogs[selectedIndex + 1].id);
          }
        }}
        onFilterByActor={(actor) => setQuery(actor)}
        onFilterByTarget={(targetId) => setQuery(targetId)}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
