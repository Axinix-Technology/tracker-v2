import React, { useState } from 'react';
import { Layers, Store, Cpu, Check } from 'lucide-react';

export function DashboardPreview() {
  const [activeTab, setActiveTab] = useState('erp');

  const pillars = {
    erp: {
      tag: 'CORE_ERP',
      title: 'Unified Multi-Branch Operations',
      specs: [
        { label: 'INVOICING', value: 'GST & E-Way' },
        { label: 'ACCESS', value: 'Role-Based (RBAC)' },
      ],
      highlights: [
        'Automated GST & E-Way Invoicing',
        'Real-Time Stock Reconciliation',
        'Role-Based Access Control (RBAC)',
      ],
    },
    pos: {
      tag: 'RETAIL_POS',
      title: 'Counter & Storefront Sync',
      specs: [
        { label: 'HARDWARE', value: 'Barcode & Scale' },
        { label: 'STOCK', value: 'Single Ledger' },
      ],
      highlights: [
        'Barcode & Weighing Scale Interface',
        'Batch & Expiry Tracking',
        'Multi-Terminal Cash Management',
      ],
    },
    cloud: {
      tag: 'ISOLATION',
      title: 'Dedicated Tenant Architecture',
      specs: [
        { label: 'SCHEMA', value: '1:1 Per Company' },
        { label: 'EXPORT', value: 'Full Ownership' },
      ],
      highlights: [
        'Encrypted Automated Backups',
        'Dedicated Database Schema Per Tenant',
        'Full Data Export Ownership',
      ],
    },
  };

  const tabOrder = [
    { key: 'erp', label: 'ERP', icon: Layers },
    { key: 'pos', label: 'POS', icon: Store },
    { key: 'cloud', label: 'Cloud', icon: Cpu },
  ];

  const current = pillars[activeTab];

  return (
    <div className="w-full max-w-xl lg:max-w-none mx-auto">
      <div className="rounded-none border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] p-6 text-[var(--ink-primary)]">
        {/* Header Bar */}
        <div className="flex items-center justify-between pb-4 mb-5 border-b border-[var(--rule-hairline)] font-mono text-xs text-[var(--ink-secondary)]">
          <span>AXINIX // ARCHITECTURE_SPEC</span>
          <span className="text-[var(--accent-primary)]">{current.tag}</span>
        </div>

        {/* 3 Pillar Selector Tabs */}
        <div className="grid grid-cols-3 gap-2 p-1 bg-[var(--surface-subtle)] border border-[var(--rule-hairline)] mb-6">
          {tabOrder.map(({ key, label, icon: Icon }) => {
            const isActive = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`min-h-[44px] px-3 py-2 rounded-[4px] text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                  isActive
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast-ink)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Pillar Spec */}
        <div key={activeTab} className="space-y-5">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.12em] text-[var(--accent-primary)]">
              {current.tag}
            </span>
            <h3 className="text-lg sm:text-xl font-bold text-[var(--ink-primary)] mt-1">
              {current.title}
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {current.specs.map((spec) => (
              <div
                key={spec.label}
                className="p-4 rounded-none bg-[var(--surface-subtle)] border border-[var(--rule-hairline)]"
              >
                <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
                  {spec.label}
                </div>
                <div className="text-base sm:text-lg font-bold text-[var(--ink-primary)] mt-1">
                  {spec.value}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 space-y-2 border-t border-[var(--rule-hairline)]">
            {current.highlights.map((h) => (
              <div key={h} className="flex items-center gap-2.5 text-xs sm:text-sm text-[var(--ink-secondary)]">
                <Check size={14} className="text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
                <span>{h}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[var(--rule-hairline)] flex items-center justify-between text-xs font-mono text-[var(--ink-secondary)]">
          <span>Multi-tenant Isolation</span>
          <span className="text-[var(--accent-primary)] font-semibold">100% Data Portability</span>
        </div>
      </div>
    </div>
  );
}
