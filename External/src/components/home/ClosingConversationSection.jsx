import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { Button } from '../ui/Button';
import { CLOSING_CTA_CONTENT } from '../../data/homepageData';

/**
 * Stage 5 (Dark #061126 — Closing Conversation Band with Enter/Exit Choreography):
 */
export function ClosingConversationSection() {
  const { eyebrow, title, subtitle, primaryCta, secondaryCta } = CLOSING_CTA_CONTENT;
  const sectionRef = useRef(null);
  const shouldReduceMotion = useReducedMotion();
  const isInView = useInView(sectionRef, { amount: 0.25, once: false });
  const active = shouldReduceMotion || isInView;

  return (
    <section
      ref={sectionRef}
      aria-labelledby="closing-cta-heading"
      className="w-full bg-[#061126] text-white border-t border-white/10 py-10 lg:py-14 overflow-hidden"
    >
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 28 }}
        animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: -20 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="w-full px-[4vw] flex flex-col lg:flex-row lg:items-center justify-between gap-8"
      >
        <div className="space-y-3 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E5C378]">
            {eyebrow}
          </p>
          <h2
            id="closing-cta-heading"
            className="font-serif font-bold text-xl sm:text-3xl text-white tracking-[-0.015em] leading-[1.15]"
          >
            {title}
          </h2>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            {subtitle}
          </p>
        </div>

        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
          animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: -10 }}
          transition={{ duration: 0.45, delay: active ? 0.12 : 0 }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 shrink-0"
        >
          <Link to={primaryCta.to}>
            <Button size="md" variant="gold" className="w-full sm:w-auto gap-2 shadow-lg shadow-black/30">
              <span>{primaryCta.label}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
          </Link>
          <Link to={secondaryCta.to}>
            <Button
              size="md"
              variant="outline"
              className="w-full sm:w-auto text-white border-white/30 hover:bg-white/10 hover:border-[#E5C378] hover:text-[#E5C378]"
            >
              {secondaryCta.label}
            </Button>
          </Link>
        </motion.div>
      </motion.div>
    </section>
  );
}
