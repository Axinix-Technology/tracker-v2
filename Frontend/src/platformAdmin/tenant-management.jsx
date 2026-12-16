import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosInstance from '@api/axiosInstance';
import toast from 'react-hot-toast';
import { X, RefreshCw, Plus, Search } from 'lucide-react';

// ── Semantic status helpers ──────────────────────────────────────────────────
const STATUS_META = {
  ACTIVE:       { label: 'Active',       dot: 'bg-[var(--tracker-success)]',      chip: 'bg-[var(--tracker-success-light)] text-[var(--tracker-success)]' },
  TRIAL:        { label: 'Trial',        dot: 'bg-[var(--tracker-info)]',         chip: 'bg-[var(--tracker-info-light)] text-[var(--tracker-info)]' },
  GRACE:        { label: 'Grace',        dot: 'bg-[var(--tracker-warning)]',      chip: 'bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]' },
  MISSING:      { label: 'No License',   dot: 'bg-[var(--tracker-warning)]',      chip: 'bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]' },
  EXPIRED:      { label: 'Expired',      dot: 'bg-[var(--tracker-danger)]',       chip: 'bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]' },
  SUSPENDED:    { label: 'Suspended',    dot: 'bg-[var(--tracker-danger)]',       chip: 'bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]' },
  PROVISIONING: { label: 'Provisioning', dot: 'bg-[var(--tracker-info)]',         chip: 'bg-[var(--tracker-info-light)] text-[var(--tracker-info)]' },
  DELETED:      { label: 'Deleted',      dot: 'bg-[var(--tracker-text-muted)]',   chip: 'bg-[var(--tracker-surface-alt)] text-[var(--tracker-text-muted)]' },
};

function StatusChip({ status }) {
  const s = STATUS_META[status?.toUpperCase()] || STATUS_META.ACTIVE;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[var(--tracker-radius-sm)] text-[11px] font-medium ${s.chip}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.dot}`} />
      {s.label}
    </span>
  );
}

export default function TenantManagementPage() {
  const navigate = useNavigate();
  const searchInputRef = useRef(null);

  const [tenants, setTenants] = useState([]);
  const [availableModules, setAvailableModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedTenant, setSelectedTenant] = useState(null);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [moduleModalOpen, setModuleModalOpen] = useState(false);
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [targetStatus, setTargetStatus] = useState('Active');
  const [selectedModules, setSelectedModules] = useState([]);
  const [subPlan, setSubPlan] = useState('Customization');
  const [subExpiry, setSubExpiry] = useState('');
  const [subMaxUsers, setSubMaxUsers] = useState(25);
  const [seatError, setSeatError] = useState('');

  // Modal-guarded Cmd/Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e) => {
      if (statusModalOpen || moduleModalOpen || subModalOpen) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [statusModalOpen, moduleModalOpen, subModalOpen]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [tenantRes, moduleRes] = await Promise.all([
        axiosInstance.post('/populate/read/tenants', { limit: 100 }),
        axiosInstance.post('/populate/read/modules', { limit: 100 }).catch(() => ({ data: { data: [] } })),
      ]);

      const rawTenants = tenantRes.data?.tenants || tenantRes.data?.data || [];

      const licenseEntries = await Promise.all(
        rawTenants.map(async (t) => {
          const tSlug = t.tenantId || t.tenant_id || t.subdomain || t.slug;
          if (!tSlug) return null;
          try {
            const r = await axiosInstance.get(`/platform/licenses/${encodeURIComponent(tSlug)}/`);
            return r.data?.data || null;
          } catch {
            return null;
          }
        })
      );

      const fetchedTenants = rawTenants.map((t, idx) => {
        const tid = t._id ?? t.id;
        const tSlug = t.tenantId || t.tenant_id || t.subdomain || t.slug;
        const lic = licenseEntries[idx];
        return {
          ...t,
          _id: tid,
          tenantId: tSlug,
          slug: t.subdomain || tSlug,
          dbName: t.databaseName || t.database_name || t.dbName,
          enabledModules: lic?.enabledModules || t.enabledModules || t.enabled_modules || [],
          licenseExpiredAt: lic?.expiresAt || t.licenseExpiredAt || null,
          licenseStatus: lic?.hasLicense ? (lic.status || 'Active') : 'Missing',
          licenseKey: lic?.licenseKey || null,
          plan: lic?.plan || t.plan || 'Customization',
          settings: {
            ...(t.settings || {}),
            maxUsers: lic?.seatLimit ?? t.settings?.maxUsers ?? 25,
          },
        };
      });
      setTenants(fetchedTenants);

      const rawModules = moduleRes.data?.modules || moduleRes.data?.data || [];
      let fetchedModules = rawModules.map((m) => ({
        ...m,
        _id: m.id ?? m._id,
        moduleId: m.module_id || m.moduleId,
      }));
      if (!fetchedModules.length) {
        fetchedModules = [
          { moduleId: 'core',        name: 'Core Platform',      description: 'Settings, roles, security, sessions' },
          { moduleId: 'hrms',        name: 'HRMS Suite',         description: 'Employee lifecycle, onboardings, HR policies' },
          { moduleId: 'attendance',  name: 'Attendance & Leave', description: 'Shifts, punches, leaves, WFH' },
          { moduleId: 'payroll',     name: 'Payroll Engine',     description: 'Salary structures, pay slips, expenses' },
          { moduleId: 'tasks',       name: 'Tasks & Projects',   description: 'Sprints, tasks, todos, queues' },
          { moduleId: 'tickets',     name: 'Helpdesk',           description: 'Support tickets, activity logs' },
          { moduleId: 'crm',         name: 'CRM',                description: 'Leads, meetings, quotations' },
          { moduleId: 'assets',      name: 'Asset Management',   description: 'Hardware allocation, incidents' },
          { moduleId: 'recruitment', name: 'Recruitment',        description: 'Openings, candidate pipeline' },
          { moduleId: 'feed',        name: 'Team Feed',          description: 'Feeds, posts, comments, notifications' },
        ];
      }
      setAvailableModules(fetchedModules);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.error || 'Failed to load tenant control plane data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredTenants = useMemo(() => {
    return tenants.filter((t) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        !q ||
        (t.name || '').toLowerCase().includes(q) ||
        (t.slug || '').toLowerCase().includes(q) ||
        (t.dbName || '').toLowerCase().includes(q) ||
        (t.ownerEmail || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || (t.status || '').toUpperCase() === statusFilter.toUpperCase();
      return matchesSearch && matchesStatus;
    });
  }, [tenants, searchTerm, statusFilter]);

  const stats = useMemo(() => {
    const total = tenants.length;
    const active = tenants.filter((t) => t.status === 'Active').length;
    const suspended = tenants.filter((t) => t.status === 'Suspended').length;
    const unlicensedCount = tenants.filter((t) => t.licenseStatus === 'Missing').length;
    const totalSeats = tenants.reduce((acc, t) => acc + (Number(t.settings?.maxUsers) || 0), 0);
    const avgSeats = total ? Math.round(totalSeats / total) : 0;
    return { total, active, suspended, unlicensedCount, totalSeats, avgSeats };
  }, [tenants]);

  const handleUpdateStatus = async () => {
    if (!selectedTenant) return;
    try {
      await axiosInstance.put(`/populate/update/tenants/${selectedTenant._id}`, { status: targetStatus });
      toast.success(`${selectedTenant.name} → ${targetStatus}`);
      setStatusModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.error || 'Failed to update status');
    }
  };

  const handleUpdateModules = async () => {
    if (!selectedTenant) return;
    try {
      await axiosInstance.put(`/populate/update/tenants/${selectedTenant._id}`, { enabled_modules: selectedModules });
      try {
        await axiosInstance.post('/platform/licenses/upgrade/', {
          tenant_id: selectedTenant.tenant_id || selectedTenant.slug,
          plan: selectedTenant.plan || 'Customization',
          tier: (selectedTenant.plan || 'Customization').toLowerCase(),
          enabled_modules: selectedModules,
        });
      } catch (licErr) {
        if (licErr.response?.status !== 404) throw licErr;
      }
      toast.success(`Module licensing updated for ${selectedTenant.name}`);
      setModuleModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.error || 'Failed to update modules');
    }
  };

  const handleUpdateSubscription = async () => {
    if (!selectedTenant) return;
    const seats = Number(subMaxUsers);
    if (!Number.isFinite(seats) || seats < 25) {
      setSeatError('Minimum 25 seats required.');
      return;
    }
    try {
      const validDays = subExpiry
        ? Math.max(1, Math.ceil((new Date(subExpiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
        : 365;
      const mods = (selectedTenant.enabledModules || []).map((m) => (typeof m === 'string' ? m : m.moduleId || m._id));
      await axiosInstance.post('/platform/licenses/issue/', {
        tenant_id: selectedTenant.tenant_id || selectedTenant.slug,
        plan: subPlan,
        tier: subPlan.toLowerCase(),
        seat_limit: seats,
        valid_days: validDays,
        enabled_modules: mods,
      });
      toast.success(`License issued / updated for ${selectedTenant.name}`);
      setSubModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.error || 'Failed to update license');
    }
  };

  const openSubModal = (tenant) => {
    setSelectedTenant(tenant);
    setSubPlan(tenant.plan || 'Customization');
    setSubMaxUsers(Math.max(25, Number(tenant.settings?.maxUsers) || 25));
    setSeatError('');
    setSubExpiry(tenant.licenseExpiredAt ? new Date(tenant.licenseExpiredAt).toISOString().split('T')[0] : '');
    setSubModalOpen(true);
  };

  const openModuleModal = (tenant) => {
    setSelectedTenant(tenant);
    setSelectedModules((tenant.enabledModules || []).map((m) => (typeof m === 'string' ? m : m.moduleId || m._id)));
    setModuleModalOpen(true);
  };

  const toggleModule = (key) =>
    setSelectedModules((prev) => (prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key]));

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--tracker-border)]">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-[var(--tracker-text)]">Tenant Management</h1>
          <p className="text-[12px] text-[var(--tracker-text-muted)] mt-0.5">
            Subscriptions · isolated databases · module entitlements
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium rounded-[var(--tracker-radius-md)] border border-[var(--tracker-border)] text-[var(--tracker-text)] hover:bg-[var(--tracker-surface-alt)] transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => navigate('/platform-admin/tenant-provisioning')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--brand-solid)] hover:opacity-90 text-white text-[12px] font-medium rounded-[var(--tracker-radius-md)] transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Provision Tenant
          </button>
        </div>
      </div>

      {/* 4-Column Hairline Telemetry Strip (Real API Data Only) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--tracker-border)] bg-[var(--tracker-surface)] rounded-[var(--tracker-radius-md)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--tracker-border)]">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)]">Total Tenants</p>
          <p className="text-[20px] font-semibold tabular-nums text-[var(--tracker-text)] mt-0.5">{stats.total}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)]">Active Tenants</p>
          <p className="text-[20px] font-semibold tabular-nums text-[var(--tracker-success)] mt-0.5">{stats.active}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)]">Suspended / Locked</p>
          <p className="text-[20px] font-semibold tabular-nums text-[var(--tracker-danger)] mt-0.5">{stats.suspended}</p>
          <p className="text-[11px] text-[var(--tracker-text-muted)] mt-0.5 tabular-nums">
            {stats.unlicensedCount} unlicensed
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--tracker-text-muted)]">Total Seat Capacity</p>
          <p className="text-[20px] font-semibold tabular-nums text-[var(--brand-solid)] mt-0.5">{stats.totalSeats}</p>
          <p className="text-[11px] text-[var(--tracker-text-muted)] mt-0.5 tabular-nums">
            {stats.avgSeats} avg / tenant
          </p>
        </div>
      </div>

      {/* Search + Status Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--tracker-text-muted)] pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search tenant, slug, database, or owner email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="lmx-input w-full !pl-9 !pr-14 !text-[12px]"
          />
          <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--tracker-surface-alt)] text-[var(--tracker-text-muted)] border border-[var(--tracker-border)] pointer-events-none">
            ⌘K
          </kbd>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="lmx-input sm:!w-44 !text-[12px] cursor-pointer"
        >
          <option value="ALL">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Suspended">Suspended</option>
          <option value="Provisioning">Provisioning</option>
          <option value="Deleted">Deleted</option>
        </select>
      </div>

      {/* Dense Tenant Table */}
      <div className="border border-[var(--tracker-border)] bg-[var(--tracker-surface)] rounded-[var(--tracker-radius-md)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] border-collapse">
            <thead className="bg-[var(--tracker-surface-alt)] text-[11px] font-semibold uppercase tracking-wider text-[var(--tracker-text-muted)] border-b border-[var(--tracker-border)]">
              <tr className="h-[36px]">
                <th className="px-3">Tenant</th>
                <th className="px-3">Slug / DB</th>
                <th className="px-3">Plan & Expiry</th>
                <th className="px-3">Seats</th>
                <th className="px-3">Status</th>
                <th className="px-3">Modules</th>
                <th className="px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tracker-border)]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-[var(--tracker-text-muted)]">
                    Loading control plane data...
                  </td>
                </tr>
              ) : !filteredTenants.length ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-[var(--tracker-text-muted)]">
                    No tenants match your search.{' '}
                    <button
                      type="button"
                      onClick={() => navigate('/platform-admin/tenant-provisioning')}
                      className="text-[var(--brand-solid)] font-medium hover:underline"
                    >
                      Provision one
                    </button>
                  </td>
                </tr>
              ) : (
                filteredTenants.map((tenant) => {
                  const licStatus = (tenant.licenseStatus || 'Missing').toUpperCase();
                  const tenantStatus = (tenant.status || 'Active').toUpperCase();
                  const effectiveStatus = tenantStatus !== 'ACTIVE' ? tenantStatus : licStatus;
                  const expiryStr = tenant.licenseExpiredAt
                    ? new Date(tenant.licenseExpiredAt).toLocaleDateString()
                    : licStatus === 'MISSING'
                    ? 'Not issued'
                    : 'No limit';
                  const maxUsers = tenant.settings?.maxUsers || 25;
                  const moduleCount = Array.isArray(tenant.enabledModules) ? tenant.enabledModules.length : '-';

                  return (
                    <tr key={tenant._id} className="h-[42px] hover:bg-[var(--tracker-surface-alt)] transition-colors">
                      <td className="px-3 py-1.5">
                        <div className="font-medium text-[var(--tracker-text)]">{tenant.name}</div>
                        <div className="text-[10px] font-mono text-[var(--tracker-text-muted)]">{tenant.tenantId}</div>
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="text-[11px] font-medium text-[var(--brand-solid)] font-mono">{tenant.slug}</div>
                        <div className="text-[10px] font-mono text-[var(--tracker-text-muted)]">{tenant.dbName}</div>
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="text-[11px] font-medium text-[var(--tracker-text)]">{tenant.plan || 'Customization'}</div>
                        <div className="text-[10px] text-[var(--tracker-text-muted)]">Expires {expiryStr}</div>
                      </td>
                      <td className="px-3 py-1.5 font-mono text-[11px] tabular-nums text-[var(--tracker-text)]">
                        {maxUsers}
                      </td>
                      <td className="px-3 py-1.5">
                        <StatusChip status={effectiveStatus} />
                      </td>
                      <td className="px-3 py-1.5">
                        <button
                          type="button"
                          onClick={() => openModuleModal(tenant)}
                          className="text-[11px] font-medium tabular-nums text-[var(--brand-solid)] hover:underline"
                        >
                          {moduleCount} modules
                        </button>
                      </td>
                      <td className="px-3 py-1.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 opacity-100">
                          <button
                            type="button"
                            onClick={() => openSubModal(tenant)}
                            className="px-2 py-1 text-[11px] font-medium rounded-[var(--tracker-radius-sm)] bg-[var(--tracker-success-light)] text-[var(--tracker-success)] hover:opacity-80 transition"
                          >
                            License
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTenant(tenant);
                              setTargetStatus(tenant.status || 'Active');
                              setStatusModalOpen(true);
                            }}
                            className="px-2 py-1 text-[11px] font-medium rounded-[var(--tracker-radius-sm)] bg-[var(--tracker-surface-alt)] text-[var(--tracker-text)] border border-[var(--tracker-border)] hover:opacity-80 transition"
                          >
                            Status
                          </button>
                          <button
                            type="button"
                            onClick={() => openModuleModal(tenant)}
                            className="px-2 py-1 text-[11px] font-medium rounded-[var(--tracker-radius-sm)] bg-[var(--tracker-info-light)] text-[var(--tracker-info)] hover:opacity-80 transition"
                          >
                            Modules
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Subscription & License Modal ─────────────────────────────────────── */}
      {subModalOpen && selectedTenant && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div
            className="w-full max-w-[440px] bg-[var(--tracker-surface)]/95 backdrop-blur-md border border-[var(--tracker-border)] rounded-[var(--tracker-radius-lg)] shadow-[var(--tracker-shadow-raised)] overflow-hidden"
          >
            <div className="p-4 border-b border-[var(--tracker-border)] flex items-center justify-between">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--tracker-text)]">Subscription & License</h3>
                <p className="text-[11px] text-[var(--tracker-text-muted)]">
                  {selectedTenant.name} · {selectedTenant.tenantId}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setSubModalOpen(false)}
                className="p-1 rounded-[var(--tracker-radius-sm)] text-[var(--tracker-text-muted)] hover:bg-[var(--tracker-surface-alt)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <p className="text-[11px] text-[var(--tracker-text-muted)]">
                <span className="text-[var(--tracker-danger)] font-bold">*</span> Required
              </p>

              <ModalField label="Plan / Tier" required>
                <select
                  value={subPlan}
                  onChange={(e) => setSubPlan(e.target.value)}
                  className="lmx-input w-full !text-[12px] cursor-pointer"
                >
                  <option value="Standard">Standard</option>
                  <option value="Professional">Professional</option>
                  <option value="Growth">Growth</option>
                  <option value="Customization">Customization</option>
                </select>
              </ModalField>

              <ModalField label="License Expiration" hint="Leave empty for default 365-day validity">
                <input
                  type="date"
                  value={subExpiry}
                  onChange={(e) => setSubExpiry(e.target.value)}
                  className="lmx-input w-full !text-[12px]"
                />
              </ModalField>

              <ModalField label="Max Active Seats" required hint="Minimum 25-seat base slab" error={seatError}>
                <input
                  type="number"
                  min={25}
                  value={subMaxUsers}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSubMaxUsers(val);
                    const num = Number(val);
                    setSeatError(Number.isFinite(num) && num < 25 ? 'Minimum 25 seats required.' : '');
                  }}
                  placeholder="Enter seat limit (min 25)"
                  className="lmx-input w-full !text-[12px]"
                />
              </ModalField>
            </div>

            <div className="p-4 border-t border-[var(--tracker-border)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubModalOpen(false)}
                className="px-3 py-1.5 border border-[var(--tracker-border)] rounded-[var(--tracker-radius-md)] text-[12px] font-medium text-[var(--tracker-text)] hover:bg-[var(--tracker-surface-alt)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpdateSubscription}
                className="px-4 py-1.5 bg-[var(--brand-solid)] hover:opacity-90 text-white rounded-[var(--tracker-radius-md)] text-[12px] font-medium"
              >
                Save License
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Lifecycle Status Modal ───────────────────────────────────────────── */}
      {statusModalOpen && selectedTenant && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div
            className="w-full max-w-[400px] bg-[var(--tracker-surface)]/95 backdrop-blur-md border border-[var(--tracker-border)] rounded-[var(--tracker-radius-lg)] shadow-[var(--tracker-shadow-raised)] overflow-hidden"
          >
            <div className="p-4 border-b border-[var(--tracker-border)] flex items-center justify-between">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--tracker-text)]">Lifecycle Status</h3>
                <p className="text-[11px] text-[var(--tracker-text-muted)]">
                  {selectedTenant.name} · {selectedTenant.tenantId}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setStatusModalOpen(false)}
                className="p-1 rounded-[var(--tracker-radius-sm)] text-[var(--tracker-text-muted)] hover:bg-[var(--tracker-surface-alt)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-1.5">
              {[
                { s: 'Active',       desc: 'Full Data Plane API access' },
                { s: 'Suspended',    desc: 'Data plane locked — HTTP 402/403' },
                { s: 'Provisioning', desc: 'Setup in progress — tenant login blocked' },
                { s: 'Deleted',      desc: 'Archived / decommissioned tenant' },
              ].map(({ s, desc }) => (
                <label
                  key={s}
                  className={`flex items-center gap-3 px-3 py-2 rounded-[var(--tracker-radius-sm)] border cursor-pointer transition-colors ${
                    targetStatus === s
                      ? 'border-[var(--brand-solid)] bg-[var(--tracker-surface-alt)]'
                      : 'border-[var(--tracker-border)] hover:bg-[var(--tracker-surface-alt)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="status"
                    value={s}
                    checked={targetStatus === s}
                    onChange={(e) => setTargetStatus(e.target.value)}
                    className="accent-[var(--brand-solid)] w-3.5 h-3.5"
                  />
                  <div>
                    <div className="text-[12px] font-medium text-[var(--tracker-text)]">{s}</div>
                    <div className="text-[11px] text-[var(--tracker-text-muted)]">{desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="p-4 border-t border-[var(--tracker-border)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusModalOpen(false)}
                className="px-3 py-1.5 border border-[var(--tracker-border)] rounded-[var(--tracker-radius-md)] text-[12px] font-medium text-[var(--tracker-text)] hover:bg-[var(--tracker-surface-alt)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpdateStatus}
                className="px-4 py-1.5 bg-[var(--brand-solid)] hover:opacity-90 text-white rounded-[var(--tracker-radius-md)] text-[12px] font-medium"
              >
                Save Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Module Licensing Modal ───────────────────────────────────────────── */}
      {moduleModalOpen && selectedTenant && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div
            className="w-full max-w-[460px] bg-[var(--tracker-surface)]/95 backdrop-blur-md border border-[var(--tracker-border)] rounded-[var(--tracker-radius-lg)] shadow-[var(--tracker-shadow-raised)] overflow-hidden"
          >
            <div className="p-4 border-b border-[var(--tracker-border)] flex items-center justify-between">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--tracker-text)]">Module Licensing</h3>
                <p className="text-[11px] text-[var(--tracker-text-muted)]">
                  {selectedTenant.name} — {selectedModules.length} active
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModuleModalOpen(false)}
                className="p-1 rounded-[var(--tracker-radius-sm)] text-[var(--tracker-text-muted)] hover:bg-[var(--tracker-surface-alt)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 max-h-72 overflow-y-auto space-y-1.5">
              {availableModules.map((mod) => {
                const key = mod.moduleId || mod.id || mod._id;
                const checked = selectedModules.includes(key) || selectedModules.includes(mod._id);
                return (
                  <label
                    key={key}
                    className="flex items-center justify-between px-3 py-2 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] cursor-pointer hover:bg-[var(--tracker-surface-alt)] transition-colors"
                  >
                    <div className="pr-2">
                      <div className="text-[12px] font-medium text-[var(--tracker-text)]">{mod.name}</div>
                      {mod.description && (
                        <div className="text-[11px] text-[var(--tracker-text-muted)]">{mod.description}</div>
                      )}
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleModule(key)}
                      className="w-3.5 h-3.5 accent-[var(--brand-solid)] rounded shrink-0"
                    />
                  </label>
                );
              })}
            </div>

            <div className="p-4 border-t border-[var(--tracker-border)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModuleModalOpen(false)}
                className="px-3 py-1.5 border border-[var(--tracker-border)] rounded-[var(--tracker-radius-md)] text-[12px] font-medium text-[var(--tracker-text)] hover:bg-[var(--tracker-surface-alt)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpdateModules}
                className="px-4 py-1.5 bg-[var(--brand-solid)] hover:opacity-90 text-white rounded-[var(--tracker-radius-md)] text-[12px] font-medium"
              >
                Apply Licensing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ModalField({ label, required, hint, error, children }) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-[var(--tracker-text)] mb-1">
        {label}
        {required && <span className="text-[var(--tracker-danger)] ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="text-[11px] text-[var(--tracker-danger)] mt-0.5">{error}</p>}
      {hint && !error && <p className="text-[11px] text-[var(--tracker-text-muted)] mt-0.5">{hint}</p>}
    </div>
  );
}
