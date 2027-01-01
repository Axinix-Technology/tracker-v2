import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axiosInstance from "../../../api/axiosInstance.js";
import { getUserFriendlyError } from "../../../utils/formatters.js";
import { usePermissions } from "../../../hooks/usePermissions.js";
import { useModuleAccess } from "../../../hooks/useModuleAccess.js";
import SearchableDropdown from "../../../components/Common/SearchableDropdown.jsx";
import "../../../styles/attendanceTheme.css";
import { Check, ChevronRight, Lock, Plus, RefreshCw, ShieldAlert, Trash2 } from "lucide-react";

const WEEK_DAY_LABELS = [
  { idx: 0, label: "Mon" },
  { idx: 1, label: "Tue" },
  { idx: 2, label: "Wed" },
  { idx: 3, label: "Thu" },
  { idx: 4, label: "Fri" },
  { idx: 5, label: "Sat" },
  { idx: 6, label: "Sun" },
];

const STARTER_PRESETS = [
  {
    id: "standard",
    label: "Standard office",
    note: "15m grace · 4h half / 8h full · 2h permission",
    values: {
      name: "Standard Office Policy",
      grace_period_mins: 15,
      half_day_threshold_hours: 4,
      full_day_threshold_hours: 8,
      permission_quota_hours: 2,
      geo_fence_enabled: false,
      geo_fence_strict_block: false,
      office_latitude: "",
      office_longitude: "",
      geo_fence_radius_meters: 200,
      status: 1,
    },
  },
  {
    id: "flexible",
    label: "Flexible / remote",
    note: "30m grace · 4h half / 8h full · no geo-fence",
    values: {
      name: "Flexible Remote Policy",
      grace_period_mins: 30,
      half_day_threshold_hours: 4,
      full_day_threshold_hours: 8,
      permission_quota_hours: 4,
      geo_fence_enabled: false,
      geo_fence_strict_block: false,
      office_latitude: "",
      office_longitude: "",
      geo_fence_radius_meters: 200,
      status: 1,
    },
  },
  {
    id: "onsite",
    label: "On-site shift",
    note: "5m grace · 4.5h half / 8.5h full · geo-fence on",
    values: {
      name: "On-Site Shift Policy",
      grace_period_mins: 5,
      half_day_threshold_hours: 4.5,
      full_day_threshold_hours: 8.5,
      permission_quota_hours: 1,
      geo_fence_enabled: true,
      geo_fence_strict_block: false,
      office_latitude: "",
      office_longitude: "",
      geo_fence_radius_meters: 200,
      status: 1,
    },
  },
];

const EMPTY_FORM = {
  id: null,
  name: "",
  grace_period_mins: 15,
  half_day_threshold_hours: 4,
  full_day_threshold_hours: 8,
  permission_quota_hours: 2,
  geo_fence_enabled: false,
  geo_fence_strict_block: false,
  office_latitude: "",
  office_longitude: "",
  geo_fence_radius_meters: 200,
  auto_checkout_enabled: false,
  auto_checkout_grace_mins: 60,
  require_selfie_on_punch: false,
  block_mock_gps: false,
  max_optional_holidays: 0,
  overtime_enabled: true,
  overtime_multiplier: 1.5,
  late_permission_offset_enabled: false,
  week_off_days: [5, 6],
  status: 1,
};

const toFormState = (policy) => ({
  id: policy.id ?? policy._id ?? null,
  name: policy.name || "",
  grace_period_mins: Number(policy.grace_period_mins ?? 15),
  half_day_threshold_hours: Number(policy.half_day_threshold_hours ?? 4),
  full_day_threshold_hours: Number(policy.full_day_threshold_hours ?? 8),
  permission_quota_hours: Number(policy.permission_quota_hours ?? 2),
  geo_fence_enabled: Boolean(policy.geo_fence_enabled),
  geo_fence_strict_block: Boolean(policy.geo_fence_strict_block),
  office_latitude: policy.office_latitude ?? "",
  office_longitude: policy.office_longitude ?? "",
  geo_fence_radius_meters: Number(policy.geo_fence_radius_meters ?? 200),
  auto_checkout_enabled: Boolean(policy.auto_checkout_enabled),
  auto_checkout_grace_mins: Number(policy.auto_checkout_grace_mins ?? 60),
  require_selfie_on_punch: Boolean(policy.require_selfie_on_punch),
  block_mock_gps: Boolean(policy.block_mock_gps),
  max_optional_holidays: Number(policy.max_optional_holidays ?? 0),
  overtime_enabled: policy.overtime_enabled ?? true,
  overtime_multiplier: Number(policy.overtime_multiplier ?? 1.5),
  late_permission_offset_enabled: Boolean(policy.late_permission_offset_enabled),
  week_off_days: Array.isArray(policy.week_off_days) ? policy.week_off_days : [5, 6],
  status: Number(policy.status ?? 1),
});

export default function AttendancePoliciesPage() {
  const navigate = useNavigate();
  const { can, isSuperAdmin } = usePermissions();
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");

  const canManagePolicies = Boolean(
    isSuperAdmin || can("create", "attendance_policies") || can("update", "attendance_policies")
  );
  const canReadPolicies = Boolean(
    isSuperAdmin || canManagePolicies || can("read", "attendance_policies")
  );

  const [policies, setPolicies] = useState([]);
  const [policyAssignments, setPolicyAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [entitlementError, setEntitlementError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [formError, setFormError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const fetchPolicies = useCallback(async () => {
    if (!isAttendanceLicensed || !canReadPolicies) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setFetchError("");
    setEntitlementError(null);
    try {
      const [polRes, assignRes] = await Promise.all([
        axiosInstance.post("/populate/read/attendance_policies", {
          page: 1,
          limit: 50,
          sort: { created_at: -1 },
        }),
        axiosInstance
          .post("/populate/read/policy_assignments", {
            filter: { status: 1 },
            limit: 1000,
          })
          .catch(() => ({ data: { data: [] } })),
      ]);
      setPolicies(polRes.data?.data || []);
      setPolicyAssignments(assignRes.data?.data || []);
    } catch (err) {
      const errObj = err?.response?.data?.error;
      const errCode = errObj?.code;
      if (errCode === "FEATURE_NOT_ENTITLED" || errCode === "MODULE_NOT_SUBSCRIBED") {
        setEntitlementError({
          code: errCode,
          message: errObj?.message || "This feature is not included in your current plan.",
          tier: errObj?.details?.tier || "",
        });
      } else {
        setFetchError(getUserFriendlyError(err, "Unable to load attendance policies right now."));
      }
      setPolicies([]);
    } finally {
      setLoading(false);
    }
  }, [isAttendanceLicensed, canReadPolicies]);

  useEffect(() => {
    fetchPolicies();
  }, [fetchPolicies]);

  const openNew = (presetValues = null) => {
    setFormError("");
    setForm(presetValues ? { ...EMPTY_FORM, ...presetValues } : { ...EMPTY_FORM });
    setShowEditor(true);
  };

  const openEdit = (policy) => {
    setFormError("");
    setForm(toFormState(policy));
    setShowEditor(true);
  };

  const validateAndBuildPayload = () => {
    const name = form.name.trim();
    if (!name) return { error: "Enter a policy name." };

    const grace = Number(form.grace_period_mins);
    const halfDay = Number(form.half_day_threshold_hours);
    const fullDay = Number(form.full_day_threshold_hours);
    const perm = Number(form.permission_quota_hours);
    const radius = Number(form.geo_fence_radius_meters);

    if (!Number.isFinite(grace) || grace < 0 || grace > 180) {
      return { error: "Grace period must be between 0 and 180 minutes." };
    }
    if (!Number.isFinite(halfDay) || halfDay <= 0 || halfDay >= 24) {
      return { error: "Half-day minimum hours must be greater than 0 and under 24." };
    }
    if (!Number.isFinite(fullDay) || fullDay <= halfDay || fullDay > 24) {
      return { error: "Full-day minimum hours must be greater than half-day hours (max 24)." };
    }
    if (!Number.isFinite(perm) || perm < 0 || perm > 40) {
      return { error: "Permission quota must be between 0 and 40 hours." };
    }

    const latEmpty = form.office_latitude === "" || form.office_latitude === null;
    const lonEmpty = form.office_longitude === "" || form.office_longitude === null;
    const lat = latEmpty ? null : Number(form.office_latitude);
    const lon = lonEmpty ? null : Number(form.office_longitude);

    if (form.geo_fence_enabled && form.geo_fence_strict_block) {
      if (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon)) {
        return { error: "Enter office latitude and longitude before turning on strict geo-fence block." };
      }
      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return { error: "Latitude must be -90 to 90 and longitude -180 to 180." };
      }
      if (!Number.isFinite(radius) || radius < 10) {
        return { error: "Geo-fence radius must be at least 10 meters." };
      }
    } else if (!latEmpty || !lonEmpty) {
      if ((lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) ||
          (lon !== null && (!Number.isFinite(lon) || lon < -180 || lon > 180))) {
        return { error: "Latitude must be -90 to 90 and longitude -180 to 180." };
      }
    }

    return {
      payload: {
        name,
        grace_period_mins: Math.round(grace),
        half_day_threshold_hours: halfDay,
        full_day_threshold_hours: fullDay,
        permission_quota_hours: perm,
        geo_fence_enabled: Boolean(form.geo_fence_enabled),
        geo_fence_strict_block: Boolean(form.geo_fence_enabled && form.geo_fence_strict_block),
        office_latitude: lat,
        office_longitude: lon,
        geo_fence_radius_meters: Math.max(10, Math.round(Number.isFinite(radius) ? radius : 200)),
        auto_checkout_enabled: Boolean(form.auto_checkout_enabled),
        auto_checkout_grace_mins: Math.max(15, Math.round(Number(form.auto_checkout_grace_mins || 60))),
        require_selfie_on_punch: Boolean(form.require_selfie_on_punch),
        block_mock_gps: Boolean(form.block_mock_gps),
        max_optional_holidays: Math.max(0, Math.round(Number(form.max_optional_holidays || 0))),
        overtime_enabled: Boolean(form.overtime_enabled),
        overtime_multiplier: Math.max(1, Number(form.overtime_multiplier || 1.5)),
        late_permission_offset_enabled: Boolean(form.late_permission_offset_enabled),
        week_off_days: Array.isArray(form.week_off_days) ? form.week_off_days : [5, 6],
        status: Number(form.status) === 0 ? 0 : 1,
      },
    };
  };

  const assignedCountByPolicy = policyAssignments.reduce((acc, pa) => {
    const pid = String(pa.policy_id ?? pa.policy?.id ?? pa.policy?._id ?? pa.policy ?? "");
    if (pid) acc[pid] = (acc[pid] || 0) + 1;
    return acc;
  }, {});

  const activePolicyCount = policies.filter((p) => Number(p.status ?? 1) === 1).length;

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canManagePolicies || saving) return;
    const { error, payload } = validateAndBuildPayload();
    if (error) {
      setFormError(error);
      return;
    }
    if (form.id && payload.status === 0 && activePolicyCount <= 1) {
      const target = policies.find((p) => String(p.id ?? p._id) === String(form.id));
      if (target && Number(target.status ?? 1) === 1) {
        setFormError("Cannot deactivate the organization's only active policy. Create or activate another policy first.");
        return;
      }
    }
    setFormError("");
    setSaving(true);
    try {
      if (form.id) {
        await axiosInstance.put(`/populate/update/attendance_policies/${form.id}`, payload);
        toast.success("Attendance policy updated");
      } else {
        await axiosInstance.post("/populate/create/attendance_policies", payload);
        toast.success("Attendance policy created");
      }
      setShowEditor(false);
      setForm({ ...EMPTY_FORM });
      await fetchPolicies();
    } catch (err) {
      setFormError(getUserFriendlyError(err, "Failed to save attendance policy."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (policyId) => {
    if (!canManagePolicies || saving) return;
    const assignedCnt = assignedCountByPolicy[String(policyId)] || 0;
    if (assignedCnt > 0) {
      toast.error(`Cannot delete: assigned to ${assignedCnt} scope(s)/employee(s).`);
      setConfirmDeleteId(null);
      return;
    }
    const target = policies.find((p) => String(p.id ?? p._id) === String(policyId));
    if (target && Number(target.status ?? 1) === 1 && activePolicyCount <= 1) {
      toast.error("Cannot delete the organization's only active policy.");
      setConfirmDeleteId(null);
      return;
    }
    setSaving(true);
    try {
      await axiosInstance.delete(`/populate/delete/attendance_policies/${policyId}`);
      toast.success("Policy removed");
      setConfirmDeleteId(null);
      await fetchPolicies();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to remove attendance policy"));
    } finally {
      setSaving(false);
    }
  };

  if (!isAttendanceLicensed || !canReadPolicies) {
    return (
      <div data-module="hr" data-attendance-theme="teal" className="h-full flex items-center justify-center bg-canvas text-ink p-4">
        <div className="max-w-md rounded-xl border border-hairline bg-surface p-5 text-center space-y-3">
          <ShieldAlert size={28} className="mx-auto text-ink-muted" />
          <h1 className="text-base font-semibold">
            {!isAttendanceLicensed ? "Attendance Module Not Enabled" : "Policy Settings Restricted"}
          </h1>
          <p className="text-xs text-ink-muted max-w-[65ch] mx-auto">
            {!isAttendanceLicensed
              ? "Your workspace subscription does not include the Attendance module."
              : "Your role does not have permission to view or edit attendance policies."}
          </p>
          <button
            type="button"
            onClick={() => navigate("/attendance")}
            className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Go to My Attendance
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5"
    >
      <div className="w-full space-y-5">
        {/* Quiet Breadcrumb + Single-Focus Header */}
        <header className="space-y-1 border-b border-hairline-soft pb-3">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-muted">
            <button
              type="button"
              onClick={() => navigate("/attendance")}
              className="hover:text-ink cursor-pointer"
            >
              Attendance
            </button>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">Policies</span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-[20px] font-semibold tracking-tight text-ink">
              Attendance Policies
            </h1>

            {!showEditor && !entitlementError && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchPolicies}
                  disabled={loading}
                  aria-label="Refresh policies"
                  className="p-2 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
                </button>
                {canManagePolicies && (
                  <button
                    type="button"
                    onClick={() => openNew()}
                    className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                  >
                    <Plus size={14} aria-hidden="true" />
                    New policy
                  </button>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Inline Policy Editor */}
        {showEditor ? (
          <form
            onSubmit={handleSave}
            className="bg-surface border border-hairline rounded-xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-hairline pb-3">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  {form.id ? "Edit attendance policy" : "Create attendance policy"}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Fields marked * are required.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setShowEditor(false);
                  setFormError("");
                }}
                className="text-xs text-ink-muted hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
            </div>

            {/* Quick Presets (Only on Create) */}
            {!form.id && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-ink-muted block">Start from a preset</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {STARTER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        if (form.name.trim() && !window.confirm(`Replace current draft with "${preset.label}" preset?`)) {
                          return;
                        }
                        setFormError("");
                        setForm({ ...EMPTY_FORM, ...preset.values });
                      }}
                      className="text-left rounded-lg border border-hairline bg-surface hover:bg-surface-1 px-3 py-2.5 cursor-pointer transition-colors"
                    >
                      <div className="text-xs font-semibold text-ink">{preset.label}</div>
                      <div className="text-[11px] text-ink-muted mt-0.5">{preset.note}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Core Rules */}
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pol-name" className="block text-xs font-medium text-ink mb-1">
                    Policy name *
                  </label>
                  <input
                    id="pol-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Enter policy name"
                    className="lmx-input w-full"
                  />
                </div>
                <div>
                  <label htmlFor="pol-status" className="block text-xs font-medium text-ink mb-1">
                    Status
                  </label>
                  <SearchableDropdown
                    id="pol-status"
                    size="sm"
                    ariaLabel="Status"
                    options={[
                      { value: "1", label: "Active" },
                      { value: "0", label: "Inactive" },
                    ]}
                    value={String(form.status)}
                    onChange={(val) => setForm((p) => ({ ...p, status: Number(val) }))}
                    placeholder="Select status"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label htmlFor="pol-grace" className="block text-xs font-medium text-ink mb-1">
                    Grace (mins)
                  </label>
                  <input
                    id="pol-grace"
                    type="number"
                    min={0}
                    max={180}
                    value={form.grace_period_mins}
                    onChange={(e) => setForm((p) => ({ ...p, grace_period_mins: e.target.value }))}
                    className="lmx-input w-full tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="pol-half" className="block text-xs font-medium text-ink mb-1">
                    Half-day min (hrs)
                  </label>
                  <input
                    id="pol-half"
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={23}
                    value={form.half_day_threshold_hours}
                    onChange={(e) => setForm((p) => ({ ...p, half_day_threshold_hours: e.target.value }))}
                    className="lmx-input w-full tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="pol-full" className="block text-xs font-medium text-ink mb-1">
                    Full-day min (hrs)
                  </label>
                  <input
                    id="pol-full"
                    type="number"
                    step="0.5"
                    min={1}
                    max={24}
                    value={form.full_day_threshold_hours}
                    onChange={(e) => setForm((p) => ({ ...p, full_day_threshold_hours: e.target.value }))}
                    className="lmx-input w-full tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="pol-perm" className="block text-xs font-medium text-ink mb-1">
                    Permission / mo (hrs)
                  </label>
                  <input
                    id="pol-perm"
                    type="number"
                    step="0.5"
                    min={0}
                    max={40}
                    value={form.permission_quota_hours}
                    onChange={(e) => setForm((p) => ({ ...p, permission_quota_hours: e.target.value }))}
                    className="lmx-input w-full tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Per-Policy Geo-Fence Section */}
            <div className="border-t border-hairline-soft pt-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">Office geo-fence</h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Optional location boundary for punch in &amp; out. Approved WFH days are automatically exempted.
                </p>
              </div>
              <div className="flex flex-wrap gap-5 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.geo_fence_enabled}
                    onChange={(e) => setForm((p) => ({ ...p, geo_fence_enabled: e.target.checked }))}
                  />
                  <span>Enable geo-fencing</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.geo_fence_strict_block}
                    disabled={!form.geo_fence_enabled}
                    onChange={(e) => setForm((p) => ({ ...p, geo_fence_strict_block: e.target.checked }))}
                  />
                  <span>Block punch outside radius</span>
                </label>
              </div>

              {form.geo_fence_enabled && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="pol-lat" className="block text-[11px] font-medium text-ink-muted mb-1">
                      Office latitude
                    </label>
                    <input
                      id="pol-lat"
                      type="number"
                      step="any"
                      value={form.office_latitude}
                      onChange={(e) => setForm((p) => ({ ...p, office_latitude: e.target.value }))}
                      placeholder="Enter latitude"
                      className="lmx-input w-full text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="pol-lon" className="block text-[11px] font-medium text-ink-muted mb-1">
                      Office longitude
                    </label>
                    <input
                      id="pol-lon"
                      type="number"
                      step="any"
                      value={form.office_longitude}
                      onChange={(e) => setForm((p) => ({ ...p, office_longitude: e.target.value }))}
                      placeholder="Enter longitude"
                      className="lmx-input w-full text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="pol-rad" className="block text-[11px] font-medium text-ink-muted mb-1">
                      Radius (meters)
                    </label>
                    <input
                      id="pol-rad"
                      type="number"
                      min={10}
                      value={form.geo_fence_radius_meters}
                      onChange={(e) => setForm((p) => ({ ...p, geo_fence_radius_meters: e.target.value }))}
                      placeholder="200"
                      className="lmx-input w-full text-xs tabular-nums"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-hairline-soft text-xs text-ink">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.auto_checkout_enabled}
                    onChange={(e) => setForm((p) => ({ ...p, auto_checkout_enabled: e.target.checked }))}
                  />
                  <span>Auto-checkout unclosed punches</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.require_selfie_on_punch}
                    onChange={(e) => setForm((p) => ({ ...p, require_selfie_on_punch: e.target.checked }))}
                  />
                  <span>Require selfie on punch in</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.block_mock_gps}
                    onChange={(e) => setForm((p) => ({ ...p, block_mock_gps: e.target.checked }))}
                  />
                  <span>Block mock GPS locations</span>
                </label>
                <div className="flex items-center gap-2">
                  <label htmlFor="pol-opt-hol" className="text-[11px] font-medium text-ink-muted whitespace-nowrap">
                    Max optional holidays/yr
                  </label>
                  <input
                    id="pol-opt-hol"
                    type="number"
                    min={0}
                    max={20}
                    value={form.max_optional_holidays}
                    onChange={(e) => setForm((p) => ({ ...p, max_optional_holidays: e.target.value }))}
                    className="lmx-input w-20 text-xs tabular-nums"
                  />
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.overtime_enabled)}
                    onChange={(e) => setForm((p) => ({ ...p, overtime_enabled: e.target.checked }))}
                  />
                  <span>Enable overtime tracking</span>
                </label>
                {form.overtime_enabled && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="pol-ot-mult" className="text-[11px] font-medium text-ink-muted whitespace-nowrap">
                      OT multiplier
                    </label>
                    <input
                      id="pol-ot-mult"
                      type="number"
                      step="0.25"
                      min={1}
                      max={4}
                      value={form.overtime_multiplier}
                      onChange={(e) => setForm((p) => ({ ...p, overtime_multiplier: e.target.value }))}
                      className="lmx-input w-20 text-xs tabular-nums"
                    />
                  </div>
                )}
                <label className="inline-flex items-center gap-2 cursor-pointer sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={Boolean(form.late_permission_offset_enabled)}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, late_permission_offset_enabled: e.target.checked }))
                    }
                  />
                  <span>Offset late penalties against permission quota</span>
                </label>
              </div>

              <div className="pt-2 border-t border-hairline-soft space-y-1.5">
                <span className="block text-[11px] font-medium text-ink-muted">Week-off days</span>
                <div className="flex flex-wrap gap-1.5">
                  {WEEK_DAY_LABELS.map((d) => {
                    const active = (form.week_off_days || []).includes(d.idx);
                    return (
                      <button
                        key={d.idx}
                        type="button"
                        onClick={() => {
                          setForm((p) => {
                            const cur = Array.isArray(p.week_off_days) ? p.week_off_days : [];
                            const next = active ? cur.filter((x) => x !== d.idx) : [...cur, d.idx].sort((a, b) => a - b);
                            return { ...p, week_off_days: next };
                          });
                        }}
                        className="px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer"
                        style={
                          active
                            ? { background: "var(--att-primary-50)", borderColor: "var(--att-primary-600)", color: "var(--att-primary-600)" }
                            : { background: "var(--att-surface)", borderColor: "var(--att-border)", color: "var(--att-text-muted)" }
                        }
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {formError && (
              <p className="text-xs font-medium" style={{ color: "var(--att-error)" }}>
                {formError}
              </p>
            )}

            <div className="pt-3 border-t border-hairline flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setShowEditor(false);
                  setFormError("");
                }}
                className="tracker-btn-ghost cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="att-tx att-press inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
              >
                <Check size={13} aria-hidden="true" />
                {saving ? "Saving..." : form.id ? "Save changes" : "Create policy"}
              </button>
            </div>
          </form>
        ) : (
          /* Primary Policy List */
          <div className="bg-surface border border-hairline rounded-xl overflow-hidden">
            {loading ? (
              <div className="py-16 text-center text-xs text-ink-muted">Loading attendance policies…</div>
            ) : entitlementError ? (
              <div className="py-14 px-6 text-center space-y-3">
                <div className="mx-auto w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center text-amber-600">
                  <Lock size={18} />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <p className="text-sm font-semibold text-ink">
                    Upgrade Required{entitlementError.tier ? ` (${entitlementError.tier} plan)` : ""}
                  </p>
                  <p className="text-xs text-ink-muted leading-relaxed">{entitlementError.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/attendance")}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold border border-hairline bg-surface-1 hover:bg-surface-2 text-ink cursor-pointer"
                >
                  Back to Attendance
                </button>
              </div>
            ) : fetchError ? (
              <div className="py-14 px-4 text-center space-y-2.5">
                <p className="text-sm font-semibold text-ink">Unable to load policies</p>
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
            ) : policies.length === 0 ? (
              <div className="p-6 sm:p-8 space-y-5">
                <div className="text-center max-w-md mx-auto space-y-1">
                  <h2 className="text-sm font-semibold text-ink">No attendance policy yet</h2>
                  <p className="text-xs text-ink-muted">
                    {canManagePolicies
                      ? "Pick a starter preset below to get configured in seconds — you can adjust every number before saving."
                      : "Ask your HR administrator to configure an attendance policy."}
                  </p>
                </div>

                {canManagePolicies && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto">
                    {STARTER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => openNew(preset.values)}
                        className="att-tx text-left rounded-xl border border-hairline bg-surface hover:border-[var(--att-primary-600)] px-4 py-3.5 cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-ink">{preset.label}</div>
                        <div className="text-[11px] text-ink-muted mt-1">{preset.note}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-ink">
                  <thead className="bg-surface-1/60 border-b border-hairline text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-3">Policy</th>
                      <th className="px-4 py-3">Grace</th>
                      <th className="px-4 py-3">Half / Full day</th>
                      <th className="px-4 py-3">Permission</th>
                      <th className="px-4 py-3">Geo-fence</th>
                      <th className="px-4 py-3">Assigned</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-soft">
                    {policies.map((p) => {
                      const pid = p.id ?? p._id;
                      const isActive = Number(p.status ?? 1) === 1;
                      return (
                        <tr key={pid} className="hover:bg-surface-1/40 transition-colors">
                          <td className="px-5 py-3.5 font-semibold text-ink">{p.name}</td>
                          <td className="px-4 py-3.5 text-ink-muted tabular-nums">
                            {p.grace_period_mins ?? 15}m
                          </td>
                          <td className="px-4 py-3.5 text-ink-muted tabular-nums">
                            {p.half_day_threshold_hours ?? 4}h / {p.full_day_threshold_hours ?? 8}h
                          </td>
                          <td className="px-4 py-3.5 text-ink-muted tabular-nums">
                            {p.permission_quota_hours ?? 2}h / mo
                          </td>
                          <td className="px-4 py-3.5 text-ink-muted">
                            {p.geo_fence_enabled
                              ? p.geo_fence_strict_block
                                ? `Blocked (${p.geo_fence_radius_meters ?? 200}m)`
                                : `On (${p.geo_fence_radius_meters ?? 200}m)`
                              : "Off"}
                          </td>
                          <td className="px-4 py-3.5 tabular-nums">
                            {(assignedCountByPolicy[String(pid)] || 0) > 0 ? (
                              <button
                                type="button"
                                onClick={() => navigate("/master-data/employees")}
                                className="text-xs font-semibold underline cursor-pointer"
                                style={{ color: "var(--att-primary-600)" }}
                              >
                                {assignedCountByPolicy[String(pid)]}
                              </button>
                            ) : (
                              <span className="text-ink-muted">0</span>
                            )}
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
                              confirmDeleteId === pid ? (
                                <span className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={saving}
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
                                    onClick={() => openEdit(p)}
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
        )}

      </div>
    </div>
  );
}
