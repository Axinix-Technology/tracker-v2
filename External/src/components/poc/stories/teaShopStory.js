/**
 * Story 03: Chai Point POS (Tea Shop Billing)
 * Pure deterministic timeline evaluator (6 scenes + timed 3D point-outs).
 */

import { clamp01, lerp, smoothstep } from '../timelineEvaluator.js';

export const TEA_SHOP_SCENES = [
  {
    id: 'tea-1',
    number: '01',
    label: 'Counter Rush',
    start: 0.0,
    end: 0.16,
    headline: 'Turn Rush-Hour Chaos Into Calm Speed.',
    subline:
      'Floating paper slips dissolve into a warm, spiced-amber glass POS terminal built for instant counter flow.',
  },
  {
    id: 'tea-2',
    number: '02',
    label: 'Always-On Counter',
    start: 0.16,
    end: 0.33,
    headline: 'Reliable Billing That Never Stalls.',
    subline:
      'Built-in offline backup keeps your counter billing running smoothly during peak hours—even if internet drops.',
  },
  {
    id: 'tea-3',
    number: '03',
    label: '15s Tap-to-Bill',
    start: 0.33,
    end: 0.52,
    headline: 'From Tap to Customization to Live GST.',
    subline:
      'Quick notes ("Less Sugar, Strong") flow into a live bill computing discounts, GST, and Cash/UPI/Card.',
  },
  {
    id: 'tea-4',
    number: '04',
    label: 'Instant Receipts',
    start: 0.52,
    end: 0.69,
    headline: 'One Tap Locks the Bill & Prints Immediately.',
    subline:
      'Every order stamps a clean bill number and outputs both a thermal counter slip and a kitchen order ticket.',
  },
  {
    id: 'tea-5',
    number: '05',
    label: 'Menu Agility',
    start: 0.69,
    end: 0.84,
    headline: 'Update Once, Reflect Everywhere Instantly.',
    subline:
      'Admin availability switches and price updates ripple immediately across every active counter menu grid.',
  },
  {
    id: 'tea-6',
    number: '06',
    label: 'Evening Pulse',
    start: 0.84,
    end: 1.0,
    headline: 'Every Rupee Accounted For at Closing Time.',
    subline:
      'Four live KPIs, Top 5 best sellers, payment-method splits, and date-range PDF reports distill the entire day.',
  },
];

export const TEA_SHOP_POINT_OUTS = [
  {
    id: 'tea-po-terminal',
    title: 'Spiced-Amber Terminal',
    detail: 'Cashiers open straight into POSPage—zero accounting clutter.',
    anchor: [0.0, 1.8, 0.0],
    start: 0.03,
    end: 0.14,
  },
  {
    id: 'tea-po-db',
    title: 'MySQL + SQLite Fallback',
    detail: 'db.js auto-seeds 5 categories & 13 items if MySQL is offline.',
    anchor: [1.8, 1.5, 0.0],
    start: 0.18,
    end: 0.31,
  },
  {
    id: 'tea-po-cart',
    title: 'Real-Time 5% GST Cart',
    detail: 'Inline notes + Subtotal -> Discount -> 5% GST -> Grand Total.',
    anchor: [2.2, 1.9, 0.2],
    start: 0.36,
    end: 0.49,
  },
  {
    id: 'tea-po-receipt',
    title: 'BILL-YYYYMMDD-XXX',
    detail: 'Atomic BEGIN/COMMIT + thermal print & PDFKit A4 invoice.',
    anchor: [0.0, 2.0, 0.0],
    start: 0.54,
    end: 0.66,
  },
  {
    id: 'tea-po-admin',
    title: 'Admin Stock Toggle',
    detail: 'requireAdmin updates is_available & prices in real time.',
    anchor: [-2.0, 1.7, 0.0],
    start: 0.71,
    end: 0.82,
  },
  {
    id: 'tea-po-analytics',
    title: 'Owner Evening Pulse',
    detail: 'Revenue, Orders, AOV, Top 5 items & Cash/UPI/Card split.',
    anchor: [0.0, 2.3, 0.0],
    start: 0.86,
    end: 0.97,
  },
];

export const TEA_SHOP_ENTITY_TAGS = [
  // Scene 2: Dual-Core DB
  { id: 'tea-mysql', tag: 'DB 1', label: 'MySQL Primary', anchor: [-1.8, 1.85, 0.0], start: 0.15, end: 0.33 },
  { id: 'tea-sqlite', tag: 'DB 2', label: 'SQLite Auto-Fallback', anchor: [1.8, 1.85, 0.0], start: 0.15, end: 0.33 },
  // Scene 6: 4 KPI Monoliths
  { id: 'kpi-rev', tag: 'KPI', label: 'Total Revenue', anchor: [-2.25, 1.6, 0.0], start: 0.78, end: 0.99 },
  { id: 'kpi-ord', tag: 'KPI', label: 'Total Orders', anchor: [-0.75, 2.4, 0.0], start: 0.78, end: 0.99 },
  { id: 'kpi-aov', tag: 'KPI', label: 'Avg Order Value', anchor: [0.75, 2.0, 0.0], start: 0.78, end: 0.99 },
  { id: 'kpi-today', tag: 'KPI', label: "Today's Sales", anchor: [2.25, 2.9, 0.0], start: 0.78, end: 0.99 },
];

const ENV_STOPS = [
  { p: 0.0, bg: '#1F130B', grid: '#5C3A21', accentColor: '#F59E0B', fogDensity: 0.011, ambient: 0.55, key: 1.0, accent: 0.9, rim: 0.5 },
  { p: 0.35, bg: '#1A100A', grid: '#6B4226', accentColor: '#FBBF24', fogDensity: 0.010, ambient: 0.58, key: 1.05, accent: 0.95, rim: 0.65 },
  { p: 0.70, bg: '#160D08', grid: '#5C3A21', accentColor: '#D97706', fogDensity: 0.009, ambient: 0.56, key: 1.08, accent: 0.92, rim: 0.8 },
  { p: 1.0, bg: '#120B06', grid: '#4A2E1B', accentColor: '#F59E0B', fogDensity: 0.009, ambient: 0.58, key: 1.1, accent: 0.95, rim: 1.0 },
];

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

export function evaluateTeaShopTimeline(rawLocalP, { isMobile = false } = {}) {
  const p = clamp01(rawLocalP);

  // Front-facing zoom-in & slide up/down (no 360° spin), framed with safe margins
  const theta = Math.sin(p * Math.PI) * -0.1;
  const radiusBase = isMobile ? 13.8 : 10.8;
  const radius = radiusBase - smoothstep(0.0, 0.9, p) * 1.4;
  const camY = 2.8 - smoothstep(0.0, 0.5, p) * 0.4 + Math.sin(p * Math.PI * 2) * 0.25;
  const camX = -radius * Math.sin(theta);
  const camZ = radius * Math.cos(theta);

  const scene1Rush = 1 - smoothstep(0.13, 0.19, p);
  const scene2DualDb = smoothstep(0.14, 0.20, p) * (1 - smoothstep(0.30, 0.36, p));
  const scene3TapBill = smoothstep(0.30, 0.36, p) * (1 - smoothstep(0.49, 0.55, p));
  const scene4Receipts = smoothstep(0.49, 0.55, p) * (1 - smoothstep(0.66, 0.72, p));
  const scene5Agility = smoothstep(0.66, 0.72, p) * (1 - smoothstep(0.81, 0.87, p));
  const scene6Pulse = smoothstep(0.81, 0.87, p);

  let stopA = ENV_STOPS[0];
  let stopB = ENV_STOPS[ENV_STOPS.length - 1];
  let envT = 0;
  for (let i = 0; i < ENV_STOPS.length - 1; i++) {
    if (p <= ENV_STOPS[i + 1].p) {
      stopA = ENV_STOPS[i];
      stopB = ENV_STOPS[i + 1];
      envT = smoothstep(stopA.p, stopB.p, p);
      break;
    }
  }

  const bgRgb = lerpColor(stopA.bg, stopB.bg, envT);
  const gridRgb = lerpColor(stopA.grid, stopB.grid, envT);
  const accentColorRgb = lerpColor(stopA.accentColor, stopB.accentColor, envT);

  let activeSceneIndex = TEA_SHOP_SCENES.length - 1;
  for (let i = 0; i < TEA_SHOP_SCENES.length; i++) {
    if (p < TEA_SHOP_SCENES[i].end || i === TEA_SHOP_SCENES.length - 1) {
      activeSceneIndex = i;
      break;
    }
  }

  return {
    localProgress: p,
    activeSceneIndex,
    activeScene: TEA_SHOP_SCENES[activeSceneIndex],
    camera: {
      position: [camX, camY, camZ],
      lookAt: [0, 0.7, 0],
      fov: isMobile ? 54 : 44,
      azimuthRad: theta,
      azimuthDeg: (theta * 180) / Math.PI,
      radius,
    },
    geometry: {
      scene1Rush,
      scene2DualDb,
      scene3TapBill,
      scene4Receipts,
      scene5Agility,
      scene6Pulse,
    },
    environment: {
      bgRgb,
      bgCss: `rgb(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]})`,
      gridRgb,
      accentColorRgb,
      fogDensity: lerp(stopA.fogDensity, stopB.fogDensity, envT),
      envLuminance: 0.05,
      isDarkEnv: true,
      ambientIntensity: lerp(stopA.ambient, stopB.ambient, envT),
      keyIntensity: lerp(stopA.key, stopB.key, envT),
      accentIntensity: lerp(stopA.accent, stopB.accent, envT),
      rimIntensity: lerp(stopA.rim, stopB.rim, envT),
    },
  };
}
