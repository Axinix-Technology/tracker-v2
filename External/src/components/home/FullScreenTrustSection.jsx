import React, { useRef, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { motion, useInView, useReducedMotion } from 'motion/react';

/**
 * Stage 4 — Why Choose Axinix & Starting Paths (FullScreenTrustSection)
 * Hand-authored, theme-aware vector architecture with custom SVG icons for:
 * - Separated Company Data (dedicated database cylinders + boundary)
 * - Role-Based Permissions (hierarchy tree)
 * - Designed for Change (modular growth blocks)
 * Forking cleanly into Path 01 (Use Workhub Ready-Made) and Path 02 (Build Custom Software).
 */
export function FullScreenTrustSection() {
  const sectionRef = useRef(null);
  const shouldReduceMotion = useReducedMotion();
  const isInView = useInView(sectionRef, { amount: 0.15, once: true });
  const active = shouldReduceMotion || isInView;

  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(min-width: 1024px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const pillars = isDesktop
    ? [
        { id: 'trust-data', x: 60, y: 24, title: 'Separated Company Data', sub: 'Dedicated database per business' },
        { id: 'trust-permissions', x: 420, y: 24, title: 'Role-Based Permissions', sub: 'Admin · Manager · Branch · Staff' },
        { id: 'trust-change', x: 780, y: 24, title: 'Designed for Change', sub: '+ Team · + Branch · + Feature' },
      ]
    : [
        { id: 'trust-data', x: 24, y: 20, title: 'Separated Company Data', sub: 'Dedicated database per business' },
        { id: 'trust-permissions', x: 24, y: 126, title: 'Role-Based Permissions', sub: 'Admin · Manager · Branch · Staff' },
        { id: 'trust-change', x: 24, y: 232, title: 'Designed for Change', sub: '+ Team · + Branch · + Feature' },
      ];

  const renderPillarIcon = (id) => {
    switch (id) {
      case 'trust-data':
        return (
          <g stroke="#0E77C6" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <ellipse cx="0" cy="-9" rx="11" ry="4.5" fill="none" />
            <path d="M -11 -9 V 0 C -11 2.5, -6 4.5, 0 4.5 C 6 4.5, 11 2.5, 11 0 V -9" fill="none" />
            <path d="M -11 0 V 9 C -11 11.5, -6 13.5, 0 13.5 C 6 13.5, 11 11.5, 11 9 V 0" fill="none" />
          </g>
        );
      case 'trust-permissions':
        return (
          <g stroke="#05B292" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="-4" y="-12" width="8" height="7" rx="1.5" fill="none" />
            <path d="M 0 -5 V 1 M -10 1 H 10 M -10 1 V 5 M 0 1 V 5 M 10 1 V 5" fill="none" />
            <rect x="-13" y="5" width="6" height="6" rx="1.5" fill="none" />
            <rect x="-3" y="5" width="6" height="6" rx="1.5" fill="none" />
            <rect x="7" y="5" width="6" height="6" rx="1.5" fill="none" />
          </g>
        );
      default:
        return (
          <g stroke="#0E77C6" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="-12" y="-11" width="10" height="10" rx="2" fill="none" />
            <rect x="2" y="-11" width="10" height="10" rx="2" fill="none" />
            <rect x="-12" y="3" width="10" height="10" rx="2" fill="none" />
            <line x1="7" y1="3" x2="7" y2="13" />
            <line x1="2" y1="8" x2="12" y2="8" />
          </g>
        );
    }
  };

  return (
    <section
      ref={sectionRef}
      aria-labelledby="trust-stage-heading"
      className="w-full min-h-[72dvh] bg-background text-foreground flex flex-col justify-center py-10 lg:py-12 overflow-hidden transition-colors"
    >
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
        animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="w-full px-[4vw] space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 max-w-[960px] mx-auto w-full">
          <div className="space-y-1.5 max-w-xl">
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted">
              Why Choose Axinix
            </p>
            <h2
              id="trust-stage-heading"
              className="font-serif font-bold text-xl sm:text-3xl text-foreground tracking-[-0.02em] leading-[1.1]"
            >
              Start With Workhub, or Build Custom.
            </h2>
          </div>
          <div className="flex items-center gap-6">
            <Link
              to="/workhub"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-royal dark:text-cyan hover:underline"
            >
              <span>Configure Workhub</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <Link
              to="/solutions"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground hover:underline"
            >
              <span>Explore Solutions</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>

        {isDesktop ? (
          <div className="w-full max-w-[960px] mx-auto">
            <svg
              viewBox="0 0 1140 390"
              fill="none"
              role="img"
              aria-label="Vector architecture showing Separated Company Data, Role-Based Permissions, and Designed for Change converging into Path 01 Use Workhub Ready-Made and Path 02 Build Custom Software"
              className="w-full h-auto"
            >
              <title>Why choose Axinix and how to start</title>
              <desc>
                Three foundation pillars—Separated Company Data, Role-Based Permissions, and Designed for Change—feed into two clear starting paths: Use Workhub Ready-Made or Build Custom Software.
              </desc>

              {/* 3 Top Foundation Pillars with Custom Vector Icons */}
              {pillars.map((pillar, idx) => {
                const cx = pillar.x + 150;
                return (
                  <g key={pillar.id} id={pillar.id}>
                    <motion.g
                      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                      animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
                      transition={{ duration: 0.45, delay: active ? idx * 0.1 : 0 }}
                    >
                      <rect
                        x={pillar.x}
                        y={pillar.y}
                        width="300"
                        height="98"
                        rx="14"
                        fill="var(--card)"
                        stroke="var(--ln)"
                        strokeWidth="1.35"
                      />
                      <circle cx={pillar.x + 38} cy={pillar.y + 49} r="22" fill="var(--bg)" stroke="var(--ln)" strokeWidth="1.25" />
                      <g transform={`translate(${pillar.x + 38}, ${pillar.y + 49})`}>
                        {renderPillarIcon(pillar.id)}
                      </g>
                      <text
                        x={pillar.x + 74}
                        y={pillar.y + 43}
                        fill="var(--fg)"
                        fontSize="14.5"
                        fontWeight="700"
                        fontFamily="Playfair Display, Georgia, serif"
                      >
                        {pillar.title}
                      </text>
                      <text
                        x={pillar.x + 74}
                        y={pillar.y + 66}
                        fill="var(--mut)"
                        fontSize="11.5"
                        fontWeight="500"
                        fontFamily="Inter, sans-serif"
                      >
                        {pillar.sub}
                      </text>
                    </motion.g>

                    {/* Drop line into horizontal trust bus */}
                    <motion.line
                      x1={cx}
                      y1="122"
                      x2={cx}
                      y2="188"
                      stroke="#0E77C6"
                      strokeOpacity="0.6"
                      strokeWidth="1.75"
                      initial={shouldReduceMotion ? false : { pathLength: 0 }}
                      animate={active ? { pathLength: 1 } : { pathLength: 0 }}
                      transition={{ duration: 0.45, delay: active ? 0.25 + idx * 0.08 : 0 }}
                    />
                  </g>
                );
              })}

              {/* Horizontal Trust Bus */}
              <line x1="210" y1="188" x2="930" y2="188" stroke="var(--ln)" strokeWidth="1.5" />
              <motion.line
                x1="210"
                y1="188"
                x2="930"
                y2="188"
                stroke="#0E77C6"
                strokeWidth="2.5"
                strokeLinecap="round"
                initial={shouldReduceMotion ? false : { pathLength: 0 }}
                animate={active ? { pathLength: 1 } : { pathLength: 0 }}
                transition={{ duration: 0.7, delay: 0.35, ease: 'easeOut' }}
              />

              {/* Moving signal pulse along trust bus */}
              {!shouldReduceMotion && active && (
                <>
                  <motion.circle
                    cy="188"
                    r="3.5"
                    fill="#1CC7F4"
                    animate={{ cx: [210, 570], opacity: [0, 1, 0] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                  />
                  <motion.circle
                    cy="188"
                    r="3.5"
                    fill="#05B292"
                    animate={{ cx: [930, 570], opacity: [0, 1, 0] }}
                    transition={{ duration: 2.2, delay: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                  />
                </>
              )}

              {/* Fork into Two Starting Paths */}
              <motion.path
                d="M 570 188 C 570 226, 330 222, 330 258"
                stroke="#0E77C6"
                strokeWidth="1.75"
                initial={shouldReduceMotion ? false : { pathLength: 0 }}
                animate={active ? { pathLength: 1 } : { pathLength: 0 }}
                transition={{ duration: 0.5, delay: 0.5 }}
              />
              <motion.path
                d="M 570 188 C 570 226, 810 222, 810 258"
                stroke="#05B292"
                strokeWidth="1.75"
                initial={shouldReduceMotion ? false : { pathLength: 0 }}
                animate={active ? { pathLength: 1 } : { pathLength: 0 }}
                transition={{ duration: 0.5, delay: 0.5 }}
              />
              <circle cx="570" cy="188" r="5" fill="#0E77C6" />

              {/* Path 01: Use Workhub Ready-Made */}
              <motion.g
                id="path-workhub"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
                transition={{ duration: 0.45, delay: 0.65 }}
              >
                <rect x="130" y="258" width="400" height="92" rx="14" fill="var(--card)" stroke="#0E77C6" strokeWidth="1.75" />
                <g transform="translate(172, 304)" stroke="#0E77C6" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="-12" y="-12" width="10" height="10" rx="2" fill="none" />
                  <rect x="2" y="-12" width="10" height="10" rx="2" fill="none" />
                  <rect x="-12" y="2" width="10" height="10" rx="2" fill="none" />
                  <rect x="2" y="2" width="10" height="10" rx="2" fill="none" />
                </g>
                <text x="206" y="294" fill="#0E77C6" fontSize="11" fontWeight="700" letterSpacing="0.1em" fontFamily="Inter, sans-serif">
                  PATH 01 · READY-MADE PLATFORM
                </text>
                <text x="206" y="322" fill="var(--fg)" fontSize="18" fontWeight="700" fontFamily="Playfair Display, Georgia, serif">
                  Use Workhub Ready-Made
                </text>
              </motion.g>

              {/* Path 02: Build Custom Software */}
              <motion.g
                id="path-custom"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
                transition={{ duration: 0.45, delay: 0.75 }}
              >
                <rect x="610" y="258" width="400" height="92" rx="14" fill="var(--card)" stroke="#05B292" strokeWidth="1.75" />
                <g transform="translate(652, 304)" stroke="#05B292" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="-6,-6 -12,0 -6,6" fill="none" />
                  <polyline points="6,-6 12,0 6,6" fill="none" />
                  <line x1="2" y1="-9" x2="-2" y2="9" />
                </g>
                <text x="686" y="294" fill="#05B292" fontSize="11" fontWeight="700" letterSpacing="0.1em" fontFamily="Inter, sans-serif">
                  PATH 02 · TAILORED ENGINEERING
                </text>
                <text x="686" y="322" fill="var(--fg)" fontSize="18" fontWeight="700" fontFamily="Playfair Display, Georgia, serif">
                  Build Custom Software
                </text>
              </motion.g>
            </svg>
          </div>
        ) : (
          /* Mobile & Tablet Vertical Recomposition */
          <div className="w-full max-w-[460px] mx-auto">
            <svg
              viewBox="0 0 420 590"
              fill="none"
              role="img"
              aria-label="Vertical view of Axinix trust pillars and two starting paths"
              className="w-full h-auto"
            >
              <title>Why choose Axinix and how to start</title>
              <desc>
                Three foundation pillars connecting downward to Workhub Ready-Made and Custom Software paths.
              </desc>

              {/* Vertical spine connecting the 3 pillars */}
              <line x1="56" y1="64" x2="56" y2="360" stroke="var(--ln)" strokeWidth="1.5" />

              {pillars.map((pillar, idx) => (
                <motion.g
                  key={pillar.id}
                  initial={shouldReduceMotion ? false : { opacity: 0, x: -10 }}
                  animate={active ? { opacity: 1, x: 0 } : { opacity: 0, x: -10 }}
                  transition={{ duration: 0.4, delay: idx * 0.1 }}
                >
                  <rect
                    x={pillar.x}
                    y={pillar.y}
                    width="372"
                    height="84"
                    rx="12"
                    fill="var(--card)"
                    stroke="var(--ln)"
                    strokeWidth="1.35"
                  />
                  <circle cx="56" cy={pillar.y + 42} r="20" fill="var(--bg)" stroke="var(--ln)" strokeWidth="1.25" />
                  <g transform={`translate(56, ${pillar.y + 42})`}>
                    {renderPillarIcon(pillar.id)}
                  </g>
                  <text
                    x="90"
                    y={pillar.y + 36}
                    fill="var(--fg)"
                    fontSize="14"
                    fontWeight="700"
                    fontFamily="Playfair Display, Georgia, serif"
                  >
                    {pillar.title}
                  </text>
                  <text
                    x="90"
                    y={pillar.y + 58}
                    fill="var(--mut)"
                    fontSize="11.5"
                    fontWeight="500"
                    fontFamily="Inter, sans-serif"
                  >
                    {pillar.sub}
                  </text>
                </motion.g>
              ))}

              {/* Connector to 2 paths */}
              <path d="M 210 316 V 360 M 210 360 C 210 374, 114 374, 114 388 M 210 360 C 210 374, 306 374, 306 388" stroke="#0E77C6" strokeWidth="1.75" />

              <rect x="24" y="388" width="372" height="80" rx="12" fill="var(--card)" stroke="#0E77C6" strokeWidth="1.75" />
              <text x="44" y="418" fill="#0E77C6" fontSize="10.5" fontWeight="700" letterSpacing="0.1em" fontFamily="Inter, sans-serif">
                PATH 01 · READY-MADE
              </text>
              <text x="44" y="446" fill="var(--fg)" fontSize="17" fontWeight="700" fontFamily="Playfair Display, Georgia, serif">
                Use Workhub Ready-Made
              </text>

              <rect x="24" y="486" width="372" height="80" rx="12" fill="var(--card)" stroke="#05B292" strokeWidth="1.75" />
              <text x="44" y="516" fill="#05B292" fontSize="10.5" fontWeight="700" letterSpacing="0.1em" fontFamily="Inter, sans-serif">
                PATH 02 · TAILORED
              </text>
              <text x="44" y="544" fill="var(--fg)" fontSize="17" fontWeight="700" fontFamily="Playfair Display, Georgia, serif">
                Build Custom Software
              </text>
            </svg>
          </div>
        )}
      </motion.div>
    </section>
  );
}
