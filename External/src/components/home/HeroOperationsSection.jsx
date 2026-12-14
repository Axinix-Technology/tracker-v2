import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { buttonVariants } from '../ui/Button';
import { HeroBrandStageSvg } from './HeroBrandStageSvg';
import { HERO_CONTENT } from '../../data/homepageData';

/**
 * HeroOperationsSection
 * - First screen (100dvh): centered animated Axinix emblem, H1 title, lead, and CTAs at immediate paint.
 * - On scroll: reveals the 4 business software segments (clean unboxed 2-column list) and SKG proof line.
 */
export function HeroOperationsSection() {
  const shouldReduceMotion = useReducedMotion();
  const { title, lead, primaryCta, secondaryCta, segments, proof } = HERO_CONTENT;

  return (
    <section
      aria-labelledby="hero-heading"
      className="relative w-full bg-[#061126] text-white border-b border-white/10 overflow-hidden"
    >
      {/* First Screen: Centered Animated Logo + Wordmark + Title + Lead + CTAs */}
      <div className="relative min-h-[100dvh] w-full flex flex-col items-center justify-center">
        {/* Flowing Glass Wave Background */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src="/axinix-hero-stage.jpg"
            alt=""
            fetchPriority="high"
            loading="eager"
            className="w-full h-full object-cover object-center opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#061126]/70 via-[#061126]/30 to-[#061126]" />
        </div>

        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12 flex flex-col items-center justify-center text-center">
        <div className="mb-3">
          <HeroBrandStageSvg ready={true} />
        </div>

        <img
          src="/axinix-wordmark.svg"
          alt={HERO_CONTENT.eyebrow}
          width={640}
          height={56}
          fetchPriority="high"
          loading="eager"
          decoding="sync"
          className="mb-5 w-60 sm:w-72 lg:w-80 h-auto object-contain"
        />

        <h1
          id="hero-heading"
          className="font-serif font-semibold text-3xl sm:text-5xl lg:text-[3.25rem] text-white tracking-[-0.02em] leading-[1.14] max-w-3xl"
        >
          {title}
        </h1>

        <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
          {lead}
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto">
          <Link
            to={primaryCta.to}
            className={buttonVariants({
              variant: 'gold',
              size: 'md',
              className: 'w-full sm:w-auto px-6 rounded-sm',
            })}
          >
            <span>{primaryCta.label}</span>
            <ArrowRight size={15} aria-hidden="true" />
          </Link>

          <a
            href={secondaryCta.href}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({
              variant: 'outline',
              size: 'md',
              className:
                'w-full sm:w-auto px-6 rounded-sm text-white border-white/25 bg-transparent hover:bg-white/5 hover:border-[#E5C378] hover:text-[#E5C378]',
            })}
          >
            <MessageCircle size={15} aria-hidden="true" />
            <span>{secondaryCta.label}</span>
          </a>
        </div>
        </div>
      </div>

      {/* Scroll-Revealed Segments & Production Proof */}
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={
          shouldReduceMotion ? { duration: 0 } : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
        }
        className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-20 space-y-10"
      >
        <div
          aria-label="Business software solutions"
          className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8"
        >
          {segments.map((segment) => (
            <Link
              key={segment.key}
              to={segment.href}
              className="group block border-t border-white/15 pt-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C378] rounded-xs"
            >
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-sans text-base sm:text-lg font-semibold text-white group-hover:text-[#E5C378] transition-colors">
                  {segment.title}
                </h2>
                <span className="shrink-0 text-xs font-medium text-[#1CC7F4]">
                  {segment.status}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed max-w-prose">
                {segment.body}
              </p>
            </Link>
          ))}
        </div>

        <p className="border-t border-white/10 pt-5 text-sm text-slate-300 leading-relaxed">
          {proof}
        </p>
      </motion.div>
    </section>
  );
}
