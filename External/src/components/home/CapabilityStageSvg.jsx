import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * CapabilityStageSvg
 * Animated SVG workflow schematic for Beat 4's sticky stage.
 * Adapts its visual flow to the active chapter: workhub | custom-systems | web-mobile.
 */
export function CapabilityStageSvg({ activeId }) {
  const shouldReduceMotion = useReducedMotion();

  const labelsByTab = {
    workhub: ['Attendance', 'Task Board', 'Billing'],
    'custom-systems': ['Branch Request', 'Manager Sign-Off', 'Central Report'],
    'web-mobile': ['Web Portal', 'Mobile App', 'Shared Records'],
  };

  const labels = labelsByTab[activeId] || labelsByTab.workhub;

  return (
    <div className="rounded-xl border border-border bg-grey/70 px-4 py-3">
      <svg
        viewBox="0 0 600 96"
        fill="none"
        role="img"
        aria-label={`Workflow sequence: ${labels.join(' to ')}`}
        className="w-full h-20"
      >
        <title>{labels.join(' -> ')}</title>

        {/* Connecting flow lines */}
        <motion.line
          key={`line-1-${activeId}`}
          x1="150"
          y1="48"
          x2="225"
          y2="48"
          stroke="var(--royal)"
          strokeWidth="2"
          strokeLinecap="round"
          initial={shouldReduceMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        />
        <motion.line
          key={`line-2-${activeId}`}
          x1="375"
          y1="48"
          x2="450"
          y2="48"
          stroke="var(--teal)"
          strokeWidth="2"
          strokeLinecap="round"
          initial={shouldReduceMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.4, delay: 0.12, ease: 'easeOut' }}
        />

        {/* 3 Stage Nodes */}
        {[
          { x: 16, label: labels[0], accent: 'var(--royal)' },
          { x: 225, label: labels[1], accent: 'var(--royal)' },
          { x: 434, label: labels[2], accent: 'var(--teal)' },
        ].map((node, i) => (
          <motion.g
            key={`${activeId}-${node.label}`}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: i * 0.08 }}
          >
            <rect
              x={node.x}
              y="22"
              width="150"
              height="52"
              rx="10"
              fill="var(--card)"
              stroke={node.accent}
              strokeWidth="1.5"
            />
            <text
              x={node.x + 75}
              y="52"
              textAnchor="middle"
              fill="var(--fg)"
              fontSize="13"
              fontWeight="600"
              fontFamily="Inter, system-ui, sans-serif"
            >
              {node.label}
            </text>
          </motion.g>
        ))}
      </svg>
    </div>
  );
}
