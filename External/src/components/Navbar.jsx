import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sun, Moon, ArrowUp, Plus } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useTheme } from '../context/ThemeContext';

const NAV_LINKS = [
  { label: 'Solutions', to: '/solutions' },
  { label: 'Workhub', to: '/workhub' },
  { label: 'Products', to: '/products' },
  { label: 'Industries', to: '/industries' },
  { label: 'Services', to: '/services' },
  { label: 'About', to: '/about' },
  { label: 'Careers', to: '/careers' },
  { label: 'Contact', to: '/#cta', hash: 'cta' },
];

const EASE_OUT = [0.22, 1, 0.36, 1];

/**
 * Navbar
 * - Top: Sticky transparent logo-only masthead (no background bar, no border, no top buttons).
 * - Bottom: Origin-aware floating dock with page links and theme toggle across all routes.
 */
export function Navbar() {
  const { isDark, toggleTheme } = useTheme();
  const shouldReduceMotion = useReducedMotion();
  const [dockExpanded, setDockExpanded] = useState(false);
  const [heroRevealed, setHeroRevealed] = useState(false);
  const [introBrandHidden, setIntroBrandHidden] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return !window.__axinixIntroDone;
  });
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [scrolledPastTop, setScrolledPastTop] = useState(false);
  const dockRef = useRef(null);
  const location = useLocation();
  const isHome = location.pathname === '/';

  useEffect(() => {
    setDockExpanded(false);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname !== '/' || !location.hash) return undefined;
    const isReload =
      typeof performance !== 'undefined' &&
      performance.getEntriesByType?.('navigation')?.[0]?.type === 'reload';
    if (isReload) return undefined;

    const rawId = location.hash.replace('#', '').toLowerCase();
    const targetId = rawId === 'contact' ? 'cta' : rawId;

    const scrollToTarget = () => {
      const target = document.getElementById(targetId);
      if (target) target.scrollIntoView({ behavior: 'smooth' });
    };

    if (window.__axinixHeroIntroDone) {
      const timer = window.setTimeout(scrollToTarget, 60);
      return () => window.clearTimeout(timer);
    }

    const onIntroComplete = () => {
      window.requestAnimationFrame(scrollToTarget);
    };
    window.addEventListener('axinix:hero-intro-complete', onIntroComplete, { once: true });
    return () => window.removeEventListener('axinix:hero-intro-complete', onIntroComplete);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!isHome) {
      setHeroRevealed(true);
      setIntroBrandHidden(false);
      return undefined;
    }
    if (shouldReduceMotion || window.__axinixHeroIntroDone) {
      setHeroRevealed(true);
      setIntroBrandHidden(false);
      return undefined;
    }
    setHeroRevealed(false);
    setIntroBrandHidden(true);
    const onHeroRevealed = () => setHeroRevealed(true);
    window.addEventListener('axinix:hero-revealed', onHeroRevealed);
    const onIntroBrandReady = () => setIntroBrandHidden(false);
    window.addEventListener('axinix:intro-brand-ready', onIntroBrandReady);
    return () => {
      window.removeEventListener('axinix:hero-revealed', onHeroRevealed);
      window.removeEventListener('axinix:intro-brand-ready', onIntroBrandReady);
    };
  }, [isHome, shouldReduceMotion]);

  useEffect(() => {
    const onScroll = () => {
      setScrolledPastTop(window.scrollY > 40);
      setScrolledPastHero(window.scrollY > window.innerHeight * 0.52);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!dockExpanded) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDockExpanded(false);
      }
    };
    const handleClickOutside = (e) => {
      if (dockRef.current && !dockRef.current.contains(e.target)) {
        setDockExpanded(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handleClickOutside);
    };
  }, [dockExpanded]);

  return (
    <>
      {/* Top Sticky Logo-Only Masthead (Fades out on scroll so it never overlaps content) */}
      <motion.header
        initial={shouldReduceMotion ? false : { opacity: 0, y: -8 }}
        animate={
          heroRevealed
            ? { opacity: scrolledPastTop ? 0 : 1, y: scrolledPastTop ? -6 : 0 }
            : { opacity: 0, y: -8 }
        }
        transition={{ duration: 0.24, ease: EASE_OUT }}
        className={`${
          isHome ? 'fixed top-0 inset-x-0 pt-5' : 'sticky top-0 pt-4 pb-2'
        } z-40 px-6 sm:px-10 lg:px-12 pointer-events-none bg-transparent`}
      >
        <div className="flex items-center">
          <Link
            to="/"
            data-intro-navbar-brand={isHome ? 'true' : undefined}
            tabIndex={scrolledPastTop ? -1 : undefined}
            aria-hidden={scrolledPastTop ? 'true' : undefined}
            className={`${
              scrolledPastTop ? 'pointer-events-none' : 'pointer-events-auto'
            } inline-flex items-center gap-3 min-h-[44px] shrink-0 rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] transition-opacity duration-200 ${
              isHome && introBrandHidden ? 'opacity-0' : 'opacity-100'
            }`}
            aria-label="AXINIX Home"
          >
            <img
              src="/axinix-emblem.svg"
              alt=""
              aria-hidden="true"
              width={36}
              height={26}
              className="w-[32px] sm:w-[36px] h-auto shrink-0"
            />
            <span
              className="font-semibold text-[16px] sm:text-[18px] tracking-[0.26em] sm:tracking-[0.3em] text-[var(--ink-primary)] uppercase"
              style={{ fontFamily: "'Cinzel', Georgia, serif", fontWeight: 600 }}
            >
              AXINIX
            </span>
          </Link>
        </div>
      </motion.header>

      {/* Bottom Origin-Aware Click-to-Reveal Navigation Capsule */}
      <motion.div
        ref={dockRef}
        initial={shouldReduceMotion ? false : { opacity: 0, y: 20, scale: 0.92 }}
        animate={
          heroRevealed
            ? { opacity: 1, y: 0, scale: 1 }
            : { opacity: 0, y: 20, scale: 0.92 }
        }
        transition={{ duration: 0.36, ease: EASE_OUT }}
        className="fixed bottom-4 sm:bottom-6 inset-x-0 z-50 flex flex-col items-center px-4 pointer-events-none"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <AnimatePresence>
          {dockExpanded && (
            <motion.div
              key="origin-dock-tray"
              initial={
                shouldReduceMotion
                  ? false
                  : { opacity: 0, scale: 0.86, y: 12 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                shouldReduceMotion
                  ? undefined
                  : { opacity: 0, scale: 0.9, y: 10 }
              }
              transition={{ duration: 0.24, ease: EASE_OUT }}
              style={{ transformOrigin: 'center bottom' }}
              role="menu"
              aria-label="Site navigation"
              className="pointer-events-auto mb-2.5 w-full max-w-[360px] sm:max-w-[600px] rounded-2xl bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] shadow-xl p-2"
            >
              <div className="flex flex-wrap items-center justify-center gap-1">
                {NAV_LINKS.map((item) => {
                  const isActive =
                    !item.hash &&
                    (location.pathname === item.to ||
                      location.pathname.startsWith(`${item.to}/`));
                  return (
                    <Link
                      key={item.to}
                      role="menuitem"
                      to={item.to}
                      onClick={(e) => {
                        if (item.hash && isHome) {
                          e.preventDefault();
                          const target = document.getElementById(item.hash);
                          if (target) target.scrollIntoView({ behavior: 'smooth' });
                        }
                        setDockExpanded(false);
                      }}
                      className={`flex items-center justify-center min-h-[42px] px-3.5 py-2 rounded-xl text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast-ink)] font-semibold'
                          : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
                {scrolledPastHero && (
                  <button
                    type="button"
                    onClick={() => {
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                      setDockExpanded(false);
                    }}
                    className="flex items-center justify-center gap-1 min-h-[42px] px-3.5 py-2 rounded-xl text-[12.5px] font-medium text-[var(--accent-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Top</span>
                    <ArrowUp size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="inline-flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                >
                  {isDark ? <Sun size={14} /> : <Moon size={14} />}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Compact Single Trigger Capsule */}
        <button
          type="button"
          aria-expanded={dockExpanded}
          aria-label={dockExpanded ? 'Close navigation menu' : 'Open navigation menu'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setDockExpanded((prev) => !prev);
          }}
          className="pointer-events-auto touch-manipulation inline-flex items-center gap-3 min-h-[44px] pl-4 pr-3 py-2 rounded-full bg-[var(--surface-elevated)]/85 backdrop-blur-md border border-[var(--rule-hairline)] shadow-lg text-[var(--ink-primary)] hover:border-[var(--accent-primary)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
        >
          <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
          <span className="text-[12.5px] font-medium tracking-wide whitespace-nowrap">
            {dockExpanded ? 'Close' : 'Menu'}
          </span>
          <span className="h-4 w-px bg-[var(--rule-hairline)]" aria-hidden="true" />
          <motion.span
            animate={{ rotate: dockExpanded ? 45 : 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className="flex items-center justify-center w-6 h-6 rounded-full bg-[var(--surface-subtle)] text-[var(--accent-primary)]"
          >
            <Plus size={14} strokeWidth={2.5} />
          </motion.span>
        </button>
      </motion.div>
    </>
  );
}
