import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axiosInstance from "../../api/axiosInstance.js";
import { getUserFriendlyError } from "../../utils/formatters.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { useModuleAccess } from "../../hooks/useModuleAccess.js";
import SearchableDropdown from "../../components/Common/SearchableDropdown.jsx";
import DataStateView, { TableSkeleton } from "../../components/ui/DataStateView.jsx";
import "../../styles/attendanceTheme.css";
import {
  ChevronRight, Plus, RefreshCw, Trash2, ArrowUp, ArrowDown, GitBranch, Clock, ShieldAlert
} from "lucide-react";

const ATTENDANCE_MODELS = [
  { value: "regularization", label: "Punch Regularization" },
  { value: "leave", label: "Leave Request" },
  { value: "wfh_request", label: "Work From Home (WFH)" },
  { value: "comp_off_request", label: "Comp-Off Request" },
];

const ACTOR_TYPES = [
  { value: "reporting_manager", label: "Reporting Manager" },
  { value: "team_lead", label: "Team Lead" },
  { value: "department_head", label: "Department Head" },
  { value: "specific_role", label: "Specific Role" },
  { value: "specific_user", label: "Specific User" },
];

const TIMEOUT_ACTIONS = [
  { value: "escalate", label: "Escalate to next layer" },
  { value: "auto_approve", label: "Auto-approve" },
  { value: "auto_reject", label: "Auto-reject" },
  { value: "notify", label: "Send reminder only" },
];

const EMPTY_STEP = (order = 1) => ({
  stepOrder: order,
  actorType: "reporting_manager",
  specificRoleId: "",
  specificUserId: "",
  timeoutHours: 24,
  actions: "escalate",
  updateStatusTo: "Approved",
});

const EMPTY_FORM = {
  id: null,
  name: "",
  model_name: "regularization",
  trigger_type: "Approval",
  departmentId: "",
  is_active: true,
  steps: [EMPTY_STEP(1)],
};

const modelLabel = (val) => ATTENDANCE_MODELS.find((m) => m.value === val)?.label || val;
const actorLabel = (val) => ACTOR_TYPES.find((a) => a.value === val)?.label || val;

export default function AttendanceWorkflowsPage() {
  const navigate = useNavigate();
  const { can, isSuperAdmin } = usePermissions();
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");

  const canManage = Boolean(
    isSuperAdmin || can("create", "workflows") || can("update", "workflows") || can("update", "attendance_policies")
  );

  const [workflows, setWorkflows] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [showEditor, setShowEditor] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const fetchWorkflows = useCallback(async () => {
    setLoading(true);
    setFetchError("");
    try {
      const res = await axiosInstance.post("/populate/read/workflows", {
        filter: {
          lifecycle_status: 1,
          model_name: { $in: ATTENDANCE_MODELS.map((m) => m.value) },
        },
        sort: { id: -1 },
        limit: 50,
      });
      setWorkflows(res?.data?.data || []);
    } catch (err) {
      setFetchError(getUserFriendlyError(err) || "Unable to load attendance workflows.");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchLookups = useCallback(async () => {
    try {
      const [deptRes, roleRes, userRes] = await Promise.all([
        axiosInstance.post("/populate/read/departments", { fields: ["id", "name"], limit: 200 }),
        axiosInstance.post("/populate/read/roles", { fields: ["id", "name"], limit: 200 }),
        axiosInstance.post("/populate/read/users", { fields: ["id", "first_name", "last_name", "username", "email"], limit: 200 }),
      ]);
      setDepartments(deptRes?.data?.data || []);
      setRoles(roleRes?.data?.data || []);
      setUsers(userRes?.data?.data || []);
    } catch {
      // Optional lookups degrade gracefully
    }
  }, []);

  useEffect(() => {
    fetchWorkflows();
    if (canManage) fetchLookups();
  }, [fetchWorkflows, fetchLookups, canManage]);

  const deptLabel = (deptId) => {
    if (!deptId) return "All departments";
    const found = departments.find((d) => String(d.id ?? d._id) === String(deptId));
    return found?.name || `Department #${deptId}`;
  };

  const openNew = () => {
    setForm({ ...EMPTY_FORM, steps: [EMPTY_STEP(1)] });
    setFormError("");
    setShowEditor(true);
  };

  const openEdit = (wf) => {
    const rawSteps = Array.isArray(wf.steps) && wf.steps.length > 0 ? wf.steps : [EMPTY_STEP(1)];
    setForm({
      id: wf.id ?? wf._id,
      name: wf.name || "",
      model_name: wf.model_name || "regularization",
      trigger_type: wf.trigger_type || "Approval",
      departmentId: wf.conditions?.departmentId ? String(wf.conditions.departmentId) : "",
      is_active: wf.is_active !== false,
      steps: rawSteps.map((s, idx) => ({
        stepOrder: idx + 1,
        actorType: s.actorType || "reporting_manager",
        specificRoleId: s.specificRoleId ? String(s.specificRoleId) : "",
        specificUserId: s.specificUserId ? String(s.specificUserId) : "",
        timeoutHours: Number(s.timeoutHours ?? 24),
        actions: Array.isArray(s.actions) ? s.actions[0] || "escalate" : s.actions || "escalate",
        updateStatusTo: s.updateStatusTo || "Approved",
      })),
    });
    setFormError("");
    setShowEditor(true);
  };

  const updateStep = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      steps: prev.steps.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  };

  const moveStep = (idx, dir) => {
    setForm((prev) => {
      const next = [...prev.steps];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, steps: next.map((s, i) => ({ ...s, stepOrder: i + 1 })) };
    });
  };

  const removeStep = (idx) => {
    setForm((prev) => {
      if (prev.steps.length <= 1) return prev;
      return {
        ...prev,
        steps: prev.steps.filter((_, i) => i !== idx).map((s, i) => ({ ...s, stepOrder: i + 1 })),
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!form.name.trim()) {
      setFormError("Workflow name is required.");
      return;
    }
    for (let i = 0; i < form.steps.length; i += 1) {
      const s = form.steps[i];
      if (s.actorType === "specific_role" && !s.specificRoleId) {
        setFormError(`Layer ${i + 1}: Select a specific role.`);
        return;
      }
      if (s.actorType === "specific_user" && !s.specificUserId) {
        setFormError(`Layer ${i + 1}: Select a specific user.`);
        return;
      }
      const hrs = Number(s.timeoutHours);
      if (!Number.isFinite(hrs) || hrs < 1 || hrs > 720) {
        setFormError(`Layer ${i + 1}: SLA hours must be between 1 and 720.`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        model_name: form.model_name,
        trigger_type: form.trigger_type,
        is_active: Boolean(form.is_active),
        conditions: form.departmentId ? { departmentId: Number(form.departmentId) } : {},
        steps: form.steps.map((s, idx) => ({
          stepOrder: idx + 1,
          actorType: s.actorType,
          specificRoleId: s.actorType === "specific_role" ? Number(s.specificRoleId) : null,
          specificUserId: s.actorType === "specific_user" ? Number(s.specificUserId) : null,
          timeoutHours: Number(s.timeoutHours),
          actions: [s.actions || "escalate"],
          updateStatusTo: s.updateStatusTo || "Approved",
        })),
      };

      if (form.id) {
        await axiosInstance.put(`/populate/update/workflows/${form.id}`, payload);
        toast.success("Workflow updated.");
      } else {
        await axiosInstance.post("/populate/create/workflows", payload);
        toast.success("Workflow created.");
      }
      setShowEditor(false);
      await fetchWorkflows();
    } catch (err) {
      setFormError(getUserFriendlyError(err) || "Unable to save workflow.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (wf) => {
    const wid = wf.id ?? wf._id;
    try {
      await axiosInstance.put(`/populate/update/workflows/${wid}`, { is_active: !wf.is_active });
      toast.success(wf.is_active ? "Workflow paused." : "Workflow activated.");
      await fetchWorkflows();
    } catch (err) {
      toast.error(getUserFriendlyError(err) || "Unable to update workflow.");
    }
  };

  const handleDelete = async (wid) => {
    try {
      await axiosInstance.delete(`/populate/delete/workflows/${wid}`);
      toast.success("Workflow deleted.");
      setConfirmDeleteId(null);
      await fetchWorkflows();
    } catch (err) {
      toast.error(getUserFriendlyError(err) || "Unable to delete workflow.");
    }
  };

  if (!isAttendanceLicensed) {
    return (
      <div className="lmx-content py-8" data-attendance-theme>
        <div
          className="border rounded-xl p-6 text-center max-w-md mx-auto"
          style={{ background: "var(--att-surface)", borderColor: "var(--att-border)" }}
        >
          <ShieldAlert className="mx-auto mb-2" style={{ color: "var(--att-ink-muted)" }} size={28} />
          <p className="text-sm font-semibold" style={{ color: "var(--att-ink)" }}>
            Attendance module is not enabled
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="lmx-content py-5 space-y-4" data-attendance-theme>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs mb-1" style={{ color: "var(--att-ink-muted)" }}>
            <button type="button" onClick={() => navigate("/attendance")} className="hover:underline cursor-pointer">
              Attendance
            </button>
            <ChevronRight size={12} aria-hidden="true" />
            <button type="button" onClick={() => navigate("/attendance/policies")} className="hover:underline cursor-pointer">
              Policies
            </button>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="font-medium" style={{ color: "var(--att-ink)" }}>Approval Workflows</span>
          </nav>
          <h1 className="text-xl font-bold flex items-center gap-2" style={{ color: "var(--att-ink)" }}>
            <GitBranch size={18} style={{ color: "var(--att-primary-500)" }} />
            Approval Workflows &amp; SLA
          </h1>
          <p className="text-xs mt-0.5" style={{ color: "var(--att-ink-muted)" }}>
            Configure multi-layer approvers, department routing, and SLA escalation timeouts for attendance requests.
          </p>
        </div>

        {!showEditor && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchWorkflows}
              disabled={loading}
              aria-label="Refresh workflows"
              className="p-2 rounded-lg border cursor-pointer disabled:opacity-50"
              style={{ background: "var(--att-surface)", borderColor: "var(--att-border)", color: "var(--att-ink-muted)" }}
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            </button>
            {canManage && (
              <button
                type="button"
                onClick={openNew}
                className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ background: "var(--att-primary-500)", color: "#FFFFFF" }}
              >
                <Plus size={14} aria-hidden="true" />
                New workflow
              </button>
            )}
          </div>
        )}
      </header>

      {showEditor ? (
        <form
          onSubmit={handleSave}
          className="border rounded-xl p-4 sm:p-5 space-y-4"
          style={{ background: "var(--att-surface)", borderColor: "var(--att-border)" }}
        >
          <div className="flex items-start justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--att-border)" }}>
            <div>
              <h2 className="text-sm font-bold" style={{ color: "var(--att-ink)" }}>
                {form.id ? "Edit approval workflow" : "Create approval workflow"}
              </h2>
              <p className="text-[11px]" style={{ color: "var(--att-ink-muted)" }}>
                Fields marked * are required.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => setShowEditor(false)}
              className="text-xs cursor-pointer"
              style={{ color: "var(--att-ink-muted)" }}
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="wf-name" className="block text-xs font-medium mb-1" style={{ color: "var(--att-ink)" }}>
                Workflow name *
              </label>
              <input
                id="wf-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Enter workflow name"
                className="lmx-input w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: "var(--att-ink)" }}>
                Request type *
              </label>
              <SearchableDropdown
                options={ATTENDANCE_MODELS}
                value={form.model_name}
                onChange={(val) => setForm((f) => ({ ...f, model_name: val }))}
                placeholder="Select request type"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: "var(--att-ink)" }}>
                Department scope
              </label>
              <SearchableDropdown
                options={[
                  { value: "", label: "All departments" },
                  ...departments.map((d) => ({ value: String(d.id ?? d._id), label: d.name })),
                ]}
                value={form.departmentId}
                onChange={(val) => setForm((f) => ({ ...f, departmentId: val }))}
                placeholder="All departments"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: "var(--att-ink)" }}>
                Trigger
              </label>
              <SearchableDropdown
                options={[
                  { value: "Approval", label: "Approval" },
                  { value: "Escalation", label: "Escalation" },
                ]}
                value={form.trigger_type}
                onChange={(val) => setForm((f) => ({ ...f, trigger_type: val }))}
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: "var(--att-border)" }}>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--att-ink)" }}>
                Approval layers &amp; SLA
              </h3>
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({ ...f, steps: [...f.steps, EMPTY_STEP(f.steps.length + 1)] }))
                }
                className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                style={{ color: "var(--att-primary-500)" }}
              >
                <Plus size={13} /> Add layer
              </button>
            </div>

            <div className="space-y-2.5">
              {form.steps.map((step, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border p-3 space-y-2.5"
                  style={{ background: "var(--att-elevated)", borderColor: "var(--att-border)" }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold" style={{ color: "var(--att-primary-500)" }}>
                      Layer {idx + 1}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveStep(idx, -1)}
                        aria-label="Move layer up"
                        className="p-1 rounded border cursor-pointer disabled:opacity-30"
                        style={{ background: "var(--att-surface)", borderColor: "var(--att-border)", color: "var(--att-ink-muted)" }}
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === form.steps.length - 1}
                        onClick={() => moveStep(idx, 1)}
                        aria-label="Move layer down"
                        className="p-1 rounded border cursor-pointer disabled:opacity-30"
                        style={{ background: "var(--att-surface)", borderColor: "var(--att-border)", color: "var(--att-ink-muted)" }}
                      >
                        <ArrowDown size={12} />
                      </button>
                      {form.steps.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeStep(idx)}
                          aria-label="Remove layer"
                          className="p-1 rounded border cursor-pointer"
                          style={{ background: "var(--att-surface)", borderColor: "var(--att-border)", color: "var(--att-error)" }}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium mb-1" style={{ color: "var(--att-ink-muted)" }}>
                        Approver *
                      </label>
                      <SearchableDropdown
                        options={ACTOR_TYPES}
                        value={step.actorType}
                        onChange={(val) => updateStep(idx, { actorType: val })}
                      />
                    </div>

                    {step.actorType === "specific_role" && (
                      <div>
                        <label className="block text-[11px] font-medium mb-1" style={{ color: "var(--att-ink-muted)" }}>
                          Role *
                        </label>
                        <SearchableDropdown
                          options={roles.map((r) => ({ value: String(r.id ?? r._id), label: r.name }))}
                          value={step.specificRoleId}
                          onChange={(val) => updateStep(idx, { specificRoleId: val })}
                          placeholder="Select role"
                        />
                      </div>
                    )}

                    {step.actorType === "specific_user" && (
                      <div>
                        <label className="block text-[11px] font-medium mb-1" style={{ color: "var(--att-ink-muted)" }}>
                          User *
                        </label>
                        <SearchableDropdown
                          options={users.map((u) => ({
                            value: String(u.id ?? u._id),
                            label: `${u.first_name || ""} ${u.last_name || ""}`.trim() || u.username || u.email,
                          }))}
                          value={step.specificUserId}
                          onChange={(val) => updateStep(idx, { specificUserId: val })}
                          placeholder="Select user"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-medium mb-1" style={{ color: "var(--att-ink-muted)" }}>
                        SLA timeout (hours) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={720}
                        required
                        value={step.timeoutHours}
                        onChange={(e) => updateStep(idx, { timeoutHours: e.target.value })}
                        className="lmx-input w-full tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium mb-1" style={{ color: "var(--att-ink-muted)" }}>
                        On SLA breach
                      </label>
                      <SearchableDropdown
                        options={TIMEOUT_ACTIONS}
                        value={step.actions}
                        onChange={(val) => updateStep(idx, { actions: val })}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border px-3 py-2 text-xs"
              style={{ background: "var(--att-error-bg)", borderColor: "var(--att-error)", color: "var(--att-error)" }}
            >
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: "var(--att-border)" }}>
            <button
              type="button"
              disabled={saving}
              onClick={() => setShowEditor(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border cursor-pointer"
              style={{ background: "var(--att-surface)", borderColor: "var(--att-border)", color: "var(--att-ink)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
              style={{ background: "var(--att-primary-500)", color: "#FFFFFF" }}
            >
              {saving ? "Saving..." : form.id ? "Save workflow" : "Create workflow"}
            </button>
          </div>
        </form>
      ) : (
        <DataStateView
          loading={loading}
          error={fetchError}
          isEmpty={workflows.length === 0}
          skeleton={<TableSkeleton rows={4} />}
          emptyTitle="No attendance approval workflows configured"
          emptyDescription="Create a workflow to define multi-layer approvers and SLA escalation timeouts."
          onRetry={fetchWorkflows}
        >
          <div className="overflow-x-auto rounded-xl border" style={{ background: "var(--att-surface)", borderColor: "var(--att-border)" }}>
            <table className="w-full text-left text-xs">
              <thead className="border-b text-[11px] font-medium" style={{ background: "var(--att-elevated)", borderColor: "var(--att-border)", color: "var(--att-ink-muted)" }}>
                <tr>
                  <th className="px-4 py-2.5">Workflow</th>
                  <th className="px-4 py-2.5">Request Type</th>
                  <th className="px-4 py-2.5">Scope</th>
                  <th className="px-4 py-2.5">Layers &amp; SLA</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--att-border)" }}>
                {workflows.map((wf) => {
                  const wid = wf.id ?? wf._id;
                  const steps = Array.isArray(wf.steps) ? wf.steps : [];
                  const slaSummary = steps.length
                    ? steps.map((s) => `${actorLabel(s.actorType)} (${s.timeoutHours || 24}h)`).join(" → ")
                    : "—";
                  return (
                    <tr key={wid} className="transition-colors">
                      <td className="px-4 py-2.5 font-semibold" style={{ color: "var(--att-ink)" }}>
                        {wf.name}
                      </td>
                      <td className="px-4 py-2.5" style={{ color: "var(--att-ink-muted)" }}>
                        {modelLabel(wf.model_name)}
                      </td>
                      <td className="px-4 py-2.5" style={{ color: "var(--att-ink-muted)" }}>
                        {deptLabel(wf.conditions?.departmentId)}
                      </td>
                      <td className="px-4 py-2.5 max-w-md truncate" style={{ color: "var(--att-ink-muted)" }}>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={11} style={{ color: "var(--att-primary-500)" }} />
                          {slaSummary}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium"
                          style={{
                            background: wf.is_active ? "var(--att-success-bg)" : "var(--att-warning-bg)",
                            color: wf.is_active ? "var(--att-success)" : "var(--att-warning)",
                          }}
                        >
                          {wf.is_active ? "Active" : "Paused"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {canManage ? (
                          confirmDeleteId === wid ? (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleDelete(wid)}
                                className="text-xs font-semibold cursor-pointer"
                                style={{ color: "var(--att-error)" }}
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-xs cursor-pointer"
                                style={{ color: "var(--att-ink-muted)" }}
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => openEdit(wf)}
                                className="text-xs font-medium hover:underline cursor-pointer"
                                style={{ color: "var(--att-primary-500)" }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(wf)}
                                className="text-xs cursor-pointer"
                                style={{ color: "var(--att-ink-muted)" }}
                              >
                                {wf.is_active ? "Pause" : "Activate"}
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${wf.name}`}
                                onClick={() => setConfirmDeleteId(wid)}
                                className="cursor-pointer"
                                style={{ color: "var(--att-ink-muted)" }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </span>
                          )
                        ) : (
                          <span style={{ color: "var(--att-ink-muted)" }}>Read only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </DataStateView>
      )}
    </div>
  );
}
