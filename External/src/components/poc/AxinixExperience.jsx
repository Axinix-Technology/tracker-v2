import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useScroll, useMotionValueEvent, useReducedMotion } from 'motion/react';
import { ACT_RANGES, CAPABILITY_MODULES } from './timelineEvaluator';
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
  const lastActIdxRef = useRef(0);
  const lastNavDarkRef = useRef(null);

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
  const [activeAct, setActiveAct] = useState(ACT_RANGES[0]);

  const scrollCueRef = useRef(null);
  const actRailRef = useRef(null);
  const slabRef = useRef(null);
  const actLabelRef = useRef(null);
  const progressFillRef = useRef(null);
  const capabilityTagRef = useRef(null);
  const capTitleRef = useRef(null);
  const capDetailRef = useRef(null);
  const debugRef = useRef(null);

  const hudRefs = {
    scrollCueRef,
    actRailRef,
    slabRef,
    actLabelRef,
    progressFillRef,
    capabilityTagRef,
    capTitleRef,
    capDetailRef,
    debugRef,
  };

  const { scrollYProgress } = useScroll({
    target: runwayRef,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    targetProgressRef.current = latest;
  });

  // Sync initial scroll position on mount (e.g. direct jump or reload mid-page)
  useEffect(() => {
    targetProgressRef.current = scrollYProgress.get();
  }, [scrollYProgress]);

  const handleSyncHud = useCallback((state, projected, debugEnabled) => {
    if (state.activeActIndex !== lastActIdxRef.current) {
      lastActIdxRef.current = state.activeActIndex;
      setActiveAct(state.activeAct);
    }

    if (progressFillRef.current) {
      progressFillRef.current.style.width = `${(state.progress * 100).toFixed(1)}%`;
    }

    if (scrollCueRef.current) {
      scrollCueRef.current.style.opacity = state.progress < 0.04 ? '1' : '0';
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
        ? 'rgba(6, 17, 38, 0.84)'
        : 'rgba(255, 255, 255, 0.86)';
      slabRef.current.style.borderColor = dark
        ? 'rgba(255, 255, 255, 0.14)'
        : 'rgba(15, 23, 42, 0.10)';
      slabRef.current.style.color = dark ? '#F8FAFC' : '#0F172A';
    }
    if (actLabelRef.current) {
      actLabelRef.current.style.color = dark ? '#1CC7F4' : '#0E77C6';
    }

    if (actRailRef.current) {
      actRailRef.current.style.backgroundColor = dark
        ? 'rgba(6, 17, 38, 0.78)'
        : 'rgba(255, 255, 255, 0.78)';
      actRailRef.current.style.borderColor = dark
        ? 'rgba(255, 255, 255, 0.14)'
        : 'rgba(15, 23, 42, 0.10)';
      actRailRef.current.style.color = dark ? '#E2E8F0' : '#1E293B';
    }

    // Update projected Act 03 capability callout (single highest-focus module)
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

    if (debugRef.current) {
      if (debugEnabled) {
        debugRef.current.classList.remove('hidden');
        debugRef.current.textContent = `p=${state.progress.toFixed(3)} | az=${state.camera.azimuthDeg.toFixed(1)}° | r=${state.camera.radius.toFixed(1)} | fov=${state.camera.fov.toFixed(1)}° | lum=${state.environment.envLuminance.toFixed(2)}`;
      } else {
        debugRef.current.classList.add('hidden');
      }
    }
  }, []);

  const handleJumpToAct = useCallback((act) => {
    const el = runwayRef.current;
    if (!el) return;
    const maxScroll = el.offsetHeight - window.innerHeight;
    const midP = act.id === 'act-1' ? 0 : act.id === 'act-5' ? 1 : (act.start + act.end) * 0.5;
    window.scrollTo({ top: Math.round(maxScroll * midP), behavior: 'smooth' });
  }, []);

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
      className="relative w-full h-[400vh] md:h-[540vh] bg-[#F8FAFC]"
    >
      <div className="sticky top-0 w-full h-screen overflow-hidden">
        <Suspense
          fallback={
            <div className="w-full h-full bg-[#F8FAFC] flex items-center justify-center text-xs font-mono uppercase tracking-[0.2em] text-slate-500">
              Initializing Architecture…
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
          activeAct={activeAct}
          onJumpToAct={handleJumpToAct}
        />
      </div>
    </div>
  );
}

export default AxinixExperience;
