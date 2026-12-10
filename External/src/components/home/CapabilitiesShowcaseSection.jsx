import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { motion, useScroll, useTransform, useReducedMotion } from 'motion/react';
import { OrgRoadmapSvg } from './OrgRoadmapSvg';
import { CAPABILITIES_CONTENT } from '../../data/homepageData';

/**
 * Stage 3 (Dark #061126 — Full-Screen Scroll-Driven Vector Roadmap):
 * Features enter + exit scroll choreography alongside the sticky OrgRoadmapSvg.
 */
export function CapabilitiesShowcaseSection() {
  const { eyebrow, title, tabs } = CAPABILITIES_CONTENT;
  const [activeIndex, setActiveIndex] = useState(0);
  const chapterRefs = useRef([]);
  const sectionRef = useRef(null);
  const shouldReduceMotion = useReducedMotion();
  const activeTab = tabs[activeIndex] || tabs[0];

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const headerOpacity = useTransform(scrollYProgress, [0, 0.14, 0.88, 1], [0, 1, 1, 0]);
  const headerY = useTransform(scrollYProgress, [0, 0.16, 0.88, 1], [36, 0, 0, -36]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute('data-chapter-index'));
            if (!Number.isNaN(idx)) {
              setActiveIndex(idx);
            }
          }
        });
      },
      {
        rootMargin: '-38% 0px -38% 0px',
        threshold: 0.1,
      }
    );

    chapterRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-labelledby="capabilities-heading"
      className="w-full py-8 lg:py-12 bg-[#061126] text-white border-b border-white/10"
    >
      <div className="w-full px-[4vw] space-y-6">
        <motion.div
          style={shouldReduceMotion ? undefined : { opacity: headerOpacity, y: headerY }}
          className="space-y-1.5 max-w-xl"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E5C378]">
            {eyebrow}
          </p>
          <h2
            id="capabilities-heading"
            className="font-serif font-bold text-xl sm:text-2xl lg:text-3xl text-white tracking-[-0.02em] leading-[1.12]"
          >
            {title}
          </h2>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          {/* Left: 3 Compact Borderless Editorial Scroll Beats */}
          <div className="lg:col-span-5 space-y-5 lg:space-y-8 py-1">
            {tabs.map((tab, index) => {
              const isSelected = index === activeIndex;
              return (
                <motion.article
                  key={tab.id}
                  ref={(el) => {
                    chapterRefs.current[index] = el;
                  }}
                  data-chapter-index={index}
                  animate={
                    shouldReduceMotion
                      ? undefined
                      : { opacity: isSelected ? 1 : 0.38, x: isSelected ? 6 : 0 }
                  }
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                  className={`border-l-2 pl-5 space-y-1.5 ${
                    isSelected ? 'border-[#1CC7F4]' : 'border-white/15'
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E5C378]">
                    0{index + 1} · {tab.label}
                  </p>
                  <h3 className="font-serif font-bold text-base sm:text-lg text-white leading-snug">
                    {tab.headline}
                  </h3>
                  <Link
                    to={tab.cta.to}
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1CC7F4] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CC7F4] rounded-sm pt-0.5"
                  >
                    <span>{tab.cta.label}</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </motion.article>
              );
            })}
          </div>

          {/* Right: Sticky Full-Bleed Organizational Vector Roadmap */}
          <div className="lg:col-span-7 lg:sticky lg:top-24 max-w-[540px] w-full lg:ml-auto">
            <OrgRoadmapSvg activeId={activeTab.id} />
          </div>
        </div>
      </div>
    </section>
  );
}
