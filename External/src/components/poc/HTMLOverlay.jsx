import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { ACT_RANGES, CAPABILITY_MODULES, EXPANSION_CLUSTERS, FOUNDATION_NODES } from './timelineEvaluator';
import { STORIES } from './stories/storyRegistry';
import { IndustryWorkflowDiagram } from '../IndustryWorkflowDiagram';

/**
 * Interactive HTML overlay synced via DOM refs (zero React re-renders per frame).
 */
export function HTMLOverlay({
  hudRefs,
  activeStory,
  activeAct,
  storyToast,
  onJumpToAct,
  onJumpToStory,
}) {
  const scenes = activeStory ? activeStory.scenes : ACT_RANGES;
  const isFinalScene = scenes.length > 0 && activeAct.id === scenes[scenes.length - 1].id;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between pt-16 pb-4 px-3.5 sm:pt-20 sm:pb-6 sm:px-10">
      {/* Top bar: Story Switcher Pills + Dynamic Scene Rail */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <div
            ref={hudRefs.scrollCueRef}
            className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.22em] text-slate-600 transition-opacity duration-300"
          >
            <span>Scroll to begin</span>
            <ArrowDown size={13} className="animate-bounce" />
          </div>

          <div
            ref={hudRefs.storyRailRef}
            role="tablist"
            aria-label="Project stories"
            className="pointer-events-auto inline-flex flex-wrap items-center gap-1 rounded-full px-2 py-1.5 backdrop-blur-md border transition-colors duration-300 bg-white/75 border-slate-900/10 text-slate-800 shadow-sm"
          >
            {STORIES.map((story) => {
              const isCur = activeStory && story.id === activeStory.id;
              return (
                <button
                  key={story.id}
                  type="button"
                  role="tab"
                  aria-selected={isCur}
                  onClick={() => onJumpToStory && onJumpToStory(story)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal ${
                    isCur ? 'text-slate-950 font-semibold shadow-sm' : 'hover:bg-slate-500/15'
                  }`}
                  style={isCur ? { backgroundColor: story.accentHex } : undefined}
                >
                  {story.number} · {story.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <nav
          aria-label="Story acts"
          className="pointer-events-auto hidden lg:flex items-center gap-1 rounded-full px-2.5 py-1.5 backdrop-blur-md border transition-colors duration-300 bg-white/70 border-slate-900/10 text-slate-800"
          ref={hudRefs.actRailRef}
        >
          {scenes.map((act) => (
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

      {/* Story-Change Notification Banner */}
      <div
        className={`pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-30 transition-all duration-500 max-w-md w-[90%] ${
          storyToast ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-3'
        }`}
        aria-live="polite"
      >
        {storyToast && (
          <div
            className="rounded-xl border backdrop-blur-xl px-5 py-3.5 shadow-2xl text-center bg-[#061126]/90 text-white"
            style={{
              borderColor: storyToast.accentHex,
              boxShadow: `0 12px 36px -10px ${storyToast.accentHex}66`,
            }}
          >
            <div
              className="text-[10px] font-mono uppercase tracking-[0.22em] font-semibold"
              style={{ color: storyToast.accentHex }}
            >
              Now Entering · Story {storyToast.number} of 0{STORIES.length}
            </div>
            <div className="mt-1 text-base sm:text-lg font-serif font-semibold tracking-tight">
              {storyToast.fullName}
            </div>
            <div className="mt-0.5 text-xs text-slate-300">{storyToast.hook}</div>
          </div>
        )}
      </div>

      {/* Act 01 Projected Foundation Micro-Tags */}
      <div aria-hidden="true" className="hidden sm:block pointer-events-none">
        {FOUNDATION_NODES.map((node, idx) => (
          <div
            key={node.id}
            ref={(el) => {
              if (hudRefs.foundationTagRefs) {
                hudRefs.foundationTagRefs.current[idx] = el;
              }
            }}
            className={`absolute top-0 left-0 z-20 inline-flex items-center gap-1.5 rounded-full border backdrop-blur-md px-3 py-1 shadow-sm opacity-0 ${
              node.isCore
                ? 'border-[#1CC7F4]/60 bg-[#0B1A36]/92 text-white shadow-md'
                : 'border-slate-900/15 bg-white/90 text-slate-900'
            }`}
            style={{ willChange: 'transform, opacity' }}
          >
            <span
              className={`text-[10px] font-mono uppercase tracking-[0.16em] font-semibold ${
                node.isCore ? 'text-[#1CC7F4]' : 'text-[#0E77C6]'
              }`}
            >
              {node.tag}
            </span>
            <span className="text-xs font-medium whitespace-nowrap">{node.label}</span>
          </div>
        ))}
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

      {/* Multi-Story Projected Entity Micro-Tags (up to 6 simultaneously, mobile + desktop) */}
      <div aria-hidden="true" className="pointer-events-none">
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div
            key={idx}
            ref={(el) => {
              if (hudRefs.entityTagRefs) {
                hudRefs.entityTagRefs.current[idx] = el;
              }
            }}
            className="absolute top-0 left-0 z-20 inline-flex items-center gap-1 sm:gap-1.5 rounded-full border border-white/25 bg-[#061126]/88 text-white backdrop-blur-md px-2 py-0.5 sm:px-3 sm:py-1 shadow-md opacity-0"
            style={{ willChange: 'transform, opacity' }}
          >
            <span
              data-role="tag"
              className="text-[9px] sm:text-[10px] font-mono uppercase tracking-[0.14em] font-semibold"
              style={{ color: activeStory ? activeStory.accentHex : '#1CC7F4' }}
            />
            <span data-role="label" className="text-[10px] sm:text-xs font-medium whitespace-nowrap" />
          </div>
        ))}
      </div>

      {/* Brief 3D Point-Out Callout (1-1.5s contextual popup, mobile + desktop) */}
      <div
        ref={hudRefs.pointOutRef}
        className="absolute top-0 left-0 z-25 pointer-events-none opacity-0 transition-opacity duration-150 max-w-[220px] sm:max-w-xs"
        style={{ willChange: 'transform, opacity' }}
      >
        <div className="flex items-start gap-2">
          <span
            ref={hudRefs.pointOutDotRef}
            className="mt-2 w-2.5 h-2.5 rounded-full shrink-0 ring-4 ring-white/20"
            style={{ backgroundColor: activeStory ? activeStory.accentHex : '#1CC7F4' }}
          />
          <div
            className="rounded-lg border bg-[#061126]/92 backdrop-blur-md px-3.5 py-2.5 text-white shadow-xl"
            style={{ borderColor: activeStory ? `${activeStory.accentHex}88` : 'rgba(28,199,244,0.45)' }}
          >
            <div
              className="text-[10px] font-mono uppercase tracking-[0.2em] font-semibold"
              style={{ color: activeStory ? activeStory.accentHex : '#1CC7F4' }}
              ref={hudRefs.pointOutTitleRef}
            >
              Highlight
            </div>
            <p className="mt-0.5 text-xs text-slate-200 leading-relaxed" ref={hudRefs.pointOutDetailRef}>
              Detail
            </p>
          </div>
        </div>
      </div>

      {/* Optional dev-only camera telemetry (?debugCamera=1) */}
      <div
        ref={hudRefs.debugRef}
        className="hidden fixed top-20 left-6 z-30 rounded bg-black/80 px-3 py-1.5 font-mono text-[11px] text-cyan"
      />

      {/* Centered Concept-Switch Chapter Card (shown during transition bridges between concepts) */}
      <div
        ref={hudRefs.transitionCardRef}
        className="pointer-events-none fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-[90%] max-w-lg rounded-2xl border border-white/20 bg-[#061126]/92 backdrop-blur-xl px-6 py-5 text-center text-white shadow-2xl transition-opacity duration-200"
        style={{ opacity: 0 }}
        aria-hidden="true"
      >
        <div
          ref={hudRefs.transitionEyebrowRef}
          className="text-[11px] font-mono uppercase tracking-[0.24em] font-semibold text-[#1CC7F4]"
        />
        <div
          ref={hudRefs.transitionTitleRef}
          className="mt-1.5 font-serif text-xl sm:text-2xl font-semibold tracking-tight text-white"
        />
        <div
          ref={hudRefs.transitionSubRef}
          className="mt-1 text-xs sm:text-sm text-slate-300"
        />
      </div>

      {/* Persistent Anchored Narrative Slab (morphs copy in-place across all 5 acts) */}
      <div className="w-full max-w-4xl mx-auto">
        <div
          ref={hudRefs.slabRef}
          className="pointer-events-auto rounded-xl border backdrop-blur-md px-4 py-3 sm:px-7 sm:py-5 transition-colors duration-300 bg-white/85 border-slate-900/10 text-slate-900 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {activeStory && (
                <span
                  className="text-[10px] font-mono uppercase tracking-[0.18em] px-2 py-0.5 rounded font-semibold"
                  style={{
                    backgroundColor: `${activeStory.accentHex}22`,
                    color: activeStory.accentHex,
                  }}
                >
                  Story {activeStory.number} · {activeStory.shortLabel}
                </span>
              )}
              <span
                ref={hudRefs.actLabelRef}
                className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#0E77C6] font-semibold transition-colors duration-300"
              >
                {activeAct.number} · {activeAct.label}
              </span>
            </div>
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

          {/* Compact Industry Workflow Diagram */}
          <IndustryWorkflowDiagram
            industryId={activeStory?.industryId || 'workhub'}
            variant="compact"
            dark={true}
            className="mt-3 hidden md:block"
          />

          {/* Act 01 Foundation Modules Summary */}
          {activeAct.id === 'act-1' && (
            <div className="mt-3 pt-3 border-t border-current/10 flex flex-wrap gap-1.5">
              {FOUNDATION_NODES.map((node) => (
                <span
                  key={node.id}
                  className={`text-[11px] px-2.5 py-0.5 rounded-full border ${
                    node.isCore
                      ? 'border-[#0E77C6]/45 bg-[#0E77C6]/12 font-semibold'
                      : 'border-slate-900/15 bg-slate-900/5'
                  }`}
                >
                  {node.label}
                </span>
              ))}
            </div>
          )}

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

          {/* Final Scene Story CTAs */}
          {isFinalScene && activeStory && (
            <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center gap-3">
              <Link
                to={activeStory.ctaPrimary.to}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[#061126] text-xs font-semibold hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2"
                style={{ backgroundColor: activeStory.accentHex }}
              >
                <span>{activeStory.ctaPrimary.label}</span>
                <ArrowRight size={14} />
              </Link>
              <Link
                to={activeStory.ctaSecondary.to}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-white/30 text-white text-xs font-semibold hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>{activeStory.ctaSecondary.label}</span>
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

        {STORIES.map((story) => (
          <section key={story.id} className="space-y-4 pt-4">
            <div className="flex items-center gap-2">
              <span
                className="text-xs font-mono uppercase tracking-[0.2em] px-2.5 py-1 rounded-full font-semibold"
                style={{ backgroundColor: `${story.accentHex}22`, color: story.accentHex }}
              >
                Story {story.number} · {story.fullName}
              </span>
            </div>
            <IndustryWorkflowDiagram
              industryId={story.industryId}
              variant="full"
              dark={true}
            />
            <ol className="space-y-4">
              {story.scenes.map((act, idx) => {
                const isDarkCard = story.id !== 'workhub' || idx >= 2;
                return (
                  <li
                    key={act.id}
                    className={`rounded-xl border p-6 transition-colors ${
                      isDarkCard
                        ? 'bg-[#0A1938]/90 border-white/15 text-white'
                        : 'bg-white/90 border-slate-900/10 text-slate-900'
                    }`}
                  >
                    <div className="text-[11px] font-mono uppercase tracking-[0.2em]" style={{ color: story.accentHex }}>
                      {act.number} · {act.label}
                    </div>
                    <h2 className="mt-1 font-serif text-xl font-semibold">{act.headline}</h2>
                    <p className={`mt-1 text-sm ${isDarkCard ? 'text-slate-300' : 'text-slate-600'}`}>
                      {act.subline}
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
