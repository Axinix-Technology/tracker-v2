import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import WidgetLibrary from '../../engine/dashboard/builder/WidgetLibrary';
import CanvasRenderer from '../../engine/dashboard/builder/CanvasRenderer';
import ConfigPanel from '../../engine/dashboard/config/ConfigPanel';
import { useBuilderState } from '../../engine/dashboard/builder/hooks/useBuilderState';
import { useModuleAccess } from '../../hooks/useModuleAccess';
import { usePermissions } from '../../hooks/usePermissions';
import { PRESET_TEMPLATES } from '../../engine/dashboard/fixtures/fixtureLoader';
import axiosInstance from '../../api/axiosInstance';
import toast from 'react-hot-toast';
import { Save, RefreshCw, Eye, Layout, Shield, RotateCcw, ChevronRight, Sparkles, Lock } from 'lucide-react';
import DashboardRenderer from '../../engine/dashboard/DashboardRenderer';

export default function DashboardBuilder() {
  const { tenantSlug } = useParams();
  const { enabledModules, isHydrated } = useModuleAccess();
  const { can, isSuperAdmin } = usePermissions();
  const canEditBuilder = isSuperAdmin || can('update', 'dashboard_schemas') || can('create', 'dashboard_schemas');
  const {
    role,
    schema,
    selectedWidgetId,
    selectedWidget,
    setRole,
    setSelectedWidgetId,
    addWidget,
    updateWidget,
    deleteWidget,
    moveWidget,
    duplicateWidget,
    applyPresetSchema,
    reloadSchema,
  } = useBuilderState('admin');

  const [isPreview, setIsPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [availableRoles, setAvailableRoles] = useState([]);
  const [, setRolesLoading] = useState(true);

  // Fetch active system roles from backend database
  React.useEffect(() => {
    async function fetchRoles() {
      try {
        const res = await axiosInstance.post('/populate/read/roles', {
          filter: { status: 1 },
          select: ['id', 'name', 'level'],
        });
        const fetched = res.data?.data || [];
        if (fetched.length > 0) {
          const mapped = fetched.map((r) => ({
            id: (r.name || '').toLowerCase().trim(),
            label: r.name,
          }));
          setAvailableRoles(mapped);
        }
      } catch (err) {
        console.warn('[DashboardBuilder] Role fetch error, using default roles:', err.message);
      } finally {
        setRolesLoading(false);
      }
    }
    fetchRoles();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const normalizedRole = role.toLowerCase().trim();
      const res = await axiosInstance.post('/populate/bulk-upsert/dashboard_schemas', [
        {
          role: normalizedRole,
          name: `${role.toUpperCase()} Dashboard Layout`,
          widgets: schema.widgets || [],
          layout: schema.layout || { type: 'grid', columns: 12, gap: 16 },
          version: (schema.version || 1) + 1,
        }
      ]);

      if (res.data?.success) {
        toast.success(`Dashboard schema saved for role: ${role.toUpperCase()}`);
      } else {
        toast.error(res.data?.message || 'Failed to save layout');
      }
    } catch (err) {
      console.error('[DashboardBuilder] Save error:', err);
      toast.error(err.response?.data?.message || 'Failed to save dashboard layout');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm(`Reset ${role.toUpperCase()} dashboard schema to system defaults?`)) {
      return;
    }
    setResetting(true);
    try {
      const normalizedRole = role.toLowerCase().trim();
      await axiosInstance.post('/populate/delete/dashboard_schemas', {
        filter: { role: normalizedRole }
      });
      toast.success(`Dashboard schema reset to defaults for role: ${role.toUpperCase()}`);
      reloadSchema();
    } catch (err) {
      console.error('[DashboardBuilder] Reset error:', err);
      toast.error('Failed to reset dashboard layout');
    } finally {
      setResetting(false);
    }
  };

  if (!canEditBuilder) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[360px] bg-[var(--tracker-surface)] rounded-[var(--tracker-radius-lg)] border border-[var(--tracker-border)] p-8 text-center space-y-2" data-attendance-theme="teal">
        <Lock size={24} className="text-[var(--tracker-ink-subtle)]" />
        <h3 className="text-sm font-semibold text-[var(--tracker-ink)]">Access Restricted</h3>
        <p className="text-xs text-[var(--tracker-ink-subtle)] max-w-sm">
          Only administrators with Dashboard Builder permission can modify role dashboard layouts.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height)-2rem)] bg-[var(--tracker-canvas)] rounded-[var(--tracker-radius-lg)] border border-[var(--tracker-border)] overflow-hidden" data-attendance-theme="teal">
      {/* Top Command Toolbar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[var(--tracker-surface)] border-b border-[var(--tracker-border)] flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-[var(--tracker-radius-sm)] bg-[var(--module-hr-light)] text-[var(--module-hr)]">
            <Layout size={18} />
          </div>
          <div>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[11px] text-[var(--tracker-ink-subtle)] mb-0.5">
              <Link to={`/${tenantSlug || 'axinix'}/settings`} className="hover:text-[var(--tracker-ink)] transition-colors">
                Settings
              </Link>
              <ChevronRight size={11} />
              <span className="font-medium text-[var(--tracker-ink)]">Dashboard Builder</span>
            </nav>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[var(--tracker-ink)]">Dashboard Builder</h2>
              {isHydrated && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--tracker-surface-1)] border border-[var(--tracker-border)] text-[var(--tracker-ink-subtle)]">
                  {enabledModules?.length || 0} active modules
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Role Selector, Quick Preset & Actions */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Quick Dashboard Preset Configurator */}
          <div className="flex items-center gap-1.5 bg-[var(--tracker-surface-1)] px-2.5 py-1 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)]" title="One-click apply a curated role preset to the selected role">
            <Sparkles size={13} className="text-[var(--att-primary-500,var(--brand-solid))]" />
            <select
              value=""
              onChange={(e) => {
                const preset = PRESET_TEMPLATES.find((p) => p.id === e.target.value);
                if (preset) {
                  applyPresetSchema(preset.schema);
                  toast.success(`Applied "${preset.label}" preset — click Save Configuration to publish`);
                }
              }}
              className="text-xs font-medium bg-transparent text-[var(--tracker-ink)] outline-none cursor-pointer"
              aria-label="Quick Dashboard Configuration Preset"
            >
              <option value="" disabled>Quick Preset...</option>
              {PRESET_TEMPLATES.map((p) => (
                <option key={p.id} value={p.id}>
                  Apply: {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* Target Role Selector */}
          <div className="flex items-center gap-1.5 bg-[var(--tracker-surface-1)] px-2.5 py-1 rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)]">
            <Shield size={14} className="text-[var(--tracker-ink-subtle)]" />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="text-xs font-semibold bg-transparent text-[var(--tracker-ink)] outline-none cursor-pointer"
            >
              {availableRoles.length > 0 ? (
                availableRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))
              ) : (
                <>
                  <option value="super admin">Super Admin</option>
                  <option value="admin">Admin</option>
                  <option value="manager">Manager</option>
                  <option value="employee">Employee</option>
                </>
              )}
            </select>
          </div>

          {/* Toggle Preview mode */}
          <button
            onClick={() => setIsPreview(!isPreview)}
            type="button"
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--tracker-radius-sm)] text-xs font-medium border transition-colors ${isPreview
                ? 'bg-[var(--brand-solid)] text-white border-[var(--brand-solid)]'
                : 'bg-[var(--tracker-surface)] text-[var(--tracker-ink)] border-[var(--tracker-border)] hover:bg-[var(--tracker-surface-1)]'
              }`}
          >
            <Eye size={14} />
            <span>{isPreview ? 'Edit Layout' : 'Preview'}</span>
          </button>

          {/* Reset Layout Button */}
          <button
            onClick={handleReset}
            disabled={resetting}
            type="button"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--tracker-radius-sm)] text-xs font-medium bg-[var(--tracker-surface)] text-[var(--tracker-ink-subtle)] hover:text-red-600 border border-[var(--tracker-border)] hover:bg-red-50 dark:hover:bg-red-950/30 transition-all"
            title="Reset to default system layout"
          >
            {resetting ? <RefreshCw size={14} className="animate-spin" /> : <RotateCcw size={14} />}
            <span>Reset</span>
          </button>

          {/* Save Button */}
          <button
            onClick={handleSave}
            disabled={saving}
            type="button"
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-[var(--tracker-radius-sm)] text-xs font-medium bg-[var(--brand-solid)] text-white hover:brightness-105 transition-all shadow-sm"
          >
            {saving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
            <span>Save Configuration</span>
          </button>
        </div>
      </div>

      {/* Main Studio Surface */}
      {isPreview ? (
        <div className="flex-1 p-6 overflow-y-auto bg-[var(--tracker-canvas)]">
          <DashboardRenderer schema={schema} />
        </div>
      ) : (
        <div className="flex-1 flex overflow-hidden">
          {/* Left Panel: Catalog */}
          <WidgetLibrary onAddWidget={addWidget} />

          {/* Center Canvas */}
          <CanvasRenderer
            widgets={schema.widgets || []}
            selectedWidgetId={selectedWidgetId}
            onSelectWidget={setSelectedWidgetId}
            onMoveWidget={moveWidget}
            onDuplicateWidget={duplicateWidget}
            onDeleteWidget={deleteWidget}
          />

          {/* Right Panel: Config Panel */}
          <ConfigPanel
            widget={selectedWidget}
            onChange={updateWidget}
            onDelete={deleteWidget}
            onMove={moveWidget}
            onDuplicate={duplicateWidget}
            onClose={() => setSelectedWidgetId(null)}
          />
        </div>
      )}
    </div>
  );
}
