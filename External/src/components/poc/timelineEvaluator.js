/**
 * Pure, deterministic scroll-timeline evaluator for the Axinix 3D Storytelling POC.
 * Zero Three.js or DOM dependencies so it can be unit-tested independently.
 */

export const ACT_RANGES = [
  {
    id: 'act-1',
    number: '01',
    label: 'Foundations',
    start: 0.0,
    end: 0.12,
    headline: 'Every great system begins with an idea.',
    subline: 'Independent foundations hover in open architectural space before structure binds them.',
  },
  {
    id: 'act-2',
    number: '02',
    label: 'Connection',
    start: 0.12,
    end: 0.32,
    headline: 'Ideas become systems when everything connects.',
    subline: 'Modules align onto shared coordinates as structural beams and live pathways lock in.',
  },
  {
    id: 'act-3',
    number: '03',
    label: 'Engineering Core',
    start: 0.32,
    end: 0.62,
    headline: 'Engineered around real-world problems.',
    subline: 'Five specialized engineering disciplines operate as one layered architectural core.',
  },
  {
    id: 'act-4',
    number: '04',
    label: 'Expansion',
    start: 0.62,
    end: 0.86,
    headline: 'Build for what comes next.',
    subline: 'The core extends outward to multi-site operations, customer touchpoints, and decision systems.',
  },
  {
    id: 'act-5',
    number: '05',
    label: 'Axinix Identity',
    start: 0.86,
    end: 1.0,
    headline: 'Technology built to solve real-world problems.',
    subline: 'Technology is not a collection of products. It is an architecture of systems that work together.',
  },
];

export const CAPABILITY_MODULES = [
  {
    id: 'software-products',
    title: 'Software Products',
    detail: 'Structured platforms including Workhub, built as one modular tier inside our broader stack.',
    focusStart: 0.35,
    focusEnd: 0.40,
  },
  {
    id: 'custom-systems',
    title: 'Custom Business Systems',
    detail: 'Tailored operational spines engineered around specific workflows, approvals, and rules.',
    focusStart: 0.40,
    focusEnd: 0.45,
  },
  {
    id: 'web-mobile',
    title: 'Web & Mobile',
    detail: 'Fast, approachable interfaces connecting staff, branches, and customers across every screen.',
    focusStart: 0.45,
    focusEnd: 0.50,
  },
  {
    id: 'cloud-infra',
    title: 'Cloud Infrastructure',
    detail: 'Isolated, resilient compute and storage foundations designed for dependable scale.',
    focusStart: 0.50,
    focusEnd: 0.54,
  },
  {
    id: 'system-integration',
    title: 'System Integration',
    detail: 'Cross-braced data bridges linking independent tools into a single operational truth.',
    focusStart: 0.54,
    focusEnd: 0.59,
  },
];

export const EXPANSION_CLUSTERS = [
  { id: 'multi-site', label: 'Multi-Site Operations', anchor: [-11.5, 0.2, -5.5] },
  { id: 'touchpoints', label: 'Customer & Partner Touchpoints', anchor: [11.5, 1.0, -5.0] },
  { id: 'reporting', label: 'Reporting & Decision Systems', anchor: [3.6, 2.2, -13.0] },
];

export function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Piecewise-smooth cubic Hermite / smoothstep interpolation over [p, value] keyframes.
 */
function sampleKeyframes(keyframes, p) {
  if (p <= keyframes[0][0]) return keyframes[0][1];
  for (let i = 0; i < keyframes.length - 1; i++) {
    const [p0, v0] = keyframes[i];
    const [p1, v1] = keyframes[i + 1];
    if (p <= p1) {
      const u = smoothstep(p0, p1, p);
      return lerp(v0, v1, u);
    }
  }
  return keyframes[keyframes.length - 1][1];
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(hexA, hexB, t) {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return [
    Math.round(lerp(r1, r2, t)),
    Math.round(lerp(g1, g2, t)),
    Math.round(lerp(b1, b2, t)),
  ];
}

function relativeLuminance([r, g, b]) {
  const linearize = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

const ENV_STOPS = [
  { p: 0.0, bg: '#F8FAFC', grid: '#CBD5E1', ambient: 1.15, key: 0.9, accent: 0.0, rim: 0.0 },
  { p: 0.12, bg: '#F1F5F9', grid: '#CBD5E1', ambient: 1.05, key: 0.95, accent: 0.15, rim: 0.05 },
  { p: 0.32, bg: '#DCE4EE', grid: '#94A3B8', ambient: 0.85, key: 1.0, accent: 0.45, rim: 0.15 },
  { p: 0.48, bg: '#26364F', grid: '#475569', ambient: 0.65, key: 1.1, accent: 0.9, rim: 0.45 },
  { p: 0.62, bg: '#10203D', grid: '#1E3A5F', ambient: 0.52, key: 1.0, accent: 0.95, rim: 0.65 },
  { p: 0.86, bg: '#09142B', grid: '#172E52', ambient: 0.46, key: 0.95, accent: 0.85, rim: 0.8 },
  { p: 1.0, bg: '#061126', grid: '#162E56', ambient: 0.48, key: 1.0, accent: 0.65, rim: 0.95 },
];

// Strictly non-decreasing clockwise azimuth (radians, 0 -> 2*PI around +Y)
// x = -radius * sin(theta), z = radius * cos(theta)
const THETA_KEYS = [
  [0.0, 0.0],
  [0.12, (24 * Math.PI) / 180],
  [0.32, (86 * Math.PI) / 180],
  [0.47, (152 * Math.PI) / 180],
  [0.62, (216 * Math.PI) / 180],
  [0.86, (304 * Math.PI) / 180],
  [1.0, (344 * Math.PI) / 180],
];

const RADIUS_KEYS_DESKTOP = [
  [0.0, 18.0],
  [0.12, 14.5],
  [0.32, 11.4],
  [0.47, 9.6],
  [0.62, 11.2],
  [0.86, 19.2],
  [1.0, 23.5],
];

const RADIUS_KEYS_MOBILE = [
  [0.0, 22.0],
  [0.12, 18.0],
  [0.32, 14.5],
  [0.47, 12.2],
  [0.62, 14.5],
  [0.86, 36.0],
  [1.0, 52.0],
];

const ELEVATION_KEYS = [
  [0.0, 5.2],
  [0.12, 4.4],
  [0.32, 3.6],
  [0.47, 2.3],
  [0.62, 3.4],
  [0.86, 6.8],
  [1.0, 7.2],
];

const LOOK_Z_KEYS = [
  [0.0, 0.0],
  [0.32, 0.0],
  [0.62, -0.5],
  [0.86, -2.2],
  [1.0, -2.5],
];

const LOOK_Y_KEYS = [
  [0.0, 0.2],
  [0.32, 0.5],
  [0.47, 0.75],
  [0.62, 0.55],
  [1.0, 0.25],
];

/**
 * Delta-time exponential damping toward targetProgress.
 * Snaps cleanly within 1e-4 so holding a scroll position settles with zero drift.
 */
export function dampProgress(current, target, dtSeconds, lambda = 8.5) {
  const diff = target - current;
  if (Math.abs(diff) < 1e-4) return target;
  const dt = Math.min(Math.max(dtSeconds, 0), 0.05);
  const alpha = 1 - Math.exp(-lambda * dt);
  return current + diff * alpha;
}

export function evaluateTimeline(rawProgress, { isMobile = false } = {}) {
  const p = clamp01(rawProgress);

  // 1. Camera path (mathematically verified clockwise orbit around central core)
  const theta = sampleKeyframes(THETA_KEYS, p);
  const radius = sampleKeyframes(isMobile ? RADIUS_KEYS_MOBILE : RADIUS_KEYS_DESKTOP, p);
  const camY = sampleKeyframes(ELEVATION_KEYS, p) + (isMobile ? 0.9 : 0);
  const camX = -radius * Math.sin(theta);
  const camZ = radius * Math.cos(theta);
  const lookY = sampleKeyframes(LOOK_Y_KEYS, p);
  const lookZ = sampleKeyframes(LOOK_Z_KEYS, p);

  // Consistent/slightly wider FOV on Act 05 pullback so it never counteracts camera distance
  const baseFov = isMobile ? 56 : 44;
  const fov = baseFov + smoothstep(0.84, 1.0, p) * 2.5;

  // 2. Geometry & transformation states
  const foundationConverge = smoothstep(0.11, 0.27, p);
  const beamGrowth = smoothstep(0.16, 0.32, p);
  const coreAssemble = smoothstep(0.14, 0.32, p);
  const signalPhase = clamp01((p - 0.18) / 0.82);

  // Act 03: Explode out cleanly on entry (0.32..0.38), hold/inspect, re-seat (0.57..0.63)
  const explodeIn = smoothstep(0.32, 0.38, p);
  const explodeOut = 1 - smoothstep(0.57, 0.63, p);
  const explodeAmount = clamp01(explodeIn * explodeOut);
  const shellWireframeMix = explodeAmount;

  // Capability module focus weights (0..1)
  const capabilityFocus = CAPABILITY_MODULES.map((mod) => {
    const enter = smoothstep(mod.focusStart - 0.02, mod.focusStart + 0.015, p);
    const exit = 1 - smoothstep(mod.focusEnd - 0.015, mod.focusEnd + 0.02, p);
    return clamp01(enter * exit);
  });

  // Act 04: Expansion clusters & radial bridges synced
  const expansionRise = smoothstep(0.60, 0.74, p);
  const bridgeGrowth = smoothstep(0.62, 0.75, p);

  // Act 05: Keystone architectural framing
  const keystoneReveal = smoothstep(0.84, 0.96, p);

  // 3. Environment & lighting interpolation
  let envStopA = ENV_STOPS[0];
  let envStopB = ENV_STOPS[ENV_STOPS.length - 1];
  let envT = 0;
  for (let i = 0; i < ENV_STOPS.length - 1; i++) {
    if (p <= ENV_STOPS[i + 1].p) {
      envStopA = ENV_STOPS[i];
      envStopB = ENV_STOPS[i + 1];
      envT = smoothstep(envStopA.p, envStopB.p, p);
      break;
    }
  }
  const bgRgb = lerpColor(envStopA.bg, envStopB.bg, envT);
  const gridRgb = lerpColor(envStopA.grid, envStopB.grid, envT);
  const envLuminance = relativeLuminance(bgRgb);

  // 4. Active Act index
  let activeActIndex = ACT_RANGES.length - 1;
  for (let i = 0; i < ACT_RANGES.length; i++) {
    if (p < ACT_RANGES[i].end || i === ACT_RANGES.length - 1) {
      activeActIndex = i;
      break;
    }
  }

  return {
    progress: p,
    activeActIndex,
    activeAct: ACT_RANGES[activeActIndex],
    camera: {
      position: [camX, camY, camZ],
      lookAt: [0, lookY, lookZ],
      fov,
      azimuthRad: theta,
      azimuthDeg: (theta * 180) / Math.PI,
      radius,
    },
    geometry: {
      foundationConverge,
      beamGrowth,
      coreAssemble,
      signalPhase,
      explodeAmount,
      shellWireframeMix,
      capabilityFocus,
      expansionRise,
      bridgeGrowth,
      keystoneReveal,
    },
    environment: {
      bgRgb,
      bgCss: `rgb(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]})`,
      gridRgb,
      envLuminance,
      isDarkEnv: envLuminance < 0.32,
      ambientIntensity: lerp(envStopA.ambient, envStopB.ambient, envT),
      keyIntensity: lerp(envStopA.key, envStopB.key, envT),
      accentIntensity: lerp(envStopA.accent, envStopB.accent, envT),
      rimIntensity: lerp(envStopA.rim, envStopB.rim, envT),
    },
  };
}
