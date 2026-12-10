import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ScrollReveal } from '../motion';
import { TwoPathsSvg } from './MosaicDiagrams';
import { ENGAGEMENT_CONTENT } from '../../data/homepageData';

/**
 * Beat 5: How to Start With Axinix (EngagementPathsSection)
 * Visual-first fork diagram + 2 concise path cards.
 */
export function EngagementPathsSection() {
  const { eyebrow, title, paths } = ENGAGEMENT_CONTENT;

  return (
    <section
      aria-labelledby="engagement-heading"
      className="w-full py-14 lg:py-20 bg-grey text-foreground"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 space-y-8">
        <ScrollReveal direction="up">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-royal dark:text-cyan">
              {eyebrow}
            </p>
            <h2
              id="engagement-heading"
              className="font-serif font-bold text-3xl sm:text-4xl text-foreground tracking-[-0.02em] leading-[1.12]"
            >
              {title}
            </h2>
          </div>
        </ScrollReveal>

        {/* Visual Two-Path Fork SVG */}
        <TwoPathsSvg />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {paths.map((path) => (
            <div
              key={path.title}
              className="rounded-2xl border border-border bg-card p-6 space-y-3 shadow-sm flex flex-col justify-between hover:border-royal/40 transition-colors"
            >
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-gold-text">
                  {path.badge}
                </p>
                <h3 className="font-serif font-bold text-xl text-foreground">
                  {path.title}
                </h3>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-5">
                <Link
                  to={path.cta.to}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-royal dark:text-cyan hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal rounded-sm"
                >
                  <span>{path.cta.label}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
                {path.secondaryLink && (
                  <Link
                    to={path.secondaryLink.to}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal rounded-sm"
                  >
                    <span>{path.secondaryLink.label}</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
