import React from 'react';
import { HOW_IT_WORKS_STEPS } from '../../data/homepageData';

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="w-full bg-transparent text-[var(--ink-primary)] py-20 sm:py-24 px-6 sm:px-10 lg:px-12"
    >
      <div className="w-full max-w-[1440px] mx-auto space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-7">
            <h2
              id="how-it-works-heading"
              style={{
                fontFamily: "'Instrument Serif', Georgia, serif",
                fontWeight: 400,
                lineHeight: 1.05,
                letterSpacing: '-0.01em',
              }}
              className="font-normal text-balance text-[clamp(2.15rem,3.55vw,3.15rem)] text-[var(--ink-primary)]"
            >
              {HOW_IT_WORKS_STEPS.heading}
            </h2>
          </div>
          <div className="lg:col-span-5">
            <p className="text-pretty text-[16px] leading-[1.6] text-[var(--ink-secondary)]">
              {HOW_IT_WORKS_STEPS.lead}
            </p>
          </div>
        </div>

        {/* Pure Open 3-Column Timeline Separated by Top Hairlines — Zero Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 lg:gap-12">
          {HOW_IT_WORKS_STEPS.steps.map((item) => (
            <div
              key={item.step}
              className="pt-5 border-t border-[var(--rule-hairline)] space-y-3"
            >
              <span className="inline-block font-mono text-[12px] font-semibold text-[var(--accent-primary)]">
                {item.step}
              </span>
              <h3
                style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
                className="font-sans text-[19px] font-semibold text-balance text-[var(--ink-primary)] leading-snug"
              >
                {item.title}
              </h3>
              <p className="text-pretty text-[15px] leading-[1.6] text-[var(--ink-secondary)] max-w-[44ch]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
