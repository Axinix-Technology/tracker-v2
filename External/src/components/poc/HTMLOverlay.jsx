import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { ACT_RANGES, CAPABILITY_MODULES, EXPANSION_CLUSTERS } from './timelineEvaluator';

/**
 * Interactive HTML overlay synced via DOM refs (zero React re-renders per frame).
 */
export function HTMLOverlay({
  hudRefs,
  activeAct,
  onJumpToAct,
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between pt-20 pb-6 px-5 sm:px-10">
      {/* Top-right subtle Act progress rail (keyboard accessible) */}
      <div className="flex items-start justify-between gap-4">
        <div
          ref={hudRefs.scrollCueRef}
          className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.22em] text-slate-600 transition-opacity duration-300"
        >
          <span>Scroll to begin</span>
          <ArrowDown size={13} className="animate-bounce" />
        </div>

        <nav
          aria-label="Story acts"
          className="pointer-events-auto hidden md:flex items-center gap-1.5 rounded-full px-2.5 py-1.5 backdrop-blur-md border transition-colors duration-300 bg-white/70 border-slate-900/10 text-slate-800"
          ref={hudRefs.actRailRef}
        >
          {ACT_RANGES.map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => onJumpToAct(act)}
              aria-current={activeAct.id === act.id ? 'step' : undefined}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal ${
                activeAct.id === act.id
                  ? 'bg-royal text-white'
                  : 'hover:bg-slate-500/15'
              }`}
            >
              {act.number} · {act.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Act 03 Projected Capability Callout (single active callout for clarity) */}
      <div
        ref={hudRefs.capabilityTagRef}
        className="hidden sm:block absolute top-0 left-0 z-20 pointer-events-none opacity-0 transition-opacity duration-200 max-w-xs"
        style={{ willChange: 'transform, opacity' }}
      >
        <div className="rounded-lg border border-cyan/40 bg-[#061126]/88 backdrop-blur-md px-3.5 py-2.5 text-white shadow-lg">
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-cyan" ref={hudRefs.capTitleRef}>
            Capability
          </div>
          <p className="mt-0.5 text-xs text-slate-200 leading-relaxed" ref={hudRefs.capDetailRef}>
            Detail
          </p>
        </div>
      </div>

      {/* Optional dev-only camera telemetry (?debugCamera=1) */}
      <div
        ref={hudRefs.debugRef}
        className="hidden fixed top-20 left-6 z-30 rounded bg-black/80 px-3 py-1.5 font-mono text-[11px] text-cyan"
      />

      {/* Persistent Anchored Narrative Slab (morphs copy in-place across all 5 acts) */}
      <div className="w-full max-w-4xl mx-auto">
        <div
          ref={hudRefs.slabRef}
          className="pointer-events-auto rounded-xl border backdrop-blur-md px-5 py-4 sm:px-7 sm:py-5 transition-colors duration-300 bg-white/85 border-slate-900/10 text-slate-900 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              ref={hudRefs.actLabelRef}
              className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#0E77C6] font-semibold transition-colors duration-300"
            >
              {activeAct.number} · {activeAct.label}
            </span>
            <div className="w-28 h-1 rounded-full bg-slate-400/30 overflow-hidden">
              <div
                ref={hudRefs.progressFillRef}
                className="h-full bg-royal transition-[background-color] duration-300"
                style={{ width: '0%' }}
              />
            </div>
          </div>

          <h2 className="mt-1.5 font-serif text-xl sm:text-2xl md:text-[28px] font-semibold leading-tight tracking-tight">
            {activeAct.headline}
          </h2>
          <p className="mt-1 text-xs sm:text-sm opacity-85 max-w-2xl leading-relaxed">
            {activeAct.subline}
          </p>

          {/* Act 03 Mobile-friendly Capability Summary */}
          {activeAct.id === 'act-3' && (
            <div className="mt-3 pt-3 border-t border-current/10 flex flex-wrap gap-1.5">
              {CAPABILITY_MODULES.map((mod) => (
                <span
                  key={mod.id}
                  className="text-[11px] px-2.5 py-0.5 rounded-full border border-cyan/35 bg-cyan/10"
                >
                  {mod.title}
                </span>
              ))}
            </div>
          )}

          {/* Act 04 Named Expansion Clusters */}
          {activeAct.id === 'act-4' && (
            <div className="mt-3 pt-3 border-t border-current/10 flex flex-wrap gap-2">
              {EXPANSION_CLUSTERS.map((c) => (
                <span
                  key={c.id}
                  className="text-[11px] px-2.5 py-0.5 rounded-full border border-cyan/35 bg-cyan/10"
                >
                  {c.label}
                </span>
              ))}
            </div>
          )}

          {/* Act 05 Identity CTAs */}
          {activeAct.id === 'act-5' && (
            <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center gap-3">
              <Link
                to="/about"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E5C378] text-[#061126] text-xs font-semibold hover:bg-[#f0d391] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C378]"
              >
                <span>Explore Axinix</span>
                <ArrowRight size={14} />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-white/30 text-white text-xs font-semibold hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>Talk to Our Team</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Accessible static architectural fallback for `prefers-reduced-motion` and non-WebGL / prerender environments.
 */
export function StaticArchitecturalFallback({ reason }) {
  useEffect(() => {
    const syncNavContrast = () => {
      const heroEl = document.querySelector('[aria-labelledby="hero-heading"]');
      const heroBottom = heroEl ? heroEl.getBoundingClientRect().bottom : 0;
      const inDarkHero = heroBottom > 64;
      const pastLightActs = window.scrollY > (heroEl ? heroEl.offsetHeight : 0) + window.innerHeight * 0.45;
      window.dispatchEvent(
        new CustomEvent('axinix:poc-env', {
          detail: { isDarkEnv: inDarkHero || pastLightActs },
        })
      );
    };
    syncNavContrast();
    window.addEventListener('scroll', syncNavContrast, { passive: true });
    return () => window.removeEventListener('scroll', syncNavContrast);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#F8FAFC] via-[#DCE4EE] via-45% to-[#061126] pt-24 pb-20 px-5 sm:px-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="rounded-xl border border-slate-900/10 bg-white/90 p-6 sm:p-8 text-slate-900 shadow-sm">
          <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-royal font-semibold">
            Axinix Technologies · Architecture of Connected Technology
          </p>
          <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold tracking-tight">
            Technology built to solve real-world problems.
          </h2>
          <p className="mt-2 text-sm text-slate-600 max-w-2xl leading-relaxed">
            Technology is not a collection of products. It is an architecture of systems that work together to solve real problems.
          </p>
          {reason && (
            <p className="mt-3 text-xs font-mono text-slate-500">
              Interactive 3D view bypassed ({reason}). Showing static architectural summary.
            </p>
          )}
        </header>

        <ol className="space-y-4">
          {ACT_RANGES.map((act, idx) => {
            const isDarkCard = idx >= 2;
            return (
              <li
                key={act.id}
                className={`rounded-xl border p-6 transition-colors ${
                  isDarkCard
                    ? 'bg-[#0A1938]/90 border-white/15 text-white'
                    : 'bg-white/90 border-slate-900/10 text-slate-900'
                }`}
              >
                <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-cyan">
                  {act.number} · {act.label}
                </div>
                <h2 className="mt-1 font-serif text-xl font-semibold">{act.headline}</h2>
                <p className={`mt-1 text-sm ${isDarkCard ? 'text-slate-300' : 'text-slate-600'}`}>
                  {act.subline}
                </p>

                {act.id === 'act-3' && (
                  <div className="mt-4 grid sm:grid-cols-2 gap-2.5">
                    {CAPABILITY_MODULES.map((m) => (
                      <div key={m.id} className="rounded-lg border border-white/15 bg-white/5 p-3">
                        <div className="text-xs font-semibold text-white">{m.title}</div>
                        <div className="mt-0.5 text-xs text-slate-300">{m.detail}</div>
                      </div>
                    ))}
                  </div>
                )}

                {act.id === 'act-4' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {EXPANSION_CLUSTERS.map((c) => (
                      <span
                        key={c.id}
                        className="text-xs px-3 py-1 rounded-full border border-cyan/35 bg-cyan/10 text-cyan"
                      >
                        {c.label}
                      </span>
                    ))}
                  </div>
                )}

                {act.id === 'act-5' && (
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Link
                      to="/about"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E5C378] text-[#061126] text-xs font-semibold"
                    >
                      <span>Explore Axinix</span>
                      <ArrowRight size={14} />
                    </Link>
                    <Link
                      to="/contact"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-white/30 text-white text-xs font-semibold"
                    >
                      <span>Talk to Our Team</span>
                    </Link>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
