import React, { useEffect, useRef, useState } from 'react';

const SILHOUETTE_SRC = '/images/runner-silhouette.jpg';
const LOGO_SRC = '/axinix-emblem.svg';
const LAPTOP_SRC = '/laptop.png';

const ORANGE = '#FF5A1F';
const NAVY = '#0F172A';

// Orange Wave: 0.5-1.1s total
const LETTERS = ['A', 'X', 'I', 'N', 'I', 'X'];

const HERO_WORD_BANK = [
  { text: 'Built', font: 'Caveat', weight: 700 },
  { text: 'to', font: 'Caveat', weight: 700 },
  { text: 'run', font: 'Caveat', weight: 700 },
  { text: 'daily', font: 'Caveat', weight: 700 },
  { text: 'ERP,', font: 'Inter', weight: 700 },
  { text: 'POS', font: 'Inter', weight: 700 },
  { text: '&', font: 'Inter', weight: 700 },
  { text: 'Team', font: 'Inter', weight: 700 },
  { text: 'Software.', font: 'Inter', weight: 700 },
  { text: 'One', font: 'Inter', weight: 700 },
  { text: 'system', font: 'Inter', weight: 700 },
  { text: 'for', font: 'Inter', weight: 700 },
  { text: 'retail', font: 'Inter', weight: 700 },
  { text: 'stock,', font: 'Inter', weight: 700 },
  { text: 'cafe', font: 'Inter', weight: 700 },
  { text: 'billing,', font: 'Inter', weight: 700 },
  { text: 'school', font: 'Inter', weight: 700 },
  { text: 'apps,', font: 'Inter', weight: 700 },
  { text: 'and', font: 'Inter', weight: 700 },
  { text: 'team', font: 'Inter', weight: 700 },
  { text: 'ops.', font: 'Inter', weight: 700 },
];

// Timeline (seconds)
const RUNNER_IN_START = 0.8;
const RUNNER_IN_END = 1.4;
const RUNNER_HOLD_END = 1.9;
const SCATTER_FADE_DUR = 0.65; // unified smooth explode fade
const SCATTER_MAX_DELAY = 0; // unified explode with zero staggered frame lag
const CANVAS_END = RUNNER_HOLD_END + SCATTER_MAX_DELAY + SCATTER_FADE_DUR; // 2.55s
const REVEAL_START = 2.5; // ~80% words faded -> start 900ms home transition
const REVEAL_DUR_MS = 900;
const REVEAL_END = REVEAL_START + REVEAL_DUR_MS / 1000; // 3.4s

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Pre-render each unique (text, color, font, weight) ONCE into an offscreen bitmap
 * so the rAF loop NEVER calls fillText or sets ctx.font.
 */
function buildWordBitmapCache(dpr) {
  const cache = new Map();
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return cache;

  const baseRenderSize = 24;

  const makeEntry = (text, color, font, weight) => {
    const key = `${text}|${color}|${font}|${weight}`;
    if (cache.has(key)) return key;

    probe.font = `${weight} ${baseRenderSize}px "${font}", sans-serif`;
    const metrics = probe.measureText(text);
    const w = Math.ceil(metrics.width + 8);
    const h = Math.ceil(baseRenderSize * 1.45);

    const bmp = document.createElement('canvas');
    bmp.width = Math.round(w * dpr);
    bmp.height = Math.round(h * dpr);
    const bctx = bmp.getContext('2d');
    if (bctx) {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.fillStyle = color;
      bctx.font = `${weight} ${baseRenderSize}px "${font}", sans-serif`;
      bctx.textAlign = 'center';
      bctx.textBaseline = 'middle';
      bctx.fillText(text, w / 2, h / 2);
    }

    cache.set(key, { canvas: bmp, w, h, baseSize: baseRenderSize });
    return key;
  };

  for (const entry of HERO_WORD_BANK) {
    makeEntry(entry.text, ORANGE, entry.font, entry.weight);
    makeEntry(entry.text, NAVY, entry.font, entry.weight);
  }

  return cache;
}

function createRunnerMask(img, screenW, screenH, slotRect, dpr) {
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = Math.round(screenW * dpr);
  maskCanvas.height = Math.round(screenH * dpr);
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!mctx) return null;

  mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  mctx.fillStyle = '#ffffff';
  mctx.fillRect(0, 0, screenW, screenH);

  const drawSize = Math.min(slotRect.width, slotRect.height);
  const drawW = drawSize;
  const drawH = drawSize * (img.height / img.width);
  const leftPad = slotRect.left + (slotRect.width - drawW) / 2;
  const topPad = slotRect.top + (slotRect.height - drawH) / 2;

  mctx.drawImage(img, leftPad, topPad, drawW, drawH);

  const imgData = mctx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum >= 225) {
      data[i + 3] = 0;
    } else if (lum > 140) {
      data[i + 3] = Math.round(((225 - lum) / 85) * 255);
    } else {
      data[i + 3] = 255;
    }
    data[i] = 0;
    data[i + 1] = 0;
    data[i + 2] = 0;
  }
  mctx.putImageData(imgData, 0, 0);

  return {
    maskCanvas,
    maskData: data,
    maskW: maskCanvas.width,
    maskH: maskCanvas.height,
    bounds: { x: leftPad, y: topPad, w: drawW, h: drawH },
  };
}

function buildPrecomputedRunnerAndParticles(maskInfo, bitmapCache, screenW, screenH, dpr) {
  const { maskData, maskW, maskH, bounds } = maskInfo;
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return null;

  const runnerStaticCanvas = document.createElement('canvas');
  runnerStaticCanvas.width = Math.round(screenW * dpr);
  runnerStaticCanvas.height = Math.round(screenH * dpr);
  const rctx = runnerStaticCanvas.getContext('2d');
  if (!rctx) return null;

  rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  rctx.textAlign = 'center';
  rctx.textBaseline = 'middle';

  const allInside = [];
  const fontSize = bounds.w < 240 ? 6.0 : 7.5;
  const rowHeight = fontSize;
  const wordGap = 1.4;
  let wordIdx = 0;

  const isInsideMask = (cx, cy) => {
    const px = Math.floor(cx * dpr);
    const py = Math.floor(cy * dpr);
    if (px < 0 || px >= maskW || py < 0 || py >= maskH) return false;
    return maskData[(py * maskW + px) * 4 + 3] > 35;
  };

  for (let y = bounds.y + rowHeight * 0.5; y < bounds.y + bounds.h; y += rowHeight) {
    let x = bounds.x;
    while (x < bounds.x + bounds.w) {
      const entry = HERO_WORD_BANK[wordIdx % HERO_WORD_BANK.length];
      const color = wordIdx % 2 === 0 ? ORANGE : NAVY;
      wordIdx += 1;

      probe.font = `${entry.weight} ${fontSize}px "${entry.font}", sans-serif`;
      const w = probe.measureText(entry.text).width;
      const cx = x + w / 2;

      if (isInsideMask(cx, y)) {
        rctx.fillStyle = color;
        rctx.font = `${entry.weight} ${fontSize}px "${entry.font}", sans-serif`;
        rctx.fillText(entry.text, cx, y);
        allInside.push({ entry, color, cx, y, idx: wordIdx });
      }
      x += w + wordGap;
    }
  }

  rctx.setTransform(1, 0, 0, 1, 0, 0);
  rctx.globalCompositeOperation = 'destination-in';
  rctx.drawImage(maskInfo.maskCanvas, 0, 0);

  // Cap flying particles: 450 desktop, 200 mobile
  const maxParticles = screenW < 640 ? 200 : 450;
  const step = Math.max(1, Math.floor(allInside.length / maxParticles));
  const particles = [];
  const centerX = bounds.x + bounds.w / 2;
  const centerY = bounds.y + bounds.h / 2;

  for (let i = 0; i < allInside.length && particles.length < maxParticles; i += step) {
    const item = allInside[i];
    const seed = item.idx;
    const r1 = ((seed * 9301 + 49297) % 233280) / 233280;
    const r2 = ((seed * 4391 + 17389) % 233280) / 233280;
    const r3 = ((seed * 7919 + 104729) % 233280) / 233280;

    // Outward direction from runner center across all 4 sides
    const dx = item.cx - centerX;
    const dy = item.y - centerY;
    const baseAngle = Math.atan2(dy, dx) + (r1 - 0.5) * 0.9;
    const speed = 260 + r2 * 480; // px/sec — continuous outward motion, never hangs

    const bmpKey = `${item.entry.text}|${item.color}|${item.entry.font}|${item.entry.weight}`;
    const bmp = bitmapCache.get(bmpKey);
    if (!bmp) continue;

    particles.push({
      bmp,
      x0: item.cx,
      y0: item.y,
      vx: Math.cos(baseAngle) * speed,
      vy: Math.sin(baseAngle) * speed,
      baseScale: (fontSize * (0.95 + r3 * 0.85)) / bmp.baseSize,
      rot0: (r1 - 0.5) * 0.5,
      rotVel: (r2 - 0.5) * 2.4,
      delay: r3 * SCATTER_MAX_DELAY, // 0-150ms staggered fade start
    });
  }

  return { runnerStaticCanvas, particles };
}

export function OpeningIntroOverlay() {
  const [active, setActive] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.__axinixIntroDone = true;
      return false;
    }
    return !window.__axinixIntroDone;
  });
  const [showCanvas, setShowCanvas] = useState(true);

  const bgRef = useRef(null);
  const brandGroupRef = useRef(null);
  const nameRef = useRef(null);
  const rightSlotRef = useRef(null);
  const canvasRef = useRef(null);
  const rafRef = useRef(null);

  useEffect(() => {
    if (!active) return undefined;

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyTouchAction = body.style.touchAction;
    const isReload =
      typeof performance !== 'undefined' &&
      performance.getEntriesByType?.('navigation')?.[0]?.type === 'reload';

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.touchAction = 'none';

    if (!window.location.hash || isReload) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.touchAction = prevBodyTouchAction;
      if (!window.location.hash || isReload) {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('scroll'));
    };
  }, [active]);

  useEffect(() => {
    if (!active) {
      window.__axinixIntroDone = true;
      window.dispatchEvent(new CustomEvent('axinix:intro-reveal-start'));
      window.dispatchEvent(new CustomEvent('axinix:intro-brand-ready'));
      window.dispatchEvent(new CustomEvent('axinix:intro-complete'));
      return undefined;
    }

    let cancelled = false;
    const timers = [];

    const loadAndDecodeImage = async (src) => {
      const img = new Image();
      img.src = src;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      if (img.decode) {
        try {
          await img.decode();
        } catch {
          // ignore decode error
        }
      }
      return img;
    };

    const loadFonts = async () => {
      if (!document.fonts) return;
      await Promise.race([
        Promise.all([
          document.fonts.ready,
          document.fonts.load("600 24px 'Cinzel'"),
          document.fonts.load("700 32px 'Inter'"),
          document.fonts.load("700 32px 'Caveat'"),
        ]),
        new Promise((resolve) => window.setTimeout(resolve, 1800)),
      ]);
    };

    async function run() {
      let runnerImg = null;
      try {
        const [img] = await Promise.all([
          loadAndDecodeImage(SILHOUETTE_SRC),
          loadAndDecodeImage(LOGO_SRC),
          loadAndDecodeImage(LAPTOP_SRC).catch(() => null),
          loadFonts(),
        ]);
        runnerImg = img;
      } catch {
        runnerImg = null;
      }
      if (cancelled) return;

      const slotEl = rightSlotRef.current;
      const canvas = canvasRef.current;
      const screenW = window.innerWidth;
      const screenH = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      let ctx = null;
      let runnerStaticCanvas = null;
      let particles = [];

      if (runnerImg && slotEl && canvas) {
        canvas.width = Math.round(screenW * dpr);
        canvas.height = Math.round(screenH * dpr);
        canvas.style.width = `${screenW}px`;
        canvas.style.height = `${screenH}px`;

        ctx = canvas.getContext('2d');
        const slotRect = slotEl.getBoundingClientRect();
        const maskInfo = createRunnerMask(runnerImg, screenW, screenH, slotRect, dpr);
        if (maskInfo) {
          const bitmapCache = buildWordBitmapCache(dpr);
          const built = buildPrecomputedRunnerAndParticles(
            maskInfo,
            bitmapCache,
            screenW,
            screenH,
            dpr
          );
          if (built) {
            runnerStaticCanvas = built.runnerStaticCanvas;
            particles = built.particles;
          }
        }
      }

      // Precompute curved Bezier path for logo+name -> navbar brand before intro starts
      let brandPath = null;
      if (brandGroupRef.current) {
        const fromRect = (nameRef.current || brandGroupRef.current).getBoundingClientRect();
        const navBrandEl = document.querySelector('[data-intro-navbar-brand="true"]');
        const toRect = navBrandEl
          ? navBrandEl.getBoundingClientRect()
          : { left: 48, top: 20, width: 100, height: 18 };
        const scale = Math.max(0.25, Math.min(1, toRect.height / Math.max(12, fromRect.height)));
        const dx = toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2);
        const dy = toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2);
        brandPath = {
          dx,
          dy,
          ctrlX: dx * 0.35 - 48,
          ctrlY: dy * 0.65 - 24,
          scale,
        };
      }

      // Schedule home reveal at 2.5s (~80% words faded) using GPU-composited transitions
      timers.push(
        window.setTimeout(() => {
          if (cancelled) return;
          window.dispatchEvent(new CustomEvent('axinix:intro-reveal-start'));

          if (bgRef.current) {
            bgRef.current.style.transition = `opacity ${REVEAL_DUR_MS}ms cubic-bezier(0.65, 0, 0.35, 1)`;
            bgRef.current.style.opacity = '0';
          }

          if (brandGroupRef.current) {
            brandGroupRef.current.animate(
              [
                { transform: 'scale(1)', opacity: 1, offset: 0 },
                { transform: 'scale(0.62)', opacity: 0.75, offset: 0.65 },
                { transform: 'scale(0.42)', opacity: 0, offset: 1 },
              ],
              {
                duration: REVEAL_DUR_MS,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'forwards',
              }
            );
          }
        }, REVEAL_START * 1000)
      );

      timers.push(
        window.setTimeout(() => {
          if (!cancelled) window.dispatchEvent(new CustomEvent('axinix:intro-brand-ready'));
        }, (REVEAL_END - 0.15) * 1000)
      );

      timers.push(
        window.setTimeout(() => {
          if (cancelled) return;
          window.__axinixIntroDone = true;
          window.dispatchEvent(new CustomEvent('axinix:intro-brand-ready'));
          window.dispatchEvent(new CustomEvent('axinix:intro-complete'));
          setActive(false);
        }, REVEAL_END * 1000)
      );

      const startTime = performance.now();

      const tick = (now) => {
        if (cancelled) return;
        const elapsed = (now - startTime) / 1000;

        if (ctx && runnerStaticCanvas && elapsed >= RUNNER_IN_START) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (elapsed <= RUNNER_HOLD_END) {
            const fadeP = Math.min(
              1,
              (elapsed - RUNNER_IN_START) / (RUNNER_IN_END - RUNNER_IN_START)
            );
            ctx.globalAlpha = easeOutCubic(fadeP);
            ctx.drawImage(runnerStaticCanvas, 0, 0);
            ctx.globalAlpha = 1;
          } else {
            // Continuous outward scatter, shrinking to 0.6 and fading to 0 within 700ms (+0-150ms delay)
            const scatterElapsed = elapsed - RUNNER_HOLD_END;

            for (let i = 0; i < particles.length; i++) {
              const p = particles[i];
              const dt = Math.max(0, scatterElapsed - p.delay);
              const fadeP = Math.min(1, dt / SCATTER_FADE_DUR);
              const alpha = 1 - fadeP;
              if (alpha <= 0.01) continue;

              const px = p.x0 + p.vx * dt;
              const py = p.y0 + p.vy * dt;
              const scale = p.baseScale * (1 - 0.4 * fadeP);
              const angle = p.rot0 + p.rotVel * dt;

              const cos = Math.cos(angle) * scale * dpr;
              const sin = Math.sin(angle) * scale * dpr;
              ctx.globalAlpha = alpha;
              ctx.setTransform(cos, sin, -sin, cos, px * dpr, py * dpr);
              ctx.drawImage(p.bmp.canvas, -p.bmp.w / 2, -p.bmp.h / 2, p.bmp.w, p.bmp.h);
            }
            ctx.globalAlpha = 1;
          }
        }

        if (elapsed < CANVAS_END) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          if (rafRef.current) {
            window.cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
          }
          setShowCanvas(false);
        }
      };

      rafRef.current = window.requestAnimationFrame(tick);
    }

    run();

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [active]);

  if (!active) return null;

  return (
    <div
      aria-label="AXINIX opening intro"
      className="fixed inset-0 z-[9999] pointer-events-none select-none overflow-hidden"
    >
      <style>{`
        @keyframes axinixBlueprintStroke {
          0% { stroke-dashoffset: 2400; opacity: 1; }
          75% { stroke-dashoffset: 0; opacity: 1; }
          100% { stroke-dashoffset: 0; opacity: 0; }
        }
        @keyframes axinixBlueprintFill {
          0%, 48% { opacity: 0; }
          100% { opacity: 1; }
        }
        @keyframes axinixOrangeWave {
          0% {
            opacity: 0;
            transform: translate3d(0, 10px, 0);
            color: #0F172A;
          }
          45% {
            opacity: 1;
            transform: translate3d(0, 0, 0);
            color: #FF5A1F;
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0);
            color: #0F172A;
          }
        }
        .axinix-blueprint-stroke {
          animation: axinixBlueprintStroke 0.72s ease-in-out forwards;
        }
        .axinix-blueprint-fill {
          animation: axinixBlueprintFill 0.72s ease-out forwards;
          opacity: 0;
        }
        .axinix-wave-letter {
          display: inline-block;
          opacity: 0;
          animation: axinixOrangeWave 0.52s ease-out forwards;
        }
      `}</style>

      {/* Solid theme-aware canvas background matching the home page, cross-fading out over 900ms */}
      <div ref={bgRef} className="absolute inset-0 bg-[var(--surface-canvas)]" />

      {/* Centered Group: [Logo above Name] on left, Runner slot on right, gap 3-4vw (max 56px) */}
      <div className="relative z-10 w-full h-full flex items-center justify-center px-4">
        <div className="flex items-center justify-center gap-[clamp(14px,3.5vw,56px)] max-w-full">
          {/* Left: Logo (18vh) above AXINIX */}
          <div
            ref={brandGroupRef}
            className="flex flex-col items-center justify-center shrink-0"
          >
            <div className="relative h-[12vh] sm:h-[18vh] aspect-[160/112] flex items-center justify-center">
              {/* Blueprint stroke draw */}
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 860 620"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full"
              >
                <g
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="10"
                  strokeDasharray="2400"
                  className="axinix-blueprint-stroke"
                >
                  <path d="M 2 613 L 250 191 C 296 142 362 138 395 163 L 282 360 L 152 413 L 194 510 L 136 613 Z" />
                  <path d="M 282 140 C 335 30 370 5 394 5 C 422 5 446 25 470 62 L 558 203 L 514 245 L 412 110 C 374 78 320 92 282 140 Z" />
                  <path d="M 152 413 C 330 412 505 320 658 109 L 528 109 C 546 46 594 5 660 5 L 776 5 L 675 180 C 548 378 390 482 194 510 L 136 613 L 2 613 L 152 413 Z" />
                  <path d="M 622 369 L 664 329 L 856 613 L 800 613 L 622 369 Z" />
                </g>
              </svg>

              {/* Exact existing logo fill fading in */}
              <img
                src={LOGO_SRC}
                alt=""
                aria-hidden="true"
                className="axinix-blueprint-fill absolute inset-0 w-full h-full object-contain"
              />
            </div>

            <div ref={nameRef} className="mt-2.5 sm:mt-4 relative flex items-center justify-center">
              <span className="sr-only">AXINIX</span>
              <span
                aria-hidden="true"
                className="inline-flex items-center font-semibold uppercase text-[#0F172A] text-[clamp(0.85rem,2.3vw,1.9rem)] tracking-[0.26em] sm:tracking-[0.3em] leading-none"
                style={{ fontFamily: "'Cinzel', Georgia, serif", fontWeight: 600 }}
              >
                {LETTERS.map((char, idx) => (
                  <span
                    key={`${char}-${idx}`}
                    className="axinix-wave-letter"
                    style={{ animationDelay: `${0.5 + idx * 0.055}s` }}
                  >
                    {char}
                  </span>
                ))}
              </span>
            </div>
          </div>

          {/* Right: Word Runner Slot (~75vh) */}
          <div
            ref={rightSlotRef}
            className="h-[46vh] sm:h-[75vh] aspect-square max-w-[46vw] shrink-0"
          />
        </div>
      </div>

      {/* Full-screen transparent word canvas — removed completely once fade ends */}
      {showCanvas && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20 block"
        />
      )}
    </div>
  );
}
