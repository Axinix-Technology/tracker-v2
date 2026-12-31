import React from 'react';
import { motion } from 'motion/react';
import { Check, X, Layers } from 'lucide-react';

const COMPARISON_ROWS = [
  {
    code: '01',
    title: 'Attendance & Payroll Sync',
    traditional: 'Manual attendance sheets, spreadsheet overtime calculations, and month-end salary delays.',
    unio: 'Biometric and mobile punches flow directly into UNIO Payroll with automated shift and deduction rules.',
  },
  {
    code: '02',
    title: 'Tasks, Tickets & Accountability',
    traditional: 'Scattered WhatsApp messages, lost support emails, and unclear task ownership across teams.',
    unio: 'Every ticket, sprint task, and internal approval stays linked to one owner with full audit history.',
  },
  {
    code: '03',
    title: 'CRM, Billing & GST Compliance',
    traditional: 'Disconnected quotation files, manual invoice numbering, and last-minute GST reconciliation.',
    unio: 'Client pipelines, quotations, GST invoices, and payment tracking run on a single ledger.',
  },
  {
    code: '04',
    title: 'Tenant Data & Access Governance',
    traditional: 'Shared spreadsheets and broad login access where staff see sensitive company records.',
    unio: 'Isolated per-tenant database schema with granular role-based permissions across every module.',
  },
];

export function ComparisonSection() {
  return (
    <section className="py-12 sm:py-16 px-4 sm:px-8 lg:px-12 xl:px-16 max-w-[1600px] mx-auto w-full relative overflow-x-clip">
      <div className="max-w-3xl space-y-3 mb-10">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] bg-[var(--surface-subtle)] text-[var(--accent-primary)] text-[12px] leading-[16px] font-mono uppercase tracking-[0.12em] border border-[var(--rule-hairline)]">
          <Layers size={13} />
          <span>Before &amp; After UNIO</span>
        </div>
        <h2 className="text-[28px] leading-[32px] sm:text-[36px] sm:leading-[40px] font-bold text-[var(--ink-primary)] tracking-[-0.025em]">
          Traditional Setup vs. Unified UNIO
        </h2>
        <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
          See how each core operational area changes when you replace fragmented tools with UNIO.
        </p>
      </div>

      {/* Both states shown together, one by one (no toggle) */}
      <div className="space-y-4">
        {COMPARISON_ROWS.map((row) => (
          <motion.div
            key={row.code}
            whileHover={{ y: -2 }}
            transition={{ duration: 0.167, ease: 'steps(4, end)' }}
            className="rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start hover:border-[var(--accent-primary)] transition-colors"
          >
            <div className="lg:col-span-4 space-y-1">
              <span className="text-[12px] leading-[16px] font-mono uppercase tracking-[0.14em] text-[var(--accent-primary)] block">
                {row.code} // WORKFLOW
              </span>
              <h3 className="text-[20px] leading-[24px] font-bold text-[var(--ink-primary)]">
                {row.title}
              </h3>
            </div>

            <div className="lg:col-span-4 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[12px] leading-[16px] font-mono uppercase tracking-[0.1em] text-[var(--ink-tertiary)]">
                <X size={14} />
                <span>Traditional Setup</span>
              </div>
              <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
                {row.traditional}
              </p>
            </div>

            <div className="lg:col-span-4 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[12px] leading-[16px] font-mono uppercase tracking-[0.1em] text-[var(--accent-primary)] font-semibold">
                <Check size={14} />
                <span>With UNIO</span>
              </div>
              <p className="text-[16px] leading-[24px] text-[var(--ink-primary)]">
                {row.unio}
              </p>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
