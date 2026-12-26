import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * SlideUpSection — Progressive-enhancement scroll reveal (incoming only, once at 20% visibility).
 * - Stays visible if JS or IntersectionObserver is unavailable.
 * - Background never moves or fades; only section content animates (transform + opacity).
 * - Staggers heading (0ms), text (80ms), and visuals (160ms).
 * - prefers-reduced-motion: 150ms fade only, no movement.
 */
export function SlideUpSection({ children, className = '' }) {
  const ref = useRef(null);
  const shouldReduceMotion = useReducedMotion();
  const [state, setState] = useState('visible');

  const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setState('visible');
      return undefined;
    }

    const rect = el.getBoundingClientRect();
    // If already >=20% visible on load, keep visible without hiding
    if (rect.top < window.innerHeight * 0.85) {
      setState('visible');
      return undefined;
    }

    setState('hidden');

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.2) {
            setState('visible');
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: [0.2] }
    );

    observer.observe(el);

    // Safety fallback so content never remains hidden
    const fallback = window.setTimeout(() => setState('visible'), 12000);

    return () => {
      observer.disconnect();
      window.clearTimeout(fallback);
    };
  }, []);

  return (
    <div
      ref={ref}
      data-slide-state={state}
      data-reduced={shouldReduceMotion ? 'true' : 'false'}
      className={`axinix-slide-section w-full overflow-x-clip ${className}`}
    >
      <style>{`
        .axinix-slide-section[data-slide-state="hidden"][data-reduced="false"] h2,
        .axinix-slide-section[data-slide-state="hidden"][data-reduced="false"] h3,
        .axinix-slide-section[data-slide-state="hidden"][data-reduced="false"] p,
        .axinix-slide-section[data-slide-state="hidden"][data-reduced="false"] img,
        .axinix-slide-section[data-slide-state="hidden"][data-reduced="false"] svg,
        .axinix-slide-section[data-slide-state="hidden"][data-reduced="false"] .divide-y {
          opacity: 0;
          transform: translate3d(0, 40px, 0);
        }

        .axinix-slide-section[data-slide-state="visible"][data-reduced="false"] h2,
        .axinix-slide-section[data-slide-state="visible"][data-reduced="false"] h3 {
          opacity: 1;
          transform: translate3d(0, 0, 0);
          transition: opacity 450ms cubic-bezier(0.22, 1, 0.36, 1) 0ms,
                      transform 450ms cubic-bezier(0.22, 1, 0.36, 1) 0ms;
        }

        .axinix-slide-section[data-slide-state="visible"][data-reduced="false"] p {
          opacity: 1;
          transform: translate3d(0, 0, 0);
          transition: opacity 450ms cubic-bezier(0.22, 1, 0.36, 1) 80ms,
                      transform 450ms cubic-bezier(0.22, 1, 0.36, 1) 80ms;
        }

        .axinix-slide-section[data-slide-state="visible"][data-reduced="false"] img,
        .axinix-slide-section[data-slide-state="visible"][data-reduced="false"] svg,
        .axinix-slide-section[data-slide-state="visible"][data-reduced="false"] .divide-y {
          opacity: 1;
          transform: translate3d(0, 0, 0);
          transition: opacity 450ms cubic-bezier(0.22, 1, 0.36, 1) 160ms,
                      transform 450ms cubic-bezier(0.22, 1, 0.36, 1) 160ms;
        }

        .axinix-slide-section[data-slide-state="hidden"][data-reduced="true"] {
          opacity: 0;
        }
        .axinix-slide-section[data-slide-state="visible"][data-reduced="true"] {
          opacity: 1;
          transition: opacity 150ms ease;
        }
      `}</style>
      {children}
    </div>
  );
}
