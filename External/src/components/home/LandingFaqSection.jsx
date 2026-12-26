import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { LANDING_FAQS } from '../../data/homepageData';

export function LandingFaqSection() {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <section
      id="faq"
      aria-labelledby="landing-faq-heading"
      className="w-full bg-transparent text-[var(--ink-primary)] py-20 sm:py-24 px-6 sm:px-10 lg:px-12"
    >
      <div className="w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="lg:col-span-5 space-y-3">
          <h2
            id="landing-faq-heading"
            style={{
              fontFamily: "'Instrument Serif', Georgia, serif",
              fontWeight: 400,
              lineHeight: 1.05,
              letterSpacing: '-0.01em',
            }}
            className="font-normal text-balance text-[clamp(2.15rem,3.45vw,3.05rem)] text-[var(--ink-primary)]"
          >
            Straight answers before you&nbsp;commit.
          </h2>
          <p className="text-pretty text-[16px] leading-[1.6] text-[var(--ink-secondary)] max-w-[44ch]">
            Everything business owners usually ask us about setup timelines, starting with a single module, offline billing, and data&nbsp;ownership.
          </p>
        </div>

        <div className="lg:col-span-7 divide-y divide-[var(--rule-hairline)] border-t border-b border-[var(--rule-hairline)]">
          {LANDING_FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            const panelId = `landing-faq-panel-${idx}`;
            return (
              <div key={item.question} className="py-4">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIdx((prev) => (prev === idx ? -1 : idx))}
                  className="w-full flex items-center justify-between gap-4 text-left min-h-[44px] py-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-xs"
                >
                  <span
                    className={`text-[16px] font-medium leading-snug transition-colors ${
                      isOpen
                        ? 'text-[var(--accent-primary)]'
                        : 'text-[var(--ink-primary)] hover:text-[var(--accent-primary)]'
                    }`}
                  >
                    {item.question}
                  </span>
                  <ChevronDown
                    size={18}
                    className={`shrink-0 text-[var(--accent-primary)] transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div
                    id={panelId}
                    className="pt-2.5 pr-6 text-pretty text-[15px] leading-[1.64] text-[var(--ink-secondary)] max-w-[65ch]"
                  >
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
