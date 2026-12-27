import React, { useRef, useEffect, useState } from 'react';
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
  const [introPhase, setIntroPhase] = useState(() => {
    if (typeof window === 'undefined') return 'done';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'done';
    return window.__axinixIntroDone ? 'done' : 'waiting';
  });

  useEffect(() => {
    const onRevealStart = () => setIntroPhase('revealing');
    const onIntroDone = () => setIntroPhase('done');
    window.addEventListener('axinix:intro-reveal-start', onRevealStart);
    window.addEventListener('axinix:intro-complete', onIntroDone);
    return () => {
      window.removeEventListener('axinix:intro-reveal-start', onRevealStart);
      window.removeEventListener('axinix:intro-complete', onIntroDone);
    };
  }, []);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const wordY = useTransform(scrollYProgress, [0, 1], ['0%', '26%']);
  const wordOpacity = useTransform(scrollYProgress, [0, 0.72], [1, 0.16]);
  const subjectScale = useTransform(scrollYProgress, [0, 1], [1, 1.035]);
  const heroBlur = useTransform(scrollYProgress, [0, 0.55, 1], ['blur(0px)', 'blur(10px)', 'blur(20px)']);

  // Signal Navbar after the 920ms arrival choreography finishes
  useEffect(() => {
    if (shouldReduceMotion) {
      window.dispatchEvent(new CustomEvent('axinix:hero-revealed'));
      return undefined;
    }
    const timer = window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('axinix:hero-revealed'));
    }, 920);
    return () => window.clearTimeout(timer);
  }, [shouldReduceMotion]);

  const scrollToProblem = () => {
    const el = document.getElementById('problem') || document.getElementById('proof') || document.getElementById('products');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const arrival = (delay, distance = 18) =>
    shouldReduceMotion
      ? undefined
      : {
        initial: { opacity: 0, y: distance },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.36, delay, ease: EASE_OUT },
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
        .axinix-building-rise {
          animation: axinixBuildingRise 1.15s cubic-bezier(0.22, 1, 0.36, 1) 0.28s both;
        }
        .axinix-type-char {
          opacity: 0;
          animation: axinixTypeChar 0.08s ease-out both;
        }
        .axinix-float {
          animation: axinixSubtleFloat 7s ease-in-out 1.45s infinite;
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
        style={shouldReduceMotion ? undefined : { filter: heroBlur }}
        className="relative w-full min-h-[100svh] bg-transparent text-[var(--ink-primary)] overflow-hidden flex flex-col justify-between will-change-[filter]"
      >
        {/* Pinned Corner Specs (Theme-aware tokens) */}
        <div className="relative z-30 w-full px-6 sm:px-10 lg:px-12 pt-16 sm:pt-18 flex items-start justify-between gap-4 font-mono text-[10.5px] tracking-[0.18em] uppercase text-[var(--ink-secondary)]">
          <div className="space-y-0.5">
            <div className="text-[var(--accent-primary)]">AXINIX TECHNOLOGIES</div>
            <div className="text-[10px] text-[var(--ink-tertiary)]">ISOLATED TENANT DB</div>
          </div>
          <div className="text-right space-y-0.5">
            <div className="text-[var(--accent-primary)]">MODULAR ERP SUITE</div>
            <div className="text-[10px] text-[var(--ink-tertiary)]">DEDICATED SCHEMA</div>
          </div>
        </div>

        {/* Layer 2 (Middle): Two-font Headline ("LESS GUESSING" in Cinzel + "Clear Decision" in Caveat) */}
        <motion.div
          style={shouldReduceMotion ? undefined : { y: wordY, opacity: wordOpacity }}
          className="relative z-10 w-full px-2 sm:px-4 pt-6 sm:pt-10 mb-auto flex flex-col items-center text-center select-none pointer-events-none"
        >
          <h1
            id="hero-primary-heading"
            className="w-full flex flex-col items-center gap-1"
          >
            <span
              style={{ fontFamily: "'Cinzel', Georgia, serif", fontWeight: 400 }}
              className="w-full uppercase tracking-[0.06em] leading-[0.88] text-[clamp(2.2rem,7.5vw,7.5rem)] text-[var(--ink-primary)] whitespace-nowrap drop-shadow-[-8px_16px_32px_rgba(0,0,0,0.22)]"
            >
              {BEHIND_CHARS1.map((char, idx) =>
                shouldReduceMotion ? (
                  <span key={`${char}-${idx}`}>{char === ' ' ? '\u00A0' : char}</span>
                ) : (
                  <span
                    key={`${char}-${idx}`}
                    className="axinix-type-char inline-block"
                    style={{ animationDelay: `${360 + idx * 42}ms` }}
                  >
                    {char === ' ' ? '\u00A0' : char}
                  </span>
                )
              )}
            </span>
            <span
              style={{ fontFamily: "'Caveat', cursive", fontWeight: 700 }}
              className="w-full uppercase tracking-[0.04em] leading-[0.88] text-[clamp(1.75rem,8.8vw,10.5rem)] text-[var(--accent-primary)] whitespace-nowrap drop-shadow-[-8px_16px_32px_rgba(0,0,0,0.22)]"
            >
              {BEHIND_CHARS2.map((char, idx) =>
                shouldReduceMotion ? (
                  <span key={`${char}-${idx}`}>{char === ' ' ? '\u00A0' : char}</span>
                ) : (
                  <span
                    key={`${char}-${idx}`}
                    className="axinix-type-char inline-block"
                    style={{ animationDelay: `${360 + idx * 42}ms` }}
                  >
                    {char === ' ' ? '\u00A0' : char}
                  </span>
                )
              )}
            </span>
            {/* <span
              style={{ fontFamily: "'Caveat', cursive", fontWeight: 600 }}
              className="relative z-30 text-[clamp(2.2rem,4.6vw,4.2rem)] leading-none text-[var(--lime-acid)] drop-shadow-[0_2px_14px_rgba(77,255,0,0.35)]"
            >
              {HERO_EDITORIAL.behindWord2}
            </span> */}
          </h1>
        </motion.div>

        {/* Layer 3 (Front): Photoroom Building Cutout rising Bottom-to-Top; scaled up & shifted up on mobile for overlapping depth */}
        <motion.div
          aria-hidden="true"
          style={shouldReduceMotion ? undefined : { scale: subjectScale }}
          className="pointer-events-none absolute inset-0 z-20 scale-[1.05] -translate-y-[8%] sm:scale-100 sm:translate-y-[10%] origin-bottom will-change-transform"
        >
          <div className="w-full h-full axinix-building-rise">
            <div className="w-full h-full axinix-float">
              <img
                src="/images/hero-angular-building-Photoroom.png"
                alt="White angular office building seen from below"
                fetchPriority="high"
                className="w-full h-full object-cover object-bottom brightness-[0.96] contrast-[1.06] dark:brightness-[0.88] dark:contrast-[1.12] drop-shadow-[-14px_24px_46px_rgba(0,0,0,0.45)] dark:drop-shadow-[-14px_24px_46px_rgba(0,0,0,0.88)]"
              />
            </div>
          </div>
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[var(--surface-canvas)]/45 via-transparent to-transparent"
          />
        </motion.div>

        {/* Layer 4: Old-version Caveat (#FF5A1F) + Inter Editorial Marking on Bottom-Left + Frosted Controls */}
        <div className="relative z-30 w-full px-6 sm:px-10 lg:px-12 pb-24 sm:pb-12 pt-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6">
          <motion.div
            {...arrival(0.45, 16)}
            className="relative overflow-hidden w-full max-w-[440px] rounded-2xl bg-[var(--surface-elevated)]/78 backdrop-blur-xl border border-[var(--rule-hairline)] p-6 shadow-2xl space-y-3"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 axinix-metallic-sweep opacity-20" />
            <span
              className="relative block text-[var(--accent-script)] font-normal text-[clamp(2.1rem,3.6vw,3.1rem)] leading-[0.88] tracking-[0.01em]"
              style={{ fontFamily: "'Caveat', cursive", fontWeight: 400 }}
            >
              <WordAssemblyText
                text={HERO_EDITORIAL.scriptAccent}
                words={LINE1_WORDS}
                active={introPhase === 'done'}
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
                active={introPhase === 'done'}
                reducedMotion={shouldReduceMotion}
              />
            </p>
            <p className="relative text-[14px] leading-[1.55] font-normal text-[var(--ink-secondary)]">
              <WordAssemblyText
                text={HERO_EDITORIAL.subcopy}
                words={LINE3_WORDS}
                active={introPhase === 'done'}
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
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] active:scale-[0.98] text-[var(--accent-contrast-ink)] text-[13.5px] font-semibold tracking-wide transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] cursor-pointer"
              >
                {HERO_EDITORIAL.cta.label}
              </button>

              <a
                href="https://wa.me/917904736342"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[var(--rule-hairline)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] text-[var(--ink-primary)] text-[13px] font-medium transition-colors duration-200"
              >
                <MessageCircle size={14} aria-hidden="true" />
                <span>WhatsApp</span>
              </a>

              <a
                href="tel:+917904736342"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[var(--rule-hairline)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] text-[var(--ink-primary)] text-[13px] font-medium transition-colors duration-200"
              >
                <Phone size={14} aria-hidden="true" />
                <span>Call</span>
              </a>
            </div>
          </motion.div>

          <button
            type="button"
            onClick={scrollToProblem}
            className="inline-flex items-center self-start sm:self-auto min-h-[44px] px-4 py-2 rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] font-mono text-[10.5px] tracking-[0.18em] uppercase text-[var(--ink-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
          >
            Explore problems
          </button>
        </div>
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
              loading="lazy"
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
