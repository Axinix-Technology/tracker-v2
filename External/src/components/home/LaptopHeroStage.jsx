import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Receipt,
  CalendarCheck,
  ListChecks,
  Shirt,
  Briefcase,
  School,
  Coffee,
  ShoppingBag,
  ArrowLeftRight,
  Boxes,
} from 'lucide-react';

const SCREEN_CORNERS_PCT = {
  tl: [0.0617, 0.0871],
  tr: [0.5788, 0.043],
  br: [0.6559, 0.5846],
  bl: [0.1477, 0.7025],
};

const SCREEN_CLIP_POLYGON =
  'polygon(6.17% 8.71%, 57.88% 4.30%, 65.59% 58.46%, 14.77% 70.25%)';

export const HERO_CARDS = [
  {
    id: 'who-we-are',
    title: 'Who we are',
    text: 'We are Axinix. We make software for businesses.',
    accent: '#10264d',
    renderVisual: (iconSize = 140) => (
      <img
        src="/axinix-emblem.svg"
        alt="Axinix"
        style={{ height: `${iconSize}px` }}
        className="w-auto object-contain brightness-0 invert"
      />
    ),
  },
  {
    id: 'what-we-do',
    title: 'What we do',
    text: 'Billing and stock. Attendance and salary. Tasks and customer follow-ups.',
    accent: '#0f76c6',
    renderVisual: (iconSize = 140) => (
      <div className="flex items-center gap-[64px]">
        <Receipt size={iconSize} strokeWidth={1.75} aria-hidden="true" />
        <CalendarCheck size={iconSize} strokeWidth={1.75} aria-hidden="true" />
        <ListChecks size={iconSize} strokeWidth={1.75} aria-hidden="true" />
      </div>
    ),
  },
  {
    id: 'who-its-for',
    title: "Who it's for",
    text: 'Textile shops. Offices. Schools. Cafes.',
    accent: '#0f6e56',
    renderVisual: (iconSize = 140) => (
      <div className="flex items-center gap-[56px]">
        <Shirt size={iconSize} strokeWidth={1.75} aria-hidden="true" />
        <Briefcase size={iconSize} strokeWidth={1.75} aria-hidden="true" />
        <School size={iconSize} strokeWidth={1.75} aria-hidden="true" />
        <Coffee size={iconSize} strokeWidth={1.75} aria-hidden="true" />
      </div>
    ),
  },
  {
    id: 'our-work',
    title: 'Our work',
    text: 'SKG Clothing. Their online store and stock run together.',
    accent: '#b8461c',
    renderVisual: (iconSize = 140) => (
      <div className="flex items-center gap-[64px]">
        <ShoppingBag size={iconSize} strokeWidth={1.75} aria-hidden="true" />
        <ArrowLeftRight size={iconSize} strokeWidth={1.75} aria-hidden="true" />
        <Boxes size={iconSize} strokeWidth={1.75} aria-hidden="true" />
      </div>
    ),
  },
];

/**
 * Solve 8x8 linear system for 2D projective homography mapping (1600x1000) -> 4 target points,
 * computed strictly from wrapper's offsetWidth / offsetHeight.
 */
function computeHomographyMatrix3d(w, h) {
  if (w <= 0 || h <= 0) return 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)';

  const src = [
    [0, 0],
    [1600, 0],
    [1600, 1000],
    [0, 1000],
  ];

  const dst = [
    [SCREEN_CORNERS_PCT.tl[0] * w, SCREEN_CORNERS_PCT.tl[1] * h],
    [SCREEN_CORNERS_PCT.tr[0] * w, SCREEN_CORNERS_PCT.tr[1] * h],
    [SCREEN_CORNERS_PCT.br[0] * w, SCREEN_CORNERS_PCT.br[1] * h],
    [SCREEN_CORNERS_PCT.bl[0] * w, SCREEN_CORNERS_PCT.bl[1] * h],
  ];

  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const [sx, sy] = src[i];
    const [dx, dy] = dst[i];
    A.push([sx, sy, 1, 0, 0, 0, -sx * dx, -sy * dx]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -sx * dy, -sy * dy]);
    b.push(dy);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[maxRow][col])) maxRow = row;
    }
    [A[col], A[maxRow]] = [A[maxRow], A[col]];
    [b[col], b[maxRow]] = [b[maxRow], b[col]];

    const pivot = A[col][col];
    if (Math.abs(pivot) < 1e-10) continue;

    for (let row = col + 1; row < n; row++) {
      const factor = A[row][col] / pivot;
      for (let k = col; k < n; k++) A[row][k] -= factor * A[col][k];
      b[row] -= factor * b[col];
    }
  }

  const hVec = new Array(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = b[row];
    for (let k = row + 1; k < n; k++) sum -= A[row][k] * hVec[k];
    hVec[row] = sum / A[row][row];
  }

  const [a, b0, c, d, e, f, g, h0] = hVec;
  return `matrix3d(${a}, ${d}, 0, ${g}, ${b0}, ${e}, 0, ${h0}, 0, 0, 1, 0, ${c}, ${f}, 0, 1)`;
}

function CardSurface({ card, standalone = false }) {
  // Standalone scales to ~44px title, ~26px text, ~52px icons at 1920px (floatW=501px, scale=0.313)
  const titleSize = standalone ? 140 : 120;
  const textSize = standalone ? 83 : 72;
  const iconSize = standalone ? 166 : 140;

  return (
    <div
      className="w-[1600px] h-[1000px] p-[100px] flex flex-col justify-between text-white select-none"
      style={{
        backgroundColor: card.accent,
        fontFamily: "'Inter', system-ui, sans-serif",
      }}
    >
      <div className="space-y-[44px]">
        <h3
          style={{ fontSize: `${titleSize}px` }}
          className="font-bold leading-[1.05] tracking-[-0.02em] text-white"
        >
          {card.title}
        </h3>
        <p
          style={{ fontSize: `${textSize}px` }}
          className="font-normal leading-[1.24] text-white/95 max-w-[1320px]"
        >
          {card.text}
        </p>
      </div>
      <div className="text-white flex items-center">{card.renderVisual(iconSize)}</div>
    </div>
  );
}

export function LaptopHeroStage({ reducedMotion }) {
  const wrapRef = useRef(null);
  const [matrix, setMatrix] = useState('matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)');
  const [dims, setDims] = useState({ w: 760, h: 519 });
  // phase: 'hold' (0-1s) | 'move' (1-2s) | 'still' (2-5.5s) | 'fade' (5.5-6s)
  const [cycleState, setCycleState] = useState({ activeIdx: 0, phase: 'hold' });

  const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

  // Compute homography strictly from wrapper offsetWidth / offsetHeight
  useIsoLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;

    const update = () => {
      const ow = el.offsetWidth;
      const oh = el.offsetHeight;
      if (ow > 0 && oh > 0) {
        setDims({ w: ow, h: oh });
        setMatrix(computeHomographyMatrix3d(ow, oh));
      }
    };

    update();
    const rafId = window.requestAnimationFrame(update);
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', update);
      };
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // 6s per card loop: 0-1s hold, 1-2s move right, 2-5.5s still, 5.5-6s fade out
  useEffect(() => {
    if (reducedMotion) return undefined;

    let rafId = null;
    let lastNow = performance.now();
    let elapsedMs = 0;

    const tick = (now) => {
      const dt = Math.max(0, Math.min(100, now - lastNow));
      lastNow = now;

      if (document.visibilityState === 'visible') {
        elapsedMs += dt;
        const cycleMs = 6000;
        const idx = Math.floor(elapsedMs / cycleMs) % HERO_CARDS.length;
        const inCycle = elapsedMs % cycleMs;
        const phase =
          inCycle < 1000
            ? 'hold'
            : inCycle < 2000
            ? 'move'
            : inCycle < 5500
            ? 'still'
            : 'fade';

        setCycleState((prev) =>
          prev.activeIdx === idx && prev.phase === phase ? prev : { activeIdx: idx, phase }
        );
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      lastNow = performance.now();
    };

    document.addEventListener('visibilitychange', onVisibility);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const safeIdx = ((cycleState.activeIdx % HERO_CARDS.length) + HERO_CARDS.length) % HERO_CARDS.length;
  const activeCard = HERO_CARDS[reducedMotion ? 0 : safeIdx] || HERO_CARDS[0];
  const nextCard = HERO_CARDS[(safeIdx + 1) % HERO_CARDS.length] || HERO_CARDS[0];

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const showFloating = !reducedMotion && !isMobile && cycleState.phase !== 'hold';

  // Standalone card: 75% of laptop wrapper width, 16:10, top aligned with highest visible laptop bezel (2.9% from top), 48px gap
  const floatW = Math.round(dims.w * 0.75);
  const floatScale = floatW / 1600;
  const floatH = Math.round((floatW * 10) / 16);

  const startLeft = Math.round(dims.w * 0.22);
  const startTop = Math.round(dims.h * 0.2);
  const endLeft = dims.w + 48;
  const endTop = Math.round(dims.h * 0.029);

  return (
    <div className="mx-auto w-full md:w-[calc(min(38vw,640px,calc((100svh-460px)*3000/2050))*1.75+48px)] max-w-[94vw] flex justify-start select-none">
      <div
        ref={wrapRef}
        className="relative w-full md:w-[min(38vw,640px,calc((100svh-460px)*3000/2050))] aspect-[3000/2050] shrink-0"
      >
        {/* Soft blurred shadow under laptop base */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[12%] right-[10%] bottom-[2%] h-[9%] rounded-full bg-[#0F172A]/25 blur-2xl"
        />

        {/* Base transparent laptop PNG filling 100% of wrapper */}
        <img
          src="/laptop.png"
          alt="UNIO business software interface"
          width={3000}
          height={2050}
          fetchPriority="high"
          loading="eager"
          decoding="async"
          className="pointer-events-none relative z-10 block w-full h-full"
        />

      {/* Clipped on-screen layer (shows current card on hold, or next card as soon as current leaves; crossfades on mobile) */}
      <div
        className="pointer-events-none absolute inset-0 z-20"
        style={{
          clipPath: SCREEN_CLIP_POLYGON,
          WebkitClipPath: SCREEN_CLIP_POLYGON,
        }}
      >
        <div
          className="absolute left-0 top-0"
          style={{
            width: '1600px',
            height: '1000px',
            transformOrigin: '0 0',
            transform: matrix,
          }}
        >
          {isMobile && !reducedMotion ? (
            <div className="relative w-[1600px] h-[1000px]">
              {HERO_CARDS.map((c, i) => (
                <div
                  key={c.id}
                  className={`absolute inset-0 transition-opacity duration-500 ${
                    i === safeIdx ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <CardSurface card={c} />
                </div>
              ))}
            </div>
          ) : (
            <CardSurface card={showFloating ? nextCard : activeCard} />
          )}
        </div>
      </div>

      {/* Floating flat card (45% of laptop width) moving RIGHT into free space (1-2s move, 2-5.5s still, 5.5-6s fade) */}
      {!reducedMotion && !isMobile && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-30 overflow-hidden rounded-lg shadow-xl"
          style={{
            left: `${startLeft}px`,
            top: `${startTop}px`,
            width: `${floatW}px`,
            height: `${floatH}px`,
            opacity:
              cycleState.phase === 'hold'
                ? 0
                : cycleState.phase === 'fade'
                ? 0
                : 1,
            transform:
              cycleState.phase === 'hold'
                ? 'translate3d(0px, 0px, 0) scale(0.75)'
                : `translate3d(${endLeft - startLeft}px, ${endTop - startTop}px, 0) scale(1)`,
            transition:
              cycleState.phase === 'hold'
                ? 'none'
                : cycleState.phase === 'move'
                ? 'transform 1000ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out'
                : cycleState.phase === 'fade'
                ? 'opacity 500ms ease-out'
                : 'none',
          }}
        >
          <div
            style={{
              width: '1600px',
              height: '1000px',
              transformOrigin: '0 0',
              transform: `scale(${floatScale})`,
            }}
          >
            <CardSurface card={activeCard} standalone />
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
