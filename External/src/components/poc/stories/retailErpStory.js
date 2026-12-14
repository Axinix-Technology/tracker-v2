/**
 * Story 02: Axinix Omnichannel Retail ERP & E-Commerce Platform
 * Pure deterministic timeline evaluator (7 scenes + timed 3D point-outs).
 */

import { clamp01, lerp, smoothstep } from '../timelineEvaluator.js';

export const RETAIL_ERP_SCENES = [
  {
    id: 'retail-1',
    number: '01',
    label: 'Blind Spot',
    start: 0.0,
    end: 0.14,
    headline: 'When the Godown and the Storefront Don’t Speak.',
    subline:
      'Disconnected islands drift apart—leaving teams blind to live shelf stock, credit, and oversold online orders.',
  },
  {
    id: 'retail-2',
    number: '02',
    label: 'Barcode Tagging',
    start: 0.14,
    end: 0.28,
    headline: 'Every Piece Enters With a Clear Tag.',
    subline:
      'New stock lots receive instant barcode tags, GST tax rules, and branch pricing from day one.',
  },
  {
    id: 'retail-3',
    number: '03',
    label: 'Live Stock Sync',
    start: 0.28,
    end: 0.44,
    headline: 'Every Sale Updates Stock Across Branches.',
    subline:
      'Warehouse inward, branch transfers, and counter sales update the exact same stock balance automatically.',
  },
  {
    id: 'retail-4',
    number: '04',
    label: 'Catalog & Sizes',
    start: 0.44,
    end: 0.58,
    headline: 'Exclusive Pieces & Everyday Size Grids.',
    subline:
      'Unique sarees and garments stay reserved once sold, while everyday items show live color and size availability.',
  },
  {
    id: 'retail-5',
    number: '05',
    label: 'Store & Online',
    start: 0.58,
    end: 0.72,
    headline: 'Walk-In Counter Speed Meets Online Shopping.',
    subline:
      'In-store counter billing and customer credit accounts stay synced with your online storefront orders.',
  },
  {
    id: 'retail-6',
    number: '06',
    label: 'Dispatch & Returns',
    start: 0.72,
    end: 0.86,
    headline: 'From Packed Parcel to Doorstep Delivery & Returns.',
    subline:
      'Track cash-on-delivery collections, courier handoffs, and quality-checked returns cleanly.',
  },
  {
    id: 'retail-7',
    number: '07',
    label: 'Owner Summary',
    start: 0.86,
    end: 1.0,
    headline: 'Total Store Visibility in Your Pocket.',
    subline:
      'Warehouse, billing counter, delivery, and owner mobile reports work together as one retail system.',
  },
];

export const RETAIL_ERP_POINT_OUTS = [
  {
    id: 'retail-po-oversell',
    title: 'Oversell Blind Spot',
    detail: 'Godown & storefront drift out of sync without a live spine.',
    anchor: [-4.2, 1.4, 2.0],
    start: 0.03,
    end: 0.12,
  },
  {
    id: 'retail-po-barcode',
    title: 'Serialized Digital Twin',
    detail: 'LotService + TaggedInventoryUnit stamp <CODE>-00001 + .prn tag.',
    anchor: [0.0, 2.1, 0.0],
    start: 0.16,
    end: 0.26,
  },
  {
    id: 'retail-po-pipeline',
    title: '10-Stage Populate Spine',
    detail: 'Ingress -> PolicyEngine -> Compilation -> AuditLogger.',
    anchor: [0.0, 1.9, 0.0],
    start: 0.30,
    end: 0.41,
  },
  {
    id: 'retail-po-strategy-a',
    title: 'Strategy A Exclusive Lock',
    detail: 'Selling 1-of-1 silk saree at POS auto-delists Web & Flipkart.',
    anchor: [-3.4, 1.8, 0.4],
    start: 0.46,
    end: 0.56,
  },
  {
    id: 'retail-po-storefronts',
    title: 'Counter POS + Boutique',
    detail: 'GST billing on left; live Video Shopping & Reco on right.',
    anchor: [3.2, 1.8, 0.0],
    start: 0.60,
    end: 0.70,
  },
  {
    id: 'retail-po-qc',
    title: 'COD Route & QC Ring',
    detail: 'Doorstep cash settles ledger; returns route Sellable vs Scrap.',
    anchor: [1.8, 1.5, 1.4],
    start: 0.74,
    end: 0.84,
  },
  {
    id: 'retail-po-admin',
    title: 'Flutter Admin Console',
    detail: 'Role-gated KPIs, audit correlation IDs & cloud backups.',
    anchor: [0.0, 2.3, 0.0],
    start: 0.88,
    end: 0.97,
  },
];

export const RETAIL_ERP_ENTITY_TAGS = [
  // Scene 1: 4 Disconnected Islands
  { id: 'isl-godown', tag: '01', label: 'Godown Rack', anchor: [-4.2, 1.55, 2.2], start: 0.0, end: 0.13 },
  { id: 'isl-pos', tag: '02', label: 'POS Counter', anchor: [4.0, 1.45, 2.0], start: 0.0, end: 0.13 },
  { id: 'isl-web', tag: '03', label: 'Web Storefront', anchor: [-3.4, 2.35, -2.8], start: 0.0, end: 0.13 },
  { id: 'isl-ledger', tag: '04', label: 'Accounting Ledger', anchor: [3.6, 2.15, -2.6], start: 0.0, end: 0.13 },
  // Scene 4-5: Two Storefronts / Dual Publishing
  { id: 's45-pos', tag: 'A', label: 'Counter POS · Strategy A', anchor: [-3.4, 3.0, 0.4], start: 0.44, end: 0.72 },
  { id: 's45-web', tag: 'B', label: 'B2C Boutique · Strategy B', anchor: [3.1, 2.8, -0.2], start: 0.44, end: 0.72 },
];

const ENV_STOPS = [
  { p: 0.0, bg: '#13192B', grid: '#334155', accentColor: '#EF4444', fogDensity: 0.011, ambient: 0.52, key: 0.95, accent: 0.85, rim: 0.45 },
  { p: 0.18, bg: '#0E1B38', grid: '#1E3A5F', accentColor: '#10B981', fogDensity: 0.010, ambient: 0.55, key: 1.05, accent: 0.95, rim: 0.60 },
  { p: 0.44, bg: '#0B1730', grid: '#1E3A5F', accentColor: '#E5C378', fogDensity: 0.010, ambient: 0.54, key: 1.05, accent: 0.90, rim: 0.75 },
  { p: 0.72, bg: '#081428', grid: '#1B365D', accentColor: '#10B981', fogDensity: 0.009, ambient: 0.52, key: 1.05, accent: 0.92, rim: 0.85 },
  { p: 1.0, bg: '#070E1F', grid: '#1E3A5F', accentColor: '#E5C378', fogDensity: 0.009, ambient: 0.54, key: 1.08, accent: 0.85, rim: 1.05 },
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

export function evaluateRetailErpTimeline(rawLocalP, { isMobile = false } = {}) {
  const p = clamp01(rawLocalP);

  // Front-facing zoom-in & slide up/down (no 360° spin), framed with safe margins
  const theta = Math.sin(p * Math.PI) * 0.1;
  const radiusBase = isMobile ? 14.5 : 11.4;
  const radius = radiusBase - smoothstep(0.0, 0.9, p) * 1.4;
  const camY = 3.0 - smoothstep(0.0, 0.5, p) * 0.45 + Math.sin(p * Math.PI * 2) * 0.25;
  const camX = -radius * Math.sin(theta);
  const camZ = radius * Math.cos(theta);
  const lookY = 0.65;
  const lookZ = 0.0;
  const fov = isMobile ? 52 : 44;

  // Scene weights (0..1)
  const scene1Islands = 1 - smoothstep(0.11, 0.16, p);
  const scene2Intake = smoothstep(0.12, 0.17, p) * (1 - smoothstep(0.26, 0.31, p));
  const scene3Turbine = smoothstep(0.26, 0.31, p) * (1 - smoothstep(0.42, 0.47, p));
  const scene4Bridges = smoothstep(0.42, 0.47, p) * (1 - smoothstep(0.56, 0.61, p));
  const scene5Storefronts = smoothstep(0.56, 0.61, p) * (1 - smoothstep(0.70, 0.75, p));
  const scene6LastMile = smoothstep(0.70, 0.75, p) * (1 - smoothstep(0.84, 0.89, p));
  const scene7Orbit = smoothstep(0.84, 0.90, p);

  // Environment interpolation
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

  let activeSceneIndex = RETAIL_ERP_SCENES.length - 1;
  for (let i = 0; i < RETAIL_ERP_SCENES.length; i++) {
    if (p < RETAIL_ERP_SCENES[i].end || i === RETAIL_ERP_SCENES.length - 1) {
      activeSceneIndex = i;
      break;
    }
  }

  return {
    localProgress: p,
    activeSceneIndex,
    activeScene: RETAIL_ERP_SCENES[activeSceneIndex],
    camera: {
      position: [camX, camY, camZ],
      lookAt: [0, lookY, lookZ],
      fov,
      azimuthRad: theta,
      azimuthDeg: (theta * 180) / Math.PI,
      radius,
    },
    geometry: {
      scene1Islands,
      scene2Intake,
      scene3Turbine,
      scene4Bridges,
      scene5Storefronts,
      scene6LastMile,
      scene7Orbit,
    },
    environment: {
      bgRgb,
      bgCss: `rgb(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]})`,
      gridRgb,
      accentColorRgb,
      fogDensity: lerp(stopA.fogDensity, stopB.fogDensity, envT),
      envLuminance: 0.06,
      isDarkEnv: true,
      ambientIntensity: lerp(stopA.ambient, stopB.ambient, envT),
      keyIntensity: lerp(stopA.key, stopB.key, envT),
      accentIntensity: lerp(stopA.accent, stopB.accent, envT),
      rimIntensity: lerp(stopA.rim, stopB.rim, envT),
    },
  };
}
