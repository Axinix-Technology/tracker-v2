import React, { useRef, useEffect, useLayoutEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Phone } from 'lucide-react';
import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
} from 'motion/react';
import { HERO_EDITORIAL, SOCIAL_PROOF_RESULTS } from '../../data/homepageData';
import { SlideUpSection } from '../motion';

const EASE_OUT = [0.22, 1, 0.36, 1];
const BEHIND_CHARS1 = Array.from(HERO_EDITORIAL.behindWord1);
const BEHIND_CHARS2 = Array.from(HERO_EDITORIAL.behindWord2);

function splitWordsWithTiming(text, startMs, stepMs, seedOffset) {
  const words = text.trim().split(/\s+/);
  return words.map((word, idx) => {
    const seed = idx + seedOffset + 1;
    const r1 = ((seed * 9301 + 49297) % 233280) / 233280;
    const r2 = ((seed * 4391 + 17389) % 233280) / 233280;
    const r3 = ((seed * 7919 + 104729) % 233280) / 233280;
    return {
      word,
      delayMs: startMs + idx * stepMs,
      dx: `${Math.round((r1 - 0.5) * 240)}px`,
      dy: `${Math.round((r2 - 0.5) * 160)}px`,
      rot: `${Math.round((r3 - 0.5) * 40)}deg`,
    };
  });
}

const LINE1_WORDS = splitWordsWithTiming(HERO_EDITORIAL.scriptAccent, 0, 60, 0);
const LINE2_WORDS = splitWordsWithTiming(HERO_EDITORIAL.headline, 240, 60, 10);
const LINE3_WORDS = splitWordsWithTiming(HERO_EDITORIAL.subcopy, 540, 20, 30);

function WordAssemblyText({ text, words, active, reducedMotion }) {
  if (reducedMotion) return text;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((item, idx) => (
          <React.Fragment key={`${item.word}-${idx}`}>
            <span
              className={active ? 'axinix-hero-word inline-block' : 'inline-block opacity-0'}
              style={
                active
                  ? {
                    '--wx': item.dx,
                    '--wy': item.dy,
                    '--wrot': item.rot,
                    animationDelay: `${item.delayMs}ms`,
                  }
                  : undefined
              }
            >
              {item.word}
            </span>
            {idx < words.length - 1 ? ' ' : null}
          </React.Fragment>
        ))}
      </span>
    </>
  );
}

/**
 * HeroDecisionsSection — Unified Monolithic Hero + Production Results Narrative
 * - Single seamless chapter flowing from the opening promise directly into real production proof.
 * - Theme-aware semantic tokens throughout (zero hardcoded palette leaks, zero unnecessary glows).
 * - Orange neon (`--accent-script`) is reserved strictly for the large, lightweight sans script;
 *   all controls and structural accents use the contrasting `--accent-primary` (cyan/cerulean).
 */
export function HeroDecisionsSection() {
  const shouldReduceMotion = useReducedMotion();
  const heroRef = useRef(null);
  const headlineWrapRef = useRef(null);
  const line2Ref = useRef(null);
  const [mobileBuildingHeight, setMobileBuildingHeight] = useState(null);
  const [heroStage, setHeroStage] = useState(() => {
    if (typeof window === 'undefined') return 'done';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'done';
    if (window.__axinixHeroIntroDone) return 'done';
    return 'hidden';
  });

  const showBuilding = heroStage !== 'hidden';
  const showHeadline1 =
    heroStage === 'headline1' ||
    heroStage === 'headline2' ||
    heroStage === 'chrome' ||
    heroStage === 'done';
  const showHeadline2 =
    heroStage === 'headline2' || heroStage === 'chrome' || heroStage === 'done';
  const showChrome = heroStage === 'chrome' || heroStage === 'done';
  const isHeroDone = heroStage === 'done';

  // Lock scrolling until the entire hero intro sequence finishes, then unlock at top & refresh triggers
  useEffect(() => {
    if (shouldReduceMotion) {
      setHeroStage('done');
      window.__axinixHeroIntroDone = true;
      window.dispatchEvent(new CustomEvent('axinix:hero-revealed'));
      window.dispatchEvent(new CustomEvent('axinix:intro-brand-ready'));
      window.dispatchEvent(new CustomEvent('axinix:hero-intro-complete'));
      return undefined;
    }

    const html = document.documentElement;
    const body = document.body;
    const isReload =
      typeof performance !== 'undefined' &&
      performance.getEntriesByType?.('navigation')?.[0]?.type === 'reload';

    const lockScroll = () => {
      html.style.overflow = 'hidden';
      body.style.overflow = 'hidden';
      body.style.touchAction = 'none';
      if (!window.location.hash || isReload) {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
    };

    if (!isHeroDone) {
      lockScroll();
      window.addEventListener('axinix:intro-complete', lockScroll);
      return () => {
        window.removeEventListener('axinix:intro-complete', lockScroll);
      };
    }

    html.style.overflow = '';
    body.style.overflow = '';
    body.style.touchAction = '';
    if (!window.location.hash || isReload) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('scroll'));
    return undefined;
  }, [isHeroDone, shouldReduceMotion]);

  // Orchestrate the ~2.5s hero intro strictly after the loader's words finish scattering
  useEffect(() => {
    if (shouldReduceMotion || window.__axinixHeroIntroDone) {
      setHeroStage('done');
      window.__axinixHeroIntroDone = true;
      window.dispatchEvent(new CustomEvent('axinix:hero-revealed'));
      window.dispatchEvent(new CustomEvent('axinix:intro-brand-ready'));
      window.dispatchEvent(new CustomEvent('axinix:hero-intro-complete'));
      return undefined;
    }

    const timers = [];
    let started = false;

    const startSequence = () => {
      if (started) return;
      started = true;

      // 1. Plain off-white background for 60ms, then 1.2s building rise (no bounce)
      timers.push(window.setTimeout(() => setHeroStage('building'), 60));
      // 2. After building settles (~1260ms), fade up LESS GUESSING, then CLEARER DECISION
      timers.push(window.setTimeout(() => setHeroStage('headline1'), 1260));
      timers.push(window.setTimeout(() => setHeroStage('headline2'), 1480));
      // 3. Logo, corner labels, card, buttons & menu fade in together
      timers.push(
        window.setTimeout(() => {
          setHeroStage('chrome');
          window.dispatchEvent(new CustomEvent('axinix:hero-revealed'));
          window.dispatchEvent(new CustomEvent('axinix:intro-brand-ready'));
        }, 1920)
      );
      // 4. Intro complete (~2.45s total): unlock scroll, enable float + scroll drag
      timers.push(
        window.setTimeout(() => {
          setHeroStage('done');
          window.__axinixHeroIntroDone = true;
          window.dispatchEvent(new CustomEvent('axinix:hero-intro-complete'));
        }, 2450)
      );
    };

    if (window.__axinixIntroDone) {
      startSequence();
    } else {
      window.addEventListener('axinix:intro-complete', startSequence, { once: true });
    }

    return () => {
      window.removeEventListener('axinix:intro-complete', startSequence);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [shouldReduceMotion]);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const wordY = useTransform(scrollYProgress, [0, 1], ['0%', '26%']);
  const wordOpacity = useTransform(scrollYProgress, [0, 0.72], [1, 0.16]);
  const subjectScale = useTransform(scrollYProgress, [0, 1], [1, 1.035]);
  const heroBlur = useTransform(scrollYProgress, [0, 0.55, 1], ['blur(0px)', 'blur(10px)', 'blur(20px)']);

  // Position the building tip relative to the second headline line on mobile/tablet (< 1280px),
  // keeping the bottom flush with the hero so there is no gap or hard edge.
  useLayoutEffect(() => {
    const BUILDING_VISIBLE_RATIO = 0.6997; // Tip sits at 30.03% from top of hero-angular-building-Photoroom.png
    const updatePosition = () => {
      if (typeof window === 'undefined') return;
      if (window.innerWidth >= 1280) {
        setMobileBuildingHeight(null);
        return;
      }
      const heroEl = heroRef.current;
      const wrapEl = headlineWrapRef.current;
      const line2El = line2Ref.current;
      if (!heroEl || !wrapEl || !line2El) return;

      const heroHeight = heroEl.clientHeight;
      const line2Top = wrapEl.offsetTop + line2El.offsetTop;
      const tipOffset = Math.round(line2El.offsetHeight * 0.08);
      const tipY = line2Top + tipOffset;
      const neededHeight = Math.max(
        heroHeight,
        Math.round((heroHeight - tipY) / BUILDING_VISIBLE_RATIO)
      );
      setMobileBuildingHeight(neededHeight);
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    return () => window.removeEventListener('resize', updatePosition);
  }, []);

  const scrollToProblem = () => {
    const el = document.getElementById('problem') || document.getElementById('proof') || document.getElementById('products');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section
      id="hero"
      aria-labelledby="hero-primary-heading"
      className="sticky top-0 z-0 w-full bg-transparent text-[var(--ink-primary)] overflow-x-clip"
    >
      <style>{`
        @keyframes axinixWordFlyIn {
          0% {
            opacity: 0;
            transform: translate3d(var(--wx), var(--wy), 0) rotate(var(--wrot)) scale(0.6);
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0) rotate(0deg) scale(1);
          }
        }
        .axinix-hero-word {
          opacity: 0;
          animation: axinixWordFlyIn 600ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @keyframes axinixSubtleFloat {
          0%, 100% { transform: translate3d(0, 0, 0); }
          50% { transform: translate3d(0, -6px, 0); }
        }
        @keyframes axinixBuildingRise {
          0% { transform: translate3d(0, 100%, 0); opacity: 0.2; }
          100% { transform: translate3d(0, 0, 0); opacity: 1; }
        }
        @keyframes axinixTypeChar {
          0% { opacity: 0; transform: translateY(8px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes axinixMetallicSweep {
          0% { background-position: -120% 0; }
          100% { background-position: 220% 0; }
        }
        .axinix-float {
          animation: axinixSubtleFloat 7s ease-in-out infinite;
        }
        .axinix-metallic-sweep {
          background-image: linear-gradient(
            110deg,
            transparent 25%,
            rgba(255, 255, 255, 0.35) 48%,
            transparent 70%
          );
          background-size: 200% 100%;
          animation: axinixMetallicSweep 6.5s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .axinix-hero-word, .axinix-building-rise, .axinix-type-char, .axinix-float, .axinix-metallic-sweep {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
        }
      `}</style>
      {/* PART 1: Full-Screen Architectural Hero over LiquidShaderBackground (progressively blurs on scroll) */}
      <motion.div
        ref={heroRef}
        style={shouldReduceMotion || !isHeroDone ? undefined : { filter: heroBlur }}
        className="relative w-full min-h-[100svh] bg-transparent text-[var(--ink-primary)] overflow-hidden flex flex-col justify-between will-change-[filter]"
      >
        {/* Pinned Corner Specs (Theme-aware tokens) */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={showChrome ? { opacity: 1 } : { opacity: 0 }}
          transition={{ duration: 0.45, ease: EASE_OUT }}
          className="relative z-30 w-full px-6 sm:px-10 lg:px-12 pt-16 sm:pt-18 flex items-start justify-between gap-4 font-mono text-[10.5px] tracking-[0.18em] uppercase text-[var(--ink-secondary)]"
        >
          <div className="space-y-0.5">
            <div className="text-[var(--accent-primary)]">AXINIX TECHNOLOGIES</div>
            <div className="text-[10px] text-[var(--ink-tertiary)]">ISOLATED TENANT DB</div>
          </div>
          <div className="text-right space-y-0.5">
            <div className="text-[var(--accent-primary)]">MODULAR ERP SUITE</div>
            <div className="text-[10px] text-[var(--ink-tertiary)]">DEDICATED SCHEMA</div>
          </div>
        </motion.div>

        {/* Layer 2 (Middle): Headline */}
        <motion.div
          ref={headlineWrapRef}
          style={shouldReduceMotion || !isHeroDone ? undefined : { y: wordY, opacity: wordOpacity }}
          className="relative z-10 w-full px-2 sm:px-4 pt-[5.5vh] sm:pt-[9.5vh] mb-auto flex flex-col items-center text-center select-none pointer-events-none"
        >
          <h1
            id="hero-primary-heading"
            className="w-full flex flex-col items-center gap-[clamp(18px,1.5vw,24px)]"
          >
            <motion.span
              ref={line2Ref}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              animate={showHeadline1 ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
              transition={{ duration: 0.42, ease: EASE_OUT }}
              style={{ fontFamily: "'Inter', system-ui, sans-serif", fontWeight: 800 }}
              className="w-full uppercase tracking-[-0.03em] leading-[0.9] text-[clamp(2.2rem,7.5vw,7.5rem)] text-[var(--ink-primary)] whitespace-nowrap"
            >
              {HERO_EDITORIAL.behindWord1}
            </motion.span>
            <motion.span
              ref={line2Ref}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              animate={showHeadline2 ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
              transition={{ duration: 0.42, ease: EASE_OUT }}
              style={{ fontFamily: "'Inter', system-ui, sans-serif", fontWeight: 700 }}
              className="w-full uppercase tracking-[-0.02em] leading-[0.9] text-[clamp(1.75rem,8.8vw,10.5rem)] text-[var(--accent-primary)] whitespace-nowrap"
            >
              {HERO_EDITORIAL.behindWord2}
            </motion.span>
          </h1>
        </motion.div>

        {/* Layer 3 (Front): Photoroom Building Cutout rising Bottom-to-Top; floating & scroll-scale start only after intro ends */}
        <motion.div
          aria-hidden="true"
          style={{
            ...(shouldReduceMotion || !isHeroDone ? undefined : { scale: subjectScale }),
            ...(mobileBuildingHeight !== null ? { height: `${mobileBuildingHeight}px` } : undefined),
          }}
          className={
            mobileBuildingHeight !== null
              ? 'pointer-events-none absolute bottom-0 left-0 right-0 z-20 origin-bottom will-change-transform'
              : 'pointer-events-none absolute inset-0 z-20 scale-100 translate-y-[5%] origin-bottom will-change-transform'
          }
        >
          <motion.div
            initial={shouldReduceMotion ? false : { y: '100%', opacity: 0 }}
            animate={showBuilding ? { y: '0%', opacity: 1 } : { y: '100%', opacity: 0 }}
            transition={{ duration: 1.2, ease: EASE_OUT }}
            className="w-full h-full will-change-transform"
          >
            <div className={isHeroDone && !shouldReduceMotion ? 'w-full h-full axinix-float' : 'w-full h-full'}>
              <img
                src="/images/hero-angular-building-Photoroom.png"
                alt="White angular office building seen from below"
                width={900}
                height={1100}
                fetchPriority="high"
                decoding="async"
                className="w-full h-full object-cover object-bottom brightness-[0.96] contrast-[1.06] dark:brightness-[0.88] dark:contrast-[1.12] drop-shadow-[-14px_24px_46px_rgba(0,0,0,0.45)] dark:drop-shadow-[-14px_24px_46px_rgba(0,0,0,0.88)]"
              />
            </div>
          </motion.div>
          <motion.div
            aria-hidden="true"
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={showBuilding ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: 1.2, ease: EASE_OUT }}
            className="absolute inset-0 bg-gradient-to-t from-[var(--surface-canvas)]/45 via-transparent to-transparent"
          />
        </motion.div>

        {/* Layer 4: Editorial Marking on Bottom-Left + Frosted Controls */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={showChrome ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
          transition={{ duration: 0.45, ease: EASE_OUT }}
          className="relative z-30 w-full px-6 sm:px-10 lg:px-12 pb-24 sm:pb-12 pt-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6"
        >
          <div
            className="relative overflow-hidden w-full max-w-[440px] rounded-none bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-6 space-y-3"
          >
            <span
              className="relative block text-[var(--accent-script)] font-normal text-[clamp(2.1rem,3.6vw,3.1rem)] leading-[0.88] tracking-[0.01em]"
              style={{ fontFamily: "'Caveat', cursive", fontWeight: 400 }}
            >
              <WordAssemblyText
                text={HERO_EDITORIAL.scriptAccent}
                words={LINE1_WORDS}
                active={showChrome}
                reducedMotion={shouldReduceMotion}
              />
            </span>
            <p
              style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
              className="relative font-semibold text-balance tracking-[-0.02em] leading-[1.15] text-[clamp(1.25rem,1.9vw,1.65rem)] text-[var(--ink-primary)]"
            >
              <WordAssemblyText
                text={HERO_EDITORIAL.headline}
                words={LINE2_WORDS}
                active={showChrome}
                reducedMotion={shouldReduceMotion}
              />
            </p>
            <p className="relative text-[14px] leading-[1.55] font-normal text-[var(--ink-secondary)]">
              <WordAssemblyText
                text={HERO_EDITORIAL.subcopy}
                words={LINE3_WORDS}
                active={showChrome}
                reducedMotion={shouldReduceMotion}
              />
            </p>

            <div className="relative flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('cta');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-[4px] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-contrast-ink)] text-[13.5px] font-semibold tracking-wide transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] cursor-pointer"
              >
                {HERO_EDITORIAL.cta.label}
              </button>

              <a
                href="https://wa.me/917904736342"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2.5 rounded-[4px] border border-[var(--rule-hairline)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] text-[var(--ink-primary)] text-[13px] font-medium transition-colors duration-150"
              >
                <MessageCircle size={14} aria-hidden="true" />
                <span>WhatsApp</span>
              </a>

              <a
                href="tel:+917904736342"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2.5 rounded-[4px] border border-[var(--rule-hairline)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] text-[var(--ink-primary)] text-[13px] font-medium transition-colors duration-150"
              >
                <Phone size={14} aria-hidden="true" />
                <span>Call</span>
              </a>
            </div>
            </div>

          <button
            type="button"
            onClick={scrollToProblem}
            className="inline-flex items-center self-start sm:self-auto min-h-[44px] px-4 py-2 rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] font-mono text-[10.5px] tracking-[0.18em] uppercase text-[var(--ink-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
          >
            Explore problems
          </button>
        </motion.div>
      </motion.div>
    </section>
  );
}

/**
 * FinancialClaritySection — Solutions we provide (Spend Tracking & Profit Clarity), placed after ProblemCostSection.
 */
export function FinancialClaritySection() {
  return (
    <section
      id="proof"
      aria-labelledby="solutions-clarity-heading"
      className="relative z-20 w-full bg-[var(--surface-canvas)]/92 backdrop-blur-md text-[var(--ink-primary)] pt-16 sm:pt-20 pb-20 sm:pb-24"
    >
      <div className="w-full max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left Narrative Column */}
        <div className="lg:col-span-5 space-y-6">
          <div className="flex items-center gap-3 text-[12px] font-mono tracking-[0.16em] uppercase text-[var(--accent-primary)]">
            tim<span className="h-px w-8 bg-[var(--accent-primary)]" aria-hidden="true" />
            <span>{SOCIAL_PROOF_RESULTS.eyebrow}</span>
          </div>
          <h2
            id="solutions-clarity-heading"
            style={{
              fontFamily: "'Anton', Impact, sans-serif",
              fontWeight: 400,
              lineHeight: 1.02,
              letterSpacing: '0.01em',
            }}
            className="uppercase text-balance text-[clamp(2rem,3.4vw,3.1rem)] text-[var(--ink-primary)]"
          >
            {SOCIAL_PROOF_RESULTS.heading}
          </h2>
          <p className="text-pretty text-[15.5px] leading-[1.65] text-[var(--ink-secondary)] max-w-[54ch]">
            {SOCIAL_PROOF_RESULTS.summary}
          </p>

          {/* Pure Hairline Solutions — Zero Cards, Zero Strikethroughs */}
          <div className="divide-y divide-[var(--rule-hairline)] border-t border-b border-[var(--rule-hairline)]">
            {SOCIAL_PROOF_RESULTS.outcomes.map((item) => (
              <div
                key={item.metric}
                className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-baseline"
              >
                <div className="sm:col-span-4 font-mono text-base font-semibold text-[var(--accent-primary)]">
                  {item.metric}
                </div>
                <div className="sm:col-span-8">
                  <p className="text-pretty text-[14.5px] leading-[1.55] text-[var(--ink-primary)]">
                    {item.after}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Wide Unframed Photograph + Clean 2-Pillar Caption */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative w-full aspect-[16/10] overflow-hidden rounded-xl border border-[var(--rule-hairline)]">
            <img
              src={SOCIAL_PROOF_RESULTS.image}
              alt="Business operations and inventory ledger overview"
              width={1200}
              height={750}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-center"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--rule-hairline)] text-[13px]">
            <div className="space-y-0.5">
              <div className="font-semibold text-[var(--accent-primary)]">Counter Stock Visibility</div>
              <div className="text-[var(--ink-secondary)]">See which vendor supplied each batch and what stock is still unsold before you reorder.</div>
            </div>
            <div className="space-y-0.5">
              <div className="font-semibold text-[var(--accent-primary)]">Spend vs. Profit</div>
              <div className="text-[var(--ink-secondary)]">Spot high-spend, low-profit stock early so you can decide where to cut or restock.</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
