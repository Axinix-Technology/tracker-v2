import React from 'react';
import { motion, useTransform, useReducedMotion } from 'motion/react';

/**
 * WorkflowFlowSvg
 * Pure scroll-driven SVG comparing:
 * - Scattered Tools: 4 bumpy manual detour stops that interrupt progress before reaching the end.
 * - Shared System: 1 uninterrupted horizontal flow accommodating all 4 stages cleanly.
 * Scroll progress draws the uninterrupted Shared flow and dims/resolves the detours—no click switch needed.
 */
export function WorkflowFlowSvg({ scrollYProgress }) {
  const shouldReduceMotion = useReducedMotion();

  const unifiedPathLength = useTransform(scrollYProgress, [0.15, 0.65], [0, 1]);
  const scatteredOpacity = useTransform(scrollYProgress, [0.15, 0.65], [1, 0.35]);
  const unifiedOpacity = useTransform(scrollYProgress, [0.15, 0.55], [0.35, 1]);

  const detourStops = [
    { x: 140, y: 26, label: 'Manual File' },
    { x: 260, y: 82, label: 'Chat Thread' },
    { x: 380, y: 26, label: 'Re-Entry' },
    { x: 500, y: 82, label: 'Email Chase' },
  ];

  const unifiedStages = [
    { x: 140, label: 'Teams' },
    { x: 260, label: 'Approvals' },
    { x: 380, label: 'Clients' },
    { x: 500, label: 'Accounts' },
  ];

  return (
    <div className="w-full rounded-xl border border-border bg-background px-4 py-4">
      <svg
        viewBox="0 0 640 200"
        fill="none"
        role="img"
        aria-label="Comparison showing scattered tools with 4 manual detour stops versus one uninterrupted shared flow accommodating all stages"
        className="w-full h-44 sm:h-48"
      >
        <title>Scattered detours vs. uninterrupted shared flow</title>

        {/* TOP LANE: Scattered Tools (Many interrupting detour stops) */}
        <motion.g style={shouldReduceMotion ? undefined : { opacity: scatteredOpacity }}>
          <text x="14" y="16" fill="var(--mut)" fontSize="10" fontWeight="700" letterSpacing="0.08em" fontFamily="Inter, sans-serif">
            SCATTERED TOOLS · INTERRUPTED DETOURS
          </text>
          <path
            d="M 24 54 L 90 54 L 140 26 L 200 54 L 260 82 L 320 54 L 380 26 L 440 54 L 500 82 L 560 54 L 616 54"
            stroke="#D97706"
            strokeWidth="1.75"
            strokeDasharray="5 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="54" r="4" fill="#D97706" />
          <circle cx="616" cy="54" r="4" fill="#D97706" />

          {detourStops.map((stop) => (
            <g key={stop.label}>
              <circle cx={stop.x} cy={stop.y} r="5" fill="var(--bg)" stroke="#D97706" strokeWidth="1.75" />
              <text
                x={stop.x}
                y={stop.y < 54 ? stop.y - 10 : stop.y + 16}
                textAnchor="middle"
                fill="var(--mut)"
                fontSize="9.5"
                fontWeight="600"
                fontFamily="Inter, sans-serif"
              >
                {stop.label}
              </text>
            </g>
          ))}
        </motion.g>

        {/* Divider */}
        <line x1="14" y1="114" x2="626" y2="114" stroke="var(--ln)" strokeWidth="1" strokeDasharray="3 3" />

        {/* BOTTOM LANE: Shared System (All stages accommodated on 1 uninterrupted line) */}
        <motion.g style={shouldReduceMotion ? undefined : { opacity: unifiedOpacity }}>
          <text x="14" y="134" fill="var(--royal)" fontSize="10" fontWeight="700" letterSpacing="0.08em" fontFamily="Inter, sans-serif">
            SHARED SYSTEM · ALL STAGES, ZERO INTERRUPTION
          </text>

          {/* Subtle base track */}
          <line x1="24" y1="162" x2="616" y2="162" stroke="var(--ln)" strokeWidth="2" />

          {/* Scroll-drawn uninterrupted flow */}
          {shouldReduceMotion ? (
            <line x1="24" y1="162" x2="616" y2="162" stroke="var(--teal)" strokeWidth="3" strokeLinecap="round" />
          ) : (
            <motion.line
              x1="24"
              y1="162"
              x2="616"
              y2="162"
              stroke="var(--teal)"
              strokeWidth="3"
              strokeLinecap="round"
              style={{ pathLength: unifiedPathLength }}
            />
          )}

          <circle cx="24" cy="162" r="4.5" fill="var(--royal)" />
          <circle cx="616" cy="162" r="4.5" fill="var(--teal)" />

          {unifiedStages.map((stage) => (
            <g key={stage.label}>
              <circle cx={stage.x} cy="162" r="5.5" fill="var(--bg)" stroke="var(--teal)" strokeWidth="2" />
              <text
                x={stage.x}
                y="184"
                textAnchor="middle"
                fill="var(--fg)"
                fontSize="10"
                fontWeight="700"
                fontFamily="Inter, sans-serif"
              >
                {stage.label}
              </text>
            </g>
          ))}
        </motion.g>
      </svg>
    </div>
  );
}
