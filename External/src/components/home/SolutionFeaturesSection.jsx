import React, { useState } from 'react';
import { SOLUTION_FEATURES } from '../../data/homepageData';

const MODULAR_SAMPLE = [
  { id: 'attendance', name: 'Attendance Hub', monthly: 2199 },
  { id: 'tasks', name: 'Tasks & Sprints', monthly: 1499 },
  { id: 'payroll', name: 'Payroll & Expense', monthly: 1899 },
  { id: 'billing', name: 'CRM & GST Billing', monthly: 2299 },
];

function FeatureEvidence({ type }) {
  const [pickedModules, setPickedModules] = useState(['attendance', 'tasks']);

  const toggleMod = (id) => {
    setPickedModules((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((k) => k !== id) : prev;
      }
      return [...prev, id];
    });
  };

  if (type === 'modular') {
    const monthlySum = MODULAR_SAMPLE.filter((m) => pickedModules.includes(m.id)).reduce(
      (acc, m) => acc + m.monthly,
      0
    );
    return (
      <div className="space-y-3 pt-1">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Sample module toggle">
          {MODULAR_SAMPLE.map((mod) => {
            const on = pickedModules.includes(mod.id);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => toggleMod(mod.id)}
                aria-pressed={on}
                className={`min-h-[38px] px-3 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer ${
                  on
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast-ink)] font-semibold'
                    : 'border border-[var(--rule-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {mod.name}
              </button>
            );
          })}
        </div>
        <p className="font-mono text-[13px] tabular-nums text-[var(--ink-primary)]">
          ₹{monthlySum.toLocaleString('en-IN')}/mo · {pickedModules.length} active{' '}
          {pickedModules.length === 1 ? 'suite' : 'suites'} (25 staff base · ₹0 annual setup)
        </p>
      </div>
    );
  }

  const lines = {
    attendance: 'Shift Roster A · 24 / 25 checked in · Short permission quota synced to payroll',
    inventory: 'SKU #LK-204 · Counter POS bill −2 pcs → Storefront qty updated live to 18 pcs',
    tasks: 'Ticket #T-319 → Sprint Task · Owner assigned · SLA window tracked in one board',
    billing: 'QUO-2026-0142 → INV-2026-0089 (GST) · Partial receipt posted · Balance ₹18,500',
    isolation: 'tracker_yourcompany (dedicated schema) · Zero cross-tenant table joins',
  };

  return (
    <p className="font-mono text-[12.5px] leading-[1.5] text-[var(--accent-primary)]">
      {lines[type] || ''}
    </p>
  );
}

export function SolutionFeaturesSection() {
  return (
    <section
      id="features"
      aria-labelledby="solution-features-heading"
      className="w-full bg-transparent text-[var(--ink-primary)] py-20 sm:py-24 px-6 sm:px-10 lg:px-12"
    >
      <div className="w-full max-w-[1440px] mx-auto space-y-12">
        <div className="max-w-[66ch] space-y-3">
          <h2
            id="solution-features-heading"
            style={{
              fontFamily: "'Instrument Serif', Georgia, serif",
              fontWeight: 400,
              lineHeight: 1.05,
              letterSpacing: '-0.01em',
            }}
            className="font-normal text-balance text-[clamp(2.15rem,3.55vw,3.15rem)] text-[var(--ink-primary)]"
          >
            {SOLUTION_FEATURES.heading}
          </h2>
          <p className="text-pretty text-[16px] leading-[1.6] text-[var(--ink-secondary)]">
            {SOLUTION_FEATURES.lead}
          </p>
        </div>

        {/* Pure Editorial Hairline Rows — Zero Cards */}
        <div className="divide-y divide-[var(--rule-hairline)] border-t border-b border-[var(--rule-hairline)]">
          {SOLUTION_FEATURES.items.map((item) => (
            <article
              key={item.id}
              className="py-7 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 items-start"
            >
              <h3
                style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
                className="lg:col-span-4 font-sans text-[17px] sm:text-[18px] font-semibold text-[var(--ink-primary)] leading-snug"
              >
                {item.feature}
              </h3>
              <p className="lg:col-span-4 text-pretty text-[15px] leading-[1.58] text-[var(--ink-secondary)] max-w-[52ch]">
                {item.benefit}
              </p>
              <div className="lg:col-span-4">
                <FeatureEvidence type={item.visualType} />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
