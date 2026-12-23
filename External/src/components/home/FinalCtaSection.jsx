import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { FINAL_FENCE_CTA } from '../../data/homepageData';

export function FinalCtaSection() {
  return (
    <section
      id="cta"
      aria-labelledby="final-cta-heading"
      className="w-full bg-[var(--surface-canvas)] text-[var(--ink-primary)] border-t border-[var(--rule-hairline)] py-20 sm:py-28 px-6 sm:px-10 lg:px-12"
    >
      <div className="w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
        <div className="lg:col-span-8 space-y-3">
          <h2
            id="final-cta-heading"
            style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
            className="font-sans font-semibold text-balance tracking-[-0.03em] leading-[1.08] text-[clamp(1.9rem,3.3vw,3rem)] text-[var(--ink-primary)]"
          >
            {FINAL_FENCE_CTA.heading}
          </h2>
          <p className="text-pretty text-[16px] leading-[1.6] text-[var(--ink-secondary)] max-w-[60ch]">
            {FINAL_FENCE_CTA.subcopy}
          </p>
        </div>

        <div className="lg:col-span-4 flex flex-col lg:items-end gap-3.5">
          <div className="inline-flex items-center gap-2 text-[13px] font-medium text-[var(--accent-primary)]">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" aria-hidden="true" />
            <span>{FINAL_FENCE_CTA.spotsNote}</span>
          </div>

          <Link
            to={FINAL_FENCE_CTA.cta.to}
            className="inline-flex items-center gap-2 min-h-[44px] px-6 py-3 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] active:scale-[0.98] text-[var(--accent-contrast-ink)] text-[14px] font-semibold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-primary)]"
          >
            <span>{FINAL_FENCE_CTA.cta.label}</span>
            <ArrowUpRight size={16} strokeWidth={2.2} />
          </Link>
        </div>
      </div>
    </section>
  );
}
