import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  motion,
  useScroll,
  useMotionValueEvent,
  useReducedMotion,
} from 'motion/react';

const TOTAL_PIECES = 100;
const SOLD_PIECES = 40;
const UNSOLD_PIECES = 60;
const PROFIT_EARNED = 12000;
const PROFIT_EXPECTED = 30000;

const STEPS = [
  {
    id: 1,
    label: '01 · Vendor Batch',
    headline: 'Bought: ₹50,000',
    sub: '100 pieces from Vendor A at ₹500 each · Selling price ₹800',
  },
  {
    id: 2,
    label: '02 · Shelf Split',
    headline: '₹30,000 is still on the shelf',
    sub: '40 pieces sold · 60 pieces still sitting unsold',
  },
  {
    id: 3,
    label: '03 · Profit Check',
    headline: 'Would you buy this again?',
    sub: '₹12,000 profit earned against ₹30,000 expected',
  },
];

export function FinancialClaritySection() {
  const shouldReduceMotion = useReducedMotion();
  const trackRef = useRef(null);
  const [activeStep, setActiveStep] = useState(shouldReduceMotion ? 3 : 1);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (shouldReduceMotion) {
      setActiveStep(3);
      return;
    }
    if (latest >= 0.66) {
      setActiveStep(3);
    } else if (latest >= 0.33) {
      setActiveStep(2);
    } else {
      setActiveStep(1);
    }
  });

  const currentStepData = STEPS[activeStep - 1] || STEPS[2];
  const isSplit = activeStep >= 2;
  const showProfitBar = activeStep >= 3;
  const profitPct = Math.round((PROFIT_EARNED / PROFIT_EXPECTED) * 100);

  return (
    <motion.section
      id="proof"
      aria-labelledby="solutions-clarity-heading"
      initial={shouldReduceMotion ? false : { opacity: 0.65, y: 48, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-20 w-full bg-transparent text-[var(--ink-primary)] will-change-transform"
    >
      {/* Pinned 3-Step Scroll Track (fast scroll lands cleanly on Step 3 finished state) */}
      <div
        ref={trackRef}
        className={shouldReduceMotion ? 'w-full' : 'relative w-full min-h-[240vh]'}
      >
        <div
          className={
            shouldReduceMotion
              ? 'w-full py-20 px-6 sm:px-10 lg:px-12'
              : 'sticky top-0 w-full min-h-[100svh] flex flex-col justify-center py-16 sm:py-20 px-6 sm:px-10 lg:px-12'
          }
        >
          <div className="w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column: Headline, Step Indicator & Active Step Statement */}
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-2">
                <p className="font-mono text-[11px] tracking-[0.16em] uppercase text-[var(--ink-tertiary)]">
                  Illustration with sample data
                </p>
                <h2
                  id="solutions-clarity-heading"
                  style={{
                    fontFamily: "'Anton', Impact, sans-serif",
                    fontWeight: 400,
                    lineHeight: 1.02,
                    letterSpacing: '0.01em',
                  }}
                  className="uppercase text-balance text-[clamp(2.2rem,4.2vw,3.8rem)] text-[var(--ink-primary)]"
                >
                  Know before you reorder.
                </h2>
              </div>

              {/* 3-Step Indicator */}
              <div
                role="tablist"
                aria-label="Solution steps"
                className="flex flex-wrap items-center gap-2"
              >
                {STEPS.map((s) => {
                  const isActive = activeStep === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveStep(s.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-[4px] font-mono text-[11px] tracking-[0.08em] uppercase border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast-ink)] border-[var(--accent-primary)] font-semibold'
                          : 'bg-[var(--surface-elevated)] text-[var(--ink-secondary)] border-[var(--rule-hairline)] hover:border-[var(--accent-primary)]'
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>

              {/* Step Callout */}
              <div className="rounded-none bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-6 space-y-2">
                <div className="font-mono text-[11px] tracking-[0.14em] uppercase text-[var(--accent-primary)]">
                  Step {activeStep} of 3
                </div>
                <div className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink-primary)] tabular-nums">
                  {currentStepData.headline}
                </div>
                <p className="text-[14.5px] leading-[1.55] text-[var(--ink-secondary)]">
                  {currentStepData.sub}
                </p>
              </div>
            </div>

            {/* Right Column: Illustrated 100-Dot Vendor Batch + Profit Bar (No ERP Screenshots) */}
            <div className="lg:col-span-7">
              <div className="rounded-none bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--rule-hairline)] font-mono text-[11px] tracking-[0.12em] uppercase text-[var(--ink-secondary)]">
                  <span>Vendor A · 100 pcs @ ₹500</span>
                  <span>Sell @ ₹800</span>
                </div>

                {/* 100-Dot Grid: Unified in Step 1, Split (40 Sold vs 60 Unsold) in Steps 2-3 */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono text-[var(--ink-secondary)]">
                    <span>
                      {isSplit
                        ? `Sold: ${SOLD_PIECES} pcs`
                        : `Vendor Batch: ${TOTAL_PIECES} pcs`}
                    </span>
                    {isSplit && (
                      <span className="text-[var(--ink-tertiary)]">
                        Still on shelf: {UNSOLD_PIECES} pcs
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-10 gap-2 sm:gap-2.5">
                    {Array.from({ length: TOTAL_PIECES }).map((_, idx) => {
                      const isSold = idx < SOLD_PIECES;
                      const isFirstUnsoldRow = isSplit && idx === SOLD_PIECES;
                      return (
                        <React.Fragment key={idx}>
                          {isFirstUnsoldRow && (
                            <div
                              aria-hidden="true"
                              className="col-span-10 my-1 border-t border-dashed border-[var(--rule-hairline)]"
                            />
                          )}
                          <span
                            className={`h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-full mx-auto transition-all duration-500 ${
                              !isSplit
                                ? 'bg-[var(--accent-primary)] scale-100 opacity-100'
                                : isSold
                                  ? 'bg-[var(--accent-primary)] scale-100 opacity-100'
                                  : 'bg-transparent border-2 border-[var(--ink-tertiary)] scale-90 opacity-65'
                            }`}
                          />
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>

                {/* Step 3: Profit Bar (₹12,000 earned vs ₹30,000 expected) */}
                <div
                  className={`pt-4 border-t border-[var(--rule-hairline)] space-y-2.5 transition-opacity duration-500 ${
                    showProfitBar ? 'opacity-100' : 'opacity-30'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                    <span className="text-[var(--ink-primary)] font-semibold">
                      Profit Earned: ₹12,000
                    </span>
                    <span className="text-[var(--ink-secondary)]">
                      Expected: ₹30,000
                    </span>
                  </div>
                  <div className="relative h-4 w-full rounded-full bg-[var(--surface-canvas)] border border-[var(--rule-hairline)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-700 ease-out"
                      style={{ width: showProfitBar ? `${profitPct}%` : '0%' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Line + Single Book a Demo CTA */}
          <div className="w-full max-w-[1440px] mx-auto mt-10 pt-6 border-t border-[var(--rule-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-[15.5px] sm:text-[17px] font-medium text-[var(--ink-primary)]">
              Every purchase, sale and visit recorded from day one.
            </p>
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('cta');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] active:scale-[0.98] text-[var(--accent-contrast-ink)] text-[14px] font-semibold tracking-wide transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] shrink-0 cursor-pointer"
            >
              Book a demo
            </button>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
