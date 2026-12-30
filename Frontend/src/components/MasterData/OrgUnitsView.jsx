import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import axiosInstance from "../../api/axiosInstance";
import SlidingTabs from "../Common/SlidingTabs";
import TableGenerator from "../Common/TableGenerator";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import { getUserFriendlyError } from "../../utils/formatters";
import "../../styles/attendanceTheme.css";
import { Archive, Building2, Briefcase, MapPin, Plus, X } from "lucide-react";

const TIMEZONE_OPTIONS = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
  "UTC",
];

const normalizeId = (val) => {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "object") return String(val._id ?? val.id ?? "");
  return String(val);
};

export default function OrgUnitsView({ defaultTab = "departments" }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isModuleEnabled, isHydrated } = useModuleAccess();

  const canShowBranches =
    !isHydrated || isModuleEnabled("attendance") || isModuleEnabled("hrms");

  const requestedTab = searchParams.get("tab") || defaultTab;
  const [branchFallbackNotice, setBranchFallbackNotice] = useState(false);

  const activeTab = useMemo(() => {
    if (requestedTab === "branches" && !canShowBranches) return "departments";
    if (["departments", "designations", "branches"].includes(requestedTab)) {
      return requestedTab;
    }
    return defaultTab === "branches" && !canShowBranches ? "departments" : defaultTab;
  }, [requestedTab, canShowBranches, defaultTab]);

  useEffect(() => {
    if (requestedTab === "branches" && isHydrated && !canShowBranches) {
      setBranchFallbackNotice(true);
    }
  }, [requestedTab, isHydrated, canShowBranches]);

  const handleTabChange = (nextTab) => {
    setBranchFallbackNotice(false);
    const next = new URLSearchParams(searchParams);
    next.set("tab", nextTab);
    setSearchParams(next, { replace: true });
  };

  const tabs = useMemo(() => {
    const base = [
      { id: "departments", label: "Departments", icon: Building2 },
      { id: "designations", label: "Designations", icon: Briefcase },
    ];
    if (canShowBranches) {
      base.push({ id: "branches", label: "Branches", icon: MapPin });
    }
    return base;
  }, [canShowBranches]);

  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [branches, setBranches] = useState([]);
  const [empCounts, setEmpCounts] = useState({
    ok: false,
    dept: {},
    desg: {},
    branch: {},
  });
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  // Create / Edit Portal Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [formState, setFormState] = useState({
    name: "",
    code: "",
    timezone: "Asia/Kolkata",
    address: "",
    description: "",
    isActive: true,
  });
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const [deptRes, desgRes, branchRes, empRes] = await Promise.all([
        axiosInstance.post("/populate/read/departments", { limit: 500 }).then((r) => r.data),
        axiosInstance.post("/populate/read/designations", { limit: 500 }).then((r) => r.data),
        canShowBranches
          ? axiosInstance
              .post("/populate/read/branches", { limit: 200 })
              .then((r) => r.data)
              .catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
        axiosInstance
          .post("/populate/read/employees", {
            filter: { is_active: true },
            limit: 1000,
            fields: "id,department,designation,branch",
          })
          .then((r) => ({ ok: true, data: r.data?.data || [] }))
          .catch(() => ({ ok: false, data: [] })),
      ]);

      setDepartments(deptRes?.data || []);
      setDesignations(desgRes?.data || []);
      setBranches(branchRes?.data || []);

      if (empRes.ok) {
        const dept = {};
        const desg = {};
        const branch = {};
        for (const emp of empRes.data) {
          const dId = normalizeId(emp.department_id ?? emp.department);
          const gId = normalizeId(emp.designation_id ?? emp.designation);
          const bId = normalizeId(emp.branch_id ?? emp.branch);
          if (dId) dept[dId] = (dept[dId] || 0) + 1;
          if (gId) desg[gId] = (desg[gId] || 0) + 1;
          if (bId) branch[bId] = (branch[bId] || 0) + 1;
        }
        setEmpCounts({ ok: true, dept, desg, branch });
      } else {
        setEmpCounts({ ok: false, dept: {}, desg: {}, branch: {} });
      }
    } catch (err) {
      const msg = getUserFriendlyError(err, "Unable to load organization units.");
      setFetchError(msg);
    } finally {
      setLoading(false);
    }
  }, [canShowBranches]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !isSaving) setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, isSaving]);

  const currentModel =
    activeTab === "departments"
      ? "departments"
      : activeTab === "designations"
        ? "designations"
        : "branches";

  const unitLabel =
    activeTab === "departments"
      ? "Department"
      : activeTab === "designations"
        ? "Designation"
        : "Branch";

  const openCreateModal = () => {
    setEditingRow(null);
    setFormError("");
    setFormState({
      name: "",
      code: "",
      timezone: "Asia/Kolkata",
      address: "",
      description: "",
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (row) => {
    setEditingRow(row);
    setFormError("");
    setFormState({
      name: row.name || row.title || "",
      code: row.code || row.short_code || "",
      timezone: row.timezone || "Asia/Kolkata",
      address: row.address || "",
      description: row.description || "",
      isActive: row.isActiveFlag,
    });
    setModalOpen(true);
  };

  const handleSaveUnit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    const trimmedName = formState.name.trim();
    if (!trimmedName) {
      setFormError(`Enter a ${unitLabel.toLowerCase()} name.`);
      return;
    }

    setIsSaving(true);
    setFormError("");
    try {
      const nextStatus = formState.isActive ? 1 : 0;
      let payload;
      if (activeTab === "departments") {
        payload = {
          name: trimmedName,
          short_code: formState.code.trim() || null,
          description: formState.description.trim() || null,
          status: nextStatus,
        };
      } else if (activeTab === "designations") {
        payload = {
          title: trimmedName,
          description: formState.description.trim() || null,
          status: nextStatus,
        };
      } else {
        payload = {
          name: trimmedName,
          code: formState.code.trim() || null,
          timezone: formState.timezone.trim() || "Asia/Kolkata",
          address: formState.address.trim() || null,
          is_active: formState.isActive,
          status: nextStatus,
        };
      }

      if (editingRow) {
        await axiosInstance.put(`/populate/update/${currentModel}/${editingRow.id}`, payload);
        toast.success(`${unitLabel} updated`);
      } else {
        await axiosInstance.post(`/populate/create/${currentModel}`, payload);
        toast.success(`${unitLabel} created`);
      }
      setModalOpen(false);
      await fetchData();
    } catch (err) {
      setFormError(getUserFriendlyError(err, `Unable to save ${unitLabel.toLowerCase()}.`));
    } finally {
      setIsSaving(false);
    }
  };

  const handleArchiveOrRestore = async (row) => {
    const nextActive = !row.isActiveFlag;
    try {
      await axiosInstance.put(`/populate/update/${currentModel}/${row.id}`, {
        status: nextActive ? 1 : 0,
        ...(activeTab === "branches" ? { is_active: nextActive } : {}),
      });
      toast.success(nextActive ? `${unitLabel} restored` : `${unitLabel} archived`);
      await fetchData();
    } catch (err) {
      toast.error(getUserFriendlyError(err, `Unable to update ${unitLabel.toLowerCase()}.`));
    }
  };

  const handleDeleteUnit = async (row) => {
    if (empCounts.ok && row.employeeCount > 0) {
      toast.error(
        `Cannot delete "${row.name}": ${row.employeeCount} active ${row.employeeCount === 1 ? "employee is" : "employees are"} assigned. Reassign or archive instead.`
      );
      return;
    }
    if (!window.confirm(`Delete ${unitLabel.toLowerCase()} "${row.name}"?`)) return;
    try {
      await axiosInstance.delete(`/populate/delete/${currentModel}/${row.id}`);
      toast.success(`${unitLabel} deleted`);
      await fetchData();
    } catch (err) {
      toast.error(getUserFriendlyError(err, `Delete failed.`));
    }
  };

  const tableRows = useMemo(() => {
    if (activeTab === "departments") {
      return departments.map((d) => {
        const id = String(d._id ?? d.id);
        const active = d.status === 1 || d.status === true;
        return {
          ...d,
          id,
          _id: id,
          name: d.name || "—",
          code: d.short_code || "—",
          employeeCount: empCounts.ok ? empCounts.dept[id] || 0 : null,
          isActiveFlag: active,
          status: active ? "Active" : "Archived",
        };
      });
    }
    if (activeTab === "designations") {
      return designations.map((g) => {
        const id = String(g._id ?? g.id);
        const active = g.status === 1 || g.status === true;
        return {
          ...g,
          id,
          _id: id,
          name: g.title || g.name || "—",
          description: g.description || "—",
          employeeCount: empCounts.ok ? empCounts.desg[id] || 0 : null,
          isActiveFlag: active,
          status: active ? "Active" : "Archived",
        };
      });
    }
    return branches.map((b) => {
      const id = String(b._id ?? b.id);
      const active = (b.is_active ?? true) && b.status !== 0;
      return {
        ...b,
        id,
        _id: id,
        name: b.name || "—",
        code: b.code || "—",
        timezone: b.timezone || "Asia/Kolkata",
        employeeCount: empCounts.ok ? empCounts.branch[id] || 0 : null,
        isActiveFlag: active,
        status: active ? "Active" : "Archived",
      };
    });
  }, [activeTab, departments, designations, branches, empCounts]);

  const customColumns =
    activeTab === "branches"
      ? ["name", "code", "timezone", "employeeCount", "status"]
      : activeTab === "departments"
        ? ["name", "code", "description", "employeeCount", "status"]
        : ["name", "description", "employeeCount", "status"];

  const customRender = {
    employeeCount: (row) => {
      if (row.employeeCount === null) {
        return <span className="text-xs text-ink-muted">—</span>;
      }
      if (row.employeeCount === 0) {
        return <span className="text-xs text-ink-muted tabular-nums">0</span>;
      }
      return (
        <button
          type="button"
          onClick={() => navigate("/master-data/employees")}
          title={`View ${row.employeeCount} active employees in Employee Master`}
          className="text-xs font-semibold underline tabular-nums cursor-pointer"
          style={{ color: "var(--att-primary-600)" }}
        >
          {row.employeeCount}
        </button>
      );
    },
    status: (row) => (
      <div className="inline-flex items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 text-ink">
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              background: row.isActiveFlag ? "var(--att-primary-600)" : "var(--att-border-strong, #94a3b8)",
            }}
          />
          {row.status}
        </span>
        {row.employeeCount > 0 && row.isActiveFlag && (
          <button
            type="button"
            onClick={() => handleArchiveOrRestore(row)}
            title="Archive unit without affecting historical records"
            className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-ink underline cursor-pointer"
          >
            <Archive size={11} />
            <span>Archive</span>
          </button>
        )}
      </div>
    ),
  };

  return (
    <div data-module="hr" data-attendance-theme="teal" className="px-4 py-3 sm:px-6 sm:py-4 space-y-3 bg-canvas min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-hairline-soft">
        <h1 className="text-[19px] font-semibold text-ink tracking-tight leading-[1.25] flex items-center gap-2">
          <Building2 size={18} style={{ color: "var(--att-primary-600)" }} />
          Organization Units
        </h1>

        <button
          type="button"
          onClick={openCreateModal}
          className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer"
          style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
        >
          <Plus size={14} aria-hidden="true" />
          <span>Add {unitLabel}</span>
        </button>
      </div>

      {branchFallbackNotice && (
        <div className="rounded-lg border border-hairline bg-surface-1 px-3 py-2 text-xs text-ink-muted">
          Branches require an Attendance or HRMS license. Showing Departments instead.
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-2">
        <SlidingTabs
          tabs={tabs}
          value={activeTab}
          onChange={handleTabChange}
          ariaLabel="Organization unit types"
          size="sm"
        />
      </div>

      <div className="overflow-hidden">
        {!loading && !fetchError && tableRows.length === 0 ? (
          <div className="rounded-xl border border-hairline bg-surface py-12 px-5 text-center space-y-2.5">
            {activeTab === "departments" ? (
              <Building2 size={26} className="mx-auto text-ink-muted" />
            ) : activeTab === "designations" ? (
              <Briefcase size={26} className="mx-auto text-ink-muted" />
            ) : (
              <MapPin size={26} className="mx-auto text-ink-muted" />
            )}
            <h2 className="text-sm font-semibold text-ink leading-[1.25]">
              No {activeTab === "branches" ? "branches" : `${unitLabel.toLowerCase()}s`} yet
            </h2>
            <p className="text-xs text-ink-muted max-w-[44ch] mx-auto leading-[1.45]">
              Create your first {unitLabel.toLowerCase()} so you can assign it to employees.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={openCreateModal}
                className="att-tx att-press inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add {unitLabel}</span>
              </button>
            </div>
          </div>
        ) : (
          <TableGenerator
            title={activeTab === "branches" ? "Branches" : `${unitLabel}s`}
            data={tableRows}
            customColumns={customColumns}
            hiddenColumns={["id", "_id", "short_code", "isActiveFlag", "is_active", "created_at", "updated_at"]}
            onEdit={openEditModal}
            onDelete={handleDeleteUnit}
            customRender={customRender}
            loading={loading}
            error={fetchError}
            onRetry={fetchData}
          />
        )}
      </div>

      {/* Create / Edit Org Unit Portal Modal */}
      {modalOpen &&
        createPortal(
          <div
            data-module="hr"
            data-attendance-theme="teal"
            role="dialog"
            aria-modal="true"
            aria-label={`${editingRow ? "Edit" : "Add"} ${unitLabel}`}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isSaving) setModalOpen(false);
            }}
          >
            <div className="w-full max-w-md rounded-xl border border-hairline bg-surface p-5 space-y-4">
              <div className="flex items-start justify-between border-b border-hairline-soft pb-3">
                <h2 className="text-base font-semibold text-ink leading-[1.25]">
                  {editingRow ? `Edit ${unitLabel}` : `Add ${unitLabel}`}
                </h2>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setModalOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSaveUnit} className="space-y-3.5 text-xs">
                <div>
                  <label htmlFor="org-unit-name" className="block font-medium text-ink mb-1">
                    {unitLabel} Name *
                  </label>
                  <input
                    id="org-unit-name"
                    type="text"
                    autoFocus
                    value={formState.name}
                    onChange={(e) => {
                      setFormState((p) => ({ ...p, name: e.target.value }));
                      setFormError("");
                    }}
                    placeholder={`Enter ${unitLabel.toLowerCase()} name`}
                    disabled={isSaving}
                    className="w-full px-3 py-2 bg-surface border border-hairline rounded-lg text-ink outline-none"
                  />
                </div>

                {(activeTab === "departments" || activeTab === "branches") && (
                  <div>
                    <label htmlFor="org-unit-code" className="block font-medium text-ink mb-1">
                      Code
                    </label>
                    <input
                      id="org-unit-code"
                      type="text"
                      value={formState.code}
                      onChange={(e) => setFormState((p) => ({ ...p, code: e.target.value }))}
                      placeholder="Enter short code"
                      disabled={isSaving}
                      className="w-full px-3 py-2 bg-surface border border-hairline rounded-lg text-ink outline-none"
                    />
                  </div>
                )}

                {activeTab === "branches" ? (
                  <>
                    <div>
                      <label htmlFor="org-unit-tz" className="block font-medium text-ink mb-1">
                        Time Zone *
                      </label>
                      <select
                        id="org-unit-tz"
                        value={formState.timezone}
                        onChange={(e) => setFormState((p) => ({ ...p, timezone: e.target.value }))}
                        disabled={isSaving}
                        className="w-full px-3 py-2 bg-surface border border-hairline rounded-lg text-ink outline-none cursor-pointer"
                      >
                        {TIMEZONE_OPTIONS.map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="org-unit-address" className="block font-medium text-ink mb-1">
                        Location / Address
                      </label>
                      <input
                        id="org-unit-address"
                        type="text"
                        value={formState.address}
                        onChange={(e) => setFormState((p) => ({ ...p, address: e.target.value }))}
                        placeholder="Enter branch city or address"
                        disabled={isSaving}
                        className="w-full px-3 py-2 bg-surface border border-hairline rounded-lg text-ink outline-none"
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <label htmlFor="org-unit-desc" className="block font-medium text-ink mb-1">
                      Description
                    </label>
                    <textarea
                      id="org-unit-desc"
                      rows={2}
                      value={formState.description}
                      onChange={(e) => setFormState((p) => ({ ...p, description: e.target.value }))}
                      placeholder="Enter brief description"
                      disabled={isSaving}
                      className="w-full px-3 py-2 bg-surface border border-hairline rounded-lg text-ink outline-none resize-none"
                    />
                  </div>
                )}

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.isActive}
                    onChange={(e) => setFormState((p) => ({ ...p, isActive: e.target.checked }))}
                    disabled={isSaving}
                    className="h-3.5 w-3.5 accent-teal-700"
                  />
                  <span className="font-medium text-ink">Active</span>
                </label>

                {formError && (
                  <div
                    role="alert"
                    className="rounded-lg border px-3 py-2 text-xs"
                    style={{
                      borderColor: "var(--att-error)",
                      background: "color-mix(in srgb, var(--att-error) 10%, transparent)",
                      color: "var(--att-error)",
                    }}
                  >
                    {formError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-hairline-soft">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setModalOpen(false)}
                    className="px-3.5 py-2 rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-xs font-medium text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                    style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                  >
                    {isSaving ? "Saving…" : editingRow ? `Update ${unitLabel}` : `Create ${unitLabel}`}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
