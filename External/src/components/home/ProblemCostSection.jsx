import React, { useRef } from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'motion/react';
import { FileText, Tag, Receipt, Layers } from 'lucide-react';

const FRAGMENTS = [
  {
    id: 'purchase-bill',
    label: 'Purchase Bill',
    detail: 'Vendor Invoice #418 — 120 pcs Cotton Kurtis',
    meta: '₹74,400 paid',
    tilt: -3,
    offset: 'lg:translate-y-2',
    icon: FileText,
  },
  {
    id: 'stock-tags',
    label: 'Stock Tags',
    detail: 'Lot #K-204 — Sizes M, L, XL across 3 racks',
    meta: 'Barcode printed',
    tilt: 2.5,
    offset: 'lg:translate-y-8',
    icon: Tag,
  },
  {
    id: 'sales-slips',
    label: 'Sales Slips',
    detail: '18 counter slips — Cash & UPI totals only',
    meta: 'No vendor link',
    tilt: -2,
    offset: 'lg:-translate-y-2',
    icon: Receipt,
  },
  {
    id: 'unsold-shelf',
    label: 'Unsold Pieces',
    detail: 'Backroom shelf — 43 pieces still sitting',
    meta: 'Profit unknown',
    tilt: 3,
    offset: 'lg:translate-y-5',
    icon: Layers,
  },
];

export function ProblemCostSection() {
  const shouldReduceMotion = useReducedMotion();
  const sectionRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'start start'],
  });
  const focalScale = useTransform(scrollYProgress, [0, 1], [0.88, 1]);
  const focalY = useTransform(scrollYProgress, [0, 1], [36, 0]);
  const focalOpacity = useTransform(scrollYProgress, [0, 0.35, 1], [0.4, 0.85, 1]);

  return (
    <motion.section
      ref={sectionRef}
      id="problem"
      aria-labelledby="problem-cost-heading"
      initial={shouldReduceMotion ? false : { opacity: 0.65, y: 48, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-20 w-full min-h-[100svh] flex flex-col justify-center bg-[var(--surface-canvas)]/35 backdrop-blur-2xl text-[var(--ink-primary)] shadow-[0_-24px_60px_rgba(0,0,0,0.18)] py-24 sm:py-32 px-6 sm:px-10 lg:px-12 will-change-transform"
    >
      <div className="w-full max-w-[1440px] mx-auto space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3">
            <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent-primary)]">
              Textiles Business
            </p>
            <h2
              id="problem-cost-heading"
              style={{
                fontFamily: "'Anton', Impact, sans-serif",
                fontWeight: 400,
                lineHeight: 1.02,
                letterSpacing: '0.01em',
              }}
              className="uppercase text-balance text-[clamp(2.2rem,4.2vw,3.8rem)] text-[var(--ink-primary)]"
            >
              You paid the vendor. Did that stock make you money?
            </h2>
          </div>

          {/* Single Focal Object — Scroll-Revealed Textile Stock & Vendor Ledger */}
          <motion.div
            style={shouldReduceMotion ? undefined : { scale: focalScale, y: focalY, opacity: focalOpacity }}
            className="lg:col-span-5 flex justify-center lg:justify-end"
          >
            <div className="w-full max-w-[340px] rounded-2xl bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between font-mono text-[10.5px] tracking-[0.14em] uppercase text-[var(--ink-tertiary)]">
                <span>LOT #K-204</span>
                <span className="text-[var(--accent-primary)]">UNMATCHED</span>
              </div>
              <svg
                viewBox="0 0 280 120"
                className="w-full h-auto"
                aria-hidden="true"
              >
                <rect x="8" y="12" width="264" height="96" rx="10" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1.5" />
                <line x1="24" y1="38" x2="156" y2="38" stroke="currentColor" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
                <line x1="24" y1="58" x2="210" y2="58" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="24" y1="76" x2="180" y2="76" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="242" cy="38" r="10" fill="var(--accent-primary)" fillOpacity="0.22" stroke="var(--accent-primary)" strokeWidth="1.5" />
                <path d="M239 38h6M242 35v6" stroke="var(--accent-primary)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="flex items-center justify-between text-[12.5px] text-[var(--ink-secondary)] pt-1 border-t border-[var(--rule-hairline)]">
                <span>Vendor Paid: ₹74,400</span>
                <span className="font-mono font-semibold text-[var(--ink-primary)]">Profit: ?</span>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Scattered, tilted, disconnected fragments */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-7 py-2">
          {FRAGMENTS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.id}
                initial={
                  shouldReduceMotion
                    ? false
                    : { opacity: 0, y: 32, rotate: item.tilt * 1.8 }
                }
                whileInView={{ opacity: 1, y: 0, rotate: item.tilt }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{
                  duration: 0.55,
                  delay: idx * 0.1,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className={`rounded-none bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-5 space-y-3 ${item.offset}`}
              >
                <div className="flex items-center justify-between gap-2 text-[var(--ink-tertiary)]">
                  <span className="font-mono text-[11px] tracking-[0.14em] uppercase text-[var(--accent-primary)]">
                    {item.label}
                  </span>
                  <Icon size={16} aria-hidden="true" />
                </div>
                <p className="text-[15px] font-medium leading-[1.45] text-[var(--ink-primary)]">
                  {item.detail}
                </p>
                <div className="pt-2 border-t border-[var(--rule-hairline)] font-mono text-[11.5px] text-[var(--ink-secondary)]">
                  {item.meta}
                </div>
              </motion.div>
            );
          })}
        </div>

        <p className="text-[17px] sm:text-[19px] font-medium text-[var(--ink-secondary)] max-w-[44ch]">
          The answer is somewhere in here.
        </p>
      </div>
    </motion.section>
  );
}
