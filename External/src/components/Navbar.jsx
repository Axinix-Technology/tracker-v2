import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sun, Moon, Menu, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

const NAV_LINKS = [
  { label: 'About', to: '/about' },
  { label: 'Solutions', to: '/solutions' },
  { label: 'Careers', to: '/careers' },
];

/**
 * Navbar Header
 * Purely transparent over the Hero; left-aligned minimal navigation right beside
 * the brand mark, with subtle animated underlines and theme-aware text.
 */
export function Navbar() {
  const { isDark, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [pocEnvDark, setPocEnvDark] = useState(true);
  const location = useLocation();
  const isHome = location.pathname === '/';
  const isPoc = location.pathname === '/';

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => {
      setScrolledPastHero(window.scrollY > window.innerHeight * 0.72);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!isPoc) {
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
  }, [isPoc]);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  const useLightText = isPoc ? pocEnvDark : isDark || (isHome && !scrolledPastHero);

  const linkClass = (isActive) =>
    `relative py-1 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal rounded-sm after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[1.5px] after:w-full after:origin-left after:transition-transform after:duration-300 ${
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
      className={`sticky top-0 -mb-16 z-40 transition-colors duration-300 ${
        isPoc
          ? useLightText
            ? 'bg-[#061126]/75 backdrop-blur-md text-white border-b border-white/10'
            : 'bg-[#F8FAFC]/80 backdrop-blur-md text-slate-900 border-b border-slate-900/10'
          : `bg-transparent ${useLightText ? 'text-white' : 'text-slate-900'}`
      }`}
    >
      <div className="w-full px-[3vw]">
        <div className="flex items-center justify-between h-16 gap-6">
          {/* Left: Brand Logo & Name */}
          <Link
            to="/"
            className="flex items-center gap-2.5 group shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal"
          >
            <img
              src="/axinix-emblem-transparent.webp"
              alt="AXINIX Technologies"
              width={36}
              height={25}
              className="h-7 w-auto object-contain opacity-95 group-hover:opacity-100 transition-opacity"
            />
            <span
              className={`font-sans font-semibold text-sm tracking-wider ${
                useLightText ? 'text-white/95' : 'text-slate-900'
              }`}
            >
              AXINIX{' '}
              <span className={useLightText ? 'text-slate-300 font-normal' : 'text-slate-600 font-normal'}>
                TECHNOLOGIES
              </span>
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
              className={`hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-wide transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal ${
                useLightText
                  ? 'bg-[#E5C378]/15 text-[#E5C378] hover:bg-[#E5C378] hover:text-[#061126]'
                  : 'bg-[#0E77C6]/10 text-[#0E77C6] hover:bg-[#0E77C6] hover:text-white'
              }`}
            >
              <span>Contact Us</span>
              <span aria-hidden="true">→</span>
            </Link>

            {!isPoc && (
              <button
                type="button"
                onClick={toggleTheme}
                title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className={`p-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal ${
                  useLightText ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
                aria-label="Toggle theme"
              >
                {isDark ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className={`md:hidden p-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal ${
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
          className="md:hidden bg-[#061126]/95 backdrop-blur-md text-white px-4 py-4 space-y-2"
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
              className="px-3 py-2.5 text-sm font-medium text-white border-t border-white/10 mt-2 pt-3"
            >
              Contact Us
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
