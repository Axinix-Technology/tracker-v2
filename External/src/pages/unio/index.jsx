import React from 'react';
import { motion } from 'motion/react';
import { PageBanner } from '../../components/PageBanner';
import { UNIOModuleCalculator } from '../../components/WorkhubModuleCalculator';
import { ComparisonSection } from '../../components/ComparisonSection';
import { CtaBanner } from '../../components/CtaBanner';
import { ScrollReveal } from '../../components/motion';
import { Database, ShieldCheck, Archive } from 'lucide-react';

const GOVERNANCE_PILLARS = [
  {
    code: '01 // ISOLATION',
    title: 'Dedicated Tenant Database',
    icon: Database,
    description:
      'Every organization runs on its own isolated MySQL database schema rather than sharing tables with other companies.',
  },
  {
    code: '02 // SNAPSHOTS',
    title: 'Cross-Module Record Integrity',
    icon: ShieldCheck,
    description:
      'Linked records such as Tasks tied to Helpdesk Tickets retain immutable JSON snapshots so operational history never breaks.',
  },
  {
    code: '03 // RETENTION',
    title: 'Controlled Archive & Purge',
    icon: Archive,
    description:
      'Deactivated modules enter a 30-day read-only grace period followed by encrypted cold archival and clean storage purging.',
  },
];

export default function UNIOPlatformPage() {
  return (
    <div className="w-full">
      {/* 1. Page Banner (no version numbers, single primary brand accent) */}
      <PageBanner
        title="UNIO Business Operating Platform"
        subtitle="Unify attendance, payroll, tasks, helpdesk, CRM, billing, and assets in one modular workspace with a dedicated database for every organization."
        breadcrumbs={[{ label: 'UNIO Platform' }]}
        badge="UNIO Platform"
      />

      {/* 2. Actual UNIO Modules */}
      <ScrollReveal direction="up">
        <UNIOModuleCalculator />
      </ScrollReveal>

      {/* 3. Traditional Setup vs. Unified UNIO (shown together, no toggle) */}
      <ScrollReveal direction="up">
        <ComparisonSection />
      </ScrollReveal>

      {/* 4. UNIO Governance Architecture */}
      <ScrollReveal direction="up">
        <section className="py-12 sm:py-16 px-4 sm:px-8 lg:px-12 xl:px-16 max-w-[1600px] mx-auto w-full">
          <div className="max-w-3xl space-y-3 mb-10">
            <span className="inline-block px-2.5 py-1 rounded-[4px] bg-[var(--surface-subtle)] text-[var(--accent-primary)] text-[12px] leading-[16px] font-mono uppercase tracking-[0.12em] border border-[var(--rule-hairline)]">
              Platform Governance
            </span>
            <h2 className="text-[28px] leading-[32px] sm:text-[36px] sm:leading-[40px] font-bold text-[var(--ink-primary)] tracking-[-0.025em]">
              Built for Physical Data Isolation
            </h2>
            <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
              UNIO enforces strict tenant boundaries at the database level rather than mixing customer rows in shared tables.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {GOVERNANCE_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <motion.div
                  key={pillar.code}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.167, ease: 'steps(4, end)' }}
                  className="rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-6 space-y-3 hover:border-[var(--accent-primary)] transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] leading-[16px] font-mono uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                      {pillar.code}
                    </span>
                    <Icon size={18} className="text-[var(--ink-secondary)]" />
                  </div>
                  <h3 className="text-[20px] leading-[24px] font-bold text-[var(--ink-primary)]">
                    {pillar.title}
                  </h3>
                  <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
                    {pillar.description}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </section>
      </ScrollReveal>

      {/* 5. Single Primary CTA (no duplicate contact links) */}
      <CtaBanner
        badge="Live Walkthrough"
        title="See UNIO Configured for Your Team"
        subtitle="Schedule a private session with our engineers to walk through the modules and discuss your workflow requirements."
        primaryAction={{ label: 'Request a Live Demo', to: '/contact?subject=UNIO%20Live%20Demo' }}
        secondaryAction={null}
      />
    </div>
  );
}
