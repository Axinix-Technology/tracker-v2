import React from 'react';
import { PageBanner } from '../../components/PageBanner';
import { WorkhubModuleCalculator } from '../../components/WorkhubModuleCalculator';
import { ComparisonSection } from '../../components/ComparisonSection';
import { ContentSection } from '../../components/ContentSection';
import { CtaBanner } from '../../components/CtaBanner';
import { ScrollReveal } from '../../components/motion';
import { ShieldCheck, Database, Layers, CheckCircle2 } from 'lucide-react';

export default function WorkhubPlatformPage() {
  return (
    <div className="w-full space-y-8 sm:space-y-12">
      {/* 1. Page Banner */}
      <PageBanner
        title="Workhub Modular Business Operating Platform"
        subtitle="Unify all cross-functional operations into a single secure platform with physical database-per-tenant isolation, real-time sync, and zero application sprawl."
        breadcrumbs={[{ label: 'Workhub Platform' }]}
        badge="Enterprise SaaS Monolith (v4.3.0)"
      />

      {/* 2. Interactive Modular Bundle Calculator & Module Explorer */}
      <WorkhubModuleCalculator />

      {/* 3. Operational Comparison (Fragmented App Sprawl vs. Unified Workhub) */}
      <ScrollReveal direction="pop">
        <ComparisonSection />
      </ScrollReveal>

      {/* 4. Enterprise Architecture Pillars */}
      <ScrollReveal direction="pop">
        <ContentSection
          bg="card"
          centered
          badge="Platform Governance"
          title="Engineered for Physical Multi-Tenancy & Zero Data Leakage"
          subtitle="Unlike common shared-database multi-tenant systems, Workhub enforces strict physical boundaries for every client."
        >
          <div className="border-t border-b border-[var(--rule-hairline)] divide-y divide-[var(--rule-hairline)] pt-2 text-left">
            <div className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline">
              <div className="md:col-span-2 font-mono text-xs tracking-[0.14em] uppercase text-[var(--accent-primary)]">
                01 // ISOLATION
              </div>
              <h4 className="md:col-span-4 font-bold text-base text-[var(--ink-primary)]">
                Physical Database-Per-Tenant
              </h4>
              <p className="md:col-span-6 text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                Your data resides in its own isolated MySQL database schema. Row leaks between organizations are physically impossible at the database engine level.
              </p>
            </div>

            <div className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline">
              <div className="md:col-span-2 font-mono text-xs tracking-[0.14em] uppercase text-[var(--accent-primary)]">
                02 // INTEGRITY
              </div>
              <h4 className="md:col-span-4 font-bold text-base text-[var(--ink-primary)]">
                Graceful Modular Downgrades
              </h4>
              <p className="md:col-span-6 text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                Removing a module never corrupts your operational workflow. Downstream records (like Tasks linked to Tickets) preserve immutable JSON snapshots permanently.
              </p>
            </div>

            <div className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline">
              <div className="md:col-span-2 font-mono text-xs tracking-[0.14em] uppercase text-[var(--accent-primary)]">
                03 // RETENTION
              </div>
              <h4 className="md:col-span-4 font-bold text-base text-[var(--ink-primary)]">
                Automated 30-Day Storage Purge
              </h4>
              <p className="md:col-span-6 text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                Degraded modules enter a 30-day read-only grace period, followed by automated cold ZIP archival, physical local/S3 attachment removal, and GDPR-compliant row purging.
              </p>
            </div>
          </div>
        </ContentSection>
      </ScrollReveal>

      {/* 5. Closing Call to Action */}
      <CtaBanner
        badge="Zero Commitment"
        title="Deploy a Dedicated Workhub Sandbox for Your Team"
        subtitle="Experience live biometric attendance, automated payroll, Kanban sprints, and customer helpdesk in your own isolated tenant environment."
        primaryAction={{ label: 'Start 14-Day Free Trial', to: '/contact?subject=Workhub%20Sandbox%20Trial' }}
        secondaryAction={{ label: 'Schedule Architecture Walkthrough', to: '/contact?subject=Workhub%20Architecture%20Demo' }}
      />
    </div>
  );
}

