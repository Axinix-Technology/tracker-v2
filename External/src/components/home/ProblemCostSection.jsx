import React from 'react';
import { PROBLEM_COST_LEDGER } from '../../data/homepageData';

export function ProblemCostSection() {
  return (
    <section
      id="problem"
      aria-labelledby="problem-cost-heading"
      className="w-full bg-transparent text-[var(--ink-primary)] py-20 sm:py-24 px-6 sm:px-10 lg:px-12"
    >
      <div className="w-full max-w-[1440px] mx-auto space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-7">
            <h2
              id="problem-cost-heading"
              style={{
                fontFamily: "'Instrument Serif', Georgia, serif",
                fontWeight: 400,
                lineHeight: 1.05,
                letterSpacing: '-0.01em',
              }}
              className="font-normal text-balance text-[clamp(2.15rem,3.55vw,3.15rem)] text-[var(--ink-primary)]"
            >
              {PROBLEM_COST_LEDGER.heading}
            </h2>
          </div>
          <div className="lg:col-span-5">
            <p className="text-pretty text-[16px] leading-[1.6] text-[var(--ink-secondary)]">
              {PROBLEM_COST_LEDGER.lead}
            </p>
          </div>
        </div>

        {/* Pure Hairline Editorial Ledger — Zero Cards */}
        <div className="divide-y divide-[var(--rule-hairline)] border-t border-b border-[var(--rule-hairline)]">
          {PROBLEM_COST_LEDGER.items.map((row) => (
            <div
              key={row.costTag}
              className="py-6 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-baseline"
            >
              <div className="md:col-span-5 text-pretty text-[16px] font-semibold leading-[1.45] text-[var(--ink-primary)]">
                {row.symptom}
              </div>
              <div className="md:col-span-5 text-pretty text-[15px] leading-[1.58] text-[var(--ink-secondary)]">
                {row.realCost}
              </div>
              <div className="md:col-span-2 md:text-right text-[12.5px] font-semibold text-[var(--accent-primary)]">
                {row.costTag}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
