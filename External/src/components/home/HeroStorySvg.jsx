import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * HeroStorySvg
 * Custom editorial vector backdrop behind the Hero Operations Snapshot.
 * Illustrates separate operational streams converging into one calm workspace.
 */
export function HeroStorySvg() {
  const shouldReduceMotion = useReducedMotion();

  const paths = [
    'M 20 70 C 140 70, 180 180, 320 180',
    'M 20 150 C 130 150, 190 180, 320 180',
    'M 20 230 C 130 230, 190 180, 320 180',
    'M 20 310 C 140 310, 180 180, 320 180',
  ];

  return (
    <svg
      viewBox="0 0 600 360"
      fill="none"
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none opacity-45"
    >
      <defs>
        <linearGradient id="hero-stream-grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#1CC7F4" stopOpacity="0.15" />
          <stop offset="60%" stopColor="#0E77C6" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#E5C378" stopOpacity="0.7" />
        </linearGradient>
      </defs>

      <g id="hero-converging-streams">
        {paths.map((d, idx) => (
          <motion.path
            key={d}
            d={d}
            stroke="url(#hero-stream-grad)"
            strokeWidth="1.75"
            strokeLinecap="round"
            initial={shouldReduceMotion ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{
              pathLength: { duration: 0.9, delay: 0.15 + idx * 0.1, ease: 'easeOut' },
              opacity: { duration: 0.4, delay: 0.15 + idx * 0.1 },
            }}
          />
        ))}
        {/* Focal convergence ring */}
        <motion.circle
          cx="320"
          cy="180"
          r="6"
          fill="#E5C378"
          initial={shouldReduceMotion ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 0.9 }}
          transition={{ duration: 0.4, delay: 0.65 }}
        />
        <motion.path
          d="M 326 180 L 580 180"
          stroke="url(#hero-stream-grad)"
          strokeWidth="2"
          strokeDasharray="6 6"
          initial={shouldReduceMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.7, delay: 0.7, ease: 'easeOut' }}
        />
      </g>
    </svg>
  );
}
