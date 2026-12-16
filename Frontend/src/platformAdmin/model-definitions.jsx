import { useState, useEffect, useMemo } from 'react';
import { Boxes, RefreshCw, Search } from 'lucide-react';
import axiosInstance from '@api/axiosInstance';

const normalizeError = (err, fallback) => {
  const raw = err?.response?.data?.error?.message || err?.response?.data?.error || err?.message;
  return typeof raw === 'string' && raw.trim() ? raw : fallback;
};

export default function ModelDefinitionsPage() {
  const [loading, setLoading] = useState(true);
  const [models, setModels] = useState([]);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const fetchModels = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axiosInstance.get('/admin/models');
      setModels(res.data?.models || []);
    } catch (err) {
      setError(normalizeError(err, 'Model definitions service unavailable (endpoint not registered).'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchModels();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        (m.modelName || '').toLowerCase().includes(q) ||
        (m.displayName || '').toLowerCase().includes(q) ||
        (m.module || '').toLowerCase().includes(q)
    );
  }, [models, search]);

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-3 text-[var(--tracker-ink)]">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--tracker-border)]">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--tracker-ink)] flex items-center gap-2">
            <Boxes className="w-5 h-5 text-[var(--brand-solid)]" />
            Populate Engine Model Definitions
          </h1>
          <p className="text-[12px] text-[var(--tracker-ink-muted)] mt-0.5">
            Canonical model keys, module ownership, and schema field counts registered in the Control Plane.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchModels}
          disabled={loading}
          className="h-[32px] px-3 text-[12px] font-semibold rounded-[var(--tracker-radius-sm)] bg-[var(--brand-solid)] hover:bg-[var(--tracker-btn-primary-hover)] text-white inline-flex items-center gap-1.5 active:scale-[0.98] transition disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Schemas
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-[var(--tracker-radius-md)] border border-[var(--tracker-danger)]/30 bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)] text-[12px] flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchModels}
            className="h-[26px] px-2.5 text-[11px] font-semibold rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-danger)]/30 bg-[var(--tracker-surface)]"
          >
            Retry
          </button>
        </div>
      )}

      <div className="relative max-w-xs">
        <Search className="w-3.5 h-3.5 text-[var(--tracker-ink-subtle)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter model key or module..."
          className="w-full h-[32px] pl-8 pr-3 text-[12px] rounded-[var(--tracker-radius-sm)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] text-[var(--tracker-ink)] placeholder:text-[var(--tracker-ink-subtle)] focus:outline-none focus:border-[var(--brand-solid)]"
        />
      </div>

      <div className="bg-[var(--tracker-surface)] border border-[var(--tracker-border)] rounded-[var(--tracker-radius-md)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="h-[32px] bg-[var(--tracker-surface-1)] border-b border-[var(--tracker-border)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--tracker-ink-subtle)]">
                <th className="px-3 py-1.5 pl-4">Model Key</th>
                <th className="px-3 py-1.5">Display Name</th>
                <th className="px-3 py-1.5">Module</th>
                <th className="px-3 py-1.5 text-right">Fields</th>
                <th className="px-3 py-1.5 pr-4">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tracker-border-soft)] text-[12px]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[var(--tracker-ink-subtle)]">
                    Loading canonical model definitions...
                  </td>
                </tr>
              ) : !filtered.length ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[var(--tracker-ink-subtle)]">
                    No model definitions available.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m._id || m.modelName} className="h-[38px] hover:bg-[var(--tracker-surface-1)] transition-colors">
                    <td className="px-3 py-2 pl-4 font-mono text-[11px] font-semibold text-[var(--brand-solid)]">
                      {m.modelName}
                    </td>
                    <td className="px-3 py-2 font-medium text-[var(--tracker-ink)]">
                      {m.displayName || m.modelName}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-[var(--tracker-ink-muted)]">
                      {m.module || 'core'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--tracker-ink)]">
                      {m.fields ? Object.keys(m.fields).length : 0}
                    </td>
                    <td className="px-3 py-2 pr-4 text-[var(--tracker-ink-muted)] truncate max-w-md">
                      {m.description || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
