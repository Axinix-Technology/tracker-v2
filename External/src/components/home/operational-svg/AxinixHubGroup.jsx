import React, { useId } from 'react';
import { motion } from 'motion/react';

/**
 * Stage B — Central Transformation (<g id="axinix-hub">)
 * Pure hand-authored SVG vector recreation of the actual Axinix 3D ribbon emblem
 * (sweeping cobalt-cerulean left ribbon, cyan-teal right ribbon, and curved crossbar
 * with subtle gold rim highlight—no dark square box or raster image).
 */
export function AxinixHubGroup({ variant = 'desktop', cx = 560, cy = 188, active = true, reduceMotion = false }) {
  const uid = useId().replace(/:/g, '');
  const leftGradId = `axRibbonLeft-${variant}-${uid}`;
  const rightGradId = `axRibbonRight-${variant}-${uid}`;
  const crossGradId = `axRibbonCross-${variant}-${uid}`;

  return (
    <g id={`${variant}-axinix-hub`}>
      <defs>
        <linearGradient id={leftGradId} x1="0%" y1="100%" x2="80%" y2="0%">
          <stop offset="0%" stopColor="#123E87" />
          <stop offset="65%" stopColor="#0E77C6" />
          <stop offset="100%" stopColor="#1CC7F4" />
        </linearGradient>
        <linearGradient id={rightGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1CC7F4" />
          <stop offset="100%" stopColor="#05B292" />
        </linearGradient>
        <linearGradient id={crossGradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0E77C6" />
          <stop offset="55%" stopColor="#1CC7F4" />
          <stop offset="100%" stopColor="#05B292" />
        </linearGradient>
      </defs>

      {/* Outer precision structural ring */}
      <motion.circle
        cx={cx}
        cy={cy}
        r="64"
        fill="none"
        stroke="var(--ln)"
        strokeWidth="1.25"
        strokeDasharray="4 5"
        initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
        animate={
          reduceMotion
            ? { opacity: 1, scale: 1 }
            : active
            ? { opacity: 1, scale: 1, rotate: 360 }
            : { opacity: 0, scale: 0.9 }
        }
        transition={
          reduceMotion
            ? { duration: 0 }
            : {
                opacity: { duration: 0.5 },
                scale: { duration: 0.5 },
                rotate: { duration: 60, repeat: Infinity, ease: 'linear' },
              }
        }
        style={{ transformOrigin: `${cx}px ${cy}px` }}
      />

      {/* Middle solid ring */}
      <motion.circle
        cx={cx}
        cy={cy}
        r="50"
        fill="var(--card)"
        stroke="#0E77C6"
        strokeWidth="1.75"
        initial={reduceMotion ? false : { opacity: 0, scale: 0.85 }}
        animate={active ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.85 }}
        transition={{ duration: 0.5, delay: 0.15 }}
        style={{ transformOrigin: `${cx}px ${cy}px` }}
      />

      {/* Hand-authored Pure SVG Axinix Ribbon Logo (viewBox 0..100 scaled to 64x64) */}
      <g transform={`translate(${cx - 32}, ${cy - 30}) scale(0.64)`}>
        {/* Left ascending cobalt-to-cerulean ribbon leg */}
        <path
          d="M 14 82 C 20 56, 32 24, 46 14 C 52 10, 58 14, 54 22 C 44 38, 34 60, 28 82 Z"
          fill={`url(#${leftGradId})`}
        />
        {/* Right descending cyan-to-teal ribbon leg */}
        <path
          d="M 46 14 C 56 12, 66 28, 76 54 L 88 82 L 71 82 C 62 60, 54 38, 44 22 Z"
          fill={`url(#${rightGradId})`}
        />
        {/* Sweeping curved ribbon crossbar */}
        <path
          d="M 24 68 C 36 52, 54 44, 72 48 C 78 50, 82 54, 77 58 C 62 56, 44 62, 32 78 Z"
          fill={`url(#${crossGradId})`}
        />
        {/* Subtle gold ribbon edge highlight */}
        <path
          d="M 46 14 C 54 12, 62 22, 68 38"
          fill="none"
          stroke="#E5C378"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      <text
        x={cx}
        y={cy + 80}
        textAnchor="middle"
        fill="var(--fg)"
        fontSize="11"
        fontWeight="700"
        letterSpacing="0.14em"
        fontFamily="Inter, sans-serif"
      >
        AXINIX HUB
      </text>
    </g>
  );
}
