import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

const ITEMS = [
  {
    name: 'Workhub',
    pain: 'Attendance, tasks, tickets, CRM and payroll scattered across separate apps and spreadsheets.',
    answer: 'Modular platform for running an organisation.',
  },
  {
    name: 'Cafe billing ERP',
    pain: 'Slow counter queues and unclear end-of-day cash vs. item totals.',
    answer: 'Faster, clearer billing.',
  },
  {
    name: 'Axinix One School',
    pain: 'Attendance, fees and parent notices lost across paper registers and chat groups.',
    answer: 'School management and parent connection for small primary schools.',
  },
];

function MorphWords({ text, delayBase = 0, reducedMotion, className = '' }) {
  const words = text.split(' ');
  if (reducedMotion) return <span className={className}>{text}</span>;
  return (
    <span className={className}>
      {words.map((word, idx) => (
        <React.Fragment key={`${word}-${idx}`}>
          <motion.span
            initial={{
              opacity: 0,
              y: 14,
              filter: 'blur(8px)',
              letterSpacing: '0.06em',
              color: 'var(--accent-script)',
            }}
            whileInView={{
              opacity: 1,
              y: 0,
              filter: 'blur(0px)',
              letterSpacing: '0.01em',
              color: ['var(--accent-script)', 'var(--accent-primary)', 'var(--ink-primary)'],
            }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{
              duration: 0.75,
              delay: delayBase + idx * 0.045,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="inline-block will-change-transform"
          >
            {word}
          </motion.span>
          {idx < words.length - 1 ? ' ' : null}
        </React.Fragment>
      ))}
    </span>
  );
}

export function MoreBuildingSection() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.section
      id="products"
      aria-labelledby="more-building-heading"
      initial={shouldReduceMotion ? false : { opacity: 0.65, y: 48, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-20 w-full flex flex-col justify-center bg-transparent text-[var(--ink-primary)] py-12 sm:py-16 px-6 sm:px-10 lg:px-12 will-change-transform"
    >
      <div className="relative z-10 w-full max-w-[1440px] mx-auto space-y-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <h2
            id="more-building-heading"
            style={{
              fontFamily: "'Inter', system-ui, sans-serif",
              fontWeight: 600,
              lineHeight: 1.02,
              letterSpacing: '-0.03em',
            }}
            className="text-balance text-[clamp(2.2rem,4.2vw,3.8rem)] text-[var(--ink-primary)]"
          >
            <MorphWords
              text="More of what we're building."
              reducedMotion={shouldReduceMotion}
            />
          </h2>
          <p className="text-[15px] leading-[1.55] text-[var(--ink-secondary)] max-w-[36ch]">
            Three focused systems, each built around one daily operational bottleneck.
          </p>
        </div>

        {/* Open Editorial Rows — Zero Background Fill, Word Morph & Color Transition on Words */}
        <div className="divide-y divide-[var(--rule-hairline)] border-t border-b border-[var(--rule-hairline)]">
          {ITEMS.map((item, idx) => (
            <motion.article
              key={item.name}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.5,
                delay: idx * 0.1,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="group py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 items-baseline"
            >
              <div className="lg:col-span-5">
                <h3
                  style={{
                    fontFamily: "'Inter', system-ui, sans-serif",
                    fontWeight: 600,
                    lineHeight: 1.05,
                    letterSpacing: '-0.02em',
                  }}
                  className="text-[clamp(1.7rem,2.8vw,2.5rem)]"
                >
                  <MorphWords
                    text={item.name}
                    delayBase={idx * 0.1}
                    reducedMotion={shouldReduceMotion}
                  />
                </h3>
              </div>

              <p className="lg:col-span-4 text-[15px] leading-[1.6] text-[var(--ink-secondary)]">
                {item.pain}
              </p>

              <p className="lg:col-span-3 lg:text-right text-[16px] sm:text-[17px] font-semibold leading-[1.45] text-[var(--ink-primary)]">
                <MorphWords
                  text={item.answer}
                  delayBase={idx * 0.1 + 0.08}
                  reducedMotion={shouldReduceMotion}
                />
              </p>
            </motion.article>
          ))}
        </div>
      </div>
    </motion.section>
  );
}
