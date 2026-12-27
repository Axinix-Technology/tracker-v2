import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sun, Moon, Menu, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

const NAV_LINKS = [
  { label: 'Solutions', to: '/solutions' },
  { label: 'Workhub', to: '/workhub' },
  { label: 'Products', to: '/products' },
  { label: 'Industries', to: '/industries' },
  { label: 'Services', to: '/services' },
  { label: 'About', to: '/about' },
  { label: 'Careers', to: '/careers' },
];

/**
 * Unified Header Navigation
 * - Consistent across every route (including `/`).
 * - Sticky with 1px solid hairline border (zero negative-margin overlap).
 * - Mobile drawer reaches every subpage + Contact with >= 44px touch targets.
 */
export function Navbar() {
  const { isDark, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const linkClass = (isActive) =>
    `inline-flex items-center min-h-[44px] px-1.5 text-[13px] font-medium tracking-[0.01em] border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
      isActive
        ? 'border-[var(--accent-primary)] text-[var(--ink-primary)]'
        : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
    }`;

  return (
    <header className="sticky top-0 z-40 w-full bg-[var(--surface-canvas)]/95 backdrop-blur-sm border-b border-[var(--rule-hairline)] text-[var(--ink-primary)]">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Left: Brand Emblem + Cinzel Wordmark */}
          <Link
            to="/"
            className="inline-flex items-center gap-3 min-h-[44px] shrink-0 rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            aria-label="AXINIX Home"
          >
            <img
              src="/axinix-emblem.svg"
              alt=""
              aria-hidden="true"
              width={34}
              height={24}
              className="w-[30px] sm:w-[34px] h-auto shrink-0"
            />
            <span
              className="font-semibold text-[15px] sm:text-[17px] tracking-[0.24em] sm:tracking-[0.28em] text-[var(--ink-primary)] uppercase"
              style={{ fontFamily: "'Cinzel', Georgia, serif", fontWeight: 600 }}
            >
              AXINIX
            </span>
          </Link>

          {/* Center/Right: Desktop Navigation + Theme Toggle + Primary CTA */}
          <div className="flex items-center gap-3 lg:gap-5">
            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-4">
              {NAV_LINKS.map((item) => {
                const isActive =
                  location.pathname === item.to ||
                  location.pathname.startsWith(`${item.to}/`);
                return (
                  <Link key={item.to} to={item.to} className={linkClass(isActive)}>
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <Link
              to="/contact"
              className="hidden sm:inline-flex items-center justify-center min-h-[38px] px-4 py-1.5 rounded-[4px] text-xs font-semibold tracking-wide bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-contrast-ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            >
              Contact
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[4px] border border-[var(--rule-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--ink-primary)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="lg:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[4px] border border-[var(--rule-hairline)] text-[var(--ink-primary)] hover:border-[var(--accent-primary)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Navigation Drawer */}
      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="lg:hidden bg-[var(--surface-canvas)] text-[var(--ink-primary)] px-4 py-3 border-t border-[var(--rule-hairline)]"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col divide-y divide-[var(--rule-hairline)]">
            {NAV_LINKS.map((item) => {
              const isActive =
                location.pathname === item.to ||
                location.pathname.startsWith(`${item.to}/`);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center justify-between min-h-[44px] px-2 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'text-[var(--accent-primary)] font-semibold'
                      : 'text-[var(--ink-primary)] hover:text-[var(--accent-primary)]'
                  }`}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <div className="pt-3 pb-1">
              <Link
                to="/contact"
                className="flex items-center justify-center w-full min-h-[44px] px-4 py-2.5 rounded-[4px] text-sm font-semibold bg-[var(--accent-primary)] text-[var(--accent-contrast-ink)]"
              >
                Contact
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
