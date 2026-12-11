import React from 'react';
import { motion, useTransform, useReducedMotion } from 'motion/react';

/**
 * ScrollHorizonSvg
 * Scroll-drawn editorial horizon connecting Today's Focus to Long-Term Direction.
 * @param {import('motion/react').MotionValue<number>} scrollYProgress
 */
export function ScrollHorizonSvg({ scrollYProgress }) {
  const shouldReduceMotion = useReducedMotion();
  const pathLength = useTransform(scrollYProgress, [0.1, 0.55], [0, 1]);

  return (
    <div className="w-full pt-2" aria-hidden="true">
      <svg viewBox="0 0 640 36" fill="none" className="w-full h-8 overflow-visible">
        {/* Static subtle track */}
        <line
          x1="12"
          y1="18"
          x2="628"
          y2="18"
          stroke="var(--ln)"
          strokeWidth="1.5"
        />
        {/* Scroll-drawn active horizon line */}
        {shouldReduceMotion ? (
          <line
            x1="12"
            y1="18"
            x2="628"
            y2="18"
            stroke="var(--royal)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        ) : (
          <motion.line
            x1="12"
            y1="18"
            x2="628"
            y2="18"
            stroke="var(--royal)"
            strokeWidth="2.5"
            strokeLinecap="round"
            style={{ pathLength }}
          />
        )}
        {/* Milestone markers */}
        <circle cx="12" cy="18" r="5" fill="var(--royal)" />
        <circle cx="320" cy="18" r="4" fill="var(--bg)" stroke="var(--royal)" strokeWidth="2" />
        <circle cx="628" cy="18" r="5" fill="var(--teal)" />
      </svg>
    </div>
  );
}
