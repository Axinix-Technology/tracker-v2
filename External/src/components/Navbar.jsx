import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sun, Moon, Menu, X, ArrowUp, Plus } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useTheme } from '../context/ThemeContext';

const NAV_LINKS = [
  { label: 'About', to: '/about' },
  { label: 'Solutions', to: '/solutions' },
  { label: 'Careers', to: '/careers' },
];

const HOME_DOCK_ITEMS = [
  { id: 'hero', label: 'Overview', to: '/#hero', hash: 'hero' },
  { id: 'proof', label: 'Results', to: '/#proof', hash: 'proof' },
  { id: 'problem', label: 'Problem', to: '/#problem', hash: 'problem' },
  { id: 'products', label: 'Solution', to: '/#products', hash: 'products' },
  { id: 'how-it-works', label: 'How It Works', to: '/#how-it-works', hash: 'how-it-works' },
  { id: 'faq', label: 'FAQs', to: '/#faq', hash: 'faq' },
  { id: 'contact', label: 'Contact', to: '/contact' },
];

const EASE_OUT = [0.22, 1, 0.36, 1];

/**
 * Navbar Header
 * - Home (`/`): Top minimal wordmark + sophisticated click-to-reveal origin-aware bottom dock
 *   that appears ONLY after the hero arrival choreography finishes (~920ms).
 * - Inner routes: Clean transparent theme-aware header.
 */
export function Navbar() {
  const { isDark, toggleTheme } = useTheme();
  const shouldReduceMotion = useReducedMotion();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(false);
  const [heroRevealed, setHeroRevealed] = useState(false);
  const [introBrandHidden, setIntroBrandHidden] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return !window.__axinixIntroDone;
  });
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [activeHomeSection, setActiveHomeSection] = useState('hero');
  const [pocEnvDark, setPocEnvDark] = useState(true);
  const dockRef = useRef(null);
  const location = useLocation();
  const isHome = location.pathname === '/';

  useEffect(() => {
    setMobileOpen(false);
    setDockExpanded(false);
  }, [location.pathname]);

  // Wait for Hero choreography completion (with safety fallback) before showing Home nav
  useEffect(() => {
    if (!isHome) {
      setHeroRevealed(true);
      return undefined;
    }
    if (shouldReduceMotion) {
      setHeroRevealed(true);
      return undefined;
    }
    setHeroRevealed(false);
    const onHeroRevealed = () => setHeroRevealed(true);
    window.addEventListener('axinix:hero-revealed', onHeroRevealed);
    const onIntroBrandReady = () => setIntroBrandHidden(false);
    window.addEventListener('axinix:intro-brand-ready', onIntroBrandReady);
    const fallback = window.setTimeout(() => setHeroRevealed(true), 1050);
    return () => {
      window.removeEventListener('axinix:hero-revealed', onHeroRevealed);
      window.removeEventListener('axinix:intro-brand-ready', onIntroBrandReady);
      window.clearTimeout(fallback);
    };
  }, [isHome, shouldReduceMotion]);

  // Track scroll section for the active indicator inside the bottom dock
  useEffect(() => {
    const onScroll = () => {
      setScrolledPastHero(window.scrollY > window.innerHeight * 0.52);

      if (location.pathname === '/') {
        const orderedIds = ['faq', 'how-it-works', 'products', 'problem', 'proof', 'hero'];
        const probeY = window.scrollY + window.innerHeight * 0.45;
        let matched = 'hero';
        for (const secId of orderedIds) {
          const el = document.getElementById(secId);
          if (el && probeY >= el.offsetTop) {
            matched = secId;
            break;
          }
        }
        setActiveHomeSection(matched);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [location.pathname]);

  useEffect(() => {
    if (!isHome) {
      setPocEnvDark(false);
      return undefined;
    }
    setPocEnvDark(true);
    const onPocEnv = (ev) => {
      if (typeof ev.detail?.isDarkEnv === 'boolean') {
        setPocEnvDark(ev.detail.isDarkEnv);
      }
    };
    window.addEventListener('axinix:poc-env', onPocEnv);
    return () => window.removeEventListener('axinix:poc-env', onPocEnv);
  }, [isHome]);

  // Close expanded bottom dock on Escape or outside click
  useEffect(() => {
    if (!dockExpanded && !mobileOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDockExpanded(false);
        setMobileOpen(false);
      }
    };
    const handleClickOutside = (e) => {
      if (dockRef.current && !dockRef.current.contains(e.target)) {
        setDockExpanded(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [dockExpanded, mobileOpen]);

  const handleHomeNavClick = (e, item) => {
    if (item.hash) {
      e.preventDefault();
      if (item.hash === 'hero') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        const target = document.getElementById(item.hash);
        if (target) target.scrollIntoView({ behavior: 'smooth' });
      }
      setActiveHomeSection(item.id);
    }
    setDockExpanded(false);
    setMobileOpen(false);
  };

  if (isHome) {
    const activeItem =
      HOME_DOCK_ITEMS.find((i) => i.id === activeHomeSection) || HOME_DOCK_ITEMS[0];

    return (
      <>
        {/* Top Masthead: Pure Typographic Wordmark — Appears After Hero Arrival */}
        <motion.header
          initial={shouldReduceMotion ? false : { opacity: 0, y: -8 }}
          animate={heroRevealed ? { opacity: 1, y: 0 } : { opacity: 0, y: -8 }}
          transition={{ duration: 0.34, ease: EASE_OUT }}
          className="absolute top-0 inset-x-0 z-40 pt-5 px-6 sm:px-10 lg:px-12 pointer-events-none"
        >
          <div className="flex items-center justify-between gap-4">
            <Link
              to="/"
              data-intro-navbar-brand="true"
              className={`pointer-events-auto inline-flex items-center gap-3 shrink-0 rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F] transition-opacity duration-300 ${
                introBrandHidden ? 'opacity-0' : 'opacity-100'
              }`}
              aria-label="AXINIX Home"
            >
              <img
                src="/axinix-emblem.svg"
                alt=""
                aria-hidden="true"
                width={38}
                height={27}
                className="w-[34px] sm:w-[38px] h-auto shrink-0"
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

        {/* Bottom Origin-Aware Click-to-Reveal Navigation Capsule (THE ONLY Glass Surface) */}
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
          {/* Origin-Aware Expanding Navigation Tray (expands upward from center-bottom trigger) */}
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
                className="pointer-events-auto mb-2.5 w-full max-w-[340px] sm:max-w-[560px] rounded-2xl bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] shadow-xl p-2"
              >
                <div className="flex flex-wrap items-center justify-center gap-1">
                  {HOME_DOCK_ITEMS.map((item) => {
                    const isActive = item.id === activeHomeSection;
                    return (
                      <Link
                        key={item.id}
                        role="menuitem"
                        to={item.to}
                        onClick={(e) => handleHomeNavClick(e, item)}
                        className={`relative flex items-center justify-center min-h-[42px] px-3.5 py-2 rounded-xl text-[12.5px] font-medium transition-colors whitespace-nowrap ${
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
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Compact Single Glass Trigger Capsule — Theme-Aware, Zero Unnecessary Glow */}
          <motion.button
            type="button"
            layout={!shouldReduceMotion}
            aria-expanded={dockExpanded}
            aria-label={dockExpanded ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setDockExpanded((prev) => !prev)}
            className="pointer-events-auto inline-flex items-center gap-3 min-h-[44px] pl-4 pr-3 py-2 rounded-full bg-[var(--surface-elevated)]/85 backdrop-blur-md border border-[var(--rule-hairline)] shadow-lg text-[var(--ink-primary)] hover:border-[var(--accent-primary)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
          >
            <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
            <span className="text-[12.5px] font-medium tracking-wide whitespace-nowrap">
              {dockExpanded ? 'Close' : activeItem.label}
            </span>
            <span className="h-4 w-px bg-[var(--rule-hairline)]" aria-hidden="true" />
            <motion.span
              animate={{ rotate: dockExpanded ? 45 : 0 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="flex items-center justify-center w-6 h-6 rounded-full bg-[var(--surface-subtle)] text-[var(--accent-primary)]"
            >
              <Plus size={14} strokeWidth={2.5} />
            </motion.span>
          </motion.button>
        </motion.div>
      </>
    );
  }

  const useLightText = isHome ? pocEnvDark : isDark;

  const linkClass = (isActive) =>
    `relative py-1 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F] rounded-sm after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[1.5px] after:w-full after:origin-left after:transition-transform after:duration-300 ${
      useLightText ? 'after:bg-white/90' : 'after:bg-slate-900'
    } ${
      isActive
        ? useLightText
          ? 'text-white after:scale-x-100'
          : 'text-slate-900 after:scale-x-100'
        : useLightText
        ? 'text-slate-300 hover:text-white after:scale-x-0 hover:after:scale-x-100'
        : 'text-slate-600 hover:text-slate-900 after:scale-x-0 hover:after:scale-x-100'
    }`;

  return (
    <header
      className={`sticky top-0 -mb-16 z-40 transition-colors duration-300 bg-transparent ${
        useLightText ? 'text-white' : 'text-slate-900'
      }`}
    >
      <div className="w-full px-[3vw]">
        <div className="flex items-center justify-between h-16 gap-6">
          {/* Left: The Logo + Wordmark */}
          <Link
            to="/"
            className="flex items-center gap-3 shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F]"
          >
            <img
              src="/axinix-emblem.svg"
              alt=""
              aria-hidden="true"
              width={36}
              height={25}
              className="w-[32px] sm:w-[36px] h-auto shrink-0"
            />
            <span
              className={`font-semibold text-[15px] sm:text-[17px] tracking-[0.24em] sm:tracking-[0.28em] uppercase ${
                useLightText ? 'text-white/95' : 'text-slate-900'
              }`}
              style={{ fontFamily: "'Cinzel', Georgia, serif", fontWeight: 600 }}
            >
              AXINIX
            </span>
          </Link>

          {/* Right: Navigation Links, Theme Toggle & Contact Us */}
          <div className="flex items-center gap-6">
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
              {NAV_LINKS.map((item) => {
                const isActive = location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
                return (
                  <Link key={item.to} to={item.to} className={linkClass(isActive)}>
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <Link
              to="/contact"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-wide bg-[#FF5A1F]/15 text-[#FF5A1F] hover:bg-[#FF5A1F] hover:text-[#06080B] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F]"
            >
              <span>Contact Us</span>
              <span aria-hidden="true">→</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className={`p-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F] ${
                useLightText ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
              aria-label="Toggle theme"
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className={`md:hidden p-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F] ${
                useLightText ? 'text-slate-200 hover:text-white' : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="md:hidden bg-[#06080B]/95 text-white px-4 py-4 space-y-2 border-t border-white/10"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
            {NAV_LINKS.map((item) => {
              const isActive = location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive ? 'text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              to="/contact"
              className="px-3 py-2.5 text-sm font-medium text-[#FF5A1F] border-t border-white/10 mt-2 pt-3"
            >
              Contact Us
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
