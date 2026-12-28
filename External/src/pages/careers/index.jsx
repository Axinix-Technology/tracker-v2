import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Code2,
  ShieldCheck,
  Zap,
  Users,
  Compass,
  Sparkles,
  Send,
} from 'lucide-react';
import { PageBanner } from '../../components/PageBanner';
import { ContentSection } from '../../components/ContentSection';
import { Button } from '../../components/ui/Button';
import { CtaBanner } from '../../components/CtaBanner';
import { ScrollReveal } from '../../components/motion';

const PERKS = [
  {
    code: '01',
    icon: Zap,
    title: 'Autonomous Ownership',
    desc: 'Zero micromanagement. You own your features from technical specification to production deployment.',
  },
  {
    code: '02',
    icon: Code2,
    title: 'Modern Tech Stack',
    desc: 'Work with modern React, Tailwind, Python/Django, containerization, and clean cloud infrastructure.',
  },
  {
    code: '03',
    icon: Users,
    title: 'Culture of Builders',
    desc: 'Collaborate with curious engineers and product minds focused on crafting reliable, real-world systems.',
  },
  {
    code: '04',
    icon: ShieldCheck,
    title: 'Competitive Rewards',
    desc: 'Fair base compensation, performance incentives, workstation support, and health coverage.',
  },
  {
    code: '05',
    icon: Compass,
    title: 'Continuous Mastery',
    desc: 'Dedicated support for technical books, certifications, and practical engineering growth.',
  },
  {
    code: '06',
    icon: Sparkles,
    title: 'Flexible & Ergonomic',
    desc: 'Flexible working hours and async-first team communication.',
  },
];

export default function CareersPage() {
  return (
    <div className="w-full">
      {/* 1. Page Header */}
      <PageBanner
        title="Build the Future of Enterprise Systems"
        subtitle="Join an engineering-first team creating reliable software, automated ERP infrastructure, and modern digital tools for growing businesses."
        breadcrumbs={[{ label: 'Careers & Opportunities' }]}
        badge="Careers at AXINIX"
      />

      {/* 2. Perks & Culture Section */}
      <ScrollReveal direction="up">
        <ContentSection
          badge="Life At AXINIX"
          title="Why You'll Love Building With Us"
          subtitle="We value technical curiosity, clear communication, craftsmanship, and a relentless focus on creating tools that genuinely empower businesses."
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-left">
            {PERKS.map((perk) => {
              const Icon = perk.icon;
              return (
                <motion.div
                  key={perk.code}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.167, ease: 'steps(4, end)' }}
                  className="rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-6 space-y-3 hover:border-[var(--accent-primary)] transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] leading-[16px] font-mono uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                      {perk.code}
                    </span>
                    <Icon size={18} className="text-[var(--ink-secondary)]" />
                  </div>
                  <h3 className="text-[20px] leading-[24px] font-bold text-[var(--ink-primary)]">
                    {perk.title}
                  </h3>
                  <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
                    {perk.desc}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </ContentSection>
      </ScrollReveal>

      {/* 3. Current Hiring Status */}
      <ScrollReveal direction="up">
        <ContentSection
          bg="card"
          badge="Open Positions"
          title="Current Hiring Status"
          subtitle="We do not have any open positions right now."
        >
          <div className="rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-8 text-center max-w-3xl mx-auto space-y-2">
            <h3 className="text-[20px] leading-[24px] font-bold text-[var(--ink-primary)]">
              No Open Positions at This Time
            </h3>
            <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
              We currently have no active job openings. You can still share your CV below if you would like us to keep your profile on file for future opportunities.
            </p>
          </div>
        </ContentSection>
      </ScrollReveal>

      {/* 4. General Open Application Section */}
      <ScrollReveal direction="up">
        <ContentSection containerClassName="max-w-4xl">
          <div className="p-8 sm:p-10 rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] text-[var(--ink-primary)] flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 text-[12px] leading-[16px] uppercase tracking-widest text-[var(--accent-primary)] font-mono font-bold">
                <Sparkles size={14} /> Open Call for Builders
              </span>
              <h3 className="text-[20px] leading-[24px] sm:text-[28px] sm:leading-[32px] font-bold text-[var(--ink-primary)]">
                Share Your Profile for Future Roles
              </h3>
              <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)] max-w-xl">
                Even when we have no active openings, we welcome introductions from engineers and product builders. Share your CV or portfolio and we will reach out when a matching role opens.
              </p>
            </div>

            <Link
              to="/contact?subject=General%20Career%20Inquiry&service=Careers"
              className="shrink-0 w-full sm:w-auto"
            >
              <Button variant="primary" size="lg" className="w-full sm:w-auto gap-2 font-semibold">
                <Send size={15} />
                <span>Submit General CV</span>
              </Button>
            </Link>
          </div>
        </ContentSection>
      </ScrollReveal>

      {/* 5. Standard Footer CTA */}
      <CtaBanner
        badge="Have Questions?"
        title="Want to Learn More About Working at AXINIX?"
        subtitle="Connect with our team to discuss our engineering culture, technical stacks, or future initiatives."
        primaryAction={{ label: 'Contact Our Team', to: '/contact?subject=Talent%20Inquiry' }}
        secondaryAction={null}
      />
    </div>
  );
}
