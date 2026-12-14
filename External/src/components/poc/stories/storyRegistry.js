/**
 * Multi-Story Registry & Continuous In-Place Timeline Orchestrator.
 * Connects Workhub (01), Omnichannel Retail ERP (02), and Chai Point POS (03)
 * inside a single continuous [0, 1] scroll timeline with smooth transition bridges.
 */

import {
  ACT_RANGES as WORKHUB_SCENES,
  clamp01,
  evaluateTimeline as evaluateWorkhubTimeline,
  lerp,
  smoothstep,
} from '../timelineEvaluator.js';
import {
  evaluateRetailErpTimeline,
  RETAIL_ERP_ENTITY_TAGS,
  RETAIL_ERP_POINT_OUTS,
  RETAIL_ERP_SCENES,
} from './retailErpStory.js';
import {
  evaluateTeaShopTimeline,
  TEA_SHOP_ENTITY_TAGS,
  TEA_SHOP_POINT_OUTS,
  TEA_SHOP_SCENES,
} from './teaShopStory.js';

export const WORKHUB_POINT_OUTS = [
  {
    id: 'workhub-po-core',
    title: 'Daily Team Hub',
    detail: 'Connects Attendance, Tasks, Payroll, and CRM into one shared workspace.',
    anchor: [0.0, 1.4, 0.0],
    start: 0.14,
    end: 0.25,
  },
  {
    id: 'workhub-po-expansion',
    title: 'Multi-Branch Visibility',
    detail: 'Head office, branch teams, and owner reports stay updated in real time.',
    anchor: [3.8, 1.5, -1.6],
    start: 0.66,
    end: 0.80,
  },
];

export const STORIES = [
  {
    id: 'workhub',
    industryId: 'workhub',
    number: '01',
    shortLabel: 'Teams & Workhub',
    fullName: 'Teams & Organizations · Workhub',
    hook: '5 Separate Apps Unified Into One Business System.',
    accentHex: '#1CC7F4',
    secondaryHex: '#E5C378',
    start: 0.0,
    end: 0.28,
    scenes: WORKHUB_SCENES,
    pointOuts: WORKHUB_POINT_OUTS,
    ctaPrimary: { label: 'Explore Workhub', to: '/workhub' },
    ctaSecondary: { label: 'Talk to Our Team', to: '/contact' },
  },
  {
    id: 'retail-erp',
    industryId: 'textile',
    number: '02',
    shortLabel: 'Textiles & Retail',
    fullName: 'Textiles & Garments · Retail ERP',
    hook: 'Mill & Loom, Warehouse Stock, Branch Billing, and Online Storefront in live sync.',
    accentHex: '#10B981',
    secondaryHex: '#E5C378',
    start: 0.36,
    end: 0.64,
    scenes: RETAIL_ERP_SCENES,
    pointOuts: RETAIL_ERP_POINT_OUTS,
    entityTags: RETAIL_ERP_ENTITY_TAGS,
    ctaPrimary: { label: 'Explore Textile & Retail', to: '/industries/textile' },
    ctaSecondary: { label: 'Book Industry Demo', to: '/contact?subject=Textile%20Retail%20ERP%20Demo' },
  },
  {
    id: 'chai-pos',
    industryId: 'restaurant',
    number: '03',
    shortLabel: 'Cafes & POS',
    fullName: 'Cafes & Restaurants · Counter POS',
    hook: 'Counter POS, Kitchen KOT, Inventory, and Daily Settlement in 15 seconds.',
    accentHex: '#F59E0B',
    secondaryHex: '#FBBF24',
    start: 0.72,
    end: 1.0,
    scenes: TEA_SHOP_SCENES,
    pointOuts: TEA_SHOP_POINT_OUTS,
    entityTags: TEA_SHOP_ENTITY_TAGS,
    ctaPrimary: { label: 'Explore Cafe & POS', to: '/industries/restaurant' },
    ctaSecondary: { label: 'Book Counter Demo', to: '/contact?subject=Cafe%20POS%20Demo' },
  },
];

export const TRANSITIONS = [
  { fromIndex: 0, toIndex: 1, start: 0.28, end: 0.36 },
  { fromIndex: 1, toIndex: 2, start: 0.64, end: 0.72 },
];

function evaluateStoryByIndex(index, localP, opts) {
  if (index === 0) return evaluateWorkhubTimeline(localP, opts);
  if (index === 1) return evaluateRetailErpTimeline(localP, opts);
  return evaluateTeaShopTimeline(localP, opts);
}

function lerpVec3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function lerpRgb(a, b, t) {
  return [
    Math.round(lerp(a[0], b[0], t)),
    Math.round(lerp(a[1], b[1], t)),
    Math.round(lerp(a[2], b[2], t)),
  ];
}

function computeActiveWindowItems(items, localP) {
  if (!items) return [];
  const results = [];
  for (const item of items) {
    if (localP >= item.start && localP <= item.end) {
      const fadeIn = smoothstep(item.start, item.start + 0.022, localP);
      const fadeOut = 1 - smoothstep(item.end - 0.022, item.end, localP);
      const opacity = clamp01(Math.min(fadeIn, fadeOut));
      if (opacity > 0.02) {
        results.push({ ...item, opacity });
      }
    }
  }
  return results;
}

export function evaluateMultiStoryTimeline(rawGlobalP, { isMobile = false } = {}) {
  const p = clamp01(rawGlobalP);

  // 1. Check if we are inside a transition bridge between two stories
  for (const tr of TRANSITIONS) {
    if (p >= tr.start && p <= tr.end) {
      const t = smoothstep(tr.start, tr.end, p);
      const fromStory = STORIES[tr.fromIndex];
      const toStory = STORIES[tr.toIndex];
      const fromState = evaluateStoryByIndex(tr.fromIndex, 1.0, { isMobile });
      const toState = evaluateStoryByIndex(tr.toIndex, 0.0, { isMobile });

      const activeIndex = t < 0.5 ? tr.fromIndex : tr.toIndex;
      const activeStory = STORIES[activeIndex];
      const activeScene =
        t < 0.5
          ? fromStory.scenes[fromStory.scenes.length - 1]
          : toStory.scenes[0];

      const bgRgb = lerpRgb(fromState.environment.bgRgb, toState.environment.bgRgb, t);
      const gridRgb = lerpRgb(fromState.environment.gridRgb, toState.environment.gridRgb, t);
      const accentColorRgb = lerpRgb(
        fromState.environment.accentColorRgb,
        toState.environment.accentColorRgb,
        t
      );

      return {
        progress: p,
        localProgress: t < 0.5 ? 1.0 : 0.0,
        activeStoryIndex: activeIndex,
        activeStory,
        activeSceneIndex: t < 0.5 ? fromStory.scenes.length - 1 : 0,
        activeScene,
        activeAct: activeScene,
        transition: {
          isTransitioning: true,
          t,
          fromIndex: tr.fromIndex,
          toIndex: tr.toIndex,
          fromStory,
          toStory,
        },
        storyStates: {
          [fromStory.id]: fromState,
          [toStory.id]: toState,
        },
        workhubState: tr.fromIndex === 0 ? fromState : null,
        pointOuts: [],
        entityTags: [],
        camera: {
          position: lerpVec3(fromState.camera.position, toState.camera.position, t),
          lookAt: lerpVec3(fromState.camera.lookAt, toState.camera.lookAt, t),
          fov: lerp(fromState.camera.fov, toState.camera.fov, t),
          azimuthDeg: lerp(fromState.camera.azimuthDeg, toState.camera.azimuthDeg, t),
          radius: lerp(fromState.camera.radius, toState.camera.radius, t),
        },
        environment: {
          bgRgb,
          bgCss: `rgb(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]})`,
          gridRgb,
          accentColorRgb,
          fogDensity: lerp(fromState.environment.fogDensity, toState.environment.fogDensity, t),
          envLuminance: lerp(fromState.environment.envLuminance, toState.environment.envLuminance, t),
          isDarkEnv:
            lerp(fromState.environment.envLuminance, toState.environment.envLuminance, t) < 0.32,
          ambientIntensity: lerp(
            fromState.environment.ambientIntensity,
            toState.environment.ambientIntensity,
            t
          ),
          keyIntensity: lerp(fromState.environment.keyIntensity, toState.environment.keyIntensity, t),
          accentIntensity: lerp(
            fromState.environment.accentIntensity,
            toState.environment.accentIntensity,
            t
          ),
          rimIntensity: lerp(fromState.environment.rimIntensity, toState.environment.rimIntensity, t),
        },
      };
    }
  }

  // 2. Otherwise evaluate the active story
  let activeStoryIndex = STORIES.length - 1;
  for (let i = 0; i < STORIES.length; i++) {
    if (p <= STORIES[i].end || i === STORIES.length - 1) {
      activeStoryIndex = i;
      break;
    }
  }
  const activeStory = STORIES[activeStoryIndex];
  const localProgress = clamp01(
    (p - activeStory.start) / Math.max(1e-6, activeStory.end - activeStory.start)
  );
  const state = evaluateStoryByIndex(activeStoryIndex, localProgress, { isMobile });
  const activeScene = state.activeScene || state.activeAct;
  const activeSceneIndex =
    state.activeSceneIndex !== undefined ? state.activeSceneIndex : state.activeActIndex;

  return {
    progress: p,
    localProgress,
    activeStoryIndex,
    activeStory,
    activeSceneIndex,
    activeScene,
    activeAct: activeScene,
    transition: {
      isTransitioning: false,
      t: 0,
      fromIndex: activeStoryIndex,
      toIndex: activeStoryIndex,
    },
    storyStates: {
      [activeStory.id]: state,
    },
    workhubState: activeStoryIndex === 0 ? state : null,
    pointOuts: computeActiveWindowItems(activeStory.pointOuts, localProgress),
    entityTags: computeActiveWindowItems(activeStory.entityTags, localProgress),
    camera: state.camera,
    environment: state.environment,
  };
}
