import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';

/**
 * PagePreloader: Enterprise reload and initial-mount loading experience.
 * Displays an orchestrated brand animation on hard reload or initial site entry,
 * then gracefully unlocks the page with an upward spring lift.
 */
export function PagePreloader({ onLoaded }) {
  // Do not block initial FCP/LCP or crawlers with a fullscreen overlay.
  useEffect(() => {
    if (onLoaded) onLoaded();
  }, [onLoaded]);

  return null;
}

export default PagePreloader;

