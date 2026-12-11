import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';

/**
 * Illustrative Workflow Animation (<g id="workflow-stages">)
 * Node-and-rail sequence (no rectangular card boxes):
 * Create -> Review & Approve -> Get It Done -> Keep Records
 * Works on both desktop (horizontal rail) and mobile (connected 2x2 stepped rail).
 */
export function WorkflowSequenceGroup({ variant = 'desktop', active = true, reduceMotion = false }) {
  const isMobile = variant === 'mobile';
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (reduceMotion || !active) return undefined;
    const timer = window.setInterval(() => {
      setStep((prev) => (prev + 1) % 4);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [reduceMotion, active]);

  const stages = isMobile
    ? [
        { id: 'wf-create', cx: 112, cy: 616, label: 'Create' },
        { id: 'wf-approve', cx: 312, cy: 616, label: 'Review & Approve' },
        { id: 'wf-done', cx: 312, cy: 710, label: 'Get It Done' },
        { id: 'wf-records', cx: 112, cy: 710, label: 'Keep Records' },
      ]
    : [
        { id: 'wf-create', cx: 140, cy: 444, label: 'Create' },
        { id: 'wf-approve', cx: 420, cy: 444, label: 'Review & Approve' },
        { id: 'wf-done', cx: 700, cy: 444, label: 'Get It Done' },
        { id: 'wf-records', cx: 980, cy: 444, label: 'Keep Records' },
      ];

  const segments = isMobile
    ? [
        { x1: 136, y1: 616, x2: 288, y2: 616 },
        { x1: 312, y1: 640, x2: 312, y2: 686 },
        { x1: 288, y1: 710, x2: 136, y2: 710 },
      ]
    : [
        { x1: 166, y1: 444, x2: 394, y2: 444 },
        { x1: 446, y1: 444, x2: 674, y2: 444 },
        { x1: 726, y1: 444, x2: 954, y2: 444 },
      ];

  const renderStageIcon = (id, strokeColor) => {
    switch (id) {
      case 'wf-create':
        return (
          <g stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="-8" y="-8" width="16" height="16" rx="3" fill="none" />
            <line x1="0" y1="-4" x2="0" y2="4" />
            <line x1="-4" y1="0" x2="4" y2="0" />
          </g>
        );
      case 'wf-approve':
        return (
          <g stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="0" cy="0" r="8" fill="none" />
            <polyline points="-3.5,0 -1,2.5 4.5,-3" fill="none" />
          </g>
        );
      case 'wf-done':
        return (
          <g stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="-7,-7 7,-7 7,7 -7,7" fill="none" />
            <polyline points="-3.5,0 -1,2.5 4.5,-3.5" fill="none" />
          </g>
        );
      default:
        return (
          <g stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M -7 -8 H 7 V 8 H -7 Z" fill="none" />
            <line x1="-3.5" y1="-3" x2="3.5" y2="-3" />
            <line x1="-3.5" y1="2" x2="3.5" y2="2" />
          </g>
        );
    }
  };

  return (
    <g id={`${variant}-workflow-stages`}>
      <text
        x={isMobile ? 24 : 114}
        y={isMobile ? 574 : 400}
        fill="var(--mut)"
        fontSize="10.5"
        fontWeight="600"
        letterSpacing="0.12em"
        fontFamily="Inter, sans-serif"
      >
        ILLUSTRATIVE WORKFLOW
      </text>

      {/* Connecting Rail Segments + Traveling Pulse Node */}
      {segments.map((seg, i) => {
        const isReached = reduceMotion || step > i;
        return (
          <g key={i}>
            <line x1={seg.x1} y1={seg.y1} x2={seg.x2} y2={seg.y2} stroke="var(--ln)" strokeWidth="1.5" />
            <motion.line
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke="#0E77C6"
              strokeWidth="2.25"
              animate={{ pathLength: isReached ? 1 : 0 }}
              transition={{ duration: 0.45 }}
            />
            {!reduceMotion && step === i + 1 && (
              <motion.circle
                r="3.5"
                fill="#0E77C6"
                initial={{ cx: seg.x1, cy: seg.y1, opacity: 1 }}
                animate={{ cx: seg.x2, cy: seg.y2, opacity: [1, 1, 0] }}
                transition={{ duration: 0.6, ease: 'easeInOut' }}
              />
            )}
          </g>
        );
      })}

      {/* 4 Circular Milestone Nodes */}
      {stages.map((s, idx) => {
        const isCurrent = !reduceMotion && step === idx;
        const isCompleted = reduceMotion || step >= idx;
        const accent = idx === 3 && step === 3 ? '#05B292' : isCurrent ? '#0E77C6' : 'var(--ln)';
        const iconColor = idx === 3 && step === 3 ? '#05B292' : isCompleted ? '#0E77C6' : 'var(--mut)';

        return (
          <motion.g
            key={s.id}
            id={`${variant}-${s.id}`}
            animate={
              reduceMotion
                ? undefined
                : { opacity: isCompleted ? 1 : 0.55, scale: isCurrent ? 1.06 : 1 }
            }
            transition={{ duration: 0.3 }}
            style={{ transformOrigin: `${s.cx}px ${s.cy}px` }}
          >
            <circle
              cx={s.cx}
              cy={s.cy}
              r={isMobile ? 22 : 24}
              fill="var(--card)"
              stroke={accent}
              strokeWidth={isCurrent ? '2' : '1.5'}
            />
            <g transform={`translate(${s.cx}, ${s.cy})`}>
              {renderStageIcon(s.id, iconColor)}
            </g>
            <text
              x={s.cx}
              y={s.cy + (isMobile ? 38 : 42)}
              textAnchor="middle"
              fill="var(--fg)"
              fontSize="12"
              fontWeight="600"
              fontFamily="Inter, sans-serif"
            >
              {s.label}
            </text>
          </motion.g>
        );
      })}
    </g>
  );
}
