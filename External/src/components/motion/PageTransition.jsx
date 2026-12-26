import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';

/**
 * PageTransition: Route-level slide up + fade choreographer.
 * - Background stays fixed; only content layer animates (transform + opacity only).
 * - Outgoing: opacity 1->0, translateY 0->-24px, 250ms, ease-in.
 * - Incoming: opacity 0->1, translateY 40px->0, 450ms, cubic-bezier(0.22,1,0.36,1) after outgoing finishes.
 * - prefers-reduced-motion: 150ms fade only, no movement.
 */
export function PageTransition({ children }) {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  if (location.pathname === '/') {
    return <div key={location.pathname} className="w-full">{children}</div>;
  }

  const pageVariants = shouldReduceMotion
    ? {
        initial: { opacity: 0 },
        enter: { opacity: 1, transition: { duration: 0.15 } },
        exit: { opacity: 0, transition: { duration: 0.15 } },
      }
    : {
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

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        variants={pageVariants}
        initial="initial"
        animate="enter"
        exit="exit"
        className="w-full"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export default PageTransition;
