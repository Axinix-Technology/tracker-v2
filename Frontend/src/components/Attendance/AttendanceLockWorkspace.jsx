import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  History,
  Lock,
  RefreshCw,
  Trash2,
  Unlock,
} from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import { getUserFriendlyError } from "../../utils/formatters";
import LockConfirmModal from "./LockConfirmModal";
import "../../styles/attendanceTheme.css";

const toId = (v) => (v && typeof v === "object" ? v.id ?? v._id : v);

const getEmpName = (u) =>
  u?.full_name ||
  `${u?.first_name || ""} ${u?.last_name || ""}`.trim() ||
  u?.username ||
  u?.email ||
  "Employee";

const monthRange = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    start: `${y}-${String(m).padStart(2, "0")}-01`,
    end: `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
  };
};

const addDaysStr = (ymd, delta) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
};

const HISTORY_KEY = "att_lock_export_history_v1";
const LAST_TARGET_KEY = "att_last_export_target_v1";

const loadHistory = () => {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export default function AttendanceLockWorkspace({ canManage = false }) {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const { isModuleEnabled } = useModuleAccess();
  const isPayrollLicensed = isModuleEnabled("payroll");

  const [periodMode, setPeriodMode] = useState("month"); // "month" | "custom"
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [customStart, setCustomStart] = useState(() => monthRange(defaultMonth).start);
  const [customEnd, setCustomEnd] = useState(() => monthRange(defaultMonth).end);
  const [deptFilter, setDeptFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");

  const [locks, setLocks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [branches, setBranches] = useState([]);
  const [attendances, setAttendances] = useState([]);
  const [pendingLeaves, setPendingLeaves] = useState([]);
  const [pendingRegs, setPendingRegs] = useState([]);
  const [otRequests, setOtRequests] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [confirmMode, setConfirmMode] = useState(null); // null | "lock" | "unlock"
  const [busy, setBusy] = useState(false);
  const [exportHistory, setExportHistory] = useState(loadHistory);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [exportTarget, setExportTarget] = useState(() => {
    try {
      return localStorage.getItem(LAST_TARGET_KEY) || "csv";
    } catch {
      return "csv";
    }
  });

  const activeRange = useMemo(() => {
    if (periodMode === "month") return monthRange(selectedMonth);
    return { start: customStart, end: customEnd };
  }, [periodMode, selectedMonth, customStart, customEnd]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [lockRes, empRes, deptRes, attRes, lvRes, regRes, otRes] = await Promise.all([
        axiosInstance.post("/populate/read/attendance_locks", {
          filter: { status: 1 },
          sort: { start_date: -1, id: -1 },
          limit: 100,
        }),
        axiosInstance.post("/populate/read/users", { limit: 300, filter: { is_active: true } }),
        axiosInstance.post("/populate/read/departments", { limit: 200 }),
        axiosInstance.post("/populate/read/attendances", {
          limit: 1000,
          filter: { date__gte: activeRange.start, date__lte: activeRange.end },
        }),
        axiosInstance.post("/populate/read/leaves", {
          limit: 500,
          filter: { status: "Pending" },
        }),
        axiosInstance.post("/populate/read/regularizations", {
          limit: 500,
          filter: { status: "Pending" },
        }),
        axiosInstance.post("/populate/read/overtime_requests", {
          limit: 500,
          filter: { date__gte: activeRange.start, date__lte: activeRange.end },
        }),
      ]);
      setLocks(lockRes.data?.data || []);
      setEmployees(empRes.data?.data || []);
      setDepartments(deptRes.data?.data || []);
      setAttendances(attRes.data?.data || []);
      setPendingLeaves(lvRes.data?.data || []);
      setPendingRegs(regRes.data?.data || []);
      setOtRequests(otRes.data?.data || []);
    } catch (err) {
      setLoadError(getUserFriendlyError(err, "Unable to verify attendance lock readiness."));
    } finally {
      setLoading(false);
    }

    try {
      const brRes = await axiosInstance.post("/populate/read/branches", { limit: 200 });
      setBranches(brRes.data?.data || []);
    } catch {
      setBranches([]);
    }
  }, [activeRange.start, activeRange.end]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const scopedEmployees = useMemo(() => {
    return employees.filter((e) => {
      const dId = toId(e.department) ? String(toId(e.department)) : "";
      const bId = toId(e.branch) ? String(toId(e.branch)) : "";
      if (deptFilter !== "all" && dId !== deptFilter) return false;
      if (branchFilter !== "all" && bId !== branchFilter) return false;
      return true;
    });
  }, [employees, deptFilter, branchFilter]);

  const scopedEmpIds = useMemo(
    () => new Set(scopedEmployees.map((e) => String(toId(e)))),
    [scopedEmployees]
  );

  // Exact lock & partial overlap detection
  const { exactLock, collidingLock, lockVersion } = useMemo(() => {
    const scopeDeptId = deptFilter === "all" ? null : Number(deptFilter);
    const matchingLocks = locks.filter((lk) => {
      const lkDept = toId(lk.department ?? lk.department_id);
      if (scopeDeptId === null) return lkDept === null || lkDept === undefined;
      return lkDept === null || lkDept === undefined || Number(lkDept) === scopeDeptId;
    });

    const exact = matchingLocks.find(
      (lk) =>
        lk.is_locked !== false &&
        lk.is_active !== false &&
        String(lk.start_date || "").slice(0, 10) === activeRange.start &&
        String(lk.end_date || "").slice(0, 10) === activeRange.end
    );

    const colliding = !exact
      ? matchingLocks.find((lk) => {
          if (lk.is_locked === false || lk.is_active === false) return false;
          const s = String(lk.start_date || "").slice(0, 10);
          const e = String(lk.end_date || "").slice(0, 10);
          return s && e && s <= activeRange.end && e >= activeRange.start;
        })
      : null;

    const sameRangeHistoryCount = locks.filter(
      (lk) =>
        String(lk.start_date || "").slice(0, 10) === activeRange.start &&
        String(lk.end_date || "").slice(0, 10) === activeRange.end
    ).length;

    return {
      exactLock: exact || null,
      collidingLock: colliding || null,
      lockVersion: Math.max(1, sameRangeHistoryCount),
    };
  }, [locks, deptFilter, activeRange.start, activeRange.end]);

  // Readiness blockers
  const blockers = useMemo(() => {
    const pendingLv = pendingLeaves.filter((l) => {
      const eId = String(toId(l.employeeId ?? l.employeeId_id) || "");
      if (!scopedEmpIds.has(eId)) return false;
      const s = String(l.startDate || "").slice(0, 10);
      const e = String(l.endDate || s).slice(0, 10);
      return s <= activeRange.end && e >= activeRange.start;
    }).length;

    const pendingReg = pendingRegs.filter((r) => {
      const eId = String(toId(r.employeeId ?? r.employeeId_id) || "");
      if (!scopedEmpIds.has(eId)) return false;
      const d = String(r.date || "").slice(0, 10);
      return d >= activeRange.start && d <= activeRange.end;
    }).length;

    const missingPunches = attendances.filter((a) => {
      const eId = String(toId(a.employee ?? a.employee_id) || "");
      if (!scopedEmpIds.has(eId)) return false;
      const ci = a.checkIn || a.check_in_at || a.check_in;
      const co = a.checkOut || a.check_out_at || a.check_out;
      return Boolean(ci && !co);
    }).length;

    const pendingOt = otRequests.filter((o) => {
      const eId = String(toId(o.employeeId ?? o.employeeId_id) || "");
      if (!scopedEmpIds.has(eId)) return false;
      return o.status === "Pending";
    }).length;

    return {
      pendingApprovals: pendingLv + pendingReg,
      missingPunches,
      pendingOt,
    };
  }, [pendingLeaves, pendingRegs, attendances, otRequests, scopedEmpIds, activeRange.start, activeRange.end]);

  const totalBlockers =
    blockers.pendingApprovals + blockers.missingPunches + blockers.pendingOt;

  // Period Summary Table rows
  const summaryRows = useMemo(() => {
    return scopedEmployees.map((emp) => {
      const empId = String(toId(emp));
      const empAtt = attendances.filter(
        (a) => String(toId(a.employee ?? a.employee_id) || "") === empId
      );
      let payableDays = 0;
      let lopDays = 0;
      let otHours = 0;
      let exceptions = 0;

      for (const a of empAtt) {
        const st = a.status || "Present";
        if (st === "Present" || st === "On Leave" || st === "Work From Home") {
          payableDays += 1;
        } else if (st === "Half Day") {
          payableDays += 0.5;
          lopDays += 0.5;
        } else if (st === "Absent") {
          lopDays += 1;
        }
        otHours += Number(a.overtimeHours ?? a.overtime_hours ?? 0);
        const ci = a.checkIn || a.check_in_at || a.check_in;
        const co = a.checkOut || a.check_out_at || a.check_out;
        if (ci && !co) exceptions += 1;
      }

      return {
        employeeId: empId,
        employeeName: getEmpName(emp),
        payableDays: Math.round(payableDays * 100) / 100,
        lopDays: Math.round(lopDays * 100) / 100,
        otHours: Math.round(otHours * 100) / 100,
        exceptions,
      };
    });
  }, [scopedEmployees, attendances]);

  // Export status / outdated check
  const periodExports = useMemo(
    () =>
      exportHistory.filter(
        (h) => h.start === activeRange.start && h.end === activeRange.end
      ),
    [exportHistory, activeRange.start, activeRange.end]
  );

  const latestExport = periodExports[0] || null;
  const isExportOutdated = Boolean(
    exactLock &&
      latestExport &&
      Number(latestExport.version || 0) < lockVersion
  );

  const scopeLabel = useMemo(() => {
    const parts = [];
    if (deptFilter === "all") parts.push("All Departments");
    else {
      const d = departments.find((x) => String(toId(x)) === deptFilter);
      parts.push(d?.name || `Department #${deptFilter}`);
    }
    if (branchFilter !== "all") {
      const b = branches.find((x) => String(toId(x)) === branchFilter);
      if (b) parts.push(b.name);
    }
    return parts.join(" · ");
  }, [deptFilter, branchFilter, departments, branches]);

  const handleLockConfirm = async (reason) => {
    setBusy(true);
    try {
      const payload = {
        start_date: activeRange.start,
        end_date: activeRange.end,
        reason,
      };
      if (deptFilter !== "all") payload.department_id = Number(deptFilter);
      await axiosInstance.post("/populate/create/attendance_locks", payload);
      toast.success("Attendance period locked.");
      setConfirmMode(null);
      await fetchAll();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to lock attendance period."));
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockConfirm = async (reason) => {
    if (!exactLock) return;
    setBusy(true);
    try {
      await axiosInstance.put(`/populate/update/attendance_locks/${exactLock.id ?? exactLock._id}`, {
        is_active: false,
        reason,
      });
      toast.success("Attendance period unlocked.");
      setConfirmMode(null);
      await fetchAll();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to unlock attendance period."));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLock = async (lk) => {
    setBusy(true);
    try {
      await axiosInstance.delete(`/populate/delete/attendance_locks/${lk.id ?? lk._id}`);
      toast.success("Lock record deleted.");
      await fetchAll();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to delete lock record."));
    } finally {
      setBusy(false);
    }
  };

  const handleSnapToNextUnlocked = () => {
    if (!collidingLock) return;
    const lockEnd = String(collidingLock.end_date || "").slice(0, 10);
    const nextStart = addDaysStr(lockEnd, 1);
    setPeriodMode("custom");
    setCustomStart(nextStart);
    setCustomEnd(activeRange.end >= nextStart ? activeRange.end : nextStart);
  };

  const handleExport = (targetMode = exportTarget) => {
    try {
      localStorage.setItem(LAST_TARGET_KEY, targetMode);
    } catch {
      // ignore storage error
    }
    setExportTarget(targetMode);

    const headers = ["Employee", "Payable Days", "LOP Days", "OT Hours", "Exceptions"];
    const lines = [
      headers.join(","),
      ...summaryRows.map((r) =>
        [
          `"${String(r.employeeName).replace(/"/g, '""')}"`,
          r.payableDays,
          r.lopDays,
          r.otHours,
          r.exceptions,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const verTag = exactLock ? `v${lockVersion}` : "draft";
    a.href = url;
    a.download = `attendance-payroll-${activeRange.start}-to-${activeRange.end}-${verTag}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    const entry = {
      id: Date.now(),
      start: activeRange.start,
      end: activeRange.end,
      scope: scopeLabel,
      version: exactLock ? lockVersion : 0,
      status: exactLock ? "Locked" : "Draft Preview",
      target: targetMode === "payroll" ? "UNIO Payroll CSV" : "Payroll CSV",
      exportedAt: new Date().toISOString(),
    };
    const nextHistory = [entry, ...exportHistory].slice(0, 20);
    setExportHistory(nextHistory);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
    } catch {
      // ignore
    }
    toast.success(
      exactLock
        ? `Exported locked payroll v${lockVersion}`
        : "Exported draft preview CSV"
    );
  };

  const canLockOrExport = !loading && !loadError && scopedEmployees.length > 0;

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5 pb-24"
    >
      <div className="max-w-6xl mx-auto space-y-4">
        <header className="space-y-1.5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs leading-[18px] text-ink-muted">
            <Link to="/attendance" className="hover:text-ink transition-colors">
              Attendance
            </Link>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">Attendance Lock &amp; Payroll</span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[22px] leading-[28px] font-semibold tracking-tight text-ink">
                Attendance Lock &amp; Payroll Export
              </h1>
              <p className="text-xs leading-[18px] text-ink-muted mt-0.5">
                Verify period readiness, freeze attendance edits, and export versioned payroll totals.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {exactLock ? (
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold"
                  style={
                    isExportOutdated
                      ? {
                          borderColor: "var(--att-warning)",
                          background: "var(--att-warning-soft)",
                          color: "var(--att-warning)",
                        }
                      : {
                          borderColor: "var(--att-primary-600)",
                          background: "var(--att-primary-50)",
                          color: "var(--att-primary-600)",
                        }
                  }
                >
                  <Lock size={12} />
                  {isExportOutdated
                    ? `Locked v${lockVersion} — Export Outdated`
                    : `Locked v${lockVersion} (Current)`}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-hairline bg-surface text-xs font-semibold text-ink-muted">
                  <Unlock size={12} />
                  Unlocked (Editable)
                </span>
              )}

              <button
                type="button"
                onClick={fetchAll}
                disabled={loading}
                aria-label="Refresh attendance lock workspace"
                className="p-2 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          </div>
        </header>

        {/* Period + Scope Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Period mode"
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value)}
              className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none"
            >
              <option value="month">Monthly Cycle</option>
              <option value="custom">Custom Range</option>
            </select>

            {periodMode === "month" ? (
              <input
                type="month"
                aria-label="Select month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
              />
            ) : (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Custom start date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
                />
                <span className="text-xs text-ink-muted">to</span>
                <input
                  type="date"
                  aria-label="Custom end date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
                />
              </div>
            )}

            <select
              aria-label="Filter by department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={toId(d)} value={String(toId(d))}>
                  {d.name}
                </option>
              ))}
            </select>

            {branches.length > 0 && (
              <select
                aria-label="Filter by branch"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={toId(b)} value={String(toId(b))}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-surface text-xs font-medium text-ink hover:bg-surface-1 cursor-pointer"
          >
            <History size={13} />
            Lock &amp; Export History ({locks.length})
            <ChevronDown size={13} className={historyOpen ? "rotate-180 transition-transform" : "transition-transform"} />
          </button>
        </div>

        {/* Range Conflict Banner */}
        {collidingLock && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs leading-[18px]"
            style={{
              borderColor: "var(--att-error)",
              background: "var(--att-error-soft)",
              color: "var(--att-error)",
            }}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0" />
              <span>
                Range partially overlaps an existing lock (
                <strong>
                  {String(collidingLock.start_date).slice(0, 10)} →{" "}
                  {String(collidingLock.end_date).slice(0, 10)}
                </strong>
                {collidingLock.reason ? ` · ${collidingLock.reason}` : ""}).
              </span>
            </div>
            <button
              type="button"
              onClick={handleSnapToNextUnlocked}
              className="px-3 py-1 rounded-lg bg-surface border border-hairline text-xs font-semibold text-ink cursor-pointer"
            >
              Snap to next unlocked range
            </button>
          </div>
        )}

        {/* Pre-Lock Readiness Strip */}
        {loadError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs"
            style={{
              borderColor: "var(--att-error)",
              background: "var(--att-error-soft)",
              color: "var(--att-error)",
            }}
          >
            <span>{loadError} Lock &amp; Export are disabled until readiness checks succeed.</span>
            <button
              type="button"
              onClick={fetchAll}
              className="px-3 py-1 rounded-lg bg-surface border border-hairline text-xs font-semibold text-ink cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : !loading && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-hairline bg-surface text-xs leading-[18px]">
            {totalBlockers === 0 ? (
              <div className="flex items-center gap-2" style={{ color: "var(--att-primary-600)" }}>
                <CheckCircle2 size={15} />
                <span className="font-semibold">All checks passed • Ready to lock</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-ink">Pre-Lock Readiness:</span>
                {blockers.pendingApprovals > 0 && (
                  <Link
                    to="/attendance/pending-approvals"
                    className="px-2.5 py-1 rounded-md border text-[11px] font-semibold"
                    style={{
                      borderColor: "var(--att-warning)",
                      background: "var(--att-warning-soft)",
                      color: "var(--att-warning)",
                    }}
                  >
                    {blockers.pendingApprovals} Pending Approvals →
                  </Link>
                )}
                {blockers.missingPunches > 0 && (
                  <Link
                    to="/hrms/daily-attendance"
                    className="px-2.5 py-1 rounded-md border text-[11px] font-semibold"
                    style={{
                      borderColor: "var(--att-warning)",
                      background: "var(--att-warning-soft)",
                      color: "var(--att-warning)",
                    }}
                  >
                    {blockers.missingPunches} Missing Punches →
                  </Link>
                )}
                {blockers.pendingOt > 0 && (
                  <Link
                    to="/attendance/pending-approvals"
                    className="px-2.5 py-1 rounded-md border text-[11px] font-semibold"
                    style={{
                      borderColor: "var(--att-warning)",
                      background: "var(--att-warning-soft)",
                      color: "var(--att-warning)",
                    }}
                  >
                    {blockers.pendingOt} Pending OT →
                  </Link>
                )}
              </div>
            )}
            <span className="text-[11px] leading-[16px] text-ink-muted tabular-nums">
              {scopedEmployees.length} employee(s) in scope
            </span>
          </div>
        )}

        {/* Collapsible Lock & Export History */}
        {historyOpen && (
          <div className="bg-surface border border-hairline rounded-xl p-4 space-y-3">
            <h2 className="text-xs leading-[18px] font-semibold text-ink uppercase tracking-wider">
              Lock Periods &amp; Export History
            </h2>
            {locks.length === 0 && periodExports.length === 0 ? (
              <p className="text-xs text-ink-muted">No lock or export records yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-ink-muted">Lock Records</div>
                  {locks.length === 0 ? (
                    <p className="text-ink-muted">No locks recorded.</p>
                  ) : (
                    locks.slice(0, 8).map((lk) => {
                      const lid = lk.id ?? lk._id;
                      const isLocked = lk.is_locked !== false && lk.is_active !== false;
                      return (
                        <div
                          key={lid}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-hairline bg-canvas"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-ink tabular-nums">
                              {String(lk.start_date).slice(0, 10)} → {String(lk.end_date).slice(0, 10)}
                            </div>
                            <div className="text-[11px] text-ink-muted truncate">
                              {lk.reason || "No reason"} · {isLocked ? "Locked" : "Unlocked"}
                            </div>
                          </div>
                          {canManage && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteLock(lk)}
                              aria-label={`Delete lock ${lid}`}
                              className="p-1 text-ink-muted hover:text-ink cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-ink-muted">Recent Exports</div>
                  {exportHistory.length === 0 ? (
                    <p className="text-ink-muted">No exports generated yet.</p>
                  ) : (
                    exportHistory.slice(0, 6).map((ex, idx) => (
                      <div
                        key={ex.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-hairline bg-canvas"
                      >
                        <div>
                          <div className="font-medium text-ink tabular-nums">
                            {ex.start} → {ex.end} ({ex.version ? `v${ex.version}` : "Draft"})
                          </div>
                          <div className="text-[11px] text-ink-muted">
                            {ex.target} · {String(ex.exportedAt).slice(0, 16).replace("T", " ")}
                          </div>
                        </div>
                        <span className="text-[10px] px-1.5 py-0.5 rounded border border-hairline text-ink-muted">
                          {idx === 0 ? "Current" : "Superseded"}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Period Summary Table */}
        <div className="bg-surface border border-hairline rounded-xl overflow-hidden shadow-xs">
          {loading ? (
            <div className="py-14 text-center text-xs text-ink-muted">
              Computing period payable totals…
            </div>
          ) : summaryRows.length === 0 ? (
            <div className="py-14 px-4 text-center space-y-2">
              <p className="text-sm leading-[20px] font-semibold text-ink">
                No employees in this scope
              </p>
              <p className="text-xs leading-[18px] text-ink-muted">
                Adjust your Department or Branch filter to review attendance totals.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs leading-[18px] text-ink">
                <thead className="bg-surface-1/60 border-b border-hairline text-[11px] leading-[16px] font-semibold text-ink-muted uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3">Employee</th>
                    <th className="px-4 py-3 text-right">Payable Days</th>
                    <th className="px-4 py-3 text-right">LOP Days</th>
                    <th className="px-4 py-3 text-right">OT Hours</th>
                    <th className="px-5 py-3 text-right">Exceptions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline-soft">
                  {summaryRows.map((r) => (
                    <tr key={r.employeeId} className="hover:bg-surface-1/40 transition-colors">
                      <td className="px-5 py-3 font-semibold text-ink">{r.employeeName}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.payableDays}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-muted">{r.lopDays}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-muted">{r.otHours}</td>
                      <td className="px-5 py-3 text-right tabular-nums">
                        {r.exceptions > 0 ? (
                          <span
                            className="px-2 py-0.5 rounded text-[11px] font-semibold"
                            style={{
                              background: "var(--att-warning-soft)",
                              color: "var(--att-warning)",
                            }}
                          >
                            {r.exceptions}
                          </span>
                        ) : (
                          <span className="text-ink-muted">0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[900] flex flex-wrap items-center gap-3 px-4 py-2.5 rounded-xl bg-surface border border-hairline shadow-xl text-xs">
        {latestExport && exactLock && (
          <button
            type="button"
            onClick={() => handleExport(exportTarget)}
            className="text-[11px] font-medium underline cursor-pointer text-ink-muted hover:text-ink"
          >
            Locked v{lockVersion} · Re-download
          </button>
        )}

        {canManage &&
          (exactLock ? (
            <button
              type="button"
              disabled={!canLockOrExport || busy}
              onClick={() => setConfirmMode("unlock")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-hairline bg-canvas text-xs font-semibold text-ink hover:bg-surface-1 cursor-pointer disabled:opacity-50"
            >
              <Unlock size={13} />
              Unlock Period
            </button>
          ) : (
            <button
              type="button"
              disabled={!canLockOrExport || Boolean(collidingLock) || busy}
              onClick={() => setConfirmMode("lock")}
              className="att-tx att-press inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              <Lock size={13} />
              {totalBlockers > 0 ? `Lock with ${totalBlockers} exception(s)…` : "Lock Period"}
            </button>
          ))}

        <div className="inline-flex items-center rounded-lg border border-hairline overflow-hidden">
          <button
            type="button"
            disabled={!canLockOrExport}
            onClick={() => handleExport(exportTarget)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-canvas text-xs font-semibold text-ink hover:bg-surface-1 cursor-pointer disabled:opacity-50"
          >
            <Download size={13} />
            {exactLock
              ? exportTarget === "payroll" && isPayrollLicensed
                ? "Sync to Payroll"
                : "Export Payroll CSV"
              : "Export Draft Preview"}
          </button>
          {isPayrollLicensed && (
            <select
              aria-label="Export target"
              value={exportTarget}
              onChange={(e) => setExportTarget(e.target.value)}
              className="px-2 py-2 bg-surface border-l border-hairline text-[11px] text-ink outline-none cursor-pointer"
            >
              <option value="csv">CSV</option>
              <option value="payroll">UNIO Payroll</option>
            </select>
          )}
        </div>
      </div>

      <LockConfirmModal
        open={Boolean(confirmMode)}
        mode={confirmMode || "lock"}
        periodLabel={`${activeRange.start} → ${activeRange.end}`}
        scopeLabel={scopeLabel}
        blockers={blockers}
        busy={busy}
        onConfirm={confirmMode === "unlock" ? handleUnlockConfirm : handleLockConfirm}
        onClose={() => setConfirmMode(null)}
      />
    </div>
  );
}
