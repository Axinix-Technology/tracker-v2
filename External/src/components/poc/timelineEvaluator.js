/**
 * Pure, deterministic scroll-timeline evaluator for the Axinix 3D Storytelling POC.
 * Zero Three.js or DOM dependencies so it can be unit-tested independently.
 */

export const ACT_RANGES = [
  {
    id: 'act-1',
    number: '01',
    label: 'Daily Operations',
    start: 0.0,
    end: 0.12,
    headline: 'Every team starts with clear daily work.',
    subline: 'Attendance, tasks, client follow-ups, and assets sit in one shared place instead of scattered chats.',
  },
  {
    id: 'act-2',
    number: '02',
    label: 'Team Sync',
    start: 0.12,
    end: 0.32,
    headline: 'Work moves smoothly from check-in to sign-off.',
    subline: 'Shift attendance, manager approvals, and task updates connect without manual follow-up.',
  },
  {
    id: 'act-3',
    number: '03',
    label: 'Business Suite',
    start: 0.32,
    end: 0.62,
    headline: 'Everything your company needs to run.',
    subline: 'Attendance, payroll, approvals, CRM, and billing work together for your team.',
  },
  {
    id: 'act-4',
    number: '04',
    label: 'Multi-Branch',
    start: 0.62,
    end: 0.86,
    headline: 'Ready as you add branches and teams.',
    subline: 'Head office, store counters, customer portals, and owner reports stay in sync.',
  },
  {
    id: 'act-5',
    number: '05',
    label: 'One Business Truth',
    start: 0.86,
    end: 1.0,
    headline: 'Software built around how your business actually works.',
    subline: 'From daily attendance to customer billing, every department runs on one dependable system.',
  },
];

export const CAPABILITY_MODULES = [
  {
    id: 'software-products',
    title: 'Attendance & Shifts',
    detail: 'Daily check-ins, leave approvals, and shift rosters in one view.',
    focusStart: 0.35,
    focusEnd: 0.40,
  },
  {
    id: 'custom-systems',
    title: 'Tasks & Approvals',
    detail: 'Clear team ownership, due dates, and manager sign-offs.',
    focusStart: 0.40,
    focusEnd: 0.45,
  },
  {
    id: 'web-mobile',
    title: 'Payroll & Expenses',
    detail: 'Accurate monthly salary runs, payslips, and travel claims.',
    focusStart: 0.45,
    focusEnd: 0.50,
  },
  {
    id: 'cloud-infra',
    title: 'CRM & Quotations',
    detail: 'Track inquiries, send quotes, and convert orders cleanly.',
    focusStart: 0.50,
    focusEnd: 0.54,
  },
  {
    id: 'system-integration',
    title: 'Billing & Reports',
    detail: 'GST invoices, payment ledgers, and live owner summaries.',
    focusStart: 0.54,
    focusEnd: 0.59,
  },
];

export const EXPANSION_CLUSTERS = [
  { id: 'multi-site', label: 'Branches & Warehouses', anchor: [-11.5, 0.2, -5.5] },
  { id: 'touchpoints', label: 'Customer Storefronts & Portals', anchor: [11.5, 1.0, -5.0] },
  { id: 'reporting', label: 'Owner Summary & Profit Reports', anchor: [3.6, 2.2, -13.0] },
];

export const FOUNDATION_NODES = [
  { id: 'employee-management', tag: '01', label: 'Employee Management', isCore: false },
  { id: 'asset-management', tag: '02', label: 'Asset Management', isCore: false },
  { id: 'workhub', tag: 'CORE', label: 'Workhub', isCore: true },
  { id: 'project-management', tag: '03', label: 'Project Management', isCore: false },
  { id: 'crm', tag: '04', label: 'CRM', isCore: false },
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
  { p: 0.0, bg: '#EEF5FF', grid: '#97BDF0', accentColor: '#64748B', fogDensity: 0.008, ambient: 1.15, key: 0.95, accent: 0.05, rim: 0.0 },
  { p: 0.12, bg: '#E6F0FE', grid: '#8FB7EC', accentColor: '#1CC7F4', fogDensity: 0.010, ambient: 1.05, key: 0.95, accent: 0.15, rim: 0.05 },
  { p: 0.32, bg: '#DCE6F5', grid: '#94B0D4', accentColor: '#0E77C6', fogDensity: 0.011, ambient: 0.85, key: 1.05, accent: 0.55, rim: 0.20 },
  { p: 0.48, bg: '#1E2E48', grid: '#475569', accentColor: '#1CC7F4', fogDensity: 0.012, ambient: 0.58, key: 1.15, accent: 0.95, rim: 0.45 },
  { p: 0.62, bg: '#10203D', grid: '#1E3A5F', accentColor: '#05B292', fogDensity: 0.011, ambient: 0.50, key: 1.00, accent: 0.90, rim: 0.65 },
  { p: 0.86, bg: '#09142B', grid: '#172E52', accentColor: '#1CC7F4', fogDensity: 0.010, ambient: 0.46, key: 0.98, accent: 0.78, rim: 0.90 },
  { p: 0.94, bg: '#061126', grid: '#162E56', accentColor: '#E5C378', fogDensity: 0.009, ambient: 0.48, key: 1.05, accent: 0.60, rim: 1.15 },
  { p: 1.0, bg: '#061126', grid: '#162E56', accentColor: '#E5C378', fogDensity: 0.009, ambient: 0.48, key: 1.05, accent: 0.60, rim: 1.15 },
];

// Gentle front-facing framing (no 360° spin): subtle ±6° sway while zooming and sliding up/down
const THETA_KEYS = [
  [0.0, 0.0],
  [0.12, (4 * Math.PI) / 180],
  [0.32, (6 * Math.PI) / 180],
  [0.47, (-4 * Math.PI) / 180],
  [0.62, (-6 * Math.PI) / 180],
  [0.86, (3 * Math.PI) / 180],
  [0.94, 0.0],
  [1.0, 0.0],
];

// Zoom-in from wide overview (5 separate laptops) -> closer Workhub unified system with safe margins
const RADIUS_KEYS_DESKTOP = [
  [0.0, 15.5],
  [0.12, 14.8],
  [0.32, 13.4],
  [0.47, 12.2],
  [0.62, 11.4],
  [0.86, 10.8],
  [0.94, 10.6],
  [1.0, 10.6],
];

const RADIUS_KEYS_MOBILE = [
  [0.0, 20.5],
  [0.12, 19.5],
  [0.32, 17.6],
  [0.47, 16.0],
  [0.62, 15.2],
  [0.86, 14.6],
  [0.94, 14.4],
  [1.0, 14.4],
];

// Slide up / down vertical camera motion
const ELEVATION_KEYS = [
  [0.0, 4.4],
  [0.12, 4.0],
  [0.32, 3.2],
  [0.47, 2.7],
  [0.62, 2.6],
  [0.86, 2.4],
  [0.94, 2.3],
  [1.0, 2.3],
];

const LOOK_Z_KEYS = [
  [0.0, 0.4],
  [0.32, 0.2],
  [0.62, 0.0],
  [0.86, -0.3],
  [0.94, -0.4],
  [1.0, -0.4],
];

const LOOK_Y_KEYS = [
  [0.0, 0.45],
  [0.12, 0.55],
  [0.32, 0.75],
  [0.47, 0.9],
  [0.62, 0.95],
  [0.94, 0.95],
  [1.0, 0.95],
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
  const fov = baseFov + smoothstep(0.84, 0.94, p) * 2.5;

  // 2. Geometry & transformation states
  const foundationLabelOpacity = 1 - smoothstep(0.08, 0.15, p);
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

  // Act 05: Keystone architectural framing (settles by 0.94, holds through 1.00)
  const keystoneReveal = smoothstep(0.84, 0.94, p);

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
  const accentColorRgb = lerpColor(envStopA.accentColor, envStopB.accentColor, envT);
  const fogDensity = lerp(envStopA.fogDensity, envStopB.fogDensity, envT);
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
      foundationLabelOpacity,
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
      accentColorRgb,
      fogDensity,
      envLuminance,
      isDarkEnv: envLuminance < 0.32,
      ambientIntensity: lerp(envStopA.ambient, envStopB.ambient, envT),
      keyIntensity: lerp(envStopA.key, envStopB.key, envT),
      accentIntensity: lerp(envStopA.accent, envStopB.accent, envT),
      rimIntensity: lerp(envStopA.rim, envStopB.rim, envT),
    },
  };
}
