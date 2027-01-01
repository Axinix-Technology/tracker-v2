import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axiosInstance from "../../../api/axiosInstance";
import TableGenerator from "../../../components/Common/TableGenerator";
import FormDraftBanner from "../../../components/Forms/FormDraftBanner";
import BulkShiftAssignModal from "../../../components/Attendance/BulkShiftAssignModal.jsx";
import { employeesConfig } from "../../../components/MasterData/configs/employees";
import { useModuleAccess } from "../../../hooks/useModuleAccess";
import { entityFormPath } from "../../../utils/formRoutes";
import { getUserFriendlyError } from "../../../utils/formatters";
import "../../../styles/attendanceTheme.css";
import { AlertTriangle, Network, Plus, Users, X } from "lucide-react";

const normalizeId = (val) => {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "object") return String(val._id ?? val.id ?? "");
  return String(val);
};

const toLocalYMD = (d = new Date()) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const Employees = () => {
  const navigate = useNavigate();
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");

  const [rawEmployees, setRawEmployees] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [shiftAssignments, setShiftAssignments] = useState([]);
  const [attendancePolicies, setAttendancePolicies] = useState([]);
  const [policyAssignments, setPolicyAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showGapsOnly, setShowGapsOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [showBulkShiftModal, setShowBulkShiftModal] = useState(false);
  const [isAssigningBulk, setIsAssigningBulk] = useState(false);
  const [bulkAssignError, setBulkAssignError] = useState("");

  // 1-step inline Shift / Policy assignment modal (Portal)
  const [inlineSetupTarget, setInlineSetupTarget] = useState(null);
  const [inlineShiftId, setInlineShiftId] = useState("");
  const [inlinePolicyId, setInlinePolicyId] = useState("");
  const [isSavingInline, setIsSavingInline] = useState(false);

  const todayKey = useMemo(() => toLocalYMD(new Date()), []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const empReq = axiosInstance
        .post("/populate/read/employees", {
          populate: ["basicInfo", "professionalInfo", "department", "designation", "role", "branch", "reporting_manager"],
          limit: 1000,
        })
        .then((r) => r.data);

      if (!isAttendanceLicensed) {
        const empRes = await empReq;
        setRawEmployees(empRes?.data || []);
        setShifts([]);
        setShiftAssignments([]);
        setAttendancePolicies([]);
        setPolicyAssignments([]);
        return;
      }

      const [empRes, shiftRes, assignRes, polRes, polAssignRes] = await Promise.all([
        empReq,
        axiosInstance
          .post("/populate/read/shifts", { filter: { is_active: true, status: 1 }, limit: 100 })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/shift_assignments", { filter: { is_active: true, status: 1 }, limit: 3000 })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/attendance_policies", { filter: { status: 1 }, limit: 50 })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/policy_assignments", { filter: { status: 1 }, limit: 2000 })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
      ]);

      setRawEmployees(empRes?.data || []);
      setShifts(
        (shiftRes?.data || []).map((s) => ({
          ...s,
          _id: s._id ?? s.id,
          startTime: s.startTime ?? s.start_time,
          endTime: s.endTime ?? s.end_time,
        }))
      );
      setShiftAssignments(
        (assignRes?.data || []).map((a) => ({
          ...a,
          _id: a._id ?? a.id,
          employeeId: normalizeId(a.employeeId_id ?? a.employeeId),
          shiftId: normalizeId(a.shiftId_id ?? a.shiftId),
          startDateKey: String(a.start_date ?? a.startDate ?? "").slice(0, 10),
          endDateKey: String(a.end_date ?? a.endDate ?? "").slice(0, 10) || null,
        }))
      );
      setAttendancePolicies(
        (polRes?.data || []).map((p) => ({
          ...p,
          _id: p._id ?? p.id,
        }))
      );
      setPolicyAssignments(polAssignRes?.data || []);
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load employees");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [isAttendanceLicensed]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const onMutated = (e) => {
      if (e.detail?.model === employeesConfig.model) {
        fetchData();
      }
    };
    window.addEventListener("masterdata:mutated", onMutated);
    return () => window.removeEventListener("masterdata:mutated", onMutated);
  }, [fetchData]);

  useEffect(() => {
    if (!inlineSetupTarget) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !isSavingInline) setInlineSetupTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inlineSetupTarget, isSavingInline]);

  const shiftNameById = useMemo(() => {
    const map = {};
    for (const s of shifts) map[String(s._id)] = s.name;
    return map;
  }, [shifts]);

  const policyNameById = useMemo(() => {
    const map = {};
    for (const p of attendancePolicies) map[String(p._id)] = p.name;
    return map;
  }, [attendancePolicies]);

  const activeShiftByEmp = useMemo(() => {
    const map = {};
    for (const a of shiftAssignments) {
      if (!a.employeeId) continue;
      if (a.startDateKey && a.startDateKey > todayKey) continue;
      if (a.endDateKey && a.endDateKey < todayKey) continue;
      map[a.employeeId] = {
        assignmentId: a._id,
        shiftId: a.shiftId,
        shiftName: shiftNameById[a.shiftId] || "Assigned Shift",
      };
    }
    return map;
  }, [shiftAssignments, todayKey, shiftNameById]);

  const companyDefaultPolicy = useMemo(() => {
    const pa = policyAssignments.find((item) => item.scope === "company");
    if (!pa) return null;
    const pid = normalizeId(pa.policy_id ?? pa.policy);
    return pid ? { policyId: pid, policyName: policyNameById[pid] || "Company Policy" } : null;
  }, [policyAssignments, policyNameById]);

  const activePolicyByEmp = useMemo(() => {
    const map = {};
    for (const pa of policyAssignments) {
      if (pa.scope !== "employee") continue;
      const eid = normalizeId(pa.employee_id ?? pa.employee ?? pa.scope_id);
      const pid = normalizeId(pa.policy_id ?? pa.policy);
      if (eid && pid) {
        map[eid] = { policyId: pid, policyName: policyNameById[pid] || "Policy Assigned" };
      }
    }
    return map;
  }, [policyAssignments, policyNameById]);

  const subordinateCountMap = useMemo(() => {
    const map = {};
    for (const emp of rawEmployees) {
      const isActive = (emp.is_active ?? emp.isActive) !== false && String(emp.status).toLowerCase() !== "inactive";
      if (!isActive) continue;
      const mgrId = normalizeId(emp.reporting_manager_id ?? emp.reporting_manager ?? emp.professionalInfo?.reportingManager);
      if (mgrId) map[mgrId] = (map[mgrId] || 0) + 1;
    }
    return map;
  }, [rawEmployees]);

  const tableRows = useMemo(() => {
    const mapped = rawEmployees.map((emp) => {
      const base = employeesConfig.list.mapTableData(emp);
      if (!isAttendanceLicensed) return base;

      const eid = String(base.id);
      const shiftInfo = activeShiftByEmp[eid] || null;
      const policyInfo = activePolicyByEmp[eid] || companyDefaultPolicy || null;
      const isActive = base.status.toLowerCase() === "active";
      const missingShift = isActive && !shiftInfo;
      const missingPolicy = isActive && !policyInfo;

      return {
        ...base,
        select: eid,
        shiftId: shiftInfo?.shiftId || "",
        policyId: policyInfo?.policyId || "",
        shiftName: shiftInfo?.shiftName || "",
        policyName: policyInfo?.policyName || "",
        hasSetupGap: missingShift || missingPolicy,
        shiftPolicy: shiftInfo
          ? `${shiftInfo.shiftName}${policyInfo ? ` · ${policyInfo.policyName}` : " · No Policy"}`
          : policyInfo
            ? `No Shift · ${policyInfo.policyName}`
            : "Missing Shift/Policy",
      };
    });

    if (isAttendanceLicensed && showGapsOnly) {
      return mapped.filter((r) => r.hasSetupGap);
    }
    return mapped;
  }, [rawEmployees, isAttendanceLicensed, activeShiftByEmp, activePolicyByEmp, companyDefaultPolicy, showGapsOnly]);

  const gapCount = useMemo(
    () =>
      isAttendanceLicensed
        ? rawEmployees.filter((emp) => {
            const isActive = (emp.is_active ?? emp.isActive) !== false && String(emp.status).toLowerCase() !== "inactive";
            if (!isActive) return false;
            const eid = String(emp.id ?? emp._id);
            const hasShift = Boolean(activeShiftByEmp[eid]);
            const hasPolicy = Boolean(activePolicyByEmp[eid] || companyDefaultPolicy);
            return !hasShift || !hasPolicy;
          }).length
        : 0,
    [rawEmployees, isAttendanceLicensed, activeShiftByEmp, activePolicyByEmp, companyDefaultPolicy]
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds.map(String)), [selectedIds]);
  const selectedEmployeeObjects = useMemo(
    () =>
      rawEmployees
        .map((e) => ({
          ...e,
          _id: e._id ?? e.id,
          basicInfo: {
            ...(e.basicInfo || {}),
            firstName: e.basicInfo?.firstName || e.first_name || e.firstName || e.username || "Employee",
            lastName: e.basicInfo?.lastName || e.last_name || e.lastName || "",
          },
          professionalInfo: {
            ...(e.professionalInfo || {}),
            department: e.department || e.professionalInfo?.department || null,
          },
        }))
        .filter((e) => selectedIdSet.has(String(e._id))),
    [rawEmployees, selectedIdSet]
  );

  const toggleRowSelection = (id) => {
    const key = String(id);
    setSelectedIds((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const goToForm = (target) => {
    const id = typeof target === "object" && target !== null ? target._id || target.id : target;
    navigate(entityFormPath(employeesConfig.basePath, id));
  };

  const handleDelete = async (row) => {
    const id = String(row._id || row.id);
    const reportsCount = subordinateCountMap[id] || 0;
    const msg =
      reportsCount > 0
        ? `${row.name} is the Reporting Manager for ${reportsCount} active ${reportsCount === 1 ? "employee" : "employees"}. Removing or deactivating them will leave those employees without a manager. Continue?`
        : `Are you sure you want to delete ${row.name}?`;
    if (!window.confirm(msg)) return;
    try {
      await axiosInstance.delete(`/populate/delete/employees/${id}`);
      toast.success("Employee deleted");
      fetchData();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Delete failed"));
    }
  };

  const openInlineSetup = (row) => {
    setInlineSetupTarget(row);
    setInlineShiftId(row.shiftId || (shifts[0]?._id ? String(shifts[0]._id) : ""));
    setInlinePolicyId(row.policyId || (attendancePolicies[0]?._id ? String(attendancePolicies[0]._id) : ""));
  };

  const handleSaveInlineSetup = async (e) => {
    e.preventDefault();
    if (!inlineSetupTarget || isSavingInline) return;
    setIsSavingInline(true);
    try {
      const empId = Number(inlineSetupTarget.id);
      if (inlineShiftId && String(inlineShiftId) !== String(inlineSetupTarget.shiftId)) {
        await axiosInstance.post("/populate/create/shift_assignments", {
          employeeId: empId,
          shiftId: Number(inlineShiftId),
          start_date: todayKey,
          end_date: null,
          is_active: true,
          status: 1,
        });
      }
      if (inlinePolicyId && String(inlinePolicyId) !== String(inlineSetupTarget.policyId)) {
        await axiosInstance.post("/populate/create/policy_assignments", {
          policy: Number(inlinePolicyId),
          scope: "employee",
          employee: empId,
          effective_from: todayKey,
          status: 1,
        });
      }
      toast.success(`Updated attendance setup for ${inlineSetupTarget.name}`);
      setInlineSetupTarget(null);
      await fetchData();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to update shift/policy assignment."));
    } finally {
      setIsSavingInline(false);
    }
  };

  const handleBulkAssignShiftSubmit = async ({ shiftId, start_date, end_date, employeeIds }) => {
    if (isAssigningBulk) return;
    setIsAssigningBulk(true);
    setBulkAssignError("");
    try {
      const payload = employeeIds.map((employeeId) => ({
        employeeId: Number(employeeId),
        shiftId,
        start_date,
        end_date: end_date || null,
        is_active: true,
        status: 1,
      }));
      await axiosInstance.post("/populate/bulk-create/shift_assignments", payload);
      setShowBulkShiftModal(false);
      setSelectedIds([]);
      toast.success(`Assigned shift to ${employeeIds.length} ${employeeIds.length === 1 ? "employee" : "employees"}`);
      await fetchData();
    } catch (err) {
      setBulkAssignError(getUserFriendlyError(err, "Unable to bulk assign shifts."));
    } finally {
      setIsAssigningBulk(false);
    }
  };

  const customColumns = isAttendanceLicensed
    ? ["select", "empId", "name", "department", "designation", "reportingManager", "branch", "shiftPolicy", "status"]
    : ["empId", "name", "email", "department", "designation", "reportingManager", "branch", "status"];

  const customRender = {
    ...employeesConfig.list.customRender,
    ...(isAttendanceLicensed
      ? {
          select: (row) => (
            <input
              type="checkbox"
              aria-label={`Select ${row.name}`}
              checked={selectedIdSet.has(String(row.id))}
              onChange={() => toggleRowSelection(row.id)}
              className="h-3.5 w-3.5 accent-teal-700 cursor-pointer"
            />
          ),
          shiftPolicy: (row) => (
            <button
              type="button"
              onClick={() => openInlineSetup(row)}
              className="text-left text-xs font-medium px-2 py-0.5 rounded border cursor-pointer transition hover:opacity-85"
              style={
                row.hasSetupGap
                  ? {
                      borderColor: "var(--att-warning)",
                      background: "color-mix(in srgb, var(--att-warning) 10%, transparent)",
                      color: "var(--att-warning)",
                    }
                  : {
                      borderColor: "var(--att-border)",
                      background: "var(--att-primary-50)",
                      color: "var(--att-primary-600)",
                    }
              }
            >
              {row.shiftPolicy}
            </button>
          ),
        }
      : {}),
  };

  return (
    <div data-module="hr" data-attendance-theme="teal" className="px-4 py-3 sm:px-6 sm:py-4 space-y-3 bg-canvas min-h-full">
      <FormDraftBanner
        model={employeesConfig.model}
        formPath={entityFormPath(employeesConfig.basePath)}
        label="employee"
      />

      <div className="flex justify-between items-center gap-3 flex-wrap pb-3 border-b border-hairline-soft">
        <div>
          <h1 className="text-[19px] font-semibold text-ink tracking-tight leading-[1.25] flex items-center gap-2">
            <Users size={18} style={{ color: "var(--att-primary-600)" }} />
            Employees
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isAttendanceLicensed && selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setBulkAssignError("");
                setShowBulkShiftModal(true);
              }}
              className="att-tx att-press px-3 py-1.5 text-xs font-semibold rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
            >
              Bulk Assign Shift ({selectedIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate("/master-data/employees/org-chart")}
            className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
          >
            <Network size={13} aria-hidden="true" />
            <span>Org Chart</span>
          </button>
          <button
            type="button"
            onClick={() => goToForm()}
            className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            <Plus size={14} aria-hidden="true" />
            <span>Add Employee</span>
          </button>
        </div>
      </div>

      {/* Conditional Attendance Setup Gap Bar (Only when Attendance is licensed) */}
      {isAttendanceLicensed && !loading && !error && gapCount > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
          style={{
            borderColor: "var(--att-warning)",
            background: "color-mix(in srgb, var(--att-warning) 10%, transparent)",
            color: "var(--att-text-primary)",
          }}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} style={{ color: "var(--att-warning)" }} />
            <span>
              <strong>{gapCount}</strong> active {gapCount === 1 ? "employee is" : "employees are"} missing a Shift or Attendance Policy.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowGapsOnly((v) => !v)}
            className="text-xs font-semibold underline cursor-pointer"
            style={{ color: "var(--att-primary-600)" }}
          >
            {showGapsOnly ? "Show all employees" : "Show gaps only"}
          </button>
        </div>
      )}

      <div className="overflow-hidden">
        <TableGenerator
          title={employeesConfig.title}
          data={tableRows}
          customColumns={customColumns}
          hiddenColumns={[...(employeesConfig.list.hiddenColumns || []), "shiftId", "policyId", "shiftName", "policyName", "hasSetupGap"]}
          onEdit={(row) => goToForm(row)}
          onDelete={handleDelete}
          customRender={customRender}
          loading={loading}
          error={error}
          onRetry={fetchData}
        />
      </div>

      {/* 1-Step Inline Shift & Policy Portal Dialog */}
      {inlineSetupTarget &&
        createPortal(
          <div
            data-module="hr"
            data-attendance-theme="teal"
            role="dialog"
            aria-modal="true"
            aria-label={`Attendance setup for ${inlineSetupTarget.name}`}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isSavingInline) setInlineSetupTarget(null);
            }}
          >
            <div className="w-full max-w-md rounded-xl border border-hairline bg-surface p-5 space-y-4">
              <div className="flex items-start justify-between border-b border-hairline-soft pb-3">
                <div>
                  <h2 className="text-base font-semibold text-ink leading-[1.25]">
                    Assign Shift &amp; Policy
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">{inlineSetupTarget.name}</p>
                </div>
                <button
                  type="button"
                  disabled={isSavingInline}
                  onClick={() => setInlineSetupTarget(null)}
                  aria-label="Close setup dialog"
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSaveInlineSetup} className="space-y-3.5 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="inline-emp-shift" className="font-medium text-ink">
                      Shift Profile
                    </label>
                    {shifts.length === 0 && (
                      <button
                        type="button"
                        onClick={() => navigate("/master-data/shifts")}
                        className="underline font-medium cursor-pointer"
                        style={{ color: "var(--att-primary-600)" }}
                      >
                        + Create Shift
                      </button>
                    )}
                  </div>
                  <select
                    id="inline-emp-shift"
                    value={inlineShiftId}
                    onChange={(e) => setInlineShiftId(e.target.value)}
                    disabled={isSavingInline}
                    className="w-full px-3 py-2 bg-surface border border-hairline rounded-lg text-ink outline-none cursor-pointer"
                  >
                    <option value="">No shift selected</option>
                    {shifts.map((s) => (
                      <option key={s._id} value={String(s._id)}>
                        {s.name} ({s.startTime}–{s.endTime})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="inline-emp-policy" className="font-medium text-ink">
                      Attendance Policy
                    </label>
                    {attendancePolicies.length === 0 && (
                      <button
                        type="button"
                        onClick={() => navigate("/attendance/policies")}
                        className="underline font-medium cursor-pointer"
                        style={{ color: "var(--att-primary-600)" }}
                      >
                        + Create Policy
                      </button>
                    )}
                  </div>
                  <select
                    id="inline-emp-policy"
                    value={inlinePolicyId}
                    onChange={(e) => setInlinePolicyId(e.target.value)}
                    disabled={isSavingInline}
                    className="w-full px-3 py-2 bg-surface border border-hairline rounded-lg text-ink outline-none cursor-pointer"
                  >
                    <option value="">No policy override</option>
                    {attendancePolicies.map((p) => (
                      <option key={p._id} value={String(p._id)}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-hairline-soft">
                  <button
                    type="button"
                    disabled={isSavingInline}
                    onClick={() => setInlineSetupTarget(null)}
                    className="px-3.5 py-2 rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-xs font-medium text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingInline || (!inlineShiftId && !inlinePolicyId)}
                    className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                    style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                  >
                    {isSavingInline ? "Saving…" : "Save Setup"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      <BulkShiftAssignModal
        isOpen={showBulkShiftModal}
        isSubmitting={isAssigningBulk}
        selectedEmployees={selectedEmployeeObjects}
        shifts={shifts}
        assignments={shiftAssignments}
        errorMessage={bulkAssignError}
        onClose={() => {
          if (isAssigningBulk) return;
          setShowBulkShiftModal(false);
          setBulkAssignError("");
        }}
        onSubmit={handleBulkAssignShiftSubmit}
      />
    </div>
  );
};

export default Employees;
