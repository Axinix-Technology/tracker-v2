import { useEffect, useState } from 'react';
import { Globe, Key, Copy, RefreshCw, CheckCircle2, Briefcase, Users, Link2 } from 'lucide-react';
import toast from 'react-hot-toast';
import axiosInstance from '@api/axiosInstance';
import FormPageLayout from '@components/Forms/FormPageLayout';
import { getUserFriendlyError } from '@utils/formatters';

export default function ExternalIntegrationSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [integration, setIntegration] = useState(null);
  const [form, setForm] = useState({
    website_name: '',
    website_base_url: '',
    allowed_origins_text: '',
    default_lead_source: 'External Website',
    careers_enabled: true,
    crm_inquiries_enabled: true,
    is_active: true,
  });

  const loadIntegration = async () => {
    try {
      setLoading(true);
      const res = await axiosInstance.get('/populate/read/external_integration');
      const rows = res.data?.data || [];
      if (rows.length > 0) {
        const row = rows[0];
        setIntegration(row);
        setForm({
          website_name: row.website_name || '',
          website_base_url: row.website_base_url || '',
          allowed_origins_text: Array.isArray(row.allowed_origins) ? row.allowed_origins.join(', ') : '',
          default_lead_source: row.default_lead_source || 'External Website',
          careers_enabled: row.careers_enabled !== false,
          crm_inquiries_enabled: row.crm_inquiries_enabled !== false,
          is_active: row.is_active !== false,
        });
      }
    } catch (err) {
      toast.error(getUserFriendlyError(err, 'Failed to load external website integration settings.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIntegration();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.website_base_url.trim()) {
      toast.error('Please enter your external website Base URL.');
      return;
    }

    const allowedOrigins = form.allowed_origins_text
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean);

    const payload = {
      website_name: form.website_name.trim() || 'Corporate Website',
      website_base_url: form.website_base_url.trim().replace(/\/+$/, ''),
      allowed_origins: allowedOrigins,
      default_lead_source: form.default_lead_source.trim() || 'External Website',
      careers_enabled: Boolean(form.careers_enabled),
      crm_inquiries_enabled: Boolean(form.crm_inquiries_enabled),
      is_active: Boolean(form.is_active),
    };

    try {
      setSaving(true);
      if (integration?._id || integration?.id) {
        const id = integration._id || integration.id;
        await axiosInstance.put(`/populate/update/external_integration/${id}`, payload);
      } else {
        await axiosInstance.post('/populate/create/external_integration', payload);
      }
      toast.success('External website integration saved.');
      await loadIntegration();
    } catch (err) {
      toast.error(getUserFriendlyError(err, 'Failed to save integration settings.'));
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateKey = async () => {
    if (!integration?._id && !integration?.id) return;
    try {
      setSaving(true);
      const id = integration._id || integration.id;
      await axiosInstance.put(`/populate/update/external_integration/${id}`, { regenerate_key: true });
      toast.success('New Integration Key generated.');
      await loadIntegration();
    } catch (err) {
      toast.error(getUserFriendlyError(err, 'Failed to regenerate key.'));
    } finally {
      setSaving(false);
    }
  };

  const copyText = (text, label) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    toast.success(`${label} copied to clipboard.`);
  };

  const apiOrigin =
    import.meta.env.VITE_API_URL ||
    (typeof window !== 'undefined' ? window.location.origin : '');

  return (
    <FormPageLayout
      title="External Website Integration"
      subtitle="Connect any client-owned external website to sync HRMS Job Openings & Applications and CRM Customer Inquiries."
      backTo="/settings/general"
      loading={loading}
      onSubmit={handleSave}
      submitLabel={saving ? 'Saving...' : 'Save Integration'}
      isSubmitting={saving}
    >
      <div className="space-y-4">
        {/* Sync Telemetry Strip */}
        {integration && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-surface border border-hairline rounded-[10px] px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-ink-muted uppercase">Website Inquiries</p>
                <p className="text-lg font-bold text-ink">{integration.total_inquiries_received ?? 0}</p>
              </div>
              <Users className="h-5 w-5 text-accent" />
            </div>
            <div className="bg-surface border border-hairline rounded-[10px] px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-ink-muted uppercase">HRMS Applications</p>
                <p className="text-lg font-bold text-ink">{integration.total_applications_received ?? 0}</p>
              </div>
              <Briefcase className="h-5 w-5 text-emerald-500" />
            </div>
            <div className="bg-surface border border-hairline rounded-[10px] px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-ink-muted uppercase">Status</p>
                <p className="text-sm font-semibold text-ink flex items-center gap-1.5 mt-0.5">
                  <CheckCircle2 className={`h-4 w-4 ${integration.is_active ? 'text-emerald-500' : 'text-ink-muted'}`} />
                  {integration.is_active ? 'Active & Listening' : 'Paused'}
                </p>
              </div>
              <Link2 className="h-5 w-5 text-ink-muted" />
            </div>
          </div>
        )}

        {/* Website & Origin Configuration */}
        <div className="tracker-card-plain p-4 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-hairline-soft">
            <Globe className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-semibold text-ink">Client Website Endpoint & CORS</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink-muted mb-1 uppercase tracking-wide">
                Website Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                className="lmx-input"
                value={form.website_name}
                onChange={(e) => setForm((p) => ({ ...p, website_name: e.target.value }))}
                placeholder="Enter website name"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-muted mb-1 uppercase tracking-wide">
                Website Base URL <span className="text-rose-500">*</span>
              </label>
              <input
                type="url"
                className="lmx-input"
                value={form.website_base_url}
                onChange={(e) => setForm((p) => ({ ...p, website_base_url: e.target.value }))}
                placeholder="https://your-company-website.com"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-muted mb-1 uppercase tracking-wide">
                Allowed CORS Origins (comma-separated)
              </label>
              <input
                type="text"
                className="lmx-input"
                value={form.allowed_origins_text}
                onChange={(e) => setForm((p) => ({ ...p, allowed_origins_text: e.target.value }))}
                placeholder="https://your-company-website.com, https://www.your-company-website.com"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-muted mb-1 uppercase tracking-wide">
                Default Lead / Applicant Source Label
              </label>
              <input
                type="text"
                className="lmx-input"
                value={form.default_lead_source}
                onChange={(e) => setForm((p) => ({ ...p, default_lead_source: e.target.value }))}
                placeholder="External Website"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={form.careers_enabled}
                onChange={(e) => setForm((p) => ({ ...p, careers_enabled: e.target.checked }))}
              />
              Enable HRMS Careers Sync
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={form.crm_inquiries_enabled}
                onChange={(e) => setForm((p) => ({ ...p, crm_inquiries_enabled: e.target.checked }))}
              />
              Enable CRM Lead Intake
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
              />
              Integration Active
            </label>
          </div>
        </div>

        {/* Integration Key & API Endpoints */}
        {integration?.api_key && (
          <div className="tracker-card-plain p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-hairline-soft">
              <div className="flex items-center gap-2">
                <Key className="h-4 w-4 text-accent" />
                <h3 className="text-sm font-semibold text-ink">Tenant Integration Credentials & Endpoints</h3>
              </div>
              <button
                type="button"
                onClick={handleRegenerateKey}
                className="text-xs px-2.5 py-1 rounded border border-hairline hover:bg-surface-1 text-ink inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Rotate Key
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={integration.api_key}
                className="lmx-input font-mono text-xs flex-1"
              />
              <button
                type="button"
                onClick={() => copyText(integration.api_key, 'Integration Key')}
                className="tracker-btn-brand px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" /> Copy Key
              </button>
            </div>

            <div className="bg-surface-1 border border-hairline-soft rounded-lg p-3 text-xs font-mono space-y-1.5 text-ink-muted overflow-x-auto">
              <div><b className="text-ink">Header:</b> X-Integration-Key: {integration.api_key}</div>
              <div><b className="text-ink">Fetch Open Vacancies (HRMS):</b> GET {apiOrigin}/api/populate/read/job_openings</div>
              <div><b className="text-ink">Submit Job Application (HRMS):</b> POST {apiOrigin}/api/populate/create/candidate</div>
              <div><b className="text-ink">Submit Customer Inquiry (CRM):</b> POST {apiOrigin}/api/populate/create/website_inquiry</div>
            </div>
          </div>
        )}
      </div>
    </FormPageLayout>
  );
}
