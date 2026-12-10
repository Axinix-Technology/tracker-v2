import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * FocusDiagramSvg: "Manual Work" -> "Shared Software"
 */
export function FocusDiagramSvg() {
  const shouldReduceMotion = useReducedMotion();
  return (
    <svg viewBox="0 0 320 76" fill="none" aria-hidden="true" className="w-full h-16">
      <rect x="4" y="16" width="94" height="44" rx="8" fill="var(--bg)" stroke="var(--ln)" strokeWidth="1.25" strokeDasharray="4 4" />
      <text x="51" y="42" textAnchor="middle" fill="var(--mut)" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">Manual Files</text>

      <motion.path
        d="M 104 38 L 194 38"
        stroke="var(--royal)"
        strokeWidth="2"
        strokeLinecap="round"
        initial={shouldReduceMotion ? false : { pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
      />
      <polygon points="194,33 204,38 194,43" fill="var(--royal)" />

      <rect x="210" y="12" width="106" height="52" rx="10" fill="var(--bg)" stroke="var(--royal)" strokeWidth="1.5" />
      <text x="263" y="42" textAnchor="middle" fill="var(--fg)" fontSize="11.5" fontWeight="700" fontFamily="Inter, sans-serif">One System</text>
    </svg>
  );
}

/**
 * ScaleOrbitSvg: Concentric growth rings on #061126 obsidian
 */
export function ScaleOrbitSvg() {
  const shouldReduceMotion = useReducedMotion();
  return (
    <svg viewBox="0 0 220 140" fill="none" aria-hidden="true" className="w-full h-32">
      <motion.circle
        cx="110"
        cy="70"
        r="58"
        stroke="#1CC7F4"
        strokeOpacity="0.25"
        strokeWidth="1.25"
        strokeDasharray="4 4"
        initial={shouldReduceMotion ? false : { scale: 0.85, opacity: 0 }}
        whileInView={{ scale: 1, opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        style={{ transformOrigin: '110px 70px' }}
      />
      <motion.circle
        cx="110"
        cy="70"
        r="40"
        stroke="#0E77C6"
        strokeOpacity="0.55"
        strokeWidth="1.5"
        initial={shouldReduceMotion ? false : { scale: 0.85, opacity: 0 }}
        whileInView={{ scale: 1, opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6, delay: 0.1 }}
        style={{ transformOrigin: '110px 70px' }}
      />
      <circle cx="110" cy="70" r="22" fill="#0A1938" stroke="#E5C378" strokeWidth="1.5" />
      <text x="110" y="74" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="Inter, sans-serif">SCALE</text>

      <text x="110" y="23" textAnchor="middle" fill="#94A3B8" fontSize="9.5" fontWeight="600" fontFamily="Inter, sans-serif">INDUSTRIES</text>
      <text x="110" y="42" textAnchor="middle" fill="#1CC7F4" fontSize="9.5" fontWeight="600" fontFamily="Inter, sans-serif">BRANCHES</text>
    </svg>
  );
}

/**
 * PermissionsTreeSvg: Role-based hierarchy diagram
 */
export function PermissionsTreeSvg() {
  return (
    <svg viewBox="0 0 320 78" fill="none" aria-hidden="true" className="w-full h-16">
      <rect x="116" y="4" width="88" height="24" rx="6" fill="var(--bg)" stroke="var(--royal)" strokeWidth="1.5" />
      <text x="160" y="19" textAnchor="middle" fill="var(--fg)" fontSize="10.5" fontWeight="700" fontFamily="Inter, sans-serif">Admin</text>

      <path d="M 160 28 L 160 38 M 62 38 L 258 38 M 62 38 L 62 48 M 160 38 L 160 48 M 258 38 L 258 48" stroke="var(--ln)" strokeWidth="1.5" />

      {[
        { x: 22, label: 'Manager' },
        { x: 120, label: 'Branch' },
        { x: 218, label: 'Staff' },
      ].map((n) => (
        <g key={n.label}>
          <rect x={n.x} y="48" width="80" height="24" rx="6" fill="var(--bg)" stroke="var(--teal)" strokeWidth="1.25" />
          <text x={n.x + 40} y="63" textAnchor="middle" fill="var(--fg)" fontSize="10" fontWeight="600" fontFamily="Inter, sans-serif">{n.label}</text>
        </g>
      ))}
    </svg>
  );
}

/**
 * DataIsolationSvg: Separated dedicated company databases
 */
export function DataIsolationSvg() {
  return (
    <svg viewBox="0 0 420 68" fill="none" aria-hidden="true" className="w-full h-14">
      {[
        { x: 8, label: 'Company A', accent: 'var(--royal)' },
        { x: 152, label: 'Company B', accent: 'var(--teal)' },
        { x: 296, label: 'Company C', accent: 'var(--royal)' },
      ].map((box) => (
        <g key={box.label}>
          <rect x={box.x} y="10" width="116" height="48" rx="10" fill="var(--bg)" stroke={box.accent} strokeWidth="1.5" />
          <ellipse cx={box.x + 24} cy="26" rx="10" ry="4" stroke={box.accent} strokeWidth="1.25" />
          <path d={`M ${box.x + 14} 26 v 14 c 0 2.2 4.5 4 10 4 s 10 -1.8 10 -4 v -14`} stroke={box.accent} strokeWidth="1.25" />
          <text x={box.x + 74} y="38" textAnchor="middle" fill="var(--fg)" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">{box.label}</text>
        </g>
      ))}
      <line x1="138" y1="14" x2="138" y2="54" stroke="var(--ln)" strokeWidth="1.25" strokeDasharray="3 3" />
      <line x1="282" y1="14" x2="282" y2="54" stroke="var(--ln)" strokeWidth="1.25" strokeDasharray="3 3" />
    </svg>
  );
}

/**
 * ModularGrowthSvg: Snap-on growth blocks
 */
export function ModularGrowthSvg() {
  return (
    <svg viewBox="0 0 320 68" fill="none" aria-hidden="true" className="w-full h-14">
      {[
        { x: 8, label: '+ Team', stroke: 'var(--royal)' },
        { x: 112, label: '+ Branch', stroke: 'var(--teal)' },
        { x: 216, label: '+ Feature', stroke: 'var(--royal)' },
      ].map((b, i) => (
        <g key={b.label}>
          <rect x={b.x} y="14" width="92" height="40" rx="8" fill="var(--bg)" stroke={b.stroke} strokeWidth="1.5" />
          <text x={b.x + 46} y="38" textAnchor="middle" fill="var(--fg)" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">{b.label}</text>
          {i < 2 && <line x1={b.x + 92} y1="34" x2={b.x + 104} y2="34" stroke="var(--ln)" strokeWidth="1.5" />}
        </g>
      ))}
    </svg>
  );
}

/**
 * TwoPathsSvg: Visual fork between Ready-Made Workhub and Custom Build
 */
export function TwoPathsSvg() {
  return (
    <svg viewBox="0 0 640 76" fill="none" aria-hidden="true" className="w-full h-14">
      <rect x="8" y="20" width="128" height="36" rx="8" fill="var(--card)" stroke="var(--ln)" strokeWidth="1.5" />
      <text x="72" y="42" textAnchor="middle" fill="var(--fg)" fontSize="11.5" fontWeight="700" fontFamily="Inter, sans-serif">Your Business</text>

      <path d="M 136 38 C 190 38, 200 18, 250 18" stroke="var(--royal)" strokeWidth="1.75" />
      <path d="M 136 38 C 190 38, 200 58, 250 58" stroke="var(--teal)" strokeWidth="1.75" />

      <rect x="250" y="4" width="180" height="28" rx="7" fill="var(--card)" stroke="var(--royal)" strokeWidth="1.5" />
      <text x="340" y="22" textAnchor="middle" fill="var(--fg)" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">Path 01 · Workhub Ready-Made</text>

      <rect x="250" y="44" width="180" height="28" rx="7" fill="var(--card)" stroke="var(--teal)" strokeWidth="1.5" />
      <text x="340" y="62" textAnchor="middle" fill="var(--fg)" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">Path 02 · Custom Build</text>

      <path d="M 430 18 C 480 18, 490 38, 530 38" stroke="var(--royal)" strokeWidth="1.75" />
      <path d="M 430 58 C 480 58, 490 38, 530 38" stroke="var(--teal)" strokeWidth="1.75" />

      <rect x="530" y="20" width="102" height="36" rx="8" fill="var(--card)" stroke="var(--royal)" strokeWidth="1.5" />
      <text x="581" y="42" textAnchor="middle" fill="var(--fg)" fontSize="11.5" fontWeight="700" fontFamily="Inter, sans-serif">Go Live</text>
    </svg>
  );
}
