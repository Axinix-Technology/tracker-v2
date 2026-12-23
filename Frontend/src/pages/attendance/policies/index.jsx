import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import axiosInstance from '../../../api/axiosInstance.js';
import { getUserFriendlyError } from '../../../utils/formatters.js';
import { usePermissions } from '../../../hooks/usePermissions.js';
import AttendancePolicyEditor from '@components/Attendance/AttendancePolicyEditor.jsx';
import AttendancePreviewModal from '@components/Attendance/AttendancePreviewModal.jsx';

export default function attendance_policiesPage() {
  const { can } = usePermissions();
  const canManagePolicies = can('create', 'attendance_policies') || can('update', 'attendance_policies');

  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [showEditor, setShowEditor] = useState(false);
  const [sandboxPolicy, setSandboxPolicy] = useState(null);
  const [showSandbox, setShowSandbox] = useState(false);

  const fetchPolicies = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.post('/populate/read/attendance_policies', {
        page: 1,
        limit: 50,
        sort: { createdAt: -1 }
      });
      setPolicies(res.data?.data || res.data || []);
    } catch (err) {
      console.error('Failed to fetch attendance policies:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, []);

  const handleSavePolicy = async (formData) => {
    try {
      if (formData._id) {
        await axiosInstance.put(`/populate/update/attendance_policies/${formData._id}`, formData);
      } else {
        await axiosInstance.post('/populate/create/attendance_policies', formData);
      }
      setShowEditor(false);
      setEditingPolicy(null);
      fetchPolicies();
      toast.success('Attendance policy saved');
    } catch (err) {
      toast.error(getUserFriendlyError(err, 'Failed to save attendance policy'));
    }
  };

  const handleOpenSandbox = (policy) => {
    setSandboxPolicy(policy);
    setShowSandbox(true);
  };

  return (
    <div className="px-4 py-3 sm:px-6 sm:py-4 max-w-7xl mx-auto space-y-5 bg-canvas min-h-full" data-module="hr">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-hairline-soft">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight">Attendance Rule Configurator</h1>
          <p className="text-sm text-ink-subtle mt-0.5">
            Manage company, branch, department & employee-specific attendance policies
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => handleOpenSandbox(editingPolicy || policies[0])}
            className="tracker-btn-secondary inline-flex items-center gap-1.5 h-9 px-3.5 text-xs whitespace-nowrap cursor-pointer"
          >
            <span>⚡</span> Test Preview Sandbox
          </button>
          {canManagePolicies && (
            <button
              onClick={() => { setEditingPolicy(null); setShowEditor(true); }}
              className="tracker-btn-brand inline-flex items-center gap-1.5 h-9 px-4 text-xs whitespace-nowrap cursor-pointer"
            >
              <span>+</span> New Attendance Policy
            </button>
          )}
        </div>
      </div>

      {/* Main View: Editor OR Datatable List */}
      {showEditor ? (
        <AttendancePolicyEditor
          initialData={editingPolicy}
          onSave={handleSavePolicy}
          onCancel={() => { setShowEditor(false); setEditingPolicy(null); }}
          onTestDryRun={(currentForm) => handleOpenSandbox(currentForm)}
        />
      ) : (
        <div className="tracker-card">
          <div className="px-6 py-4 border-b border-hairline-soft bg-surface-1/40 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[var(--module-accent)]"></div>
              <span className="text-sm font-semibold text-ink">Configured Attendance Policies ({policies.length})</span>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-ink-subtle text-sm">Loading attendance policies...</div>
          ) : policies.length === 0 ? (
            <div className="p-12 text-center space-y-4">
              <div className="text-ink-subtle text-sm">No attendance policies configured yet.</div>
              <button
                onClick={() => { setEditingPolicy(null); setShowEditor(true); }}
                className="tracker-btn-brand"
              >
                Create Initial Policy
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-ink">
                <thead className="bg-surface-1/60 border-b border-hairline-soft text-xs uppercase tracking-wider text-ink-subtle font-semibold">
                  <tr>
                    <th className="px-6 py-3.5">Policy Name</th>
                    <th className="px-6 py-3.5">Assignment Scope</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5">Punctuality Grace</th>
                    <th className="px-6 py-3.5">Full Day Min</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline-soft">
                  {policies.map((p) => (
                    <tr key={p._id} className="hover:bg-surface-1/50 transition-colors">
                      <td className="px-6 py-4 font-medium text-ink">
                        <button
                          type="button"
                          onClick={() => { setEditingPolicy(p); setShowEditor(true); }}
                          className="text-left font-bold text-ink hover:text-brand transition-colors cursor-pointer"
                        >
                          {p.name}
                        </button>
                        {p.description && <div className="text-xs text-ink-subtle font-normal mt-0.5">{p.description}</div>}
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-surface-chip text-ink-muted border border-hairline-soft">
                          {p.assignmentType || 'Company'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${p.status === 'Active' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' :
                            p.status === 'Draft' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' :
                              'bg-surface-chip text-ink-subtle border-hairline-soft'
                          }`}>
                          <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                          {p.status || 'Active'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-ink-muted">
                        {p.shiftConfig?.graceMinutesCheckIn || p.graceMinutes || 15} mins
                      </td>
                      <td className="px-6 py-4 text-ink-muted">
                        {p.attendanceRules?.fullDayMinHours || p.fullDayHours || 8.0} hrs
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <button
                          onClick={() => handleOpenSandbox(p)}
                          className="px-3 py-1.5 text-xs font-semibold text-brand hover:bg-surface-1 rounded-md border border-hairline-soft transition-colors cursor-pointer"
                        >
                          ⚡ Test
                        </button>
                        <button
                          onClick={() => { setEditingPolicy(p); setShowEditor(true); }}
                          className="px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-1 rounded-md border border-hairline-soft transition-colors cursor-pointer"
                        >
                          View / Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Geo-Fence Safe Block & Self-Service Biometric API Notes */}
      {!showEditor && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <GeoFencePolicyCard
            policy={policies[0]}
            canManage={canManagePolicies}
            onSaved={fetchPolicies}
          />
          <BiometricGuideCard />
        </div>
      )}

      {/* Sandbox Simulation Modal */}
      <AttendancePreviewModal
        policy={sandboxPolicy}
        isOpen={showSandbox}
        onClose={() => setShowSandbox(false)}
      />
    </div>
  );
}

function GeoFencePolicyCard({ policy, canManage, onSaved }) {
  const [enabled, setEnabled] = useState(Boolean(policy?.geo_fence_enabled));
  const [strictBlock, setStrictBlock] = useState(Boolean(policy?.geo_fence_strict_block));
  const [lat, setLat] = useState(policy?.office_latitude ?? '');
  const [lon, setLon] = useState(policy?.office_longitude ?? '');
  const [radius, setRadius] = useState(policy?.geo_fence_radius_meters ?? 200);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEnabled(Boolean(policy?.geo_fence_enabled));
    setStrictBlock(Boolean(policy?.geo_fence_strict_block));
    setLat(policy?.office_latitude ?? '');
    setLon(policy?.office_longitude ?? '');
    setRadius(policy?.geo_fence_radius_meters ?? 200);
  }, [policy?.id, policy?.geo_fence_enabled, policy?.geo_fence_strict_block, policy?.office_latitude, policy?.office_longitude, policy?.geo_fence_radius_meters]);

  const handleSave = async () => {
    if (!policy?.id) {
      toast.error('Create an attendance policy first before configuring geo-fencing.');
      return;
    }
    if (enabled && strictBlock && (lat === '' || lon === '' || Number(radius) <= 0)) {
      toast.error('Enter valid office latitude, longitude, and a positive radius before enabling strict block.');
      return;
    }
    setSaving(true);
    try {
      await axiosInstance.put(`/populate/update/attendance_policies/${policy.id}`, {
        geo_fence_enabled: enabled,
        geo_fence_strict_block: strictBlock,
        office_latitude: lat === '' ? null : Number(lat),
        office_longitude: lon === '' ? null : Number(lon),
        geo_fence_radius_meters: Number(radius) || 200,
      });
      toast.success('Geo-fence settings saved');
      onSaved?.();
    } catch (err) {
      toast.error(getUserFriendlyError(err, 'Failed to save geo-fence settings'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="tracker-card p-5 space-y-3.5">
      <div>
        <h2 className="text-sm font-bold text-ink">Geo-Fence Safe Block</h2>
        <p className="text-xs text-ink-muted mt-0.5">
          Optionally restrict punch in &amp; out to your office radius. Approved WFH requests are automatically exempted.
        </p>
      </div>
      <div className="flex flex-wrap gap-4 text-xs">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={enabled} disabled={!canManage} onChange={(e) => setEnabled(e.target.checked)} />
          <span>Enable geo-fencing</span>
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={strictBlock} disabled={!canManage || !enabled} onChange={(e) => setStrictBlock(e.target.checked)} />
          <span>Strict block outside radius</span>
        </label>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <div>
          <label className="text-[11px] font-medium text-ink-muted block mb-1">Office Latitude</label>
          <input
            type="number"
            step="any"
            value={lat}
            disabled={!canManage}
            onChange={(e) => setLat(e.target.value)}
            placeholder="Enter latitude"
            className="lmx-input text-xs py-1.5 px-2.5"
          />
        </div>
        <div>
          <label className="text-[11px] font-medium text-ink-muted block mb-1">Office Longitude</label>
          <input
            type="number"
            step="any"
            value={lon}
            disabled={!canManage}
            onChange={(e) => setLon(e.target.value)}
            placeholder="Enter longitude"
            className="lmx-input text-xs py-1.5 px-2.5"
          />
        </div>
        <div>
          <label className="text-[11px] font-medium text-ink-muted block mb-1">Radius (meters)</label>
          <input
            type="number"
            min="10"
            value={radius}
            disabled={!canManage}
            onChange={(e) => setRadius(e.target.value)}
            placeholder="200"
            className="lmx-input text-xs py-1.5 px-2.5"
          />
        </div>
      </div>
      {canManage && (
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !policy?.id}
          className="tracker-btn-primary text-xs py-1.5 px-3.5 cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Geo-Fence Settings'}
        </button>
      )}
    </div>
  );
}

function BiometricGuideCard() {
  return (
    <div className="tracker-card p-5 space-y-3">
      <div>
        <h2 className="text-sm font-bold text-ink">Self-Service Biometric API</h2>
        <p className="text-xs text-ink-muted mt-0.5">
          Connect any biometric or RFID device using your tenant&apos;s <code className="text-[11px]">X-Integration-Key</code> token. No vendor SDKs required.
        </p>
      </div>
      <div className="rounded-lg bg-surface-1 border border-hairline-soft p-3 text-[11px] font-mono text-ink overflow-x-auto space-y-1">
        <div><strong>POST</strong> /api/attendance/biometric/punch/</div>
        <div><strong>Header:</strong> X-Integration-Key: &lt;YOUR_TOKEN&gt;</div>
        <div><strong>Body:</strong> {`{"employee_email":"user@co.com","action":"toggle"}`}</div>
      </div>
      <ul className="text-xs text-ink-muted space-y-1 list-disc pl-4">
        <li>Actions: <code>check_in</code>, <code>check_out</code>, or <code>toggle</code> (auto-detects IN/OUT).</li>
        <li>Gaps of 60s+ between OUT and next IN count automatically as Break time.</li>
        <li>Duplicate scans within 60 seconds are safely ignored.</li>
        <li>Overnight shifts look back up to 18 hours for open check-in sessions.</li>
      </ul>
    </div>
  );
}
