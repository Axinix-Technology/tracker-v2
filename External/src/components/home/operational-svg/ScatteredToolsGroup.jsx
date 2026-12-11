import React from 'react';
import { motion } from 'motion/react';

/**
 * Stage A — Disconnected Environment (<g id="scattered-tools">)
 * Unboxed, asymmetrically scattered hand-authored vector icons with fragmented paths
 * and moving data nodes—contrasting visually against structured destination branches.
 */
export function ScatteredToolsGroup({ variant = 'desktop', active = true, reduceMotion = false }) {
  const isMobile = variant === 'mobile';

  const tools = isMobile
    ? [
        { id: 'tool-spreadsheet', cx: 68, cy: 48, label: 'Spreadsheet' },
        { id: 'tool-files', cx: 204, cy: 36, label: 'Files' },
        { id: 'tool-email', cx: 344, cy: 52, label: 'Email' },
        { id: 'tool-chat', cx: 82, cy: 142, label: 'Chat' },
        { id: 'tool-calendar', cx: 218, cy: 130, label: 'Calendar' },
        { id: 'tool-systems', cx: 348, cy: 146, label: 'Separate Apps' },
      ]
    : [
        { id: 'tool-spreadsheet', cx: 74, cy: 56, label: 'Spreadsheet' },
        { id: 'tool-files', cx: 234, cy: 38, label: 'Files' },
        { id: 'tool-email', cx: 92, cy: 176, label: 'Email' },
        { id: 'tool-chat', cx: 252, cy: 196, label: 'Chat' },
        { id: 'tool-calendar', cx: 68, cy: 294, label: 'Calendar' },
        { id: 'tool-systems', cx: 236, cy: 314, label: 'Separate Apps' },
      ];

  const fragmentedPaths = isMobile
    ? [
        { d: 'M 68 74 L 68 106', deadEnd: { x: 68, y: 106 } },
        { d: 'M 204 62 C 204 88, 128 96, 104 120', deadEnd: null },
        { d: 'M 344 78 L 344 108', deadEnd: { x: 344, y: 108 } },
        { d: 'M 82 168 C 118 194, 152 198, 178 214', deadEnd: null },
        { d: 'M 218 156 L 212 206', deadEnd: null },
        { d: 'M 348 172 C 308 196, 272 200, 246 214', deadEnd: null },
      ]
    : [
        { d: 'M 104 56 L 178 44', deadEnd: { x: 178, y: 44 } },
        { d: 'M 264 46 C 324 54, 360 116, 420 148', deadEnd: null },
        { d: 'M 122 176 L 182 166', deadEnd: { x: 182, y: 166 } },
        { d: 'M 282 196 L 414 188', deadEnd: null },
        { d: 'M 98 294 L 174 304', deadEnd: { x: 174, y: 304 } },
        { d: 'M 266 314 C 334 308, 366 238, 420 218', deadEnd: null },
      ];

  const renderIcon = (id) => {
    switch (id) {
      case 'tool-spreadsheet':
        return (
          <g stroke="var(--fg)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="-11" y="-11" width="22" height="22" rx="3" fill="none" />
            <line x1="-11" y1="-4" x2="11" y2="-4" />
            <line x1="-11" y1="4" x2="11" y2="4" />
            <line x1="-2" y1="-11" x2="-2" y2="11" />
          </g>
        );
      case 'tool-files':
        return (
          <g stroke="var(--fg)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M -11 -7 H -3 L 0 -4 H 11 V 10 H -11 Z" fill="none" />
            <line x1="-5" y1="2" x2="5" y2="2" />
            <line x1="-5" y1="6" x2="2" y2="6" />
          </g>
        );
      case 'tool-email':
        return (
          <g stroke="var(--fg)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="-12" y="-8" width="24" height="16" rx="3" fill="none" />
            <polyline points="-12,-7 0,2 12,-7" fill="none" />
          </g>
        );
      case 'tool-chat':
        return (
          <g stroke="var(--fg)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M -11 -8 H 11 V 5 H -2 L -8 11 V 5 H -11 Z" fill="none" />
            <line x1="-5" y1="-2" x2="5" y2="-2" />
            <line x1="-5" y1="2" x2="2" y2="2" />
          </g>
        );
      case 'tool-calendar':
        return (
          <g stroke="var(--fg)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="-11" y="-9" width="22" height="20" rx="3" fill="none" />
            <line x1="-11" y1="-3" x2="11" y2="-3" />
            <line x1="-5" y1="-12" x2="-5" y2="-7" />
            <line x1="5" y1="-12" x2="5" y2="-7" />
            <circle cx="-4" cy="4" r="1.5" fill="var(--fg)" />
            <circle cx="4" cy="4" r="1.5" fill="var(--fg)" />
          </g>
        );
      default:
        return (
          <g stroke="var(--fg)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="-11" y="-9" width="9" height="9" rx="2" fill="none" />
            <rect x="2" y="0" width="9" height="9" rx="2" fill="none" />
            <line x1="-1" y1="-2" x2="3" y2="2" strokeDasharray="2 2" />
          </g>
        );
    }
  };

  return (
    <g id={`${variant}-scattered-tools`}>
      {/* Fragmented Connections */}
      <g id={`${variant}-fragmented-connections`}>
        {fragmentedPaths.map((p, idx) => (
          <g key={p.d}>
            <motion.path
              d={p.d}
              stroke="var(--mut)"
              strokeOpacity="0.65"
              strokeWidth="1.5"
              strokeDasharray="4 5"
              strokeLinecap="round"
              initial={reduceMotion ? false : { pathLength: 0 }}
              animate={active ? { pathLength: 1 } : { pathLength: 0 }}
              transition={{ duration: 0.7, delay: idx * 0.08 }}
            />
            {p.deadEnd && (
              <circle cx={p.deadEnd.x} cy={p.deadEnd.y} r="2.5" fill="var(--mut)" />
            )}
          </g>
        ))}
      </g>

      {/* Moving Data Nodes along fragmented paths */}
      {!reduceMotion && active && (
        <g id={`${variant}-data-nodes`}>
          <motion.circle
            r="3"
            fill="#C69A43"
            animate={
              isMobile
                ? { cx: [68, 68, 68], cy: [74, 106, 74], opacity: [0, 1, 0] }
                : { cx: [264, 345, 420], cy: [46, 100, 148], opacity: [0, 1, 0] }
            }
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.circle
            r="3"
            fill="#C69A43"
            animate={
              isMobile
                ? { cx: [218, 215, 212], cy: [156, 182, 206], opacity: [0, 1, 0] }
                : { cx: [282, 348, 414], cy: [196, 192, 188], opacity: [0, 1, 0] }
            }
            transition={{ duration: 2.9, delay: 0.9, repeat: Infinity, ease: 'easeInOut' }}
          />
        </g>
      )}

      {/* 6 Unboxed Vector Tool Nodes (Circular Halos, Asymmetric Scatter) */}
      {tools.map((tool, idx) => (
        <motion.g
          key={tool.id}
          id={`${variant}-${tool.id}`}
          initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
          animate={active ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.9 }}
          transition={{ duration: 0.4, delay: active ? idx * 0.06 : 0 }}
          style={{ transformOrigin: `${tool.cx}px ${tool.cy}px` }}
        >
          <circle
            cx={tool.cx}
            cy={tool.cy}
            r="22"
            fill="var(--bg)"
            stroke="var(--ln)"
            strokeWidth="1.25"
            strokeDasharray="3 3"
          />
          <g transform={`translate(${tool.cx}, ${tool.cy})`}>
            {renderIcon(tool.id)}
          </g>
          <text
            x={tool.cx}
            y={tool.cy + 34}
            textAnchor="middle"
            fill="var(--mut)"
            fontSize="10"
            fontWeight="600"
            fontFamily="Inter, sans-serif"
          >
            {tool.label}
          </text>
        </motion.g>
      ))}
    </g>
  );
}
