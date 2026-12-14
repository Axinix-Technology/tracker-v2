import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useScroll, useMotionValueEvent, useReducedMotion } from 'motion/react';
import { ACT_RANGES, CAPABILITY_MODULES } from './timelineEvaluator';
import { STORIES } from './stories/storyRegistry';
import { HTMLOverlay, StaticArchitecturalFallback } from './HTMLOverlay';

const PersistentCanvas = lazy(() => import('./PersistentCanvas'));

function detectWebGLSupport() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
    const supported = Boolean(gl);
    if (gl) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    return supported;
  } catch {
    return false;
  }
}

export function AxinixExperience() {
  const runwayRef = useRef(null);
  const targetProgressRef = useRef(0);
  const lastStoryIdRef = useRef(STORIES[0].id);
  const lastActIdRef = useRef(ACT_RANGES[0].id);
  const lastNavDarkRef = useRef(null);
  const toastTimerRef = useRef(null);

  const motionReduced = useReducedMotion();
  const [mediaReduced, setMediaReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setMediaReduced(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const shouldReduceMotion = Boolean(motionReduced || mediaReduced);
  const [webglReady, setWebglReady] = useState(() => detectWebGLSupport());
  const [activeStory, setActiveStory] = useState(STORIES[0]);
  const [activeAct, setActiveAct] = useState(ACT_RANGES[0]);
  const [storyToast, setStoryToast] = useState(null);

  const scrollCueRef = useRef(null);
  const storyRailRef = useRef(null);
  const actRailRef = useRef(null);
  const slabRef = useRef(null);
  const actLabelRef = useRef(null);
  const progressFillRef = useRef(null);
  const capabilityTagRef = useRef(null);
  const capTitleRef = useRef(null);
  const capDetailRef = useRef(null);
  const foundationTagRefs = useRef([]);
  const entityTagRefs = useRef([]);
  const pointOutRef = useRef(null);
  const pointOutTitleRef = useRef(null);
  const pointOutDetailRef = useRef(null);
  const pointOutDotRef = useRef(null);
  const transitionCardRef = useRef(null);
  const transitionEyebrowRef = useRef(null);
  const transitionTitleRef = useRef(null);
  const transitionSubRef = useRef(null);
  const debugRef = useRef(null);

  const hudRefs = {
    scrollCueRef,
    storyRailRef,
    actRailRef,
    slabRef,
    actLabelRef,
    progressFillRef,
    capabilityTagRef,
    capTitleRef,
    capDetailRef,
    foundationTagRefs,
    entityTagRefs,
    pointOutRef,
    pointOutTitleRef,
    pointOutDetailRef,
    pointOutDotRef,
    transitionCardRef,
    transitionEyebrowRef,
    transitionTitleRef,
    transitionSubRef,
    debugRef,
  };

  const { scrollYProgress } = useScroll({
    target: runwayRef,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    targetProgressRef.current = latest;
  });

  useEffect(() => {
    targetProgressRef.current = scrollYProgress.get();
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [scrollYProgress]);

  const handleSyncHud = useCallback(
    (state, projected, debugEnabled, foundationProjected = [], pointOutProjected = [], entityTagProjected = []) => {
      const curStory = state.activeStory || STORIES[0];
      const curAct = state.activeAct || ACT_RANGES[0];

      if (curStory.id !== lastStoryIdRef.current) {
        lastStoryIdRef.current = curStory.id;
        setActiveStory(curStory);
        setStoryToast(curStory);
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => setStoryToast(null), 2600);
      }

      if (curAct.id !== lastActIdRef.current) {
        lastActIdRef.current = curAct.id;
        setActiveAct(curAct);
      }

      if (progressFillRef.current) {
        progressFillRef.current.style.width = `${(state.progress * 100).toFixed(1)}%`;
      }

      if (scrollCueRef.current) {
        scrollCueRef.current.style.opacity = state.progress < 0.03 ? '1' : '0';
      }

      const dark = state.environment.isDarkEnv;
      const runwayTop = runwayRef.current ? runwayRef.current.getBoundingClientRect().top : 0;
      const inHeroAbove = runwayTop > 64;
      const navDark = inHeroAbove ? true : dark;
      if (navDark !== lastNavDarkRef.current) {
        lastNavDarkRef.current = navDark;
        window.dispatchEvent(
          new CustomEvent('axinix:poc-env', {
            detail: { isDarkEnv: navDark, luminance: state.environment.envLuminance },
          })
        );
      }

      if (slabRef.current) {
        slabRef.current.style.backgroundColor = dark
          ? 'rgba(6, 17, 38, 0.86)'
          : 'rgba(255, 255, 255, 0.88)';
        slabRef.current.style.borderColor = dark
          ? 'rgba(255, 255, 255, 0.14)'
          : 'rgba(15, 23, 42, 0.10)';
        slabRef.current.style.color = dark ? '#F8FAFC' : '#0F172A';
      }

      if (actLabelRef.current) {
        actLabelRef.current.style.color = curStory.accentHex || (dark ? '#1CC7F4' : '#0E77C6');
      }

      const railBg = dark ? 'rgba(6, 17, 38, 0.78)' : 'rgba(255, 255, 255, 0.82)';
      const railBorder = dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.10)';
      const railColor = dark ? '#E2E8F0' : '#1E293B';

      [storyRailRef.current, actRailRef.current].forEach((rail) => {
        if (!rail) return;
        rail.style.backgroundColor = railBg;
        rail.style.borderColor = railBorder;
        rail.style.color = railColor;
      });

      // Foundation micro-tags
      foundationTagRefs.current.forEach((el, idx) => {
        if (!el) return;
        const fp = foundationProjected[idx];
        if (fp && fp.visible) {
          el.style.opacity = '1';
          el.style.transform = `translate3d(${fp.x}px, ${fp.y}px, 0) translate(-50%, -100%)`;
        } else {
          el.style.opacity = '0';
        }
      });

      // Entity tags
      entityTagRefs.current.forEach((el, idx) => {
        if (!el) return;
        const ep = entityTagProjected[idx];
        if (ep && ep.visible && ep.opacity > 0.05) {
          el.style.opacity = String(ep.opacity);
          el.style.transform = `translate3d(${ep.x}px, ${ep.y}px, 0) translate(-50%, -100%)`;
        } else {
          el.style.opacity = '0';
        }
      });

      // Active point-out callout
      if (pointOutRef.current && pointOutTitleRef.current && pointOutDetailRef.current) {
        const activePo = pointOutProjected.find((po) => po.visible && po.opacity > 0.08);
        if (activePo) {
          const cx = Math.max(24, Math.min(window.innerWidth - 280, activePo.x));
          const cy = Math.max(96, Math.min(window.innerHeight - 250, activePo.y));
          pointOutRef.current.style.opacity = String(activePo.opacity);
          pointOutRef.current.style.transform = `translate3d(${cx}px, ${cy}px, 0) translate(-50%, -100%)`;
          pointOutTitleRef.current.textContent = activePo.title;
          pointOutDetailRef.current.textContent = activePo.detail;
          if (pointOutDotRef.current) {
            pointOutDotRef.current.style.backgroundColor = curStory.accentHex || '#1CC7F4';
          }
        } else {
          pointOutRef.current.style.opacity = '0';
        }
      }

      // Capability callout
      if (capabilityTagRef.current && capTitleRef.current && capDetailRef.current) {
        let bestIdx = -1;
        let bestFocus = 0.25;
        for (let i = 0; i < projected.length; i++) {
          if (projected[i].visible && projected[i].focus > bestFocus) {
            bestFocus = projected[i].focus;
            bestIdx = i;
          }
        }
        if (bestIdx >= 0) {
          const pt = projected[bestIdx];
          const mod = CAPABILITY_MODULES[bestIdx];
          const clampedX = Math.max(24, Math.min(window.innerWidth - 300, pt.x - 120));
          const clampedY = Math.max(88, Math.min(window.innerHeight - 240, pt.y - 60));
          capabilityTagRef.current.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0)`;
          capabilityTagRef.current.style.opacity = '1';
          capTitleRef.current.textContent = mod.title;
          capDetailRef.current.textContent = mod.detail;
        } else {
          capabilityTagRef.current.style.opacity = '0';
        }
      }

      // Concept-Switch Chapter Card during transitions
      if (transitionCardRef.current) {
        const tr = state.transition;
        if (tr && tr.isTransitioning && tr.fromStory && tr.toStory) {
          const bell = Math.sin(tr.t * Math.PI);
          transitionCardRef.current.style.opacity = String(Math.min(1, bell * 1.35));
          transitionCardRef.current.style.borderColor = tr.toStory.accentHex || '#1CC7F4';
          if (transitionEyebrowRef.current) {
            transitionEyebrowRef.current.textContent = `Switching Concept · ${tr.toStory.number} of 0${STORIES.length}`;
            transitionEyebrowRef.current.style.color = tr.toStory.accentHex || '#1CC7F4';
          }
          if (transitionTitleRef.current) {
            transitionTitleRef.current.textContent = tr.toStory.fullName;
          }
          if (transitionSubRef.current) {
            transitionSubRef.current.textContent = `${tr.fromStory.shortLabel}  →  ${tr.toStory.shortLabel}`;
          }
        } else {
          transitionCardRef.current.style.opacity = '0';
        }
      }

      if (debugRef.current) {
        if (debugEnabled) {
          debugRef.current.classList.remove('hidden');
          debugRef.current.textContent = `p=${state.progress.toFixed(3)} | story=${curStory.id} | az=${state.camera.azimuthDeg.toFixed(1)}° | r=${state.camera.radius.toFixed(1)}`;
        } else {
          debugRef.current.classList.add('hidden');
        }
      }
    },
    []
  );

  const handleJumpToStory = useCallback((story) => {
    const el = runwayRef.current;
    if (!el) return;
    const runwayTop = el.getBoundingClientRect().top + window.scrollY;
    const maxScroll = el.offsetHeight - window.innerHeight;
    const targetP = story.start + (story.end - story.start) * 0.08;
    window.scrollTo({ top: Math.round(runwayTop + maxScroll * targetP), behavior: 'smooth' });
  }, []);

  const handleJumpToAct = useCallback(
    (act) => {
      const el = runwayRef.current;
      if (!el) return;
      const runwayTop = el.getBoundingClientRect().top + window.scrollY;
      const maxScroll = el.offsetHeight - window.innerHeight;
      const curStory = activeStory || STORIES[0];
      const localMid = (act.start + act.end) * 0.5;
      const globalP = curStory.start + (curStory.end - curStory.start) * localMid;
      window.scrollTo({ top: Math.round(runwayTop + maxScroll * globalP), behavior: 'smooth' });
    },
    [activeStory]
  );

  const handleWebGLUnsupported = useCallback(() => {
    setWebglReady(false);
  }, []);

  if (shouldReduceMotion) {
    return <StaticArchitecturalFallback reason="reduced-motion preference" />;
  }

  if (!webglReady) {
    return <StaticArchitecturalFallback reason="WebGL unavailable" />;
  }

  return (
    <div
      ref={runwayRef}
      className="relative w-full h-[1050vh] md:h-[1450vh] bg-[#061126]"
    >
      <div className="sticky top-0 w-full h-screen overflow-hidden">
        <Suspense
          fallback={
            <div className="w-full h-full bg-[#061126] flex items-center justify-center text-xs font-mono uppercase tracking-[0.2em] text-slate-300">
              Initializing 3D Business Stage…
            </div>
          }
        >
          <PersistentCanvas
            targetProgressRef={targetProgressRef}
            onSyncHud={handleSyncHud}
            onWebGLUnsupported={handleWebGLUnsupported}
          />
        </Suspense>

        <HTMLOverlay
          hudRefs={hudRefs}
          activeStory={activeStory}
          activeAct={activeAct}
          storyToast={storyToast}
          onJumpToAct={handleJumpToAct}
          onJumpToStory={handleJumpToStory}
        />
      </div>
    </div>
  );
}

export default AxinixExperience;
