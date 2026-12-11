import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';

export const SPLASH_DONE_EVENT = 'axinix:splash-done';

function emitSplashDone() {
  if (typeof window !== 'undefined') {
    window.__axinixSplashDone = true;
    window.dispatchEvent(new CustomEvent(SPLASH_DONE_EVENT));
  }
}

/**
 * PagePreloader
 * Modern animated splash screen with zoom-in reveal.
 * Dispatches `axinix:splash-done` when the overlay begins exiting so the Hero
 * starts its ease-in and typing animations AFTER the splash lifts—never behind it.
 */
export function PagePreloader({ onLoaded }) {
  const shouldReduceMotion = useReducedMotion();
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (navigator.webdriver) return false;
    return true;
  });

  useEffect(() => {
    if (shouldReduceMotion || !visible) {
      setVisible(false);
      emitSplashDone();
      if (onLoaded) onLoaded();
      return undefined;
    }

    if (typeof window !== 'undefined') {
      window.__axinixSplashDone = false;
    }

    const timer = window.setTimeout(() => {
      setVisible(false);
      emitSplashDone();
      if (onLoaded) onLoaded();
    }, 900);

    return () => window.clearTimeout(timer);
  }, [shouldReduceMotion, visible, onLoaded]);

  if (shouldReduceMotion) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="axinix-splash"
          aria-hidden="true"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.08 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-50 bg-[#061126] flex flex-col items-center justify-center pointer-events-none select-none"
        >
          <div className="absolute w-[340px] h-[340px] rounded-full bg-gradient-to-tr from-[#0E77C6]/30 via-[#1CC7F4]/20 to-[#05B292]/20 blur-3xl" />

          <motion.div
            initial={{ opacity: 0, scale: 0.72 }}
            animate={{ opacity: 1, scale: 1.02 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex flex-col items-center gap-4"
          >
            <img
              src="/axinix-emblem-transparent.webp"
              alt=""
              width={112}
              height={78}
              className="w-24 sm:w-28 h-auto object-contain drop-shadow-[0_12px_32px_rgba(28,199,244,0.35)]"
            />
            <div className="font-sans font-bold text-sm sm:text-base tracking-[0.26em] text-white uppercase">
              AXINIX <span className="text-[#E5C378]">TECHNOLOGIES</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default PagePreloader;
