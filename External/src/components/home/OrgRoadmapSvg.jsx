import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * Stage 3 SVG (Dark #061126 — Subtle, Unboxed Organizational Vector Roadmap):
 * Removes filled box backgrounds and loud multi-color borders in favor of
 * calm hairline paths and a single subtle active highlight.
 */
export function OrgRoadmapSvg({ activeId }) {
  const shouldReduceMotion = useReducedMotion();

  const layers = [
    {
      id: 'workhub',
      y: 28,
      title: '01 · WORKHUB PLATFORM',
      nodes: ['People & Payroll', 'Sales & Clients', 'Projects & Support', 'Accounts'],
    },
    {
      id: 'custom-systems',
      y: 160,
      title: '02 · CUSTOM BUSINESS SYSTEMS',
      nodes: ['Branch Workflows', 'Approval Chains', 'Custom Reports', 'Central Ledger'],
    },
    {
      id: 'web-mobile',
      y: 292,
      title: '03 · WEB & MOBILE APPS',
      nodes: ['Web Portals', 'iOS & Android', 'Field Teams', 'Customer Access'],
    },
  ];

  return (
    <svg
      viewBox="0 0 680 410"
      fill="none"
      role="img"
      aria-label="Organizational vector roadmap connecting Workhub Platform, Custom Business Systems, and Web & Mobile Apps"
      className="w-full h-auto"
    >
      <title>Axinix Organizational Systems Roadmap</title>

      <line x1="28" y1="68" x2="28" y2="338" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />

      {layers.map((layer) => {
        const isActive = activeId === layer.id;
        return (
          <motion.g
            key={layer.id}
            animate={shouldReduceMotion ? undefined : { opacity: isActive ? 1 : 0.28 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <circle
              cx="28"
              cy={layer.y + 44}
              r={isActive ? 6 : 4}
              fill={isActive ? '#E5C378' : '#061126'}
              stroke={isActive ? '#E5C378' : 'rgba(255,255,255,0.3)'}
              strokeWidth="1.75"
            />

            <motion.line
              x1="34"
              y1={layer.y + 44}
              x2="72"
              y2={layer.y + 44}
              stroke={isActive ? 'rgba(229,195,120,0.7)' : 'rgba(255,255,255,0.14)'}
              strokeWidth="1.5"
              animate={shouldReduceMotion ? undefined : { pathLength: isActive ? 1 : 0.4 }}
              transition={{ duration: 0.35 }}
            />

            {/* Subtle Hairline Bracket (No Box Fill) */}
            <path
              d={`M 72 ${layer.y + 12} L 72 ${layer.y + 76}`}
              stroke={isActive ? '#E5C378' : 'rgba(255,255,255,0.16)'}
              strokeWidth="1.5"
            />

            <text
              x="92"
              y={layer.y + 24}
              fill={isActive ? '#E5C378' : '#94A3B8'}
              fontSize="11.5"
              fontWeight="600"
              letterSpacing="0.1em"
              fontFamily="Inter, sans-serif"
            >
              {layer.title}
            </text>

            {/* Unboxed Typographic Nodes along a subtle hairline */}
            <line
              x1="92"
              y1={layer.y + 52}
              x2="630"
              y2={layer.y + 52}
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="1"
            />

            {layer.nodes.map((node, nIdx) => {
              const nx = 92 + nIdx * 140;
              return (
                <motion.g
                  key={node}
                  animate={
                    shouldReduceMotion
                      ? undefined
                      : { y: isActive ? 0 : 4, opacity: isActive ? 1 : 0.5 }
                  }
                  transition={{ duration: 0.3, delay: isActive ? nIdx * 0.05 : 0 }}
                >
                  <circle
                    cx={nx + 6}
                    cy={layer.y + 52}
                    r="3"
                    fill={isActive ? '#1CC7F4' : 'rgba(255,255,255,0.35)'}
                  />
                  <text
                    x={nx + 16}
                    y={layer.y + 56}
                    fill="#F8FAFC"
                    fontSize="12"
                    fontWeight="500"
                    fontFamily="Inter, sans-serif"
                  >
                    {node}
                  </text>
                </motion.g>
              );
            })}
          </motion.g>
        );
      })}
    </svg>
  );
}
