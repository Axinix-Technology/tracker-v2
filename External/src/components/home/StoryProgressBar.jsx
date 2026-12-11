import React from 'react';
import { motion, useScroll, useSpring, useReducedMotion } from 'motion/react';

/**
 * StoryProgressBar
 * Thin editorial reading-progress line pinned at the top of the viewport.
 * Gives continuous scroll-motion feedback across the 6-beat homepage story.
 */
export function StoryProgressBar() {
  const shouldReduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  if (shouldReduceMotion) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX, transformOrigin: '0% 50%' }}
      className="fixed top-16 left-0 right-0 h-[2px] bg-gradient-to-r from-[#1CC7F4] via-[#0E77C6] to-[#E5C378] z-40 pointer-events-none"
    />
  );
}
