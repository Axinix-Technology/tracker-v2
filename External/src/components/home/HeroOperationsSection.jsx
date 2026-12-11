import React, { useRef, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { motion, useScroll, useTransform, useReducedMotion } from 'motion/react';
import { Button } from '../ui/Button';
import { HeroBrandStageSvg } from './HeroBrandStageSvg';
import { SPLASH_DONE_EVENT } from '../motion/PagePreloader';
import { HERO_CONTENT } from '../../data/homepageData';

/**
 * Stage 1 (Dark #061126 + /axinix-hero-stage.jpg):
 * Splash exits -> Background & big emblem ease in -> Typed H1 + 2 CTA buttons only (zero subtitle paragraph).
 * Scroll-down zooms the background image in while exiting smoothly.
 */
export function HeroOperationsSection() {
  const sectionRef = useRef(null);
  const shouldReduceMotion = useReducedMotion();

  const [splashDone, setSplashDone] = useState(() => {
    if (typeof window === 'undefined') return true;
    if (navigator.webdriver) return true;
    return Boolean(window.__axinixSplashDone);
  });

  useEffect(() => {
    if (shouldReduceMotion || splashDone) {
      setSplashDone(true);
      return undefined;
    }

    const onDone = () => setSplashDone(true);
    window.addEventListener(SPLASH_DONE_EVENT, onDone, { once: true });

    const safety = window.setTimeout(() => setSplashDone(true), 1400);
    return () => {
      window.removeEventListener(SPLASH_DONE_EVENT, onDone);
      window.clearTimeout(safety);
    };
  }, [shouldReduceMotion, splashDone]);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });

  const bgScale = useTransform(scrollYProgress, [0, 1], [1, 1.18]);
  const bgOpacity = useTransform(scrollYProgress, [0, 0.85, 1], [1, 0.45, 0.15]);
  const contentY = useTransform(scrollYProgress, [0, 1], [0, -64]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0]);

  const titleChars = Array.from(HERO_CONTENT.title);

  return (
    <section
      ref={sectionRef}
      aria-labelledby="hero-heading"
      className="relative w-full min-h-[100dvh] bg-[#061126] text-white flex items-center justify-center overflow-hidden border-b border-white/10"
    >
      {/* Full-bleed background image: hidden until splash exits, then eases in */}
      <motion.div
        aria-hidden="true"
        initial={shouldReduceMotion ? false : { opacity: 0, scale: 1.08 }}
        animate={splashDone ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 1.08 }}
        transition={{ duration: 1.1, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-0 w-full h-full"
      >
        <motion.div
          style={shouldReduceMotion ? undefined : { scale: bgScale, opacity: bgOpacity }}
          className="w-full h-full will-change-transform"
        >
          <img
            src="/axinix-hero-stage.jpg"
            alt=""
            fetchPriority="high"
            loading="eager"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#061126]/75 via-[#061126]/40 to-[#061126]/95" />
        </motion.div>
      </motion.div>

      {/* Centered Emblem + Typed H1 + 2 CTA Buttons (Zero paragraph) */}
      <motion.div
        style={shouldReduceMotion ? undefined : { y: contentY, opacity: contentOpacity }}
        className="relative z-10 w-full max-w-[90vw] lg:max-w-[54vw] mx-auto px-[3vw] pt-[6vh] pb-[3vh] text-center space-y-4"
      >
        <HeroBrandStageSvg ready={splashDone} />

        <motion.p
          initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
          animate={splashDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
          transition={{ duration: 0.5, delay: 0.4, ease: 'easeOut' }}
          className="text-xs font-semibold uppercase tracking-[0.26em] text-[#E5C378]"
        >
          {HERO_CONTENT.eyebrow}
        </motion.p>

        <h1
          id="hero-heading"
          aria-label={HERO_CONTENT.title}
          className="font-serif font-bold text-2xl sm:text-3xl lg:text-4xl text-white tracking-[-0.02em] leading-[1.12]"
        >
          {shouldReduceMotion ? (
            HERO_CONTENT.title
          ) : (
            <>
              {titleChars.map((char, idx) => (
                <motion.span
                  key={`${char}-${idx}`}
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={splashDone ? { opacity: 1 } : { opacity: 0 }}
                  transition={{
                    duration: 0.04,
                    delay: 0.55 + idx * 0.024,
                    ease: 'easeIn',
                  }}
                >
                  {char}
                </motion.span>
              ))}
              <motion.span
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={splashDone ? { opacity: [0, 1, 0] } : { opacity: 0 }}
                transition={{
                  delay: 0.55,
                  duration: 0.75,
                  repeat: 3,
                  ease: 'linear',
                }}
                className="inline-block w-[2px] h-[0.85em] bg-[#E5C378] ml-1 align-middle"
              />
            </>
          )}
        </h1>

        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={splashDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
          transition={{ duration: 0.55, delay: 1.45, ease: 'easeOut' }}
          className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4"
        >
          <Link to={HERO_CONTENT.primaryCta.to} className="w-full sm:w-auto">
            <Button size="sm" variant="gold" className="w-full sm:w-auto gap-2 shadow-xl shadow-black/40 px-5">
              <span>{HERO_CONTENT.primaryCta.label}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Button>
          </Link>
          <Link to={HERO_CONTENT.secondaryCta.to} className="w-full sm:w-auto">
            <Button
              size="sm"
              variant="outline"
              className="w-full sm:w-auto text-white border-white/30 bg-white/5 backdrop-blur-sm hover:bg-white/15 hover:border-[#E5C378] hover:text-[#E5C378] px-5"
            >
              {HERO_CONTENT.secondaryCta.label}
            </Button>
          </Link>
        </motion.div>

        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={splashDone ? { opacity: 1 } : { opacity: 0 }}
          transition={{ duration: 0.55, delay: 1.65, ease: 'easeOut' }}
          className="pt-5 flex flex-col items-center gap-1.5 text-slate-300/80"
        >
          <span className="text-[11px] uppercase tracking-[0.18em]">Scroll</span>
          <ChevronDown size={15} className="animate-bounce" aria-hidden="true" />
        </motion.div>
      </motion.div>
    </section>
  );
}