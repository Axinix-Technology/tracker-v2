import React from 'react';
import { motion } from 'motion/react';

/**
 * Stage C — Connected Environment (<g id="connected-branches">)
 * Four independent destination branches from the Axinix hub:
 * Teams, Approvals, Clients, Accounts — each with custom vector icons.
 */
export function ConnectedBranchesGroup({ variant = 'desktop', active = true, reduceMotion = false }) {
  const isMobile = variant === 'mobile';

  // Mobile hub is at cx=212, cy=274 with AXINIX HUB label at y=354.
  // Branch paths originate cleanly below the label at (212, 368).
  const branches = isMobile
    ? [
        { id: 'branch-teams', x: 24, y: 400, label: 'Teams', d: 'M 212 368 C 170 378, 112 378, 112 400' },
        { id: 'branch-approvals', x: 224, y: 400, label: 'Approvals', d: 'M 212 368 C 254 378, 312 378, 312 400' },
        { id: 'branch-clients', x: 24, y: 486, label: 'Clients', d: 'M 212 368 C 180 432, 112 456, 112 486' },
        { id: 'branch-accounts', x: 224, y: 486, label: 'Accounts', d: 'M 212 368 C 244 432, 312 456, 312 486' },
      ]
    : [
        { id: 'branch-teams', x: 860, y: 34, label: 'Teams', d: 'M 624 176 C 720 176, 750 64, 860 64' },
        { id: 'branch-approvals', x: 860, y: 120, label: 'Approvals', d: 'M 624 184 C 720 184, 750 150, 860 150' },
        { id: 'branch-clients', x: 860, y: 206, label: 'Clients', d: 'M 624 192 C 720 192, 750 236, 860 236' },
        { id: 'branch-accounts', x: 860, y: 292, label: 'Accounts', d: 'M 624 200 C 720 200, 750 322, 860 322' },
      ];

  const renderBranchIcon = (id) => {
    switch (id) {
      case 'branch-teams':
        return (
          <g stroke="#0E77C6" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="-4" cy="-5" r="4" fill="none" />
            <path d="M -11 8 C -11 3, -7 1, -4 1 C -1 1, 3 3, 3 8" fill="none" />
            <circle cx="6" cy="-4" r="3" fill="none" />
            <path d="M 5 2 C 8 2, 11 4, 11 8" fill="none" />
          </g>
        );
      case 'branch-approvals':
        return (
          <g stroke="#05B292" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="-10" y="-11" width="20" height="22" rx="3" fill="none" />
            <polyline points="-5,0 -1,4 6,-4" fill="none" />
          </g>
        );
      case 'branch-clients':
        return (
          <g stroke="#0E77C6" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="-11" y="-7" width="22" height="16" rx="3" fill="none" />
            <path d="M -5 -7 V -10 H 5 V -7" fill="none" />
            <line x1="-11" y1="-1" x2="11" y2="-1" />
          </g>
        );
      default:
        return (
          <g stroke="#C69A43" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M -9 -11 H 9 V 11 L 5 8 L 0 11 L -5 8 L -9 11 Z" fill="none" />
            <line x1="-4" y1="-5" x2="4" y2="-5" />
            <line x1="-4" y1="0" x2="4" y2="0" />
          </g>
        );
    }
  };

  return (
    <g id={`${variant}-connected-branches`}>
      {branches.map((branch, idx) => (
        <g key={branch.id} id={`${variant}-${branch.id}`}>
          <motion.path
            d={branch.d}
            stroke="#0E77C6"
            strokeWidth="1.75"
            strokeLinecap="round"
            initial={reduceMotion ? false : { pathLength: 0, opacity: 0 }}
            animate={active ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
            transition={{ duration: 0.7, delay: active ? 0.3 + idx * 0.12 : 0, ease: 'easeOut' }}
          />

          <motion.g
            initial={reduceMotion ? false : { opacity: 0, x: isMobile ? 0 : 12, y: isMobile ? 10 : 0 }}
            animate={active ? { opacity: 1, x: 0, y: 0 } : { opacity: 0, x: isMobile ? 0 : 8, y: isMobile ? -8 : 0 }}
            transition={{ duration: 0.45, delay: active ? 0.45 + idx * 0.12 : 0 }}
          >
            <rect
              x={branch.x}
              y={branch.y}
              width={isMobile ? 176 : 210}
              height="60"
              rx="12"
              fill="var(--card)"
              stroke="var(--ln)"
              strokeWidth="1.35"
            />
            <g transform={`translate(${branch.x + 28}, ${branch.y + 30})`}>
              {renderBranchIcon(branch.id)}
            </g>
            <text
              x={branch.x + 52}
              y={branch.y + 34}
              fill="var(--fg)"
              fontSize="13.5"
              fontWeight="600"
              fontFamily="Inter, sans-serif"
            >
              {branch.label}
            </text>
          </motion.g>
        </g>
      ))}
    </g>
  );
}
