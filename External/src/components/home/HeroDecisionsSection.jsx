import React, { useRef, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ArrowDown, MessageCircle, Phone } from 'lucide-react';
import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
} from 'motion/react';
import { HERO_EDITORIAL, REAL_NUMBERS, SOCIAL_PROOF_RESULTS } from '../../data/homepageData';
import { LaptopHeroStage } from './LaptopHeroStage';
import { SlideUpSection } from '../motion';

const EASE_OUT = [0.22, 1, 0.36, 1];
const EASE_IN_OUT = [0.4, 0, 0.2, 1];
const BEHIND_CHARS = Array.from(HERO_EDITORIAL.behindWord);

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

  const scrollToProof = () => {
    const el = document.getElementById('proof') || document.getElementById('products');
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
      className="relative w-full bg-transparent text-[var(--ink-primary)] overflow-x-clip"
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
      `}</style>
      {/* Opening Focal: Oversized Axinix Logo Zoom-Out (0ms -> 460ms) */}
      {!shouldReduceMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 1, scale: 2.3 }}
          animate={{ opacity: 0, scale: 0.55 }}
          transition={{ duration: 0.46, ease: EASE_OUT }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[var(--surface-canvas)]"
        >
          <img
            src="/axinix-emblem.svg"
            alt=""
            width={160}
            height={112}
            className="w-28 sm:w-36 h-auto"
          />
        </motion.div>
      )}

      {/* PART 1: Full-Screen Edge-to-Edge Opening Scene on Continuous Smoky Background */}
      <div
        ref={heroRef}
        className="relative w-full min-h-[100svh] bg-transparent text-[var(--ink-primary)] overflow-x-clip flex flex-col justify-between"
        style={
          shouldReduceMotion
            ? undefined
            : {
                transform: introPhase === 'waiting' ? 'scale(1.04)' : 'scale(1)',
                transition: 'transform 900ms cubic-bezier(0.65, 0, 0.35, 1)',
                transformOrigin: 'center center',
              }
        }
      >
        {/* Full-Width Edge-to-Edge Hero Mosaic Content */}
        <div className="relative z-40 w-full min-h-[100svh] px-6 sm:px-10 lg:px-12 pt-14 pb-6 sm:pb-8 flex flex-col justify-between gap-2">
          {/* Top Edge Metadata */}
          <motion.div
            {...arrival(0.46, 12)}
            className="flex items-start justify-between gap-6 pt-3"
          >
            <span className="font-mono text-[10.5px] tracking-[0.2em] uppercase text-[#334155] dark:text-[var(--ink-secondary)]">
              {HERO_EDITORIAL.corners.topLeft}
            </span>

            <div className="text-right space-y-1">
              <span className="inline-flex items-center gap-2 font-mono text-[10.5px] tracking-[0.2em] uppercase text-[var(--accent-primary)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
                {HERO_EDITORIAL.corners.topRight}
              </span>
              <p className="hidden sm:block text-[12px] text-[#334155] dark:text-[var(--ink-secondary)]">
                {HERO_EDITORIAL.spotsDetail}
              </p>
            </div>
          </motion.div>

          {/* Responsive Hero Grid:
              Mobile (<768px): Headline -> Laptop -> Buttons -> Stats
              Desktop (md+): Centered WORKHUB + Laptop Stage above, Headline (left) + Stats/Buttons (right) below */}
          <div className="my-auto flex flex-col md:grid md:grid-cols-12 gap-x-8 gap-y-10 md:gap-y-12 md:items-end">
            {/* Laptop + UNIO behind/above it (Order 2 on mobile, Row 1 full width on md+) */}
            <div
              className="order-2 md:order-1 md:col-span-12 relative flex flex-col items-center justify-center pt-1"
              style={
                shouldReduceMotion
                  ? undefined
                  : {
                      opacity: introPhase === 'waiting' ? 0 : 1,
                      transform: introPhase === 'waiting' ? 'translateY(24px)' : 'translateY(0px)',
                      transition:
                        'opacity 650ms cubic-bezier(0.22, 1, 0.36, 1) 100ms, transform 650ms cubic-bezier(0.22, 1, 0.36, 1) 100ms',
                    }
              }
            >
              {/* UNIO watermark above laptop: 56px clear gap to visible bezel top (2.9% of laptop height) & card top */}
              <motion.div
                aria-hidden="true"
                style={shouldReduceMotion ? undefined : { y: wordY, opacity: wordOpacity }}
                className="pointer-events-none relative z-0 mb-8 md:mb-[calc(56px-0.0198*min(38vw,640px,calc((100svh-460px)*3000/2050)))] flex justify-center px-2"
              >
                <span
                  className="font-bold uppercase tracking-[0.18em] leading-none text-[clamp(2.8rem,8.5vw,8.5rem)] text-[#1E293B]/65 dark:text-[var(--ink-primary)]/45 whitespace-nowrap flex"
                  style={{ fontFamily: "'Cinzel', Georgia, serif", fontWeight: 700 }}
                >
                  {BEHIND_CHARS.map((char, idx) =>
                    shouldReduceMotion ? (
                      <span key={`${char}-${idx}`}>{char}</span>
                    ) : (
                      <motion.span
                        key={`${char}-${idx}`}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.24,
                          delay: 0.26 + idx * 0.045,
                          ease: EASE_OUT,
                        }}
                      >
                        {char}
                      </motion.span>
                    )
                  )}
                </span>
              </motion.div>

              <div className="relative z-10 w-full flex justify-center">
                <LaptopHeroStage reducedMotion={shouldReduceMotion} />
              </div>
            </div>

            {/* Headline + Description (Order 1 on mobile, Row 2 Left on md+) */}
            <div className="order-1 md:order-2 md:col-span-6 space-y-1.5">
              <span
                className="block text-[var(--accent-script)] font-normal text-[clamp(2.7rem,5vw,4.8rem)] leading-[0.88] tracking-[0.01em]"
                style={{ fontFamily: "'Caveat', cursive", fontWeight: 400 }}
              >
                <WordAssemblyText
                  text={HERO_EDITORIAL.scriptAccent}
                  words={LINE1_WORDS}
                  active={introPhase === 'done'}
                  reducedMotion={shouldReduceMotion}
                />
              </span>

              <h1
                id="hero-primary-heading"
                style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
                className="font-sans font-semibold text-balance tracking-[-0.03em] leading-[1.06] text-[clamp(1.7rem,2.7vw,2.5rem)] text-[var(--ink-primary)]"
              >
                <WordAssemblyText
                  text={HERO_EDITORIAL.headline}
                  words={LINE2_WORDS}
                  active={introPhase === 'done'}
                  reducedMotion={shouldReduceMotion}
                />
              </h1>

              <p className="pt-1 text-pretty text-[15px] sm:text-[16px] leading-[1.55] text-[#334155] dark:text-[var(--ink-secondary)] max-w-[44ch]">
                <WordAssemblyText
                  text={HERO_EDITORIAL.subcopy}
                  words={LINE3_WORDS}
                  active={introPhase === 'done'}
                  reducedMotion={shouldReduceMotion}
                />
              </p>
            </div>

            {/* Stats + Buttons (Order 3/4 on mobile, Row 2 Right on md+) */}
            <div
              className="order-3 md:order-3 md:col-span-6 flex flex-col md:items-end gap-4"
              style={
                shouldReduceMotion
                  ? undefined
                  : {
                      opacity: introPhase === 'waiting' ? 0 : 1,
                      transform: introPhase === 'waiting' ? 'translateY(24px)' : 'translateY(0px)',
                      transition:
                        'opacity 650ms cubic-bezier(0.22, 1, 0.36, 1) 200ms, transform 650ms cubic-bezier(0.22, 1, 0.36, 1) 200ms',
                    }
              }
            >
              {/* Buttons: Order 3 on mobile (before stats), bottom on desktop */}
              <motion.div
                {...arrival(0.85, 14)}
                className="order-1 md:order-2 flex flex-wrap items-center gap-2.5 md:justify-end"
              >
                <Link
                  to={HERO_EDITORIAL.cta.to}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] active:scale-[0.98] text-[var(--accent-contrast-ink)] text-[13.5px] font-semibold tracking-wide transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-primary)]"
                >
                  <span>{HERO_EDITORIAL.cta.label}</span>
                  <ArrowUpRight size={15} strokeWidth={2.4} />
                </Link>

                <a
                  href="https://wa.me/917904736342"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-full border border-[var(--ink-primary)]/25 bg-[var(--surface-elevated)]/70 hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] text-[var(--ink-primary)] text-[13px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-primary)]"
                >
                  <MessageCircle size={14} aria-hidden="true" />
                  <span>WhatsApp us</span>
                </a>

                <a
                  href="tel:+917904736342"
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-full border border-[var(--ink-primary)]/25 bg-[var(--surface-elevated)]/70 hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] text-[var(--ink-primary)] text-[13px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-primary)]"
                >
                  <Phone size={14} aria-hidden="true" />
                  <span>Call</span>
                </a>
              </motion.div>

              {/* Four Stats: Order 2 on mobile (after buttons), above buttons on desktop */}
              <motion.div
                {...arrival(0.78, 16)}
                aria-label="Verified company numbers"
                className="order-2 md:order-1 w-full max-w-[460px] grid grid-cols-2 gap-x-6 gap-y-3 md:text-right"
              >
                {REAL_NUMBERS.map((item) => (
                  <div key={item.unit} className="space-y-0.5">
                    <div className="flex items-baseline gap-2 md:justify-end">
                      <span
                        className="text-2xl font-semibold tabular-nums text-[var(--accent-primary)]"
                        style={{ fontFamily: "'Cinzel', Georgia, serif", fontWeight: 600 }}
                      >
                        {item.value}
                      </span>
                      <span className="text-[13px] font-semibold text-[var(--ink-primary)]">
                        {item.unit}
                      </span>
                    </div>
                    <p className="text-[12.5px] leading-[1.4] text-[#334155] dark:text-[var(--ink-secondary)]">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </motion.div>
            </div>
          </div>

          {/* Bottom Edge Scroll Cue (no place name line) */}
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.92, ease: EASE_OUT }}
            className="flex items-center justify-end gap-4 pt-2 font-mono text-[10.5px] tracking-[0.18em] uppercase"
          >
            <button
              type="button"
              onClick={scrollToProof}
              className="group inline-flex items-center gap-1.5 min-h-[44px] -my-2.5 text-[var(--ink-primary)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
            >
              <span>Read the live story</span>
              <ArrowDown
                size={13}
                className="transition-transform duration-200 group-hover:translate-y-0.5 text-[var(--accent-primary)]"
              />
            </button>
          </motion.div>
        </div>
      </div>

      {/* PART 2: Live Production Outcome — Floating on the Continuous Smoky Background */}
      <SlideUpSection>
        <div
          id="proof"
          className="relative z-40 w-full bg-transparent text-[var(--ink-primary)] pt-16 sm:pt-20 pb-20 sm:pb-24"
        >
        <div className="w-full px-6 sm:px-10 lg:px-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Narrative Column: Continuous Thread from Hero -> Live Outcome */}
          <div className="lg:col-span-5 space-y-6">
            <div className="flex items-center gap-3 text-[12px] font-mono tracking-[0.16em] uppercase text-[var(--accent-primary)]">
              <span className="h-px w-8 bg-[var(--accent-primary)]" aria-hidden="true" />
              <span>Already live in production</span>
            </div>
            <h2
              style={{
                fontFamily: "'Instrument Serif', Georgia, serif",
                fontWeight: 400,
                lineHeight: 1.05,
                letterSpacing: '-0.01em',
              }}
              className="font-normal text-balance text-[clamp(2rem,3.2vw,3rem)] text-[var(--ink-primary)]"
            >
              {SOCIAL_PROOF_RESULTS.heading}
            </h2>
            <p className="text-pretty text-[15.5px] leading-[1.65] text-[var(--ink-secondary)] max-w-[54ch]">
              {SOCIAL_PROOF_RESULTS.summary}
            </p>

            {/* Pure Hairline Editorial Outcomes — Zero Cards */}
            <div className="divide-y divide-[var(--rule-hairline)] border-t border-b border-[var(--rule-hairline)]">
              {SOCIAL_PROOF_RESULTS.outcomes.map((item) => (
                <div
                  key={item.metric}
                  className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-baseline"
                >
                  <div className="sm:col-span-4 font-mono text-lg font-semibold tabular-nums text-[var(--accent-primary)]">
                    {item.metric}
                  </div>
                  <div className="sm:col-span-8 space-y-1">
                    <p className="text-[12.5px] text-[var(--ink-tertiary)] line-through">{item.before}</p>
                    <p className="text-pretty text-[14.5px] leading-[1.52] text-[var(--ink-primary)]">
                      {item.after}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Wide Unframed Photograph + Flat Pipeline Line */}
          <div className="lg:col-span-7 space-y-4">
            <div className="relative w-full aspect-[16/10] overflow-hidden rounded-xl border border-[var(--rule-hairline)]">
              <img
                src={SOCIAL_PROOF_RESULTS.image}
                alt="Retail counter POS terminal and garment shelves running unified stock and billing"
                loading="lazy"
                className="w-full h-full object-cover object-center"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-[var(--rule-hairline)] text-[12.5px]">
              {[
                { stage: 'Counter Scan', state: 'SKU-408 billed' },
                { stage: 'Stock Ledger', state: '−1 unit committed' },
                { stage: 'Web Store', state: 'Qty synced live' },
                { stage: 'GST Journal', state: 'Invoice posted' },
              ].map((node) => (
                <div key={node.stage} className="space-y-0.5">
                  <div className="font-semibold text-[var(--accent-primary)]">{node.stage}</div>
                  <div className="text-[var(--ink-secondary)]">{node.state}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        </div>
      </SlideUpSection>
    </section>
  );
}
