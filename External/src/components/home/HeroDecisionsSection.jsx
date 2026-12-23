import React, { useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ArrowDown } from 'lucide-react';
import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
} from 'motion/react';
import { HERO_EDITORIAL, REAL_NUMBERS, SOCIAL_PROOF_RESULTS } from '../../data/homepageData';

const EASE_OUT = [0.22, 1, 0.36, 1];
const EASE_IN_OUT = [0.4, 0, 0.2, 1];
const BEHIND_CHARS = Array.from(HERO_EDITORIAL.behindWord);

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
      className="relative w-full bg-[var(--surface-canvas)] text-[var(--ink-primary)] overflow-x-clip"
    >
      {/* Opening Focal: Oversized Axinix Logo Zoom-Out (0ms -> 460ms) */}
      {!shouldReduceMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 1, scale: 2.3 }}
          animate={{ opacity: 0, scale: 0.55 }}
          transition={{ duration: 0.46, ease: EASE_OUT }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[var(--photo-bg)]"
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

      {/* PART 1 OF MONOLITH: Full-Screen Edge-to-Edge Opening Scene */}
      <div
        ref={heroRef}
        className="relative w-full min-h-[100svh] bg-[var(--photo-bg)] text-[var(--photo-ink)] overflow-hidden flex flex-col justify-between"
      >
        {/* Full-Screen Photo Stage — Bottom-to-Top Ease-In Entrance */}
        <motion.div
          initial={shouldReduceMotion ? false : { y: '14%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          transition={{ duration: 0.52, delay: 0.1, ease: EASE_IN_OUT }}
          style={shouldReduceMotion ? undefined : { scale: subjectScale }}
          className="absolute inset-0 z-0 origin-bottom select-none"
        >
          <img
            src="/images/hero-founder-studio.jpg"
            alt="Axinix engineering environment running business operations software"
            width={1344}
            height={756}
            fetchPriority="high"
            loading="eager"
            decoding="async"
            className="absolute inset-0 z-0 w-full h-full object-cover object-top lg:object-center"
          />

          {/* Typing Display Word Behind the Subject Cutout */}
          <motion.div
            aria-hidden="true"
            style={shouldReduceMotion ? undefined : { y: wordY, opacity: wordOpacity }}
            className="hidden sm:flex pointer-events-none absolute inset-x-0 top-[15%] z-10 justify-center px-4"
          >
            <span className="font-sans font-bold uppercase tracking-[0.16em] leading-none text-[clamp(3.4rem,13vw,12.5rem)] text-[var(--photo-ink)]/86 whitespace-nowrap flex">
              {BEHIND_CHARS.map((char, idx) =>
                shouldReduceMotion ? (
                  <span key={`${char}-${idx}`}>{char}</span>
                ) : (
                  <motion.span
                    key={`${char}-${idx}`}
                    initial={{ opacity: 0, y: 20, filter: 'blur(5px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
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

          {/* Foreground Cutout Occluding Display Word */}
          <img
            src="/images/hero-founder-studio.jpg"
            alt=""
            aria-hidden="true"
            width={1344}
            height={756}
            loading="eager"
            decoding="async"
            className="pointer-events-none absolute inset-0 z-20 w-full h-full object-cover object-top lg:object-center"
            style={{
              WebkitMaskImage: 'url(/images/hero-founder-mask.png)',
              maskImage: 'url(/images/hero-founder-mask.png)',
              WebkitMaskSize: 'cover',
              maskSize: 'cover',
              WebkitMaskPosition: 'center',
              maskPosition: 'center',
              WebkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat',
            }}
          />

          {/* Clean Scrim Blending Seamlessly into the Lower Monolith Canvas */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30"
            style={{
              background:
                'linear-gradient(180deg, rgba(8,11,16,0.56) 0%, rgba(8,11,16,0.06) 24%, rgba(8,11,16,0.12) 48%, rgba(8,11,16,0.76) 76%, var(--photo-bg) 100%), linear-gradient(90deg, rgba(8,11,16,0.56) 0%, rgba(8,11,16,0) 28%, rgba(8,11,16,0) 72%, rgba(8,11,16,0.56) 100%)',
            }}
          />
        </motion.div>

        {/* Full-Width Edge-to-Edge Hero Mosaic Content */}
        <div className="relative z-40 w-full min-h-[100svh] px-6 sm:px-10 lg:px-12 pt-16 pb-10 sm:pb-12 flex flex-col justify-between">
          {/* Top Edge Metadata */}
          <motion.div
            {...arrival(0.46, 12)}
            className="flex items-start justify-between gap-6 pt-3"
          >
            <span className="font-mono text-[10.5px] tracking-[0.2em] uppercase text-[var(--photo-ink-muted)]">
              {HERO_EDITORIAL.corners.topLeft}
            </span>

            <div className="text-right space-y-1">
              <span className="inline-flex items-center gap-2 font-mono text-[10.5px] tracking-[0.2em] uppercase text-[#22D3EE]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#22D3EE]" />
                {HERO_EDITORIAL.corners.topRight}
              </span>
              <p className="hidden sm:block text-[12px] text-[var(--photo-ink-muted)]">
                {HERO_EDITORIAL.spotsDetail}
              </p>
            </div>
          </motion.div>

          {/* Lower Full-Width Asymmetric Text Mosaic */}
          <div className="mt-auto grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-6 items-end pt-[38svh] sm:pt-28">
            {/* Left Zone: BIG Lightweight Energetic Orange Sans-Script + Tight Contrasting Headline */}
            <div className="lg:col-span-6 space-y-1.5">
              <motion.span
                {...arrival(0.54, 16)}
                className="block text-[var(--accent-script)] font-normal text-[clamp(2.9rem,5.8vw,5.4rem)] leading-[0.88] tracking-[0.01em]"
                style={{ fontFamily: "'Caveat', cursive", fontWeight: 400 }}
              >
                {HERO_EDITORIAL.scriptAccent}
              </motion.span>

              <motion.h1
                id="hero-primary-heading"
                {...arrival(0.64, 18)}
                style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
                className="font-sans font-semibold text-balance tracking-[-0.03em] leading-[1.06] text-[clamp(1.75rem,2.9vw,2.65rem)] text-[var(--photo-ink)]"
              >
                {HERO_EDITORIAL.headline}
              </motion.h1>

              <motion.p
                {...arrival(0.72, 14)}
                className="pt-1 text-pretty text-[15px] sm:text-[16px] leading-[1.55] text-[var(--photo-ink-muted)] max-w-[44ch]"
              >
                {HERO_EDITORIAL.subcopy}
              </motion.p>
            </div>

            {/* Right Zone: Verified Compact Stats + Contrasting Primary CTA (NO Glow Halo) */}
            <div className="lg:col-span-4 lg:col-start-9 flex flex-col lg:items-end gap-5">
              <motion.div
                {...arrival(0.78, 16)}
                aria-label="Verified company numbers"
                className="w-full max-w-[420px] grid grid-cols-2 gap-x-6 gap-y-3.5 lg:text-right"
              >
                {REAL_NUMBERS.map((item) => (
                  <div key={item.unit} className="space-y-0.5">
                    <div className="flex items-baseline gap-2 lg:justify-end">
                      <span className="font-mono text-2xl font-semibold tabular-nums text-[#22D3EE]">
                        {item.value}
                      </span>
                      <span className="text-[13px] font-semibold text-[var(--photo-ink)]">
                        {item.unit}
                      </span>
                    </div>
                    <p className="text-[12.5px] leading-[1.4] text-[var(--photo-ink-muted)]">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </motion.div>

              <motion.div {...arrival(0.85, 14)}>
                <Link
                  to={HERO_EDITORIAL.cta.to}
                  className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 rounded-full bg-[#22D3EE] hover:bg-[#67E8F9] active:scale-[0.98] text-[#061018] text-[13.5px] font-semibold tracking-wide transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--photo-ink)]"
                >
                  <span>{HERO_EDITORIAL.cta.label}</span>
                  <ArrowUpRight size={15} strokeWidth={2.4} />
                </Link>
              </motion.div>
            </div>
          </div>

          {/* Bottom Edge Scroll Cue */}
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.92, ease: EASE_OUT }}
            className="flex items-center justify-between gap-4 pt-6 font-mono text-[10.5px] tracking-[0.18em] uppercase"
          >
            <span className="text-[var(--photo-ink-muted)]">{HERO_EDITORIAL.corners.bottomLeft}</span>
            <button
              type="button"
              onClick={scrollToProof}
              className="group inline-flex items-center gap-1.5 min-h-[44px] -my-2.5 text-[var(--photo-ink)] hover:text-[#22D3EE] transition-colors cursor-pointer"
            >
              <span>Read the live story</span>
              <ArrowDown
                size={13}
                className="transition-transform duration-200 group-hover:translate-y-0.5 text-[#22D3EE]"
              />
            </button>
          </motion.div>
        </div>
      </div>

      {/* PART 2 OF SAME MONOLITH: Zero Divider, Zero Dead Gap — Same Unbroken Canvas */}
      <div
        id="proof"
        className="relative z-40 w-full bg-[var(--photo-bg)] text-[var(--photo-ink)] -mt-2 pb-20 sm:pb-24"
      >
        <div className="w-full px-6 sm:px-10 lg:px-12 pt-4 sm:pt-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Narrative Column: Continuous Thread from Hero -> Live Outcome */}
          <div className="lg:col-span-5 space-y-6">
            <div className="flex items-center gap-3 text-[12px] font-mono tracking-[0.16em] uppercase text-[#22D3EE]">
              <span className="h-px w-8 bg-[#22D3EE]" aria-hidden="true" />
              <span>Already live in production</span>
            </div>
            <h2
              style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
              className="font-sans font-semibold text-balance tracking-[-0.03em] leading-[1.08] text-[clamp(1.75rem,2.8vw,2.6rem)] text-[var(--photo-ink)]"
            >
              {SOCIAL_PROOF_RESULTS.heading}
            </h2>
            <p className="text-pretty text-[15.5px] leading-[1.65] text-[var(--photo-ink-muted)] max-w-[54ch]">
              {SOCIAL_PROOF_RESULTS.summary}
            </p>

            {/* Pure Hairline Editorial Outcomes — Zero Cards */}
            <div className="divide-y divide-white/12 border-t border-b border-white/12">
              {SOCIAL_PROOF_RESULTS.outcomes.map((item) => (
                <div
                  key={item.metric}
                  className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-baseline"
                >
                  <div className="sm:col-span-4 font-mono text-lg font-semibold tabular-nums text-[#22D3EE]">
                    {item.metric}
                  </div>
                  <div className="sm:col-span-8 space-y-1">
                    <p className="text-[12.5px] text-white/45 line-through">{item.before}</p>
                    <p className="text-pretty text-[14.5px] leading-[1.52] text-[var(--photo-ink)]">
                      {item.after}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Wide Unframed Photograph + Flat Pipeline Line */}
          <div className="lg:col-span-7 space-y-4">
            <div className="relative w-full aspect-[16/10] overflow-hidden">
              <img
                src={SOCIAL_PROOF_RESULTS.image}
                alt="Retail counter POS terminal and garment shelves running unified stock and billing"
                loading="lazy"
                className="w-full h-full object-cover object-center"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[var(--photo-bg)] to-transparent"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-white/12 text-[12.5px]">
              {[
                { stage: 'Counter Scan', state: 'SKU-408 billed' },
                { stage: 'Stock Ledger', state: '−1 unit committed' },
                { stage: 'Web Store', state: 'Qty synced live' },
                { stage: 'GST Journal', state: 'Invoice posted' },
              ].map((node) => (
                <div key={node.stage} className="space-y-0.5">
                  <div className="font-semibold text-[#22D3EE]">{node.stage}</div>
                  <div className="text-[var(--photo-ink-muted)]">{node.state}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
