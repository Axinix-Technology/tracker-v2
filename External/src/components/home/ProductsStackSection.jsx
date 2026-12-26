import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { PRODUCTS_SHOWCASE } from '../../data/homepageData';

const EASE_OUT = [0.22, 1, 0.36, 1];

// Exact diagonal rounded parallelogram silhouette inspired by Desktop - 3 reference
const STACK_VIEWBOX = '0 0 842.39 492.43';
const STACK_PATH_PX =
  'M 28.10 46.69 Q 0.00 0.00 54.42 2.77 L 515.04 26.19 Q 529.54 26.93 537.64 38.98 L 812.03 447.25 Q 842.39 492.43 787.96 492.43 L 312.82 492.43 Q 296.43 492.43 287.98 478.39 L 28.10 46.69 Z';
const STACK_PATH_NORM =
  'M 0.0334 0.0948 Q 0.0000 0.0000 0.0646 0.0056 L 0.6114 0.0532 Q 0.6286 0.0547 0.6382 0.0792 L 0.9640 0.9083 Q 1.0000 1.0000 0.9354 1.0000 L 0.3714 1.0000 Q 0.3519 1.0000 0.3419 0.9715 L 0.0334 0.0948 Z';

const LAYER_COLORS = ['#4A89C8', '#7972C4', '#A2519E'];

/**
 * ProductsStackSection — 2:6 Asymmetric Full-Viewport 3D Stacked Product Deck
 * - Left 2 cols (~25%): Editorial title + script accent + clean 4-product vertical rail.
 * - Right 6 cols (~75%): Nearly full-viewport-height 3D skewed polygon deck.
 * - Touch / Click Peel Animation: Tapping/clicking or swiping the top card smoothly peels it
 *   away to reveal the second product underneath, cycling through all 4 Axinix systems.
 */
export function ProductsStackSection() {
  const shouldReduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);

  const count = PRODUCTS_SHOWCASE.length;
  const activeProduct = PRODUCTS_SHOWCASE[activeIndex] || PRODUCTS_SHOWCASE[0];

  const handleNextProduct = () => {
    setActiveIndex((prev) => (prev + 1) % count);
  };

  return (
    <section
      id="products"
      aria-labelledby="products-section-heading"
      className="relative w-full min-h-[96svh] bg-transparent text-[var(--ink-primary)] overflow-x-clip flex items-center py-14 sm:py-16 px-6 sm:px-10 lg:px-12"
    >
      {/* Shared SVG clipPath matching exact rounded diagonal card geometry */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <clipPath id="axinix-stack-deck-clip" clipPathUnits="objectBoundingBox">
            <path d={STACK_PATH_NORM} />
          </clipPath>
        </defs>
      </svg>

      {/* 2 : 6 Asymmetric Layout Grid */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-8 gap-8 lg:gap-6 items-center">
        {/* LEFT 2 COLUMNS (~25%): Heading + Product Rail + Quiet Description */}
        <div className="lg:col-span-2 flex flex-col justify-between gap-8 lg:min-h-[76svh] py-2">
          <div className="space-y-2">
            <h2
              id="products-section-heading"
              style={{
                fontFamily: "'Instrument Serif', Georgia, serif",
                fontWeight: 400,
                lineHeight: 1.05,
                letterSpacing: '-0.01em',
              }}
              className="font-normal text-[clamp(2.3rem,3.35vw,3.45rem)] text-[var(--ink-primary)]"
            >
              Products
              <br />
              that run
            </h2>
            <span
              className="block text-[var(--accent-script)] text-[clamp(2.2rem,3.3vw,3.3rem)] leading-[0.88]"
              style={{ fontFamily: "'Caveat', cursive", fontWeight: 400 }}
            >
              real Operations
            </span>
          </div>

          {/* 4-Product Selector Rail */}
          <div className="relative pl-4 border-l border-[var(--rule-hairline)] space-y-1.5">
            {PRODUCTS_SHOWCASE.map((product, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className="relative w-full text-left px-3 py-2.5 rounded-sm transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                >
                  {isActive && (
                    <motion.span
                      layoutId="deck-active-rail-pill"
                      className="absolute inset-0 rounded-sm bg-[var(--accent-primary)]"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span
                    className={`relative z-10 text-[16px] sm:text-[17px] font-medium transition-colors ${
                      isActive
                        ? 'text-[var(--accent-contrast-ink)] font-semibold'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {product.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Product One-Line Summary + Actions */}
          <div className="space-y-4">
            <AnimatePresence mode="wait">
              <motion.p
                key={activeProduct.id}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
                className="text-pretty text-[14px] leading-[1.55] text-[var(--ink-secondary)]"
              >
                {activeProduct.description}
              </motion.p>
            </AnimatePresence>

            <div className="flex flex-wrap items-center gap-4">
              <Link
                to={activeProduct.demoTo}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-contrast-ink)] text-[13px] font-semibold transition-colors"
              >
                <span>Book a demo</span>
                <ArrowUpRight size={14} strokeWidth={2.3} />
              </Link>
              <Link
                to={activeProduct.exploreTo}
                className="text-[13px] font-medium text-[var(--ink-primary)] hover:text-[var(--accent-primary)] underline underline-offset-4 transition-colors"
              >
                Explore
              </Link>
            </div>
          </div>
        </div>

        {/* RIGHT 6 COLUMNS (~75%): Massive Almost-Full-Viewport 3D Stacked Peel Deck */}
        <div className="lg:col-span-6 relative flex flex-col items-center justify-center lg:min-h-[82svh] [perspective:1400px]">
          <div className="relative w-full max-w-[1040px] aspect-[842/492] select-none">
            {/* 3 Cascading Backing Polygon Layers (matching Desktop - 3 diagonal depth) */}
            {LAYER_COLORS.map((hex, idx) => {
              const offsetStep = 3 - idx;
              return (
                <svg
                  key={hex}
                  viewBox={STACK_VIEWBOX}
                  aria-hidden="true"
                  className="hidden sm:block absolute inset-0 w-full h-full pointer-events-none transition-transform duration-500"
                  style={{
                    transform: `translate(${-offsetStep * 4.2}%, ${-offsetStep * 3.1}%)`,
                  }}
                >
                  <path
                    d={STACK_PATH_PX}
                    fill={hex}
                    fillOpacity={0.56 - idx * 0.08}
                    stroke="rgba(255,255,255,0.2)"
                    strokeWidth="1.2"
                  />
                </svg>
              );
            })}

            {/* Click / Touch Top Slide Peel Stack — Reveals the Next Product Underneath */}
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.button
                key={activeProduct.id}
                type="button"
                onClick={handleNextProduct}
                aria-label={`Viewing ${activeProduct.name}. Tap to peel and reveal next product.`}
                initial={
                  shouldReduceMotion
                    ? false
                    : { opacity: 0, x: 46, y: 24, scale: 0.94, rotateZ: 1.5 }
                }
                animate={{ opacity: 1, x: 0, y: 0, scale: 1, rotateZ: 0 }}
                exit={
                  shouldReduceMotion
                    ? undefined
                    : { opacity: 0, x: -120, y: -38, scale: 0.92, rotateZ: -4.5 }
                }
                whileHover={shouldReduceMotion ? undefined : { y: -4 }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
                drag={shouldReduceMotion ? false : 'x'}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.22}
                onDragEnd={(_, info) => {
                  if (Math.abs(info.offset.x) > 70) handleNextProduct();
                }}
                transition={{ duration: 0.42, ease: EASE_OUT }}
                className="relative z-20 block w-full h-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-2xl"
              >
                <div
                  className="relative w-full h-full overflow-hidden bg-[#0D101B] shadow-[0_28px_60px_rgba(0,0,0,0.42)]"
                  style={{ clipPath: 'url(#axinix-stack-deck-clip)' }}
                >
                  <img
                    src={
                      activeProduct.id === 'workhub'
                        ? '/images/unio-task-workspace.png'
                        : activeProduct.image
                    }
                    alt={`${activeProduct.name} workspace`}
                    className="w-full h-full object-cover object-left-top"
                  />
                </div>
              </motion.button>
            </AnimatePresence>
          </div>

          {/* Minimal Tactile Affordance Below Deck */}
          <button
            type="button"
            onClick={handleNextProduct}
            className="mt-5 inline-flex items-center gap-1.5 min-h-[44px] font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--ink-secondary)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
          >
            <span>
              Tap slide to peel · 0{activeIndex + 1} / 0{count}
            </span>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </section>
  );
}
