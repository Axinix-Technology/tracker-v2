import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  RefreshCw,
  Search,
} from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { usePermissions } from "../../hooks/usePermissions";
import { getUserFriendlyError } from "../../utils/formatters";
import AttendanceRegisterDrawer from "./AttendanceRegisterDrawer";
import "../../styles/attendanceTheme.css";

const toId = (v) => (v && typeof v === "object" ? v.id ?? v._id : v);

const getEmpName = (u) =>
  u?.full_name ||
  `${u?.first_name || ""} ${u?.last_name || ""}`.trim() ||
  u?.username ||
  u?.email ||
  "Employee";

const fmtTime = (raw) => {
  if (!raw) return "—";
  const s = String(raw);
  if (/^\d{2}:\d{2}/.test(s)) return s.slice(0, 5);
  const dt = new Date(s);
  return Number.isNaN(dt.getTime())
    ? s.slice(0, 5)
    : dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
};

const addDaysStr = (ymd, delta) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
};

const PAGE_SIZE = 25;

export default function AttendanceRegisterWorkspace() {
  const todayStr = new Date().toISOString().slice(0, 10);
  const { can, isSuperAdmin } = usePermissions();
  const canEdit = Boolean(
    isSuperAdmin || can("update", "attendances") || can("create", "attendances")
  );

  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [branchFilter, setBranchFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [shiftFilter, setShiftFilter] = useState("all");
  const [chipFilter, setChipFilter] = useState("all"); // "all" | "missing" | "late" | "overtime" | "edited"
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const [attendances, setAttendances] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [locks, setLocks] = useState([]);

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkReason, setBulkReason] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerRowId, setDrawerRowId] = useState(null);

  const fetchMeta = useCallback(async () => {
    try {
      const [empRes, deptRes, shiftRes, lockRes] = await Promise.all([
        axiosInstance.post("/populate/read/users", { limit: 300 }),
        axiosInstance.post("/populate/read/departments", { limit: 200 }),
        axiosInstance.post("/populate/read/shifts", { limit: 100 }),
        axiosInstance.post("/populate/read/attendance_locks", { limit: 200 }),
      ]);
      setEmployees(empRes.data?.data || []);
      setDepartments(deptRes.data?.data || []);
      setShifts(shiftRes.data?.data || []);
      setLocks(lockRes.data?.data || []);
    } catch {
      // Non-fatal metadata fallback
    }
    try {
      const brRes = await axiosInstance.post("/populate/read/branches", { limit: 200 });
      setBranches(brRes.data?.data || []);
    } catch {
      setBranches([]);
    }
  }, []);

  const fetchAttendances = useCallback(async () => {
    setLoading(true);
    setFetchError("");
    try {
      const filter = {};
      if (fromDate) filter.date__gte = fromDate;
      if (toDate) filter.date__lte = toDate;
      const res = await axiosInstance.post("/populate/read/attendances", {
        limit: 500,
        filter,
        sort: { date: -1, id: -1 },
      });
      setAttendances(res.data?.data || []);
      setPage(1);
    } catch (err) {
      setFetchError(getUserFriendlyError(err, "Unable to load attendance register."));
      setAttendances([]);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    fetchMeta();
  }, [fetchMeta]);

  useEffect(() => {
    fetchAttendances();
  }, [fetchAttendances]);

  const empMap = useMemo(() => {
    const map = new Map();
    employees.forEach((e) => map.set(String(toId(e)), e));
    return map;
  }, [employees]);

  const deptNameMap = useMemo(() => {
    const map = new Map();
    departments.forEach((d) => map.set(String(toId(d)), d.name));
    return map;
  }, [departments]);

  const shiftMap = useMemo(() => {
    const map = new Map();
    shifts.forEach((s) => map.set(String(toId(s)), s));
    return map;
  }, [shifts]);

  const getLockForRow = useCallback(
    (dateStr, deptId) => {
      if (!dateStr) return null;
      return locks.find((lk) => {
        if (lk.is_locked === false || Number(lk.status ?? 1) !== 1) return false;
        const start = String(lk.start_date || lk.startDate || "").slice(0, 10);
        const end = String(lk.end_date || lk.endDate || "").slice(0, 10);
        if (!start || !end || dateStr < start || dateStr > end) return false;
        const lkDept = toId(lk.department ?? lk.department_id);
        if (lkDept && String(lkDept) !== String(deptId || "")) return false;
        return true;
      });
    },
    [locks]
  );

  const enrichedRows = useMemo(() => {
    return attendances.map((a) => {
      const empId = String(toId(a.employee ?? a.employee_id) || "");
      const empObj = empMap.get(empId) || (typeof a.employee === "object" ? a.employee : null);
      const employeeName = a.employeeName || (empObj ? getEmpName(empObj) : `Employee #${empId}`);
      const deptId = toId(empObj?.department) ? String(toId(empObj.department)) : "";
      const deptName =
        (typeof empObj?.department === "object" && empObj.department?.name) ||
        (deptId ? deptNameMap.get(deptId) : "") ||
        "—";
      const branchId = toId(empObj?.branch) ? String(toId(empObj.branch)) : "";
      const shiftId = toId(a.shift ?? a.shift_id) ? String(toId(a.shift ?? a.shift_id)) : "";
      const shiftObj = shiftMap.get(shiftId);
      const snap = a.rules_snapshot && typeof a.rules_snapshot === "object" ? a.rules_snapshot : {};

      const shiftStart = snap.shift_start ? String(snap.shift_start).slice(0, 5) : shiftObj?.start_time ? String(shiftObj.start_time).slice(0, 5) : "";
      const shiftEnd = snap.shift_end ? String(snap.shift_end).slice(0, 5) : shiftObj?.end_time ? String(shiftObj.end_time).slice(0, 5) : "";
      const isShiftOvernight = Boolean(shiftStart && shiftEnd && shiftEnd <= shiftStart);
      const shiftLabel = shiftObj?.name
        ? `${shiftObj.name}${shiftStart && shiftEnd ? ` (${shiftStart}–${shiftEnd}${isShiftOvernight ? " +1d" : ""})` : ""}`
        : shiftStart && shiftEnd
        ? `${shiftStart}–${shiftEnd}${isShiftOvernight ? " +1d" : ""}`
        : "Standard";

      const dateStr = String(a.date || "").slice(0, 10);
      const checkInRaw = a.checkIn || a.check_in_at || a.check_in;
      const checkOutRaw = a.checkOut || a.check_out_at || a.check_out;
      const punches = Array.isArray(a.punches) ? a.punches : [];
      const hasOpenPunch = punches.some((p) => p.is_open || !p.check_out);
      const isMissingPunch = Boolean((checkInRaw && !checkOutRaw) || hasOpenPunch);
      const isLate = Boolean(a.isLate || a.is_late);
      const overtimeHours = Number(a.overtimeHours ?? a.overtime_hours ?? 0);
      const workHours = Number(a.workHours ?? a.work_hours ?? 0);
      const breakMinutes = Number(a.breakMinutes ?? 0);
      const manualEdits = Array.isArray(snap.manual_edits) ? snap.manual_edits : [];
      const isEdited = manualEdits.length > 0;
      const isOvernightOut = Boolean(
        a.check_out_at &&
          dateStr &&
          String(a.check_out_at).slice(0, 10) > dateStr
      ) || isShiftOvernight;

      const lockObj = getLockForRow(dateStr, deptId);

      return {
        id: a.id ?? a._id,
        date: dateStr,
        employeeId: empId,
        employeeName,
        departmentId: deptId,
        departmentName: deptName,
        branchId,
        shiftId,
        shiftEnd,
        shiftLabel,
        checkInRaw,
        checkOutRaw,
        punches,
        breakMinutes,
        workHours,
        overtimeHours,
        status: a.status || "Present",
        isMissingPunch,
        isLate,
        isOvertime: overtimeHours > 0,
        isEdited,
        isOvernight: isOvernightOut,
        lateOffset: snap.late_offset_applied || null,
        rulesSnapshot: snap,
        isLocked: Boolean(lockObj),
        lockReason: lockObj?.reason || lockObj?.name || "",
      };
    });
  }, [attendances, empMap, deptNameMap, shiftMap, getLockForRow]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedRows.filter((r) => {
      if (branchFilter !== "all" && r.branchId !== branchFilter) return false;
      if (deptFilter !== "all" && r.departmentId !== deptFilter) return false;
      if (shiftFilter !== "all" && r.shiftId !== shiftFilter) return false;
      if (chipFilter === "missing" && !r.isMissingPunch) return false;
      if (chipFilter === "late" && !r.isLate) return false;
      if (chipFilter === "overtime" && !r.isOvertime) return false;
      if (chipFilter === "edited" && !r.isEdited) return false;
      if (q && !`${r.employeeName} ${r.departmentName} ${r.shiftLabel}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [enrichedRows, branchFilter, deptFilter, shiftFilter, chipFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = useMemo(
    () => filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredRows, page]
  );

  const exceptionRows = useMemo(
    () => filteredRows.filter((r) => r.isMissingPunch || r.isLate || r.isOvertime || r.isEdited),
    [filteredRows]
  );

  const drawerRow = useMemo(
    () => enrichedRows.find((r) => r.id === drawerRowId) || null,
    [enrichedRows, drawerRowId]
  );

  const currentExceptionIdx = useMemo(
    () => exceptionRows.findIndex((r) => r.id === drawerRowId),
    [exceptionRows, drawerRowId]
  );

  const handleBulkFillShiftEnd = async () => {
    if (!canEdit || selectedIds.length === 0 || bulkSaving) return;
    if (!bulkReason.trim()) {
      toast.error("Enter a shared reason for bulk regularization.");
      return;
    }
    setBulkSaving(true);
    let ok = 0;
    for (const id of selectedIds) {
      const row = enrichedRows.find((r) => r.id === id);
      if (!row || row.isLocked) continue;
      const targetOut = row.shiftEnd || "18:00";
      try {
        await axiosInstance.put(`/populate/update/attendances/${row.id}`, {
          manual_correction: true,
          correction_reason: bulkReason.trim(),
          corrected_check_in: row.checkInRaw ? fmtTime(row.checkInRaw) : "09:00",
          corrected_check_out: targetOut,
          status: "Present",
        });
        ok += 1;
      } catch {
        // continue
      }
    }
    setBulkSaving(false);
    if (ok > 0) {
      toast.success(`Regularized ${ok} attendance record(s)`);
      setSelectedIds([]);
      setBulkReason("");
      await fetchAttendances();
    } else {
      toast.error("Could not regularize selected records.");
    }
  };

  const clearFilters = () => {
    setBranchFilter("all");
    setDeptFilter("all");
    setShiftFilter("all");
    setChipFilter("all");
    setQuery("");
  };

  const hasActiveFilters =
    branchFilter !== "all" ||
    deptFilter !== "all" ||
    shiftFilter !== "all" ||
    chipFilter !== "all" ||
    query.trim() !== "";

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5 pb-20"
    >
      <div className="max-w-7xl mx-auto space-y-4">
        <header className="space-y-1.5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs leading-[18px] text-ink-muted">
            <Link to="/attendance" className="hover:text-ink transition-colors">
              Attendance
            </Link>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">Attendance Register</span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[22px] leading-[28px] font-semibold tracking-tight text-ink">
                Attendance Register
              </h1>
              <p className="text-xs leading-[18px] text-ink-muted mt-0.5">
                Audit daily punches, inspect raw vs. edited history, and correct unlocked exceptions.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchAttendances}
                disabled={loading}
                aria-label="Refresh attendance register"
                className="p-2 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              </button>
              <Link
                to="/attendance/locks"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-hairline bg-surface text-xs leading-[18px] font-medium text-ink hover:bg-surface-1"
              >
                <Lock size={12} />
                Payroll Locks
              </Link>
            </div>
          </div>
        </header>

        {/* Date Range + Dropdowns + Quick Exception Chips */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
              />
              <span className="text-xs text-ink-muted">to</span>
              <input
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
              />
              <div className="flex items-center gap-1 text-[11px] leading-[16px]">
                <button
                  type="button"
                  onClick={() => {
                    setFromDate(todayStr);
                    setToDate(todayStr);
                  }}
                  className="px-2 py-1 rounded border border-hairline bg-surface text-ink hover:bg-surface-1 cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFromDate(addDaysStr(todayStr, -6));
                    setToDate(todayStr);
                  }}
                  className="px-2 py-1 rounded border border-hairline bg-surface text-ink hover:bg-surface-1 cursor-pointer"
                >
                  Last 7d
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFromDate(`${todayStr.slice(0, 8)}01`);
                    setToDate(todayStr);
                  }}
                  className="px-2 py-1 rounded border border-hairline bg-surface text-ink hover:bg-surface-1 cursor-pointer"
                >
                  This Month
                </button>
              </div>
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
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search employee"
                className="pl-8 pr-3 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none w-52"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs leading-[18px]">
              {[
                { id: "all", label: "All Records" },
                { id: "missing", label: "Missing Punch" },
                { id: "late", label: "Late" },
                { id: "overtime", label: "Overtime" },
                { id: "edited", label: "Edited" },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setChipFilter(c.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md border cursor-pointer ${
                    chipFilter === c.id
                      ? "font-semibold border-current bg-surface"
                      : "border-hairline bg-surface text-ink-muted hover:text-ink"
                  }`}
                  style={chipFilter === c.id ? { color: "var(--att-primary-600)" } : undefined}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {branches.length > 0 && (
                <select
                  aria-label="Filter by branch"
                  value={branchFilter}
                  onChange={(e) => {
                    setBranchFilter(e.target.value);
                    setPage(1);
                  }}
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

              {departments.length > 0 && (
                <select
                  aria-label="Filter by department"
                  value={deptFilter}
                  onChange={(e) => {
                    setDeptFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none"
                >
                  <option value="all">All Departments</option>
                  {departments.map((d) => (
                    <option key={toId(d)} value={String(toId(d))}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}

              {shifts.length > 0 && (
                <select
                  aria-label="Filter by shift"
                  value={shiftFilter}
                  onChange={(e) => {
                    setShiftFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none"
                >
                  <option value="all">All Shifts</option>
                  {shifts.map((s) => (
                    <option key={toId(s)} value={String(toId(s))}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>

        {/* Register Table */}
        <div className="bg-surface border border-hairline rounded-xl overflow-hidden shadow-xs">
          {loading ? (
            <div className="py-14 text-center text-xs leading-[18px] text-ink-muted">
              Loading daily attendance register…
            </div>
          ) : fetchError ? (
            <div className="py-14 px-4 text-center space-y-2.5">
              <p className="text-sm leading-[20px] font-semibold text-ink">
                Unable to load attendance register
              </p>
              <p className="text-xs leading-[18px] text-ink-muted max-w-md mx-auto">{fetchError}</p>
              <button
                type="button"
                onClick={fetchAttendances}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
              >
                Retry
              </button>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="py-14 px-4 text-center space-y-3">
              <p className="text-sm leading-[20px] font-semibold text-ink">
                {enrichedRows.length === 0
                  ? "No attendance records for this period"
                  : "No rows match your filters"}
              </p>
              <p className="text-xs leading-[18px] text-ink-muted max-w-md mx-auto">
                {enrichedRows.length === 0
                  ? "Try expanding the date range (e.g., Last 7d or This Month)."
                  : "Clear your active filters or search query to see all records."}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-3.5 py-1.5 rounded-lg border border-hairline bg-canvas text-xs font-semibold text-ink hover:bg-surface-1 cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs leading-[18px] text-ink">
                  <thead className="bg-surface-1/60 border-b border-hairline text-[11px] leading-[16px] font-semibold text-ink-muted uppercase tracking-wider">
                    <tr>
                      {canEdit && <th className="px-3 py-3 w-8"></th>}
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Shift Date</th>
                      <th className="px-4 py-3">Shift</th>
                      <th className="px-4 py-3">First In / Last Out</th>
                      <th className="px-4 py-3 text-right">Breaks</th>
                      <th className="px-4 py-3 text-right">Worked</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-soft">
                    {pagedRows.map((r) => {
                      const checked = selectedIds.includes(r.id);
                      return (
                        <tr
                          key={r.id}
                          onClick={() => {
                            setDrawerRowId(r.id);
                            setDrawerOpen(true);
                          }}
                          className="hover:bg-surface-1/40 transition-colors cursor-pointer"
                        >
                          {canEdit && (
                            <td
                              className="px-3 py-3"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (r.isLocked) return;
                                setSelectedIds((prev) =>
                                  prev.includes(r.id)
                                    ? prev.filter((x) => x !== r.id)
                                    : [...prev, r.id]
                                );
                              }}
                            >
                              <input
                                type="checkbox"
                                disabled={r.isLocked}
                                checked={checked}
                                onChange={() => {}}
                                aria-label={`Select ${r.employeeName} on ${r.date}`}
                                className="cursor-pointer disabled:opacity-40"
                              />
                            </td>
                          )}
                          <td className="px-4 py-3">
                            <div className="font-semibold text-ink">{r.employeeName}</div>
                            <div className="text-[11px] leading-[16px] text-ink-muted">
                              {r.departmentName}
                            </div>
                          </td>
                          <td className="px-4 py-3 tabular-nums whitespace-nowrap">{r.date}</td>
                          <td className="px-4 py-3 text-ink-muted">{r.shiftLabel}</td>
                          <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                            <span>{fmtTime(r.checkInRaw)}</span>
                            <span className="mx-1 text-ink-muted">→</span>
                            <span>
                              {fmtTime(r.checkOutRaw)}
                              {r.checkOutRaw && r.isOvernight && (
                                <span className="ml-1 text-[10px] px-1 py-0.5 rounded border border-hairline text-ink-muted">
                                  +1d
                                </span>
                              )}
                            </span>
                            {r.punches.length > 1 && (
                              <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded border border-hairline text-ink-muted">
                                +{r.punches.length} punches
                              </span>
                            )}
                            {r.isMissingPunch && (
                              <span
                                className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded border"
                                style={{
                                  borderColor: "var(--att-warning)",
                                  color: "var(--att-warning)",
                                }}
                              >
                                Missing Punch
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                            {r.breakMinutes > 0 ? `${r.breakMinutes}m` : "—"}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            <span className="font-semibold">{r.workHours}h</span>
                            {r.overtimeHours > 0 && (
                              <span
                                className="ml-1 text-[10px] font-medium"
                                style={{ color: "var(--att-primary-600)" }}
                              >
                                +{r.overtimeHours}h OT
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-medium">{r.status}</span>
                              {r.isLate && (
                                <span
                                  className="px-1.5 py-0.5 rounded text-[10px] leading-[14px] border"
                                  style={{
                                    borderColor: "var(--att-warning)",
                                    color: "var(--att-warning)",
                                  }}
                                >
                                  Late
                                </span>
                              )}
                              {r.lateOffset?.mode === "permission" && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] leading-[14px] border border-hairline text-ink-muted">
                                  Perm Offset
                                </span>
                              )}
                              {r.lateOffset?.mode === "lop_half_day" && (
                                <span
                                  className="px-1.5 py-0.5 rounded text-[10px] leading-[14px] border"
                                  style={{
                                    borderColor: "var(--att-error)",
                                    color: "var(--att-error)",
                                  }}
                                >
                                  LOP Penalty
                                </span>
                              )}
                              {r.isEdited && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] leading-[14px] border border-hairline bg-canvas text-ink-muted">
                                  Edited
                                </span>
                              )}
                              {r.isLocked && (
                                <span
                                  title={r.lockReason || "Locked by Payroll"}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] leading-[14px] border border-hairline text-ink-muted"
                                >
                                  <Lock size={10} />
                                  Locked
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            className="px-4 py-3 text-right whitespace-nowrap"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDrawerRowId(r.id);
                              setDrawerOpen(true);
                            }}
                          >
                            <button
                              type="button"
                              className="text-xs font-medium hover:underline underline-offset-4 cursor-pointer"
                              style={{ color: "var(--att-primary-600)" }}
                            >
                              {r.isLocked || !canEdit ? "View" : "Edit"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Bar */}
              <div className="flex items-center justify-between px-4 py-2.5 border-t border-hairline text-xs text-ink-muted tabular-nums">
                <span>
                  Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filteredRows.length)} of{" "}
                  {filteredRows.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded border border-hairline bg-canvas disabled:opacity-40 cursor-pointer"
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <span className="px-2">
                    Page {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded border border-hairline bg-canvas disabled:opacity-40 cursor-pointer"
                    aria-label="Next page"
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Sticky Bulk Regularize Bar */}
      {canEdit && selectedIds.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[900] flex flex-wrap items-center gap-2.5 px-4 py-2.5 rounded-xl bg-surface border border-hairline shadow-xl text-xs">
          <span className="font-semibold text-ink tabular-nums">
            {selectedIds.length} selected
          </span>
          <input
            type="text"
            value={bulkReason}
            onChange={(e) => setBulkReason(e.target.value)}
            placeholder="Shared correction reason..."
            className="px-2.5 py-1.5 rounded-lg border border-hairline bg-canvas text-ink outline-none w-52"
          />
          <button
            type="button"
            disabled={bulkSaving || !bulkReason.trim()}
            onClick={handleBulkFillShiftEnd}
            className="att-tx att-press px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            {bulkSaving ? "Applying…" : `Fill Shift End (${selectedIds.length})`}
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="text-ink-muted hover:text-ink cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      <AttendanceRegisterDrawer
        open={drawerOpen}
        row={drawerRow}
        isLocked={Boolean(drawerRow?.isLocked)}
        lockReason={drawerRow?.lockReason || ""}
        canEdit={canEdit}
        hasPrevException={currentExceptionIdx > 0}
        hasNextException={currentExceptionIdx >= 0 && currentExceptionIdx < exceptionRows.length - 1}
        onPrevException={() => {
          if (currentExceptionIdx > 0) {
            setDrawerRowId(exceptionRows[currentExceptionIdx - 1].id);
          }
        }}
        onNextException={() => {
          if (currentExceptionIdx >= 0 && currentExceptionIdx < exceptionRows.length - 1) {
            setDrawerRowId(exceptionRows[currentExceptionIdx + 1].id);
          }
        }}
        onClose={() => setDrawerOpen(false)}
        onSaved={fetchAttendances}
      />
    </div>
  );
}
