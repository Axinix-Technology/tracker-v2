import React from 'react';
import { Link } from 'react-router-dom';
import { SOLUTIONS, INDUSTRIES, SERVICES } from '../api/data';
import { useSettings } from '../context/SettingsContext';

export function Footer() {
  const { settings } = useSettings();

  return (
    <footer className="bg-transparent text-[var(--ink-secondary)] text-xs pt-14 pb-24 transition-colors relative overflow-hidden">
      <div className="w-full px-[4vw] relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 lg:gap-10 pb-12 border-b border-[var(--rule-hairline)]">
          {/* Brand Info */}
          <div className="lg:col-span-2 space-y-4">
            <Link to="/" className="inline-block">
              <span
                className="font-semibold text-base tracking-[0.26em] text-[var(--ink-primary)] uppercase"
                style={{ fontFamily: "'Cinzel', Georgia, serif", fontWeight: 600 }}
              >
                AXINIX
              </span>
            </Link>
            <p className="text-pretty text-sm text-[var(--ink-secondary)] max-w-sm leading-relaxed">
              ERP software, modular Workhub operations platform, POS billing, and custom web &amp; mobile applications built for growing&nbsp;businesses.
            </p>
            <div className="pt-2 flex items-center gap-3">
              {settings.fb && (
                <a href={settings.fb} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent-primary)] transition-colors">
                  Facebook
                </a>
              )}
              {settings.ig && (
                <a href={settings.ig} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent-primary)] transition-colors">
                  Instagram
                </a>
              )}
              {settings.li && (
                <a href={settings.li} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent-primary)] transition-colors">
                  LinkedIn
                </a>
              )}
              {settings.yt && (
                <a href={settings.yt} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent-primary)] transition-colors">
                  YouTube
                </a>
              )}
            </div>
            <p className="text-xs text-[var(--ink-secondary)] pt-1">
              Direct Contact: {settings.phone} · {settings.email}
            </p>
          </div>

          {/* Solutions Column */}
          <div>
            <h3 className="font-sans font-semibold text-[var(--ink-primary)] text-sm uppercase tracking-wider mb-3">
              Solutions
            </h3>
            <ul className="space-y-2">
              {SOLUTIONS.slice(0, 5).map(s => (
                <li key={s.id}>
                  <Link to={`/solutions/${s.id}`} className="hover:text-[var(--accent-primary)] transition-colors">
                    {s.title}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/solutions" className="text-[var(--accent-primary)] hover:underline font-medium">
                  View all solutions →
                </Link>
              </li>
            </ul>
          </div>

          {/* Industries & Services Column */}
          <div>
            <h3 className="font-sans font-semibold text-[var(--ink-primary)] text-sm uppercase tracking-wider mb-3">
              Industries & Services
            </h3>
            <ul className="space-y-2">
              {INDUSTRIES.slice(0, 3).map(i => (
                <li key={i.id}>
                  <Link to={`/industries/${i.id}`} className="hover:text-[var(--accent-primary)] transition-colors">
                    {i.name}
                  </Link>
                </li>
              ))}
              {SERVICES.slice(0, 2).map(srv => (
                <li key={srv.id}>
                  <Link to={`/services/${srv.id}`} className="hover:text-[var(--accent-primary)] transition-colors">
                    {srv.title}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/industries" className="text-[var(--accent-primary)] hover:underline font-medium">
                  All Industries & Services →
                </Link>
              </li>
            </ul>
          </div>

          {/* Company Column */}
          <div>
            <h3 className="font-sans font-semibold text-[var(--ink-primary)] text-sm uppercase tracking-wider mb-3">
              Company
            </h3>
            <ul className="space-y-2">
              <li>
                <Link to="/about" className="hover:text-[var(--accent-primary)] transition-colors">
                  About AXINIX
                </Link>
              </li>
              <li>
                <Link to="/workhub" className="hover:text-[var(--accent-primary)] transition-colors">
                  Workhub Platform
                </Link>
              </li>
              <li>
                <Link to="/products" className="hover:text-[var(--accent-primary)] transition-colors">
                  Products Catalog
                </Link>
              </li>
              <li>
                <Link to="/careers" className="hover:text-[var(--accent-primary)] transition-colors flex items-center gap-1.5">
                  <span>Careers</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] font-bold">
                    Hiring
                  </span>
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[var(--accent-primary)] transition-colors">
                  Contact Our Team
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--ink-secondary)]">
          <p>© {new Date().getFullYear()} AXINIX TECHNOLOGIES. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link to="/help-policies/privacy-policy" className="hover:text-[var(--accent-primary)] transition-colors">
              Privacy Policy
            </Link>
            <Link to="/help-policies/terms" className="hover:text-[var(--accent-primary)] transition-colors">
              Terms of Service
            </Link>
            <Link to="/help-policies/cookie-policy" className="hover:text-[var(--accent-primary)] transition-colors">
              Cookie Policy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
