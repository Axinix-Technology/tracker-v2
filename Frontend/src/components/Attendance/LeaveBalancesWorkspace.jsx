import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CalendarSync,
  ChevronRight,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { usePermissions } from "../../hooks/usePermissions";
import { getUserFriendlyError } from "../../utils/formatters";
import AdjustBalanceModal from "./AdjustBalanceModal";
import LeaveLedgerDrawer from "./LeaveLedgerDrawer";
import LeaveRolloverModal from "./LeaveRolloverModal";
import "../../styles/attendanceTheme.css";

const toId = (v) => (v && typeof v === "object" ? v.id ?? v._id : v);

const getEmpName = (u) =>
  u?.full_name ||
  `${u?.first_name || ""} ${u?.last_name || ""}`.trim() ||
  u?.username ||
  u?.email ||
  `Employee #${u?.id ?? ""}`;

const resolvePolicyQuota = (emp, lt, policies) => {
  const ltId = String(toId(lt));
  const ltName = (lt?.name || "").trim().toLowerCase();
  const roleId = toId(emp?.role);
  const deptId = toId(emp?.department);
  const desgId = toId(emp?.designation);

  let bestScore = -1;
  let bestQuota = Number(lt?.max_days_per_year ?? 0);

  for (const pol of policies) {
    if (Number(pol.status ?? 1) !== 1 || pol.is_active === false) continue;
    const roles = (pol.applicable_roles || []).map((x) => String(toId(x)));
    const depts = (pol.applicable_departments || []).map((x) => String(toId(x)));
    const desgs = (pol.applicable_designations || []).map((x) => String(toId(x)));

    if (roles.length > 0 && (!roleId || !roles.includes(String(roleId)))) continue;
    if (depts.length > 0 && (!deptId || !depts.includes(String(deptId)))) continue;
    if (desgs.length > 0 && (!desgId || !desgs.includes(String(desgId)))) continue;

    const cfg = Array.isArray(pol.leaves_config) ? pol.leaves_config : [];
    const entry = cfg.find((c) => {
      const cid = toId(c.leaveType ?? c.leaveTypeId ?? c.leave_type_id ?? c.leave_type);
      const cname = (c.leave_type_name ?? c.leaveName ?? c.name ?? "").trim().toLowerCase();
      return (cid !== undefined && cid !== null && String(cid) === ltId) || (ltName && cname === ltName);
    });
    if (!entry) continue;

    const score = (desgs.length ? 4 : 0) + (roles.length ? 2 : 0) + (depts.length ? 1 : 0);
    if (score >= bestScore) {
      bestScore = score;
      const rawQ = entry.maxDaysPerYear ?? entry.max_days_per_year;
      bestQuota = rawQ !== null && rawQ !== undefined && rawQ !== "" ? Number(rawQ) : Number(lt?.max_days_per_year ?? 0);
    }
  }
  return Math.round(bestQuota * 100) / 100;
};

export default function LeaveBalancesWorkspace() {
  const currentYear = new Date().getFullYear();
  const { can, isSuperAdmin } = usePermissions();
  const canAdjust = Boolean(
    isSuperAdmin || can("create", "leave_transactions") || can("update", "leave_transactions")
  );

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [leaveTypeFilter, setLeaveTypeFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [query, setQuery] = useState("");
  const [alertDismissed, setAlertDismissed] = useState(false);

  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [leaves, setLeaves] = useState([]);

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  const [selectedKeys, setSelectedKeys] = useState([]);
  const [adjustTargets, setAdjustTargets] = useState([]);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [rolloverOpen, setRolloverOpen] = useState(false);

  const [drawerKey, setDrawerKey] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTimeline, setDrawerTimeline] = useState([]);
  const [loadingDrawer, setLoadingDrawer] = useState(false);
  const [drawerError, setDrawerError] = useState("");

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setFetchError("");
    try {
      const [empRes, deptRes, ltRes, polRes, txRes, lvRes] = await Promise.all([
        axiosInstance.post("/populate/read/users", { limit: 300, filter: { is_active: true } }),
        axiosInstance.post("/populate/read/departments", { limit: 200 }),
        axiosInstance.post("/populate/read/leave_types", { limit: 100 }),
        axiosInstance.post("/populate/read/leave_policies", { limit: 100 }),
        axiosInstance.post("/populate/read/leave_transactions", { limit: 1000, sort: { created_at: -1 } }),
        axiosInstance.post("/populate/read/leaves", { limit: 1000, sort: { startDate: -1 } }),
      ]);
      setEmployees(empRes.data?.data || []);
      setDepartments(deptRes.data?.data || []);
      setLeaveTypes((ltRes.data?.data || []).filter((t) => Number(t.status ?? 1) === 1));
      setPolicies((polRes.data?.data || []).filter((p) => Number(p.status ?? 1) === 1));
      setTransactions(txRes.data?.data || []);
      setLeaves(lvRes.data?.data || []);
    } catch (err) {
      setFetchError(getUserFriendlyError(err, "Unable to load leave balances."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const deptNameMap = useMemo(() => {
    const map = new Map();
    departments.forEach((d) => map.set(String(toId(d)), d.name));
    return map;
  }, [departments]);

  const rows = useMemo(() => {
    const yearStr = String(selectedYear);
    const out = [];

    for (const emp of employees) {
      const empId = toId(emp);
      const empName = getEmpName(emp);
      const deptId = toId(emp?.department);
      const deptName =
        (typeof emp?.department === "object" && emp.department?.name) ||
        (deptId ? deptNameMap.get(String(deptId)) : "") ||
        "—";

      for (const lt of leaveTypes) {
        const ltId = toId(lt);
        if (/unpaid|lop/i.test(lt.name || "")) continue;

        const baseAccrued = resolvePolicyQuota(emp, lt, policies);

        let opening = 0;
        let extraCredit = 0;
        let extraDebit = 0;
        for (const tx of transactions) {
          const txEmpId = toId(tx.employeeId ?? tx.employeeId_id);
          const txLtId = toId(tx.leaveTypeId ?? tx.leaveTypeId_id);
          if (String(txEmpId) !== String(empId)) continue;
          if (String(txLtId) !== String(ltId)) continue;
          const txDate = String(tx.created_at || "").slice(0, 4);
          if (txDate && txDate !== yearStr) continue;
          const q = Number(tx.quantity || 0);
          if (tx.type === "carry_forward") opening += q;
          else if (tx.type === "credit" || tx.type === "adjustment_credit") extraCredit += q;
          else if (tx.type === "debit" || tx.type === "adjustment_debit") extraDebit += q;
        }

        let usedLeave = 0;
        let pendingLeave = 0;
        let sandwichDays = 0;
        for (const lv of leaves) {
          const lvEmpId = toId(lv.employeeId ?? lv.employeeId_id);
          const lvLtId = toId(lv.leaveTypeId ?? lv.leaveTypeId_id);
          if (String(lvEmpId) !== String(empId)) continue;
          if (String(lvLtId) !== String(ltId)) continue;
          const lvYear = String(lv.startDate || "").slice(0, 4);
          if (lvYear && lvYear !== yearStr) continue;
          const days = Number(lv.totalDays || 0);
          if (lv.status === "Approved") {
            usedLeave += days;
            sandwichDays += Number(lv.sandwichDays || 0);
          } else if (lv.status === "Pending") {
            pendingLeave += days;
          }
        }

        const openingRounded = Math.round(opening * 100) / 100;
        const accruedRounded = Math.round((baseAccrued + extraCredit) * 100) / 100;
        const usedRounded = Math.round((usedLeave + extraDebit) * 100) / 100;
        const pendingRounded = Math.round(pendingLeave * 100) / 100;
        const available =
          Math.round((openingRounded + accruedRounded - usedRounded - pendingRounded) * 100) / 100;

        out.push({
          key: `${empId}::${ltId}`,
          year: selectedYear,
          employeeId: empId,
          employeeName: empName,
          departmentId: deptId ? String(deptId) : "",
          departmentName: deptName,
          leaveTypeId: ltId,
          leaveTypeName: lt.name,
          opening: openingRounded,
          accrued: accruedRounded,
          used: usedRounded,
          pending: pendingRounded,
          available,
          sandwichDays: Math.round(sandwichDays * 100) / 100,
          isNegative: available < 0,
          isOverPending: pendingRounded > 0 && pendingRounded > openingRounded + accruedRounded - usedRounded,
        });
      }
    }
    return out;
  }, [employees, leaveTypes, policies, transactions, leaves, selectedYear, deptNameMap]);

  const issueCount = useMemo(
    () => rows.filter((r) => r.isNegative || r.isOverPending).length,
    [rows]
  );

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (leaveTypeFilter !== "all" && String(r.leaveTypeId) !== leaveTypeFilter) return false;
      if (deptFilter !== "all" && r.departmentId !== deptFilter) return false;
      if (onlyIssues && !r.isNegative && !r.isOverPending) return false;
      if (q && !`${r.employeeName} ${r.leaveTypeName} ${r.departmentName}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rows, leaveTypeFilter, deptFilter, onlyIssues, query]);

  const loadDrawerTimeline = useCallback(async (row) => {
    setLoadingDrawer(true);
    setDrawerError("");
    try {
      const yearStr = String(row.year);
      const [txRes, lvRes] = await Promise.all([
        axiosInstance.post("/populate/read/leave_transactions", {
          limit: 200,
          filter: { employeeId: row.employeeId, leaveTypeId: row.leaveTypeId },
          sort: { created_at: -1 },
        }),
        axiosInstance.post("/populate/read/leaves", {
          limit: 200,
          filter: { employeeId: row.employeeId, leaveTypeId: row.leaveTypeId },
          sort: { startDate: -1 },
        }),
      ]);

      const txEvents = (txRes.data?.data || [])
        .filter((t) => String(t.created_at || "").slice(0, 4) === yearStr)
        .map((t) => {
          const isCredit =
            t.type === "credit" || t.type === "adjustment_credit" || t.type === "carry_forward";
          return {
            id: `tx-${t.id}`,
            date: t.created_at,
            label:
              t.type === "carry_forward"
                ? "Carry-Forward Rollover"
                : t.type === "adjustment_credit"
                ? "Manual Credit"
                : t.type === "adjustment_debit"
                ? "Manual Debit"
                : isCredit
                ? "Credit"
                : "Debit",
            note: t.description || "",
            signedQty: isCredit ? Number(t.quantity || 0) : -Number(t.quantity || 0),
            sandwichDays: 0,
            statusBadge: null,
          };
        });

      const lvEvents = (lvRes.data?.data || [])
        .filter((l) => String(l.startDate || "").slice(0, 4) === yearStr)
        .map((l) => ({
          id: `lv-${l.id}`,
          date: l.startDate,
          label: `Leave (${String(l.startDate).slice(0, 10)}${
            l.endDate && l.endDate !== l.startDate ? ` → ${String(l.endDate).slice(0, 10)}` : ""
          })`,
          note: l.reason || "",
          signedQty: -Number(l.totalDays || 0),
          sandwichDays: Number(l.sandwichDays || 0),
          statusBadge: l.status,
        }));

      const merged = [...txEvents, ...lvEvents].sort(
        (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
      );
      setDrawerTimeline(merged);
    } catch (err) {
      setDrawerError(getUserFriendlyError(err, "Failed to load ledger timeline."));
    } finally {
      setLoadingDrawer(false);
    }
  }, []);

  const drawerRow = useMemo(
    () => (drawerKey ? rows.find((r) => r.key === drawerKey) || null : null),
    [drawerKey, rows]
  );

  const openLedgerDrawer = (row) => {
    setDrawerKey(row.key);
    setDrawerOpen(true);
    loadDrawerTimeline(row);
  };

  const toggleSelect = (key) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const selectedTargets = useMemo(
    () => rows.filter((r) => selectedKeys.includes(r.key)),
    [rows, selectedKeys]
  );

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5 pb-20"
    >
      <div className="max-w-6xl mx-auto space-y-4">
        <header className="space-y-1.5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs leading-[18px] text-ink-muted">
            <Link to="/master-data/employees" className="hover:text-ink transition-colors">
              Master Data
            </Link>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">Leave Balances</span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[22px] leading-[28px] font-semibold tracking-tight text-ink">
                Leave Balances
              </h1>
              <p className="text-xs leading-[18px] text-ink-muted mt-0.5">
                Audit employee leave entitlements, inspect ledger trails, and apply traceable adjustments.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchAll}
                disabled={loading}
                aria-label="Refresh leave balances"
                className="p-2 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              </button>
              {canAdjust && (
                <button
                  type="button"
                  onClick={() => setRolloverOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-hairline bg-surface text-xs leading-[18px] font-medium text-ink hover:bg-surface-1 cursor-pointer"
                >
                  <CalendarSync size={14} aria-hidden="true" />
                  Year-End Rollover
                </button>
              )}
              <Link
                to="/master-data/leave-policies"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-hairline bg-surface text-xs leading-[18px] font-medium text-ink hover:bg-surface-1"
              >
                Leave Policies
              </Link>
            </div>
          </div>
        </header>

        {/* Empty org / no Leave Policy state */}
        {!loading && !fetchError && policies.length === 0 ? (
          <div className="bg-surface border border-hairline rounded-xl py-14 px-4 text-center space-y-3">
            <p className="text-sm leading-[20px] font-semibold text-ink">
              No leave policies configured yet
            </p>
            <p className="text-xs leading-[18px] text-ink-muted max-w-md mx-auto">
              Set up at least one active Leave Policy so employee opening, accrued, and available balances can be calculated.
            </p>
            <Link
              to="/master-data/leave-policies"
              className="att-tx att-press inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              Set up Leave Policy →
            </Link>
          </div>
        ) : (
          <>
            {/* Dismissible Negative / Over-Pending Alert Strip */}
            {!loading && issueCount > 0 && !alertDismissed && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border text-xs leading-[18px]"
                style={{
                  borderColor: "var(--att-warning)",
                  background: "var(--att-warning-soft)",
                  color: "var(--att-warning)",
                }}
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>
                    <strong className="font-semibold">{issueCount}</strong> balance row(s) have negative or over-pending balances.
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setOnlyIssues((v) => !v)}
                    className="font-semibold underline cursor-pointer"
                  >
                    {onlyIssues ? "Show All" : "Filter Issues"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertDismissed(true)}
                    className="text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Filter Bar + Formula Hint */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Select balance year"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="px-3 py-1.5 text-xs leading-[18px] font-semibold rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
                >
                  {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by leave type"
                  value={leaveTypeFilter}
                  onChange={(e) => setLeaveTypeFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none"
                >
                  <option value="all">All Leave Types</option>
                  {leaveTypes.map((lt) => (
                    <option key={toId(lt)} value={String(toId(lt))}>
                      {lt.name}
                    </option>
                  ))}
                </select>

                {departments.length > 0 && (
                  <select
                    aria-label="Filter by department"
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none"
                  >
                    <option value="all">All Departments</option>
                    {departments.map((d) => (
                      <option key={toId(d)} value={String(toId(d))}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setOnlyIssues((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg border text-xs leading-[18px] font-medium cursor-pointer ${
                    onlyIssues
                      ? "border-current bg-surface font-semibold"
                      : "border-hairline bg-surface text-ink-muted hover:text-ink"
                  }`}
                  style={onlyIssues ? { color: "var(--att-warning)" } : undefined}
                >
                  Negative / Over-Pending
                </button>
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
                  placeholder="Search employee or type"
                  className="pl-8 pr-3 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none w-52"
                />
              </div>
            </div>

            <div className="text-[11px] leading-[16px] text-ink-muted">
              Formula: <span className="font-medium text-ink">Available = Opening + Accrued − Used − Pending</span>
            </div>

            {/* Balance Grid */}
            <div className="bg-surface border border-hairline rounded-xl overflow-hidden shadow-xs">
              {loading ? (
                <div className="py-14 text-center text-xs leading-[18px] text-ink-muted">
                  Calculating employee leave balances…
                </div>
              ) : fetchError ? (
                <div className="py-14 px-4 text-center space-y-2.5">
                  <p className="text-sm leading-[20px] font-semibold text-ink">Unable to load leave balances</p>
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
              ) : filteredRows.length === 0 ? (
                <div className="py-14 px-4 text-center space-y-2">
                  <p className="text-sm leading-[20px] font-semibold text-ink">No matching balances</p>
                  <p className="text-xs leading-[18px] text-ink-muted">
                    Clear your search or filters to view all employee leave balances.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs leading-[18px] text-ink">
                    <thead className="bg-surface-1/60 border-b border-hairline text-[11px] leading-[16px] font-semibold text-ink-muted uppercase tracking-wider">
                      <tr>
                        {canAdjust && <th className="px-3 py-3 w-8"></th>}
                        <th className="px-4 py-3">Employee</th>
                        <th className="px-4 py-3">Leave Type</th>
                        <th className="px-4 py-3 text-right">Opening</th>
                        <th className="px-4 py-3 text-right">Accrued</th>
                        <th className="px-4 py-3 text-right">Used</th>
                        <th className="px-4 py-3 text-right">Pending</th>
                        <th className="px-4 py-3 text-right">Available</th>
                        {canAdjust && <th className="px-4 py-3 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline-soft">
                      {filteredRows.map((r) => {
                        const checked = selectedKeys.includes(r.key);
                        return (
                          <tr
                            key={r.key}
                            onClick={() => openLedgerDrawer(r)}
                            className="hover:bg-surface-1/40 transition-colors cursor-pointer"
                          >
                            {canAdjust && (
                              <td
                                className="px-3 py-3"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSelect(r.key);
                                }}
                              >
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${r.employeeName} ${r.leaveTypeName}`}
                                  checked={checked}
                                  onChange={() => {}}
                                  className="cursor-pointer"
                                />
                              </td>
                            )}
                            <td className="px-4 py-3">
                              <div className="font-semibold text-ink">{r.employeeName}</div>
                              <div className="text-[11px] leading-[16px] text-ink-muted">{r.departmentName}</div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="font-medium text-ink">{r.leaveTypeName}</span>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-ink-muted">{r.opening}</td>
                            <td className="px-4 py-3 text-right tabular-nums text-ink-muted">{r.accrued}</td>
                            <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                              <span>{r.used}</span>
                              {r.sandwichDays > 0 && (
                                <span
                                  className="ml-1.5 px-1 py-0.5 rounded text-[10px] leading-[14px] border"
                                  style={{
                                    borderColor: "var(--att-warning)",
                                    color: "var(--att-warning)",
                                  }}
                                >
                                  +{r.sandwichDays} SW
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {r.isOverPending ? (
                                <span
                                  className="px-1.5 py-0.5 rounded text-[11px] font-semibold"
                                  style={{
                                    background: "var(--att-warning-soft)",
                                    color: "var(--att-warning)",
                                  }}
                                >
                                  {r.pending}
                                </span>
                              ) : (
                                <span className="text-ink-muted">{r.pending}</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {r.isNegative ? (
                                <span
                                  className="px-2 py-0.5 rounded-md text-[11px] font-semibold"
                                  style={{
                                    background: "var(--att-error-soft)",
                                    color: "var(--att-error)",
                                  }}
                                >
                                  {r.available} d
                                </span>
                              ) : (
                                <span className="font-semibold text-ink">{r.available} d</span>
                              )}
                            </td>
                            {canAdjust && (
                              <td
                                className="px-4 py-3 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAdjustTargets([r]);
                                    setAdjustOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-medium hover:underline underline-offset-4 cursor-pointer"
                                  style={{ color: "var(--att-primary-600)" }}
                                >
                                  <SlidersHorizontal size={12} />
                                  Adjust
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Sticky Bulk Action Bar */}
      {canAdjust && selectedTargets.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[900] flex items-center gap-3 px-4 py-2.5 rounded-xl bg-surface border border-hairline shadow-xl text-xs">
          <span className="font-semibold text-ink tabular-nums">
            {selectedTargets.length} selected
          </span>
          <button
            type="button"
            onClick={() => {
              setAdjustTargets(selectedTargets);
              setAdjustOpen(true);
            }}
            className="att-tx att-press px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Adjust Selected ({selectedTargets.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedKeys([])}
            className="text-ink-muted hover:text-ink cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      <LeaveLedgerDrawer
        open={drawerOpen}
        row={drawerRow}
        timeline={drawerTimeline}
        loadingTimeline={loadingDrawer}
        timelineError={drawerError}
        onRetryTimeline={() => drawerRow && loadDrawerTimeline(drawerRow)}
        onOpenAdjust={(row) => {
          setAdjustTargets([row]);
          setAdjustOpen(true);
        }}
        onClose={() => setDrawerOpen(false)}
      />

      <AdjustBalanceModal
        open={adjustOpen}
        targets={adjustTargets}
        onClose={() => setAdjustOpen(false)}
        onSaved={async () => {
          setSelectedKeys([]);
          await fetchAll();
          if (drawerOpen && drawerRow) {
            await loadDrawerTimeline(drawerRow);
          }
        }}
      />

      <LeaveRolloverModal open={rolloverOpen} onClose={() => setRolloverOpen(false)} />
    </div>
  );
}
