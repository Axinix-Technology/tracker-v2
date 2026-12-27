import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

const STAGES = [
  { id: 'purchasing', label: 'Purchasing', built: true },
  { id: 'barcoding', label: 'Stock barcoding', built: true },
  { id: 'billing', label: 'Billing', built: true },
  { id: 'storefront', label: 'Online storefront', built: true },
  { id: 'payments', label: 'Online payments', built: false },
];

export function TextileCaseStudySection() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.section
      id="case-study"
      aria-labelledby="case-study-heading"
      initial={shouldReduceMotion ? false : { opacity: 0.65, y: 48, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-20 w-full min-h-[100svh] flex flex-col justify-center bg-transparent text-[var(--ink-primary)] py-24 sm:py-32 px-6 sm:px-10 lg:px-12 will-change-transform"
    >
      <div className="w-full max-w-[1440px] mx-auto space-y-14">
        <div className="max-w-[48rem] space-y-3">
          <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--ink-tertiary)]">
            Ongoing Build
          </p>
          <h2
            id="case-study-heading"
            style={{
              fontFamily: "'Anton', Impact, sans-serif",
              fontWeight: 400,
              lineHeight: 1.02,
              letterSpacing: '0.01em',
            }}
            className="uppercase text-balance text-[clamp(2.2rem,4vw,3.6rem)] text-[var(--ink-primary)]"
          >
            What we&apos;re building with a textiles retailer.
          </h2>
          <p className="text-[15.5px] leading-[1.6] text-[var(--ink-secondary)] max-w-[54ch]">
            Purchasing, stock barcoding, billing and an online storefront are built. Online payments are currently in development.
          </p>
        </div>

        {/* Simple Connected Line: Solid across the 4 built parts, dashed to Online payments */}
        <div className="relative pt-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-6 md:gap-0 items-start">
            {STAGES.map((stage, idx) => {
              const isLast = idx === STAGES.length - 1;
              const nextIsDashed = idx === STAGES.length - 2;

              return (
                <div key={stage.id} className="relative flex md:flex-col items-start md:items-stretch gap-4 md:gap-5">
                  {/* Node + Connecting Line */}
                  <div className="relative flex md:items-center shrink-0 pt-1 md:pt-0">
                    {/* Node circle */}
                    <span
                      className={`relative z-10 h-4 w-4 rounded-full shrink-0 ${
                        stage.built
                          ? 'bg-[var(--accent-primary)]'
                          : 'bg-transparent border-2 border-dashed border-[var(--ink-tertiary)]'
                      }`}
                    />

                    {/* Desktop horizontal connector */}
                    {!isLast && (
                      <div className="hidden md:block relative flex-1 h-[2px] mx-2 overflow-hidden">
                        {nextIsDashed ? (
                          <div className="w-full h-full border-t-2 border-dashed border-[var(--ink-tertiary)]" />
                        ) : (
                          <>
                            <div className="w-full h-full bg-[var(--rule-hairline)]" />
                            <motion.div
                              initial={shouldReduceMotion ? { scaleX: 1 } : { scaleX: 0 }}
                              whileInView={{ scaleX: 1 }}
                              viewport={{ once: true, amount: 0.4 }}
                              transition={{
                                duration: 0.45,
                                delay: idx * 0.14,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              style={{ transformOrigin: 'left center' }}
                              className="absolute inset-0 bg-[var(--accent-primary)]"
                            />
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Label + Built / In development note */}
                  <div className="space-y-1 md:pr-4">
                    <div className="text-[16px] font-semibold text-[var(--ink-primary)]">
                      {stage.label}
                    </div>
                    <div
                      className={`font-mono text-[11px] tracking-[0.12em] uppercase ${
                        stage.built
                          ? 'text-[var(--accent-primary)]'
                          : 'text-[var(--ink-tertiary)]'
                      }`}
                    >
                      {stage.built ? 'Built' : 'In development'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
