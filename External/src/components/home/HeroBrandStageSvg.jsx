import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * HeroBrandStageSvg
 * Large Axinix 3D emblem framed by an animated SVG precision halo.
 * Waits for `ready` (splash completion) before easing in.
 */
export function HeroBrandStageSvg({ ready = true }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.84 }}
      animate={ready ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.84 }}
      transition={{ duration: 0.85, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="relative w-48 h-32 sm:w-56 sm:h-36 lg:w-64 lg:h-44 mx-auto flex items-center justify-center"
    >
      <svg
        viewBox="0 0 360 220"
        fill="none"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <linearGradient id="brand-halo-cyan" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1CC7F4" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#0E77C6" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#05B292" stopOpacity="0.9" />
          </linearGradient>
        </defs>

        <motion.circle
          cx="180"
          cy="110"
          r="98"
          stroke="url(#brand-halo-cyan)"
          strokeWidth="1.5"
          strokeDasharray="5 7"
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.85 }}
          animate={
            shouldReduceMotion
              ? { opacity: 0.75, scale: 1 }
              : ready
              ? { opacity: 0.8, scale: 1, rotate: 360 }
              : { opacity: 0, scale: 0.85 }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : {
                  opacity: { duration: 0.7, delay: 0.25 },
                  scale: { duration: 0.7, delay: 0.25 },
                  rotate: { duration: 48, repeat: Infinity, ease: 'linear' },
                }
          }
          style={{ transformOrigin: '180px 110px' }}
        />

        <motion.path
          d="M 96 110 A 84 84 0 0 1 264 110"
          stroke="#E5C378"
          strokeWidth="1.75"
          strokeLinecap="round"
          initial={shouldReduceMotion ? false : { pathLength: 0, opacity: 0 }}
          animate={ready ? { pathLength: 1, opacity: 0.75 } : { pathLength: 0, opacity: 0 }}
          transition={{ duration: 0.9, delay: 0.35, ease: 'easeOut' }}
        />

        <motion.line
          x1="8"
          y1="110"
          x2="58"
          y2="110"
          stroke="#1CC7F4"
          strokeWidth="1.5"
          strokeOpacity="0.6"
          initial={shouldReduceMotion ? false : { pathLength: 0 }}
          animate={ready ? { pathLength: 1 } : { pathLength: 0 }}
          transition={{ duration: 0.5, delay: 0.45 }}
        />
        <motion.line
          x1="302"
          y1="110"
          x2="352"
          y2="110"
          stroke="#1CC7F4"
          strokeWidth="1.5"
          strokeOpacity="0.6"
          initial={shouldReduceMotion ? false : { pathLength: 0 }}
          animate={ready ? { pathLength: 1 } : { pathLength: 0 }}
          transition={{ duration: 0.5, delay: 0.45 }}
        />
      </svg>

      <img
        src="/axinix-emblem-transparent.webp"
        alt="AXINIX Technologies Emblem"
        width={240}
        height={168}
        fetchPriority="high"
        loading="eager"
        className="relative z-10 w-32 sm:w-40 lg:w-44 h-auto object-contain drop-shadow-[0_14px_30px_rgba(28,199,244,0.35)]"
      />
    </motion.div>
  );
}
