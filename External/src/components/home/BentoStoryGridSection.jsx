import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useScroll } from 'motion/react';
import { ScrollReveal } from '../motion';
import { WorkflowFlowSvg } from './WorkflowFlowSvg';
import {
  FocusDiagramSvg,
  ScaleOrbitSvg,
  PermissionsTreeSvg,
  DataIsolationSvg,
  ModularGrowthSvg,
} from './MosaicDiagrams';
import { ENGAGEMENT_CONTENT, MANDATE_CONTENT } from '../../data/homepageData';

/**
 * BentoStoryGridSection
 * Purely scroll-driven interlocking Mosaic Grid of custom SVG diagrams.
 * Zero click-switches; scrolling continuously drives the Scattered -> Shared diagram.
 */
export function BentoStoryGridSection() {
  const sectionRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'center center'],
  });

  return (
    <section
      ref={sectionRef}
      aria-labelledby="bento-overview-heading"
      className="w-full py-14 lg:py-20 border-b border-border bg-grey text-foreground"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 space-y-8">
        <ScrollReveal direction="up">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-royal dark:text-cyan">
                Why Axinix
              </p>
              <h2
                id="bento-overview-heading"
                className="font-serif font-bold text-3xl sm:text-4xl text-foreground tracking-[-0.02em] leading-[1.1]"
              >
                Built for Clarity. Designed to Scale.
              </h2>
            </div>
            <div className="flex items-center gap-5">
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
        </ScrollReveal>

        {/* Interlocking 12-Column Visual Mosaic Grid */}
        <div className="grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 auto-rows-[minmax(145px,auto)] gap-4">
          {/* Tile 1 (5x2): Scroll-Driven Scattered Detours vs. Uninterrupted Shared Flow */}
          <div className="md:col-span-6 lg:col-span-5 lg:row-span-2 rounded-2xl border border-border bg-card p-6 flex flex-col justify-between gap-4 shadow-sm">
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-royal dark:text-cyan">
                Scroll to Compare
              </span>
              <h3 className="font-serif font-bold text-xl text-foreground">
                Fewer Detours. Every Stage Connected.
              </h3>
            </div>

            <WorkflowFlowSvg scrollYProgress={scrollYProgress} />
          </div>

          {/* Tile 2 (4x1): Today's Focus Diagram */}
          <div className="md:col-span-3 lg:col-span-4 rounded-2xl border border-border bg-card p-5 flex flex-col justify-between gap-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-lg text-foreground">
                Everyday Operations
              </h3>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-royal dark:text-cyan">
                Today
              </span>
            </div>
            <FocusDiagramSvg />
          </div>

          {/* Tile 3 (3x2 Obsidian): Scale Orbit Diagram */}
          <div className="md:col-span-3 lg:col-span-3 lg:row-span-2 rounded-2xl border border-white/10 bg-[#061126] text-white p-6 flex flex-col justify-between gap-4 shadow-md">
            <div className="space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E5C378]">
                Direction
              </span>
              <h3 className="font-serif font-bold text-xl text-white">
                Built to Scale
              </h3>
            </div>
            <ScaleOrbitSvg />
            <Link
              to="/about"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E5C378] hover:underline"
            >
              <span>About Axinix</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          {/* Tile 4 (4x1): Role-Based Permissions Diagram */}
          <div className="md:col-span-3 lg:col-span-4 rounded-2xl border border-border bg-card p-5 flex flex-col justify-between gap-2 shadow-sm">
            <h3 className="font-serif font-bold text-lg text-foreground">
              {ENGAGEMENT_CONTENT.assurances[1].title}
            </h3>
            <PermissionsTreeSvg />
          </div>

          {/* Tile 5 (7x1): Separated Company Data Diagram */}
          <div className="md:col-span-3 lg:col-span-7 rounded-2xl border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1 shrink-0">
              <h3 className="font-serif font-bold text-lg text-foreground">
                {ENGAGEMENT_CONTENT.assurances[0].title}
              </h3>
              <p className="text-xs text-muted">Dedicated database per business</p>
            </div>
            <div className="w-full sm:max-w-sm">
              <DataIsolationSvg />
            </div>
          </div>

          {/* Tile 6 (5x1): Designed for Changing Operations Diagram */}
          <div className="md:col-span-3 lg:col-span-5 rounded-2xl border border-border bg-card p-5 flex flex-col justify-between gap-2 shadow-sm">
            <h3 className="font-serif font-bold text-lg text-foreground">
              {ENGAGEMENT_CONTENT.assurances[2].title}
            </h3>
            <ModularGrowthSvg />
          </div>
        </div>
      </div>
    </section>
  );
}
