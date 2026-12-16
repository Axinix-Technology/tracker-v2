import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosInstance, { getDeviceUUID } from '@api/axiosInstance';
import Cookies from 'js-cookie';
import toast from 'react-hot-toast';
import { AlertCircle } from 'lucide-react';

// ── 9-Stage provisioning pipeline ───────────────────────────────────────────
const DEFAULT_STAGES = [
  { step: 1, label: 'Validate Inputs', desc: 'Org name, slug, email, password' },
  { step: 2, label: 'Resolve Modules', desc: 'Module ObjectIds & entitlement keys' },
  { step: 3, label: 'Create Tenant Record', desc: 'Insert Tenant doc — Provisioning status' },
  { step: 4, label: 'Provision Database', desc: 'DB pool established, models compiled' },
  { step: 5, label: 'Seed Roles & Master Data', desc: 'Super Admin role, dept, designation' },
  { step: 6, label: 'Seed Policies', desc: 'Access policies for compiled models' },
  { step: 7, label: 'Seed Sidebars', desc: 'Filter sidebars by enabled modules' },
  { step: 8, label: 'Create User', desc: 'Super Admin employee + Global UserLogin' },
  { step: 9, label: 'Verify Provisioning', desc: 'Scoped verification — set status Active' },
];

const STEP_STATUS_STYLE = {
  completed: {
    row: 'border-l-[var(--tracker-success)] bg-[var(--tracker-success-light)]/20',
    badge: 'bg-[var(--tracker-success-light)] text-[var(--tracker-success)]',
  },
  running: {
    row: 'border-l-[var(--brand-solid)] bg-[var(--tracker-surface-alt)]',
    badge: 'bg-[var(--tracker-info-light)] text-[var(--tracker-info)]',
  },
  failed: {
    row: 'border-l-[var(--tracker-danger)] bg-[var(--tracker-danger-light)]/20',
    badge: 'bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]',
  },
  pending: {
    row: 'border-l-[var(--tracker-border)] opacity-60',
    badge: 'bg-[var(--tracker-surface-alt)] text-[var(--tracker-text-muted)]',
  },
};

function FieldRow({ label, hint, required, error, children }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] items-start gap-1.5 sm:gap-3 py-2 border-b border-[var(--tracker-border)] last:border-b-0">
      <label className="text-[12px] font-medium text-[var(--tracker-text)] sm:pt-1.5">
        {label}
        {required && <span className="text-[var(--tracker-danger)] ml-0.5">*</span>}
      </label>
      <div>
        {children}
        {error && <p className="text-[11px] text-[var(--tracker-danger)] mt-0.5">{error}</p>}
        {hint && !error && <p className="text-[11px] text-[var(--tracker-text-muted)] mt-0.5">{hint}</p>}
      </div>
    </div>
  );
}

function Input({ name, type = 'text', placeholder, required, mono, min, value, onChange }) {
  return (
    <input
      type={type}
      name={name}
      required={required}
      min={min}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`lmx-input w-full !text-[12px] !py-1.5 ${mono ? 'font-mono' : ''}`}
    />
  );
}

function Select({ name, value, onChange, children }) {
  return (
    <select name={name} value={value} onChange={onChange} className="lmx-input w-full !text-[12px] !py-1.5 cursor-pointer">
      {children}
    </select>
  );
}

function Section({ title, right, children }) {
  return (
    <div className="border border-[var(--tracker-border)] bg-[var(--tracker-surface)] rounded-[var(--tracker-radius-md)] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--tracker-border)] bg-[var(--tracker-surface-alt)]">
        <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--tracker-text-muted)]">{title}</h2>
        {right}
      </div>
      <div className="px-4 py-2">{children}</div>
    </div>
  );
}

export default function TenantProvisioningPage() {
  const navigate = useNavigate();

  const [availableModules, setAvailableModules] = useState([]);
  const [loadingModules, setLoadingModules] = useState(true);
  const [modulesError, setModulesError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [isProvisioning, setIsProvisioning] = useState(false);
  const [provisioningRunId, setProvisioningRunId] = useState(null);
  const [activeStep, setActiveStep] = useState(0);
  const [stageStatuses, setStageStatuses] = useState(
    DEFAULT_STAGES.reduce((acc, s) => ({ ...acc, [s.step]: { status: 'pending', detail: '' } }), {})
  );
  const [provisionResult, setProvisionResult] = useState(null);
  const [provisionError, setProvisionError] = useState(null);
  const [seatError, setSeatError] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    legalName: '',
    slug: '',
    industry: 'Technology',
    country: 'India',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    ownerName: '',
    ownerEmail: '',
    phone: '',
    password: '',
    plan: 'Professional',
    billingCycle: 'Annual',
    maxUsers: 25,
    fiscalYearStart: 'April',
    language: 'English',
    enabledModules: [],
  });

  const fetchModules = useCallback(async () => {
    setLoadingModules(true);
    setModulesError('');
    try {
      const res = await axiosInstance.post('/populate/read/modules', { limit: 100 });
      const raw = res.data?.modules || res.data?.data || [];
      const normalized = raw.map((m) => ({
        ...m,
        moduleId: m.module_id || m.moduleId || m.id || m._id,
      }));
      setAvailableModules(normalized);
      setFormData((prev) => ({
        ...prev,
        enabledModules: normalized.map((m) => m.moduleId),
      }));
    } catch (err) {
      const msg = err?.response?.data?.message || err?.response?.data?.detail || err?.message || 'Failed to load modules';
      setModulesError(typeof msg === 'string' ? msg : 'Failed to load modules');
    } finally {
      setLoadingModules(false);
    }
  }, []);

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'maxUsers') {
      const num = Number(value);
      setSeatError(Number.isFinite(num) && num < 25 ? 'Minimum 25 seats required.' : '');
    }
    setFormData((prev) => {
      const updated = { ...prev, [name]: value };
      if (name === 'name' && !prev.slug) {
        updated.slug = value.toLowerCase().replace(/[^a-z0-9]/g, '');
      }
      return updated;
    });
  };

  const toggleModule = (key) =>
    setFormData((prev) => ({
      ...prev,
      enabledModules: prev.enabledModules.includes(key)
        ? prev.enabledModules.filter((m) => m !== key)
        : [...prev.enabledModules, key],
    }));

  const selectAllModules = () =>
    setFormData((prev) => ({ ...prev, enabledModules: availableModules.map((m) => m.moduleId) }));

  const clearAllModules = () =>
    setFormData((prev) => ({ ...prev, enabledModules: [] }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.ownerEmail || !formData.password) {
      toast.error('Organization name, owner email, and password are required');
      return;
    }
    const seats = Number(formData.maxUsers);
    if (!Number.isFinite(seats) || seats < 25) {
      setSeatError('Minimum 25 seats required.');
      toast.error('Minimum 25 seats required.');
      return;
    }
    if (formData.enabledModules.length === 0) {
      toast.error('At least one module must be selected');
      return;
    }

    setSubmitting(true);
    setIsProvisioning(true);
    setProvisionError(null);
    setProvisionResult(null);
    setActiveStep(1);
    setStageStatuses(DEFAULT_STAGES.reduce((acc, s) => ({ ...acc, [s.step]: { status: 'pending', detail: '' } }), {}));

    const slugToUse = formData.slug || formData.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const payload = {
      name: formData.name,
      legalName: formData.legalName,
      slug: slugToUse,
      dbName: `tracker_tenant_${slugToUse}`,
      ownerEmail: formData.ownerEmail,
      ownerName: formData.ownerName,
      phone: formData.phone,
      password: formData.password,
      plan: formData.plan,
      billingCycle: formData.billingCycle,
      maxUsers: seats,
      enabledModules: formData.enabledModules,
      settings: {
        industry: formData.industry,
        country: formData.country,
        currency: formData.currency,
        timezone: formData.timezone,
        fiscalYearStart: formData.fiscalYearStart,
        language: formData.language,
      },
    };

    try {
      const token = Cookies.get('auth_token') || localStorage.getItem('auth_token') || localStorage.getItem('token');
      const deviceUuid = getDeviceUUID();
      const baseUrl = (import.meta.env.VITE_APP_URL || '').trim().replace(/\/+$/, '');
      const streamUrl = baseUrl ? `${baseUrl}/api/admin/tenants/provision-stream` : '/api/admin/tenants/provision-stream';

      const response = await fetch(streamUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : '',
          'x-device-uuid': deviceUuid || '',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errText = await response.text();
        let errMsg = 'Provisioning request failed';
        try {
          errMsg = JSON.parse(errText).error || errMsg;
        } catch (_) {}
        throw new Error(errMsg);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop();

        for (const block of lines) {
          if (!block.trim()) continue;
          const eventMatch = block.match(/^event:\s*(.+)$/m);
          const dataMatch = block.match(/^data:\s*(.+)$/m);
          if (!eventMatch || !dataMatch) continue;
          const eventType = eventMatch[1].trim();
          let data = {};
          try {
            data = JSON.parse(dataMatch[1].trim());
          } catch (_) {}

          if (eventType === 'progress') {
            if (data.runId) setProvisioningRunId(data.runId);
            if (data.step) {
              setActiveStep(data.step);
              setStageStatuses((prev) => ({
                ...prev,
                [data.step]: { status: data.status || 'running', detail: data.detail || '', error: data.error || null },
              }));
            }
          } else if (eventType === 'complete') {
            setProvisionResult(data);
            setStageStatuses((prev) => {
              const u = { ...prev };
              Object.keys(u).forEach((k) => {
                u[k] = { ...u[k], status: 'completed' };
              });
              return u;
            });
            toast.success(`${formData.name} provisioned & verified!`);
          } else if (eventType === 'error') {
            setProvisionError(data.error || 'Provisioning failed');
            toast.error(data.error || 'Provisioning failed');
          }
        }
      }
    } catch (err) {
      setProvisionError(err.message || 'Failed to provision tenant');
      toast.error(err.message || 'Failed to provision tenant');
    } finally {
      setSubmitting(false);
    }
  };

  // ── PROVISIONING PROGRESS VIEW ─────────────────────────────────────────────
  if (isProvisioning) {
    const completed = Object.values(stageStatuses).filter((s) => s.status === 'completed').length;
    const progress = Math.round((completed / DEFAULT_STAGES.length) * 100);

    return (
      <div className="max-w-5xl mx-auto px-4 py-4 space-y-4">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--tracker-border)]">
          <div>
            <h1 className="text-[18px] font-semibold text-[var(--tracker-text)] leading-tight">
              {provisionResult ? 'Provisioning Complete' : provisionError ? 'Provisioning Failed' : 'Provisioning Tenant...'}
            </h1>
            <p className="text-[12px] text-[var(--tracker-text-muted)] font-mono mt-0.5">
              {formData.name} ({formData.slug || '...'}){provisioningRunId ? ` · Run ${provisioningRunId}` : ''}
            </p>
          </div>
          {provisionResult && (
            <button
              type="button"
              onClick={() => navigate('/platform-admin/tenant-management')}
              className="px-3 py-1.5 bg-[var(--brand-solid)] text-white text-[12px] font-medium rounded-[var(--tracker-radius-md)] hover:opacity-90 transition"
            >
              View Tenants
            </button>
          )}
        </div>

        {/* Brand Solid Progress Bar */}
        <div className="h-1.5 w-full bg-[var(--tracker-surface-alt)] rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${progress}%`, backgroundColor: 'var(--brand-solid)' }}
          />
        </div>

        {/* Hairline Stage List */}
        <div className="border border-[var(--tracker-border)] bg-[var(--tracker-surface)] rounded-[var(--tracker-radius-md)] divide-y divide-[var(--tracker-border)] overflow-hidden">
          {DEFAULT_STAGES.map((s) => {
            const state = stageStatuses[s.step] || { status: 'pending' };
            const isCurrent = activeStep === s.step;
            const isRunning = state.status === 'running' || (isCurrent && state.status === 'pending' && !provisionResult && !provisionError);
            const effectiveStatus = isRunning ? 'running' : state.status;
            const style = STEP_STATUS_STYLE[effectiveStatus] || STEP_STATUS_STYLE.pending;

            return (
              <div key={s.step} className={`flex items-start gap-3 px-4 py-2.5 border-l-2 transition-all ${style.row}`}>
                <span className="text-[11px] font-mono font-semibold text-[var(--tracker-text-muted)] w-5 pt-0.5">
                  {s.step}.
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-semibold text-[var(--tracker-text)]">{s.label}</span>
                    {isRunning && <span className="text-[11px] text-[var(--brand-solid)] font-medium">Processing...</span>}
                  </div>
                  <p className="text-[11px] text-[var(--tracker-text-muted)]">{s.desc}</p>
                  {state.detail && (
                    <p className="text-[11px] font-mono text-[var(--tracker-text-muted)] mt-0.5 truncate">{state.detail}</p>
                  )}
                  {state.error && (
                    <p className="text-[11px] font-mono text-[var(--tracker-danger)] mt-0.5">{state.error}</p>
                  )}
                </div>
                <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-[var(--tracker-radius-sm)] shrink-0 ${style.badge}`}>
                  {effectiveStatus}
                </span>
              </div>
            );
          })}
        </div>

        {provisionResult && (
          <div className="border border-[var(--tracker-success)] bg-[var(--tracker-surface)] rounded-[var(--tracker-radius-md)] p-3">
            <p className="text-[12px] font-semibold text-[var(--tracker-success)] mb-2">Scoped verification audit passed</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ['Tenant ID', provisionResult.tenant?.tenantId],
                ['Database', provisionResult.tenant?.dbName],
                ['Admin Email', provisionResult.user?.email],
                ['Sidebars', provisionResult.verification?.sidebarCount],
              ].map(([k, v]) => (
                <div key={k}>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--tracker-text-muted)]">{k}</p>
                  <p className="text-[12px] font-mono font-medium text-[var(--tracker-text)] truncate">{v || '-'}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {provisionError && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setIsProvisioning(false)}
              className="px-3 py-1.5 border border-[var(--tracker-border)] rounded-[var(--tracker-radius-md)] text-[12px] font-medium text-[var(--tracker-text)] hover:bg-[var(--tracker-surface-alt)]"
            >
              Back to Form (Retry)
            </button>
          </div>
        )}
      </div>
    );
  }

  // ── FORM VIEW ──────────────────────────────────────────────────────────────
  return (
    <div className="max-w-5xl mx-auto px-4 py-4 space-y-4">
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--tracker-border)]">
        <div>
          <h1 className="text-[18px] font-semibold text-[var(--tracker-text)] leading-tight">Tenant Provisioning</h1>
          <p className="text-[12px] text-[var(--tracker-text-muted)] mt-0.5">
            Isolated database · Super Admin credentials · module entitlements
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/platform-admin/tenant-management')}
          className="px-3 py-1.5 border border-[var(--tracker-border)] rounded-[var(--tracker-radius-md)] text-[12px] font-medium text-[var(--tracker-text-muted)] hover:text-[var(--tracker-text)] hover:bg-[var(--tracker-surface-alt)]"
        >
          Back to Tenants
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-[11px] text-[var(--tracker-text-muted)]">
          <span className="text-[var(--tracker-danger)] font-bold">*</span> Required
        </p>

        {/* Organization & Subscription */}
        <Section title="Organization & Subscription">
          <FieldRow label="Organization Name" required>
            <Input name="name" required placeholder="Enter organization name" value={formData.name} onChange={handleChange} />
          </FieldRow>
          <FieldRow label="Tenant Slug" required hint="Lowercase alphanumeric only">
            <Input name="slug" required mono placeholder="Enter tenant slug (lowercase)" value={formData.slug} onChange={handleChange} />
          </FieldRow>
          <FieldRow label="Billing Cycle" required>
            <Select name="billingCycle" value={formData.billingCycle} onChange={handleChange}>
              <option value="Annual">Annual — 1 year default expiry</option>
              <option value="Monthly">Monthly — 1 month default expiry</option>
              <option value="Lifetime">Lifetime — no expiry</option>
            </Select>
          </FieldRow>
          <FieldRow label="Max Active Users" required hint="Minimum 25-seat base slab" error={seatError}>
            <Input
              name="maxUsers"
              type="number"
              min={25}
              required
              placeholder="Enter seat limit (min 25)"
              value={formData.maxUsers}
              onChange={handleChange}
            />
          </FieldRow>
          <FieldRow label="Industry">
            <Select name="industry" value={formData.industry} onChange={handleChange}>
              {['Technology', 'Finance', 'Healthcare', 'Education', 'Manufacturing', 'Retail', 'Construction', 'Legal', 'Consulting', 'Other'].map((i) => (
                <option key={i} value={i}>{i}</option>
              ))}
            </Select>
          </FieldRow>
          <FieldRow label="Country">
            <Select name="country" value={formData.country} onChange={handleChange}>
              {['India', 'United States', 'United Kingdom', 'Canada', 'Australia', 'Singapore', 'UAE', 'Other'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
          </FieldRow>
          <FieldRow label="Currency">
            <Select name="currency" value={formData.currency} onChange={handleChange}>
              {['INR', 'USD', 'GBP', 'CAD', 'AUD', 'SGD', 'AED', 'EUR'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
          </FieldRow>
          <FieldRow label="Fiscal Year Start">
            <Select name="fiscalYearStart" value={formData.fiscalYearStart} onChange={handleChange}>
              {['January', 'February', 'March', 'April', 'July', 'October'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </Select>
          </FieldRow>
        </Section>

        {/* Owner Credentials */}
        <Section title="Owner Account Credentials">
          <FieldRow label="Owner Name">
            <Input name="ownerName" placeholder="Enter owner full name" value={formData.ownerName} onChange={handleChange} />
          </FieldRow>
          <FieldRow label="Owner Email" required>
            <Input name="ownerEmail" type="email" required placeholder="Enter owner work email" value={formData.ownerEmail} onChange={handleChange} />
          </FieldRow>
          <FieldRow label="Phone">
            <Input name="phone" type="tel" placeholder="Enter phone number" value={formData.phone} onChange={handleChange} />
          </FieldRow>
          <FieldRow label="Initial Admin Password" required>
            <div className="relative">
              <Input
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                mono
                placeholder="Enter initial admin password"
                value={formData.password}
                onChange={handleChange}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[var(--tracker-text-muted)] hover:text-[var(--tracker-text)] transition"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </FieldRow>
        </Section>

        {/* Module Licensing */}
        <Section
          title="Module Licensing Entitlements"
          right={
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-[var(--tracker-text-muted)] tabular-nums">
                {formData.enabledModules.length} / {availableModules.length} selected
              </span>
              <button type="button" onClick={selectAllModules} className="font-semibold text-[var(--brand-solid)] hover:underline">
                Select all
              </button>
              <span className="text-[var(--tracker-border)]">·</span>
              <button type="button" onClick={clearAllModules} className="font-semibold text-[var(--tracker-text-muted)] hover:text-[var(--tracker-text)] hover:underline">
                Clear
              </button>
            </div>
          }
        >
          <div className="py-2">
            {loadingModules ? (
              <p className="text-[12px] text-[var(--tracker-text-muted)]">Loading modules...</p>
            ) : modulesError ? (
              <div className="flex items-center justify-between gap-3 px-3 py-2 border border-[var(--tracker-danger)] bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)] rounded-[var(--tracker-radius-md)] text-[12px]">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modulesError}</span>
                </div>
                <button
                  type="button"
                  onClick={fetchModules}
                  className="px-2.5 py-1 border border-[var(--tracker-danger)] rounded-[var(--tracker-radius-sm)] font-medium hover:opacity-80 shrink-0"
                >
                  Retry
                </button>
              </div>
            ) : !availableModules.length ? (
              <p className="text-[12px] text-[var(--tracker-text-muted)]">No modules available.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {availableModules.map((mod) => {
                  const key = mod.moduleId;
                  const isChecked = formData.enabledModules.includes(key);
                  return (
                    <label
                      key={key}
                      className={`flex items-start justify-between px-3 py-2 rounded-[var(--tracker-radius-sm)] border cursor-pointer transition-colors ${
                        isChecked
                          ? 'border-[var(--brand-solid)] bg-[var(--tracker-surface-alt)]'
                          : 'border-[var(--tracker-border)] hover:bg-[var(--tracker-surface-alt)]'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-[12px] font-medium text-[var(--tracker-text)] truncate">{mod.name}</p>
                        {mod.description && (
                          <p className="text-[11px] text-[var(--tracker-text-muted)] truncate">{mod.description}</p>
                        )}
                      </div>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleModule(key)}
                        className="mt-0.5 w-3.5 h-3.5 accent-[var(--brand-solid)] rounded shrink-0"
                      />
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </Section>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => navigate('/platform-admin/tenant-management')}
            className="px-3 py-1.5 border border-[var(--tracker-border)] rounded-[var(--tracker-radius-md)] text-[12px] font-medium text-[var(--tracker-text)] hover:bg-[var(--tracker-surface-alt)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || Boolean(modulesError)}
            className="px-4 py-1.5 bg-[var(--brand-solid)] hover:opacity-90 text-white rounded-[var(--tracker-radius-md)] text-[12px] font-medium disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {submitting ? 'Provisioning...' : 'Provision Tenant & Database'}
          </button>
        </div>
      </form>
    </div>
  );
}
