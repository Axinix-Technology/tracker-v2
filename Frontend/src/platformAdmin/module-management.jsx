import React, { useState, useEffect } from 'react';
import { Package, Plus, RefreshCw, CheckCircle, Lock } from 'lucide-react';
import axiosInstance from '@api/axiosInstance';
import toast from 'react-hot-toast';

export default function ModuleManagementPage() {
  const [loading, setLoading] = useState(true);
  const [modules, setModules] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState(null);

  const [formData, setFormData] = useState({
    moduleId: '',
    name: '',
    description: '',
    category: 'Core',
    status: 'Active',
  });

  const fetchModules = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.post('/populate/read/modules', { limit: 100 });
      const raw = res.data?.modules || res.data?.data || [];
      setModules(raw.map((m) => ({
        ...m,
        _id: m.id ?? m._id,
        moduleId: m.module_id || m.moduleId,
        status: m.is_active === false ? 'Inactive' : (m.status || 'Active'),
      })));
    } catch (err) {
      console.error('Failed to fetch platform modules:', err);
      toast.error('Failed to load modules from Global Control Plane');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchModules();
  }, []);

  const handleOpenModal = (mod = null) => {
    if (mod) {
      setEditingModule(mod);
      setFormData({
        moduleId: mod.moduleId || mod.id,
        name: mod.name,
        description: mod.description || '',
        category: mod.category || 'Core',
        status: mod.status || 'Active',
      });
    } else {
      setEditingModule(null);
      setFormData({
        moduleId: '',
        name: '',
        description: '',
        category: 'Core',
        status: 'Active',
      });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        module_id: formData.moduleId,
        name: formData.name,
        description: formData.description,
        category: formData.category,
        is_active: formData.status !== 'Inactive',
      };
      if (editingModule) {
        await axiosInstance.put(`/populate/update/modules/${editingModule._id}`, payload);
        toast.success(`Module ${formData.name} updated successfully`);
      } else {
        await axiosInstance.post('/populate/create/modules', payload);
        toast.success(`Module ${formData.name} registered successfully`);
      }
      setIsModalOpen(false);
      fetchModules();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.error || 'Failed to save module');
    }
  };

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4 text-ink">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
        <div>
          <h1 className="wh-type-page text-ink flex items-center gap-2">
            <Package className="w-5 h-5" style={{ color: 'var(--brand-solid, #6c3de8)' }} />
            Platform Module Catalog &amp; Licensing Governance
          </h1>
          <p className="text-[12px] text-ink-muted mt-0.5">
            Manage commercial module SKUs, tier definitions, and tenant entitlement catalogs.
          </p>
        </div>
        <button
          onClick={() => handleOpenModal()}
          className="inline-flex items-center gap-1.5 h-[34px] px-3.5 text-[13px] font-medium rounded-[6px] text-white transition-colors"
          style={{ backgroundColor: 'var(--brand-solid, #6c3de8)' }}
        >
          <Plus className="w-4 h-4" />
          Register New Module
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-ink-muted flex flex-col items-center gap-2 text-[13px]">
          <RefreshCw className="w-5 h-5 animate-spin" style={{ color: 'var(--brand-solid, #6c3de8)' }} />
          Loading Module Catalog...
        </div>
      ) : (
        <div className="bg-surface border border-hairline rounded-[8px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-hairline bg-surface-1 wh-type-eyebrow text-ink-subtle">
                  <th className="px-3.5 py-2.5">SKU</th>
                  <th className="px-3.5 py-2.5">Module</th>
                  <th className="px-3.5 py-2.5">Category</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft text-[13px]">
                {modules.map((mod) => (
                  <tr key={mod._id || mod.moduleId} className="h-[36px] hover:bg-surface-1 transition-colors">
                    <td className="px-3.5 py-2 font-mono text-[11px] font-semibold text-ink-muted">
                      {mod.moduleId}
                    </td>
                    <td className="px-3.5 py-2">
                      <div className="font-semibold text-ink">{mod.name}</div>
                      {mod.description && (
                        <div className="text-[11px] text-ink-subtle truncate max-w-md">{mod.description}</div>
                      )}
                    </td>
                    <td className="px-3.5 py-2 text-ink-muted">{mod.category || 'Core'}</td>
                    <td className="px-3.5 py-2">
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-semibold"
                        style={
                          mod.status === 'Active'
                            ? { backgroundColor: 'var(--tracker-success-light)', color: 'var(--tracker-success)' }
                            : { backgroundColor: 'var(--tracker-surface-2)', color: 'var(--tracker-ink-muted)' }
                        }
                      >
                        {mod.status === 'Active' ? <CheckCircle className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        {mod.status || 'Active'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-right">
                      <button
                        onClick={() => handleOpenModal(mod)}
                        className="px-2.5 py-1 text-[12px] font-semibold rounded-[4px] hover:bg-surface-2 transition-colors"
                        style={{ color: 'var(--brand-solid, #6c3de8)' }}
                      >
                        Edit Module
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-[var(--tracker-overlay)] backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="max-w-[460px] w-full bg-[var(--tracker-surface)]/95 backdrop-blur-md border border-[var(--tracker-border)] rounded-[var(--tracker-radius-lg)] shadow-[var(--tracker-shadow-overlay)] overflow-hidden"
          >
            <div className="px-4 py-2.5 border-b border-[var(--tracker-border)] flex items-center justify-between">
              <h3 className="text-[13px] font-semibold text-[var(--tracker-ink)]">
                {editingModule ? 'Edit Platform Module' : 'Register New Module'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="text-[var(--tracker-ink-subtle)] hover:text-[var(--tracker-ink)] p-1 rounded transition"
              >
                ✕
              </button>
            </div>

            <div className="p-4 space-y-2.5">
              <p className="text-[11px] text-[var(--tracker-ink-muted)]">
                <span className="text-[var(--tracker-danger)]">*</span> Required
              </p>

              <div>
                <label className="block text-[12px] font-medium text-[var(--tracker-ink)] mb-1">
                  Module ID Key <span className="text-[var(--tracker-danger)]">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editingModule}
                  value={formData.moduleId}
                  onChange={(e) => setFormData({ ...formData, moduleId: e.target.value })}
                  placeholder="Enter module key (lowercase)"
                  className={`lmx-input !text-[12px] !py-1.5 font-mono ${editingModule ? 'opacity-60 cursor-not-allowed' : ''}`}
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--tracker-ink)] mb-1">
                  Module Name <span className="text-[var(--tracker-danger)]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter module display name"
                  className="lmx-input !text-[12px] !py-1.5"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--tracker-ink)] mb-1">
                  Category
                </label>
                <select
                  value={formData.category || 'Operations'}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="lmx-input !text-[12px] !py-1.5"
                >
                  <option value="Operations">Operations</option>
                  <option value="Core">Core</option>
                  <option value="Workforce & HR">Workforce &amp; HR</option>
                  <option value="Finance & HR">Finance &amp; HR</option>
                  <option value="Customer Experience">Customer Experience</option>
                  <option value="Sales & Growth">Sales &amp; Growth</option>
                </select>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--tracker-ink)] mb-1">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Enter module capability summary"
                  className="lmx-input !text-[12px] !py-1.5 h-20 resize-none"
                />
              </div>
            </div>

            <div className="px-4 py-2.5 border-t border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="h-[32px] px-3 text-[12px] font-medium rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink-muted)] hover:text-[var(--tracker-ink)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-[32px] px-3.5 text-[12px] font-semibold rounded-[var(--tracker-radius-sm)] bg-[var(--brand-solid)] hover:bg-[var(--tracker-btn-primary-hover)] text-white active:scale-[0.98] transition"
              >
                Save Module
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
