import React, { Suspense, useCallback, useEffect } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';

const REDUCED_PAGE_VARIANTS = {
  initial: { opacity: 0 },
  enter: { opacity: 1, transition: { duration: 0.15 } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

const PAGE_VARIANTS = {
  initial: {
    opacity: 0,
    y: 40,
  },
  enter: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
    },
  },
  exit: {
    opacity: 0,
    y: -24,
    transition: {
      duration: 0.25,
      ease: [0.4, 0, 1, 1],
    },
  },
};

/**
 * PageTransition: Route-level slide up + fade choreographer.
 * - Background stays fixed; only content layer animates (transform + opacity only).
 * - Outgoing: opacity 1->0, translateY 0->-24px, 250ms, ease-in.
 * - Incoming: opacity 0->1, translateY 40px->0, 450ms, cubic-bezier(0.22,1,0.36,1) after outgoing finishes.
 * - prefers-reduced-motion: 150ms fade only, no movement.
 * - Freezes the matched route element via useOutlet() so exiting pages don't swap or suspend mid-exit.
 * - Resets scroll on exit completion (before the new page mounts) and refreshes scroll listeners on enter.
 */
export function PageTransition({ children }) {
  const location = useLocation();
  const outlet = useOutlet();
  const shouldReduceMotion = useReducedMotion();

  const resetScroll = useCallback(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    if (location.pathname === '/') {
      resetScroll();
    }
  }, [location.pathname, resetScroll]);

  const handleEnterComplete = useCallback((definition) => {
    if (definition === 'enter') {
      window.dispatchEvent(new Event('scroll'));
    }
  }, []);

  const content = outlet ?? children;

  if (location.pathname === '/') {
    return <div key={location.pathname} className="w-full">{content}</div>;
  }

  const pageVariants = shouldReduceMotion ? REDUCED_PAGE_VARIANTS : PAGE_VARIANTS;

  return (
    <AnimatePresence mode="wait" initial={false} onExitComplete={resetScroll}>
      <motion.div
        key={location.pathname}
        variants={pageVariants}
        initial="initial"
        animate="enter"
        exit="exit"
        onAnimationComplete={handleEnterComplete}
        className="w-full"
      >
        <Suspense fallback={<div className="min-h-[60vh]" />}>
          {content}
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

export default PageTransition;
