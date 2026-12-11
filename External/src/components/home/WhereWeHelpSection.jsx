import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useScroll } from 'motion/react';
import { ScrollReveal } from '../motion';
import { ScrollHorizonSvg } from './ScrollHorizonSvg';
import { MANDATE_CONTENT } from '../../data/homepageData';

/**
 * Beat 2: Explain Purpose & Philosophy (WhereWeHelpSection)
 * Scroll-drawn horizon SVG connects Today's Focus to Long-Term Direction.
 */
export function WhereWeHelpSection() {
  const sectionRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'center center'],
  });

  return (
    <section
      ref={sectionRef}
      aria-labelledby="mandate-heading"
      className="w-full py-12 lg:py-16 border-b border-border bg-background text-foreground"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 space-y-8">
        <ScrollReveal direction="up">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Left: Eyebrow + H2 + Discovery Links */}
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-royal dark:text-cyan">
                {MANDATE_CONTENT.eyebrow}
              </p>
              <h2
                id="mandate-heading"
                className="font-serif font-bold text-2xl sm:text-4xl text-foreground tracking-[-0.015em] leading-[1.15]"
              >
                {MANDATE_CONTENT.title}
              </h2>
              <div className="pt-2 flex flex-wrap items-center gap-5">
                {MANDATE_CONTENT.links.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-royal dark:text-cyan hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal rounded-sm"
                  >
                    <span>{link.label}</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>

            {/* Right: Present Focus vs. Long-Term Direction + Scroll-Drawn Horizon */}
            <div className="lg:col-span-7 space-y-6">
              <ScrollHorizonSvg scrollYProgress={scrollYProgress} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 lg:gap-8">
                <div className="border-t-2 border-royal pt-4 space-y-2">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-foreground">
                    {MANDATE_CONTENT.todayHeading}
                  </h3>
                  <p className="text-sm sm:text-base text-muted leading-relaxed">
                    {MANDATE_CONTENT.todayBody}
                  </p>
                </div>
                <div className="border-t-2 border-border pt-4 space-y-2">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-foreground">
                    {MANDATE_CONTENT.visionHeading}
                  </h3>
                  <p className="text-sm sm:text-base text-muted leading-relaxed">
                    {MANDATE_CONTENT.visionBody}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
