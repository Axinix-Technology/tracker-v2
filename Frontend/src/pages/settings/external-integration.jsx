import { useEffect, useState } from 'react';
import '../../styles/integrationTheme.css';
import { Globe, Key, Copy, RefreshCw, CheckCircle2, Briefcase, Users, Link2, ShieldAlert, X, Code2, BookOpen } from 'lucide-react';
import toast from 'react-hot-toast';
import axiosInstance from '@api/axiosInstance';
import FormPageLayout from '@components/Forms/FormPageLayout';
import { getUserFriendlyError } from '@utils/formatters';

export default function ExternalIntegrationSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [integration, setIntegration] = useState(null);
  const [revealedKey, setRevealedKey] = useState(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [snippetTab, setSnippetTab] = useState('fetch');
  const [form, setForm] = useState({
    website_name: '',
    website_base_url: '',
    allowed_origins_text: '',
    default_lead_source: 'External Website',
    careers_enabled: true,
    crm_inquiries_enabled: true,
    is_active: true,
  });

  useEffect(() => {
    return () => {
      setRevealedKey(null);
    };
  }, []);

  const loadIntegration = async () => {
    try {
      setLoading(true);
      const res = await axiosInstance.post('/populate/read/external_integration', { limit: 1 });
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
      } else {
        setIntegration(null);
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
    if (!form.website_name.trim()) {
      toast.error('Please enter your website name.');
      return;
    }
    if (!form.website_base_url.trim()) {
      toast.error('Please enter your external website Base URL.');
      return;
    }

    const allowedOrigins = form.allowed_origins_text
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean);

    const invalidOrigin = allowedOrigins.find((o) => !/^https?:\/\/[^/\s*]+$/i.test(o));
    if (invalidOrigin) {
      toast.error(`Invalid origin "${invalidOrigin}". Use full http:// or https:// URLs without wildcards.`);
      return;
    }

    const payload = {
      website_name: form.website_name.trim(),
      website_base_url: form.website_base_url.trim().replace(/\/+$/, ''),
      allowed_origins: allowedOrigins,
      default_lead_source: form.default_lead_source.trim() || 'External Website',
      careers_enabled: Boolean(form.careers_enabled),
      crm_inquiries_enabled: Boolean(form.crm_inquiries_enabled),
      is_active: Boolean(form.is_active),
    };

    try {
      setSaving(true);
      let res;
      if (integration?._id || integration?.id) {
        const id = integration._id || integration.id;
        res = await axiosInstance.put(`/populate/update/external_integration/${id}`, payload);
      } else {
        res = await axiosInstance.post('/populate/create/external_integration', payload);
      }
      const oneTimeKey = res?.data?.data?.one_time_api_key;
      if (oneTimeKey) {
        setRevealedKey(oneTimeKey);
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
      setConfirmRotate(false);
      const id = integration._id || integration.id;
      const res = await axiosInstance.put(`/populate/update/external_integration/${id}`, { regenerate_key: true });
      const oneTimeKey = res?.data?.data?.one_time_api_key;
      if (oneTimeKey) {
        setRevealedKey(oneTimeKey);
        toast.success('New Integration Key generated. Copy it now — it will not be shown again.');
      } else {
        toast.success('Integration Key rotated.');
      }
      await loadIntegration();
    } catch (err) {
      toast.error(getUserFriendlyError(err, 'Failed to regenerate key.'));
    } finally {
      setSaving(false);
    }
  };

  const copyText = async (text, label) => {
    if (!text) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied to clipboard.`);
    } catch {
      toast.error(`Unable to copy ${label}. Select and copy it manually.`);
    }
  };

  const apiOrigin = (import.meta.env.VITE_API_URL || import.meta.env.VITE_APP_URL || '')
    .replace(/\/+$/, '')
    .replace(/\/api$/i, '');
  const displayEndpointBase = apiOrigin || (typeof window !== 'undefined' ? window.location.origin : 'https://api.axinixtechnologies.com');
  const keyMask = integration?.api_key_prefix || 'Not generated';
  const activeKeyPlaceholder = revealedKey || '<YOUR_INTEGRATION_KEY>';
  const lastUsedLabel = integration?.api_key_last_used_at
    ? new Date(integration.api_key_last_used_at).toLocaleString()
    : 'Never used';

  const snippets = {
    fetch: `// 1. Browser / Frontend (calls your same-origin proxy — NO secret key in browser!)
await fetch("/api/populate/create/website_inquiry", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    full_name: formData.name,
    company: formData.company,
    phone: formData.phone,
    email: formData.email,
    service_needed: "Demo & Consultation",
    message: formData.message
  })
});

// Sync published Careers openings from HRMS:
const jobsRes = await fetch("/api/populate/read/job_openings?limit=50");`,
    react: `// 2. Server-Side Proxy (e.g. /api/[...path].js on Vercel / Next.js / Express)
// Set UNIO_INTEGRATION_KEY=${activeKeyPlaceholder} in SERVER env vars ONLY (never VITE_*!)

export default async function handler(req, res) {
  const upstream = await fetch("${displayEndpointBase}" + req.url, {
    method: req.method,
    headers: {
      "Content-Type": "application/json",
      "X-Integration-Key": process.env.UNIO_INTEGRATION_KEY,
      ...(req.headers.origin ? { Origin: req.headers.origin } : {}),
    },
    body: req.method !== "GET" ? JSON.stringify(req.body) : undefined,
  });
  const text = await upstream.text();
  res.status(upstream.status).send(text);
}`,
    curl: `# Test CRM Lead sync from your server:
curl -X POST "${displayEndpointBase}/api/populate/create/website_inquiry" \\
  -H "Content-Type: application/json" \\
  -H "X-Integration-Key: ${activeKeyPlaceholder}" \\
  -d '{
    "full_name": "Customer Name",
    "company": "Company Name",
    "phone": "+91 9876543210",
    "email": "customer@company.com",
    "service_needed": "Demo & Consultation",
    "message": "Demo request submitted from website."
  }'

# Test Careers sync from your server:
curl "${displayEndpointBase}/api/populate/read/job_openings?limit=50" \\
  -H "X-Integration-Key: ${activeKeyPlaceholder}"`
  };

  return (
    <div data-integration-theme className="min-h-full bg-[var(--tracker-canvas)] text-[var(--tracker-ink)]">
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
              <div className="bg-[var(--tracker-surface)] border border-[var(--tracker-border)] rounded-[10px] px-3.5 py-2.5 flex items-center justify-between shadow-sm">
                <div>
                  <p className="text-[11px] font-medium text-[var(--tracker-ink-muted)] uppercase">Website Inquiries</p>
                  <p className="text-lg font-bold text-[var(--tracker-ink)]">{integration.total_inquiries_received ?? 0}</p>
                </div>
                <Users className="h-5 w-5 text-[var(--tracker-accent)]" />
              </div>
              <div className="bg-[var(--tracker-surface)] border border-[var(--tracker-border)] rounded-[10px] px-3.5 py-2.5 flex items-center justify-between shadow-sm">
                <div>
                  <p className="text-[11px] font-medium text-[var(--tracker-ink-muted)] uppercase">HRMS Applications</p>
                  <p className="text-lg font-bold text-[var(--tracker-ink)]">{integration.total_applications_received ?? 0}</p>
                </div>
                <Briefcase className="h-5 w-5 text-[var(--tracker-success)]" />
              </div>
              <div className="bg-[var(--tracker-surface)] border border-[var(--tracker-border)] rounded-[10px] px-3.5 py-2.5 flex items-center justify-between shadow-sm">
                <div>
                  <p className="text-[11px] font-medium text-[var(--tracker-ink-muted)] uppercase">Status</p>
                  <p className="text-sm font-semibold text-[var(--tracker-ink)] flex items-center gap-1.5 mt-0.5">
                    <CheckCircle2 className={`h-4 w-4 ${integration.is_active ? 'text-[var(--tracker-success)]' : 'text-[var(--tracker-ink-muted)]'}`} />
                    {integration.is_active ? 'Active & Listening' : 'Paused'}
                  </p>
                </div>
                <Link2 className="h-5 w-5 text-[var(--tracker-ink-muted)]" />
              </div>
            </div>
          )}

          {/* Website & Origin Configuration */}
          <div className="tracker-card-plain p-4 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-[var(--tracker-border)]">
              <Globe className="h-4 w-4 text-[var(--tracker-accent)]" />
              <h3 className="text-sm font-semibold text-[var(--tracker-ink)]">Client Website Endpoint & CORS</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--tracker-ink-muted)] mb-1 uppercase tracking-wide">
                  Website Name <span className="text-[var(--tracker-danger)]">*</span>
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
                <label className="block text-xs font-semibold text-[var(--tracker-ink-muted)] mb-1 uppercase tracking-wide">
                  Website Base URL <span className="text-[var(--tracker-danger)]">*</span>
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
                <label className="block text-xs font-semibold text-[var(--tracker-ink-muted)] mb-1 uppercase tracking-wide">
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
                <label className="block text-xs font-semibold text-[var(--tracker-ink-muted)] mb-1 uppercase tracking-wide">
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
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--tracker-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.careers_enabled}
                  onChange={(e) => setForm((p) => ({ ...p, careers_enabled: e.target.checked }))}
                />
                Enable HRMS Careers Sync
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--tracker-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.crm_inquiries_enabled}
                  onChange={(e) => setForm((p) => ({ ...p, crm_inquiries_enabled: e.target.checked }))}
                />
                Enable CRM Lead Intake
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--tracker-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                />
                Integration Active
              </label>
            </div>
          </div>

          {/* One-Time Key Reveal (Only Shown Immediately After Create or Rotate) */}
          {revealedKey && (
            <div className="rounded-[10px] border-2 border-[var(--tracker-warning)] bg-[var(--tracker-warning-light)] p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 text-[var(--tracker-warning)] mt-0.5 shrink-0" />
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--tracker-ink)]">Copy your Integration Key now</h3>
                    <p className="text-xs text-[var(--tracker-ink-muted)]">
                      For security, this key is stored hashed and will never be displayed again after you dismiss this panel.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss new key"
                  onClick={() => setRevealedKey(null)}
                  className="p-1 text-[var(--tracker-ink-muted)] hover:text-[var(--tracker-ink)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={revealedKey}
                  className="lmx-input font-mono text-xs flex-1"
                />
                <button
                  type="button"
                  onClick={() => copyText(revealedKey, 'Integration Key')}
                  className="tracker-btn-brand px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy Key
                </button>
              </div>
            </div>
          )}

          {/* Integration Key & API Endpoints (Masked Prefix Only) */}
          {integration && (
            <div className="tracker-card-plain p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--tracker-border)]">
                <div className="flex items-center gap-2">
                  <Key className="h-4 w-4 text-[var(--tracker-accent)]" />
                  <h3 className="text-sm font-semibold text-[var(--tracker-ink)]">Tenant Integration Credentials & Endpoints</h3>
                </div>
                {confirmRotate ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[var(--tracker-ink-muted)]">Revokes active key immediately.</span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleRegenerateKey}
                      className="text-xs px-2.5 py-1 rounded bg-[var(--tracker-danger)] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Confirm Rotate
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmRotate(false)}
                      className="text-xs px-2 py-1 rounded border border-[var(--tracker-border)] text-[var(--tracker-ink-muted)] hover:text-[var(--tracker-ink)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmRotate(true)}
                    className="text-xs px-2.5 py-1 rounded border border-[var(--tracker-border)] hover:bg-[var(--tracker-surface-1)] text-[var(--tracker-ink)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Rotate Key
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={keyMask}
                  aria-label="Masked integration key prefix"
                  className="lmx-input font-mono text-xs flex-1"
                />
                <span className="text-[11px] text-[var(--tracker-ink-muted)] whitespace-nowrap">
                  Last used: <b className="text-[var(--tracker-ink)]">{lastUsedLabel}</b>
                </span>
              </div>

              <p className="text-[11px] text-[var(--tracker-ink-muted)]">
                Only the masked key prefix is stored for display. Use <b>Rotate Key</b> to generate a new secret if lost or compromised.
              </p>
            </div>
          )}

          {/* Step-by-Step Tutorial for Linking Any External Website */}
          <div className="tracker-card-plain p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--tracker-border)]">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[var(--tracker-accent)]" />
                <h3 className="text-sm font-semibold text-[var(--tracker-ink)]">How to Link Any External Website</h3>
              </div>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--tracker-info-light)] text-[var(--tracker-accent)]">
                Works with any stack
              </span>
            </div>

            <ol className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              <li className="rounded-lg border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] p-3 space-y-1">
                <span className="font-semibold text-[var(--tracker-accent)]">1. Register Domain &amp; Origins</span>
                <p className="text-[var(--tracker-ink-muted)]">
                  Enter your external website URL and exact Allowed CORS Origins above, then click <b>Save Integration</b> to generate your key.
                </p>
              </li>
              <li className="rounded-lg border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] p-3 space-y-1">
                <span className="font-semibold text-[var(--tracker-accent)]">2. Store Key Server-Side Only</span>
                <p className="text-[var(--tracker-ink-muted)]">
                  Save <code className="text-[var(--tracker-ink)]">UNIO_INTEGRATION_KEY</code> in your server/Vercel env (never <code className="text-[var(--tracker-ink)]">VITE_*</code>) and inject <code className="text-[var(--tracker-ink)]">X-Integration-Key</code> in a backend/serverless <code className="text-[var(--tracker-ink)]">/api/*</code> proxy.
                </p>
              </li>
              <li className="rounded-lg border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] p-3 space-y-1">
                <span className="font-semibold text-[var(--tracker-accent)]">3. Sync Leads &amp; Careers</span>
                <p className="text-[var(--tracker-ink-muted)]">
                  Inquiries posted to <code className="text-[var(--tracker-ink)]">website_inquiry</code> create Contacts in <b>CRM</b>, and <code className="text-[var(--tracker-ink)]">job_openings</code> / <code className="text-[var(--tracker-ink)]">candidate</code> sync live with <b>HRMS</b>.
                </p>
              </li>
            </ol>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <Code2 className="h-3.5 w-3.5 text-[var(--tracker-accent)]" />
                  <span className="text-xs font-semibold text-[var(--tracker-ink)]">Sample Integration Code</span>
                  <div className="inline-flex rounded-lg border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] p-0.5 ml-2">
                    {[
                      { id: 'fetch', label: 'Browser Fetch' },
                      { id: 'react', label: 'Server Proxy (Vercel/Node)' },
                      { id: 'curl', label: 'cURL (Server Test)' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSnippetTab(tab.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition ${snippetTab === tab.id
                            ? 'bg-[var(--tracker-accent)] text-white'
                            : 'text-[var(--tracker-ink-muted)] hover:text-[var(--tracker-ink)]'
                          }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(snippets[snippetTab], 'Code snippet')}
                  className="text-xs px-2.5 py-1 rounded border border-[var(--tracker-border)] hover:bg-[var(--tracker-surface-1)] text-[var(--tracker-ink)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy Snippet
                </button>
              </div>

              <pre className="bg-[var(--tracker-surface-1)] border border-[var(--tracker-border)] rounded-lg p-3 text-[11.5px] font-mono text-[var(--tracker-ink)] overflow-x-auto leading-relaxed">
                {snippets[snippetTab]}
              </pre>
            </div>

            <div className="bg-[var(--tracker-surface-1)] border border-[var(--tracker-border)] rounded-lg p-3 text-xs font-mono space-y-1 text-[var(--tracker-ink-muted)] overflow-x-auto">
              <div><b className="text-[var(--tracker-ink)]">Submit Customer Inquiry (CRM):</b> POST {displayEndpointBase}/api/populate/create/website_inquiry</div>
              <div><b className="text-[var(--tracker-ink)]">Fetch Open Vacancies (HRMS):</b> GET {displayEndpointBase}/api/populate/read/job_openings</div>
              <div><b className="text-[var(--tracker-ink)]">Submit Job Application (HRMS):</b> POST {displayEndpointBase}/api/populate/create/candidate</div>
              <div><b className="text-[var(--tracker-ink)]">Biometric IN/OUT Punch (Attendance):</b> POST {displayEndpointBase}/api/attendance/biometric/punch/</div>
            </div>
          </div>
        </div>
      </FormPageLayout>
    </div>
  );
}
