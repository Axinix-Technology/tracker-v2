# AXINIX TECHNOLOGIES — Continuous 3D Storytelling POC Plan & Storyboard

**Phase:** Pre-Implementation Planning & Three-Agent Review Complete → Ready for User Review (No source code modified yet)  
**Target Project:** `External/` (Axinix corporate website)  
**Primary Reference:** `https://www.cula.tech/` (via verified [`CULA_LIVE_BROWSER_RECONNAISSANCE.md`](file:///d:/Axinix%20Projects/tracker-v2/CULA_LIVE_BROWSER_RECONNAISSANCE.md))  
**Creative Direction:** Original Axinix floating architectural ecosystem (*The Architecture of Connected Technology*), not a recreation of Cula's industrial carbon-removal world.

---

## 1. Project Architecture Inspection Report

Direct inspection of `External/` establishes the following verified technical baseline:

| Layer | Verified Implementation | Implication for 3D POC |
|---|---|---|
| **Framework & React** | `react` `^19.0.0`, `react-dom` `^19.0.0`, `react-router-dom` `^7.2.0` (`External/package.json`) | React 19 is active. Installing `@react-three/fiber@8` would cause React 19 peer/reconciler conflicts. Using **vanilla `three`** imperatively inside a `useRef`/`useEffect` engine avoids React 19 reconciler issues and eliminates per-frame React re-renders. |
| **Build & Routing** | `vite` `^6.2.0`, `vite-plugin-pages` `^0.33.3` (`External/vite.config.js`, `src/App.jsx`) | Every file in `External/src/pages/` becomes a live route. Per Sacred Law 8, **only** the route entry (`src/pages/poc.jsx`) may live in `src/pages/`; all 3D scene modules, controllers, and overlays must live in `src/components/poc/`. |
| **Animation Library** | `motion` `^14.12.0` already installed (`External/package.json`); `useScroll`, `useTransform`, `useReducedMotion`, `AnimatePresence` in `src/components/motion/` | `three` and `gsap` are **not** installed. Installing `three` alone (1 dependency) and driving the scrubbed timeline via `motion`'s existing `useScroll` + delta-time exponential damping keeps bundle weight minimal. Lazy-load `PersistentCanvas` via `React.lazy()` so `vendor-three` never loads on `/` or reduced-motion/no-WebGL clients. |
| **Styling & Tokens** | Tailwind CSS `^4.0.9` (`@tailwindcss/vite`), CSS variables in `src/index.css` (`--bg: #F8FAFC` light / `#061126` dark, `--royal: #0E77C6`, `--cyan: #1CC7F4`, `--teal: #05B292`, `--gold: #C69A43` / `#E5C378`) | Existing brand tokens already span `#F8FAFC` (architectural white/slate) to `#061126` (deep navy) with controlled blue (`#0E77C6` / `#1CC7F4`) illumination. |
| **Layout & Chrome (`MainLayout.jsx` & `PageTransition.jsx`)** | `MainLayout.jsx` wraps `<Outlet />` in `<PageTransition>` (which animates `transform: y` and `filter: blur`), `<AnnouncementBar />`, `<Navbar />`, `<Footer />`, `.brand-page-glow`, and a fixed `Back to top` button (`scrollY > 450`). | **Critical finding:** Any non-`none` `transform`/`filter` on `PageTransition` breaks `position: sticky` inside `/poc`. **Fix:** Bypass `PageTransition` `transform`/`filter` on `/poc`, give `/poc` an opaque background synced to the clear color (blocking `.brand-page-glow` bleed), and suppress `AnnouncementBar` / `Back to top` / `Footer` during the `/poc` canvas (via an `isPocRoute` branch in `MainLayout.jsx` or custom layout handling). |
| **Navbar Contrast (`Navbar.jsx`)** | `Navbar.jsx` line 46 uses `useLightText = isDark \|\| (isHome && !scrolledPastHero)`. | **Critical finding:** Fails contrast in **both** themes on `/poc` (white text on white Act 01 when `isDark = true`; dark text on navy Acts 03–05 when `isDark = false`). **Fix:** Sync `Navbar` contrast to scroll progress on `/poc` (`p < 0.35` dark text, `p >= 0.35` light text) with a subtle adaptive frosted-glass backdrop pill so contrast stays ≥ 4.5:1 at every point. |
| **SEO & Prerendering (`routeMeta.js`, `prerender.mjs`)** | `routeMeta.js` falls back to `404` for unknown routes; `scripts/prerender.mjs` runs headless Chrome with **`--disable-gpu`** on routes in `public/sitemap.xml`. | **Fix:** Add `'/poc'` to `STATIC_ROUTE_META` in `External/src/seo/routeMeta.js` (`noindex: true`, keeping `/poc` out of `sitemap.xml`). Wrap `THREE.WebGLRenderer` in `try/catch` + capability detection so `--disable-gpu` falls back cleanly to a semantic HTML/SVG `<h1>` view with zero errors. |
| **Existing Homepage** | `src/pages/index.jsx` hosts the committed 5-section homepage (`feat/axinix-homepage-redesign`, commit `842a62f`). | Per POC scope, `/poc` (`External/src/pages/poc.jsx`) isolates the POC cleanly so `/` remains untouched until user approval. |

---

## 2. Five-Act Visual Storyboard

One persistent floating architectural world in open space (`540vh` scroll runway on desktop, `400vh` on mobile). Camera travels along a **unidirectional clockwise orbital/helical arc** (no X-axis ping-pong), paired with a **single anchored narrative slab** that morphs copy in place across acts (no hard fade blackouts).

### ACT 01 — Foundations (`0.00 – 0.12`)
- **Narrative Overlay:** *"Every great system begins with an idea."* (Eyebrow: `01 · FOUNDATIONS` + subtle `SCROLL TO BEGIN ↓` affordance at `p < 0.03`)
- **Visual Composition:** Open, luminous architectural white space (`#F8FAFC`) with a subtle `1px`-style architectural datum grid (`y = -2.2`). Instead of identical boxes, five floating **distinct domain silhouettes** hover at staggered elevations with large negative space:
  1. Slotted modular deck plinth
  2. Asymmetric stepped structural spine
  3. Cantilevered dual-frame bracket
  4. Heavy finned base tier
  5. Uncoupled diagonal truss segment
- **Camera:** Wide architectural perspective (`FOV: 42°`). Starts at `pos: (0, 5.2, 18.5)`, `lookAt: (0, 0.2, 0)`. Dollies smoothly forward to `(2.4, 4.4, 14.5)` along the start of the clockwise arc.
- **Animation:** Subtle scroll-linked micro-offset between the 5 uncoupled silhouettes, visually establishing that each piece is isolated.

### ACT 02 — Connection (`0.12 – 0.32`)
- **Narrative Overlay:** *"Ideas become systems when everything connects."* (Eyebrow: `02 · CONNECTION`)
- **Visual Composition:** Environment shifts gradually to light architectural grey (`#E6ECF3`). The 5 silhouettes converge onto unified grid coordinates around `(0, 0, 0)`. Brushed-steel structural beams and precision joint collars extend between anchor sockets. Scroll-scrubbed directional `#0E77C6` / `#1CC7F4` signal pulses travel *between* modules along the joints—visually showing **systems working together**, not merely sitting adjacent.
- **Camera:** Continues clockwise lateral orbit from `(2.4, 4.4, 14.5)` to `(8.2, 3.6, 10.6)`, `lookAt: (0, 0.5, 0)`.
- **Animation:** Silhouettes lock into unified alignment; beams extrude `0 → 1`; directional signal segments propagate across the connected framework.

### ACT 03 — Engineering Core (`0.32 – 0.62` — 30% Runway)
- **Narrative Overlay:** *"Engineered around real-world problems."* (Eyebrow: `03 · ENGINEERING CORE`, with sequential sub-window focus across `0.36–0.58` so all 5 capabilities are legible on both desktop and mobile without crowding)
- **Visual Composition:** Environment deepens to steel grey / slate navy (`#2A3B55` → `#162640`). The connected framework unfolds radially and vertically into an **exploded architectural view** revealing **five functionally distinct 3D archetypes** (readable by silhouette before text labels are read):
  1. **Software Product Engineering** (`0.35–0.40`): A uniform `3×2` slotted modular platform grid where **one** distinct highlighted tile represents **Workhub** seated inside the broader engineering matrix—proving Workhub is one product inside Axinix, never the whole company. *(AR.I.S is excluded as a marketed product.)*
  2. **Custom Business Systems** (`0.40–0.45`): Asymmetric stepped interlocking spine tailored to varied operational loads.
  3. **Web & Mobile Engineering** (`0.45–0.50`): Dual cantilevered viewport planes (one wide landscape, one tall portrait) mounted on thin steel brackets.
  4. **Cloud Infrastructure** (`0.50–0.54`): Heavy foundational compute/rack tier at the base with rhythmic vertical fins and subtle `#05B292`/`#1CC7F4` status hairlines.
  5. **System Integration** (`0.54–0.58`): Articulated diagonal cross-braced truss spanning and locking the other 4 archetypes together.
- **Camera:** Smoothly orbits around and drops slightly into the core from `(8.2, 3.6, 10.6)` through `(6.5, 2.0, 5.2)` to `(0.8, 1.8, -6.8)` (continuous clockwise sweep behind/around the core), `lookAt: (0, 0.7, 0)`.
- **Animation:** Outer housing faces cross-fade (`transparent: true, depthWrite: false` to prevent Z-fighting) from solid matte/steel into crisp `EdgesGeometry` wireframe as the 5 archetypes separate; active module receives a subtle `#1CC7F4` edge accent synced to its HTML/SVG HUD callout (`transform: translate3d(...)` via DOM refs, zero React re-renders); archetypes re-seat cleanly at `0.58–0.62`.

### ACT 04 — Expansion (`0.62 – 0.86`)
- **Narrative Overlay:** *"Build for what comes next."* (Eyebrow: `04 · EXPANSION`)
- **Visual Composition:** Environment transitions into deep navy (`#09142B`). Continuing the clockwise orbit, the camera exits the central core and rises. Around the identifiable central Engineering Core at `(0, 0, 0)`, **three named satellite clusters** materialize at radial distances, joined by cantilevered bridges and directional blue signal pulses:
  - *Multi-Site Operations* (`[-11.5, 0.2, -5.5]`)
  - *Customer & Partner Touchpoints* (`[11.5, 1.0, -5.0]`)
  - *Reporting & Decision Systems* (`[0, -0.6, -12.5]`)
- **Camera:** Continues clockwise sweep outward and upward from `(0.8, 1.8, -6.8)` to `(-9.5, 6.8, 14.5)`, `lookAt: (0, 0.4, -2.5)`.
- **Animation:** Satellite clusters rise and lock onto grid coordinates; long-span bridges extrude outward from the central core; directional pulses traverse the expanded network.

### ACT 05 — Axinix Identity (`0.86 – 1.00`)
- **Narrative Overlay:** **Axinix Technologies** — *"Technology built to solve real-world problems."* + Primary CTAs: `Explore Axinix` (`/about`) · `Talk to Our Team` (`/contact`). (Eyebrow: `05 · AXINIX IDENTITY`)
- **Visual Composition:** Deep navy (`#061126`) with a calm, composed focal area. Rather than pasting a flat 2D `.webp` onto an empty corner, the central core locks into a **3D architectural keystone portal**—an aligned geometric frame at the heart of the ecosystem catching subtle `#E5C378` warm gold rim light and `#1CC7F4` edge accents—visually cradling the anchored HTML `<h1>Axinix Technologies</h1>` and CTAs directly aligned with the `y = -2.2` datum grid.
- **Camera:** Completes the clockwise return to front-center symmetry, pulling back smoothly from `(-9.5, 6.8, 14.5)` to `(0, 6.4, 24.0)`, `lookAt: (0, 0.5, -2.0)`, while `FOV` narrows gently (`42° → 34°`) for a composed architectural elevation.
- **Animation:** All clusters, bridges, and core archetypes settle into final symmetry; the 3D keystone catches warm gold rim light as the Identity copy and CTAs resolve into place.

---

## 3. Geometry Inventory & Transformation Plan

All geometry uses restrained procedural architectural primitives (`BoxGeometry`, `EdgesGeometry` + `LineSegments`, `PlaneGeometry` grid, instanced/grouped beams and signal pulses) — **zero** random particle clouds, **zero** neon spheres, **zero** city skylines.

| Group ID | Functional Archetype & Materials | Act 01 (`0–12%`) | Act 02 (`12–32%`) | Act 03 (`32–62%`) | Act 04 (`62–86%`) | Act 05 (`86–100%`) |
|---|---|---|---|---|---|---|
| `ArchitecturalGrid` | Custom `LineSegments` datum grid (`y = -2.2`) | Crisp light-slate `#CBD5E1` | Neutral grey | Steel-blue grid | Deep navy subtle datum | Wide calm elevation datum |
| `Foundations` | 5 distinct domain silhouettes (Matte white `#FFFFFF` / Light concrete `#E2E8F0`) | Floating staggered `x/y/z` | Converge to central grid sockets | Base podium of Engineering Core | Anchors central core | Settled central anchor |
| `StructuralConnections` | 8 brushed-steel beams (`#94A3B8`) + joint collars + scroll-scrubbed directional `#1CC7F4` signal pulses | Hidden (`scale = 0`) | Extrude (`0 → 1`) + signal pulses flow | Lock core perimeter | Extend as long-span bridges | Coherent structural lattice |
| `EngineeringCore` | Multi-tier outer shell + `EdgesGeometry` wireframe overlay | Compact/dormant | Assembles unified shell | **Explodes** (`0.34–0.58`); solid → wireframe (`transparent`, `depthWrite: false`); re-seats (`0.58–0.62`) | Unified core at origin | Central keystone portal |
| `CapabilityModules` | 5 distinct 3D archetypes: `3×2` grid (1 Workhub tile), stepped spine, landscape+portrait viewports, finned cloud rack, diagonal truss | Hidden inside core | Pre-aligned | Exposed sequentially (`0.35–0.58`) with projected HUD callouts | Integrated into core | Unified core layers |
| `ExpansionStructures` | 3 named satellite clusters (*Multi-Site Ops*, *Touchpoints*, *Reporting*) + 3 radial bridges | Hidden | Hidden | Hidden | Rise & connect (`0.64–0.82`) | Balanced outer ecosystem |
| `AxinixIdentity` | 3D architectural keystone frame (warm `#E5C378` rim + `#1CC7F4` edge) + anchored HTML `<h1>` & CTAs | Act 01 narrative | Act 02 narrative | Act 03 narrative + callouts | Act 04 narrative | Full 3D keystone + Identity & CTAs (`0.88–1.00`) |

---

## 4. Master Scroll-Timeline Specification

- **Single Source of Truth:** Scroll progress `p ∈ [0, 1]` derived from the `540vh` (`400vh` mobile) scroll container, smoothed with **frame-rate-independent delta-time exponential damping**:  
  `alpha = 1 - Math.exp(-lambda * Math.min(dt, 0.05))` (`lambda = 8.0`), stored in `progressRef.current` (zero React state updates per frame).
- **Pure Deterministic Evaluator (`evaluateTimeline(p)`):**
  - `CameraTimeline`: Smooth unidirectional clockwise `CatmullRomCurve3` for `camera.position` and `lookAt` target, plus `camera.fov` (`42° → 34°`). Zero abrupt jumps.
  - `GeometryTimeline`: Pure `smoothstep(edge0, edge1, p)` functions for every position, scale, explosion offset, pulse phase, and wireframe opacity. Guarantees:
    1. Scrolling stops → scene holds coherent state indefinitely.
    2. Reverse scrolling (`p` decreasing) → every beam, pulse, module, cluster, and camera coordinate reverses identically.
    3. Direct scroll jumps → scene converges directly to exact state at `p`.
- **HTML Narrative Overlay Sync:** Single persistent anchored narrative slab (`HTMLOverlay.jsx`) morphing copy across acts (`0.00–0.12`, `0.12–0.32`, `0.32–0.62`, `0.62–0.86`, `0.86–1.00`) with zero dead fade-out gaps, plus DOM-ref-projected Act 03 capability callouts (`Vector3.project(camera)` → `translate3d`).

---

## 5. Lighting & Environment Transition Plan

Background clear color, `THREE.FogExp2`, ambient light, directional key light, and accent lights interpolate continuously across `p ∈ [0, 1]`:

| Act (`p`) | Clear / Background | Fog | Ambient / Key Light | Accent Light |
|---|---|---|---|---|
| **01 Foundations** (`0.00–0.12`) | `#F8FAFC` (Architectural white) | `#F8FAFC` | Soft neutral white (`#FFFFFF`, ambient `1.1`, key `0.9`) | Off (`0.0`) |
| **02 Connection** (`0.12–0.32`) | `#E6ECF3` (Light grey) | `#E6ECF3` | Neutral directional (`#F1F5F9`, ambient `0.9`, key `1.0`) | Subtle cerulean `#0E77C6` (`0.25`) |
| **03 Engineering** (`0.32–0.62`) | `#334155` → `#162640` (Steel grey / navy) | `#1E293B` | Cooler directional (`#CBD5E1`, ambient `0.65`, key `1.1`) | Controlled blue `#1CC7F4` (`0.85`) inside core |
| **04 Expansion** (`0.62–0.86`) | `#09142B` (Deep navy) | `#09142B` | Architectural rim/edge light (`#93C5FD`, ambient `0.45`) | Bridge & cluster blue accents (`0.9`) |
| **05 Identity** (`0.86–1.00`) | `#061126` (Deep navy focal) | `#061126` | Balanced contrast (`#E2E8F0` key, warm `#E5C378` keystone rim) | Restrained blue (`0.55`) |

---

## 6. POC Implementation Plan

### Dependencies
- **Install:** `three` only (inside `External/`).
- **Reuse existing:** `motion` (`^14.12.0`), `lucide-react` (`^0.475.0`), `react-router-dom` (`^7.2.0`).

### Proposed File Structure (Strict Sacred Law 8 Compliance)
- `External/src/pages/poc.jsx` — Isolated `/poc` route entry (renders `AxinixExperience`).
- `External/src/components/poc/AxinixExperience.jsx` — `540vh` scroll runway + sticky viewport + `React.lazy(() => import('./PersistentCanvas'))` gated by WebGL support & `!shouldReduceMotion`.
- `External/src/components/poc/PersistentCanvas.jsx` — Imperative Three.js WebGL host (`antialias`, capped `dpr <= 2`, `ResizeObserver`, `webglcontextlost` recovery, full `.dispose()` traversal on unmount).
- `External/src/components/poc/sceneBuilder.js` — Builders for `ArchitecturalGrid`, `Foundations`, `StructuralConnections`, `EngineeringCore`, 5 distinct `CapabilityModules`, `ExpansionStructures`, and `LightingSystem`.
- `External/src/components/poc/timelineEvaluator.js` — Pure deterministic spline & `smoothstep` evaluator for `CameraTimeline`, `GeometryTimeline`, and `EnvironmentTimeline`.
- `External/src/components/poc/HTMLOverlay.jsx` — Persistent anchored narrative slab, `SCROLL TO BEGIN ↓` cue, DOM-ref-projected Act 03 callouts (single-module focus on mobile), Act 05 `<h1>Axinix Technologies</h1>` + CTAs (`/about`, `/contact`), and static reduced-motion/no-WebGL fallback.
- `External/src/layouts/MainLayout.jsx` & `External/src/components/motion/PageTransition.jsx` — `isPocRoute` branch bypassing `PageTransition` `transform`/`filter` (preserving `position: sticky`), suppressing `AnnouncementBar` / `Footer` / `Back to top`, and blocking `.brand-page-glow`.
- `External/src/components/Navbar.jsx` — Scroll-aware contrast + subtle translucent backdrop pill on `/poc` (`>= 4.5:1` across white → navy in both light and dark themes).
- `External/src/seo/routeMeta.js` — Add `'/poc'` entry (`noindex: true`) so `SeoHead.jsx` does not emit `404` title.
- `External/vite.config.js` — Add `vendor-three` manual chunk.

### Phased Build Sequence
1. **Phase A — Dependencies, Layout & SEO Guardrails:** Install `three` in `External/`; add `vendor-three` chunk in `vite.config.js`; add `'/poc'` metadata in `routeMeta.js`; add `isPocRoute` sticky-safe branch in `MainLayout.jsx`/`PageTransition.jsx` and scroll-aware contrast in `Navbar.jsx`.
2. **Phase B — Pure Timeline & 3D Scene:** Implement `timelineEvaluator.js` (with unit tests for forward/reverse determinism) and `sceneBuilder.js` (5 distinct archetypes, directional signal pulses, 3 named expansion clusters, 3D keystone portal).
3. **Phase C — Canvas Host, HTML Overlay & Fallbacks:** Implement `PersistentCanvas.jsx`, `HTMLOverlay.jsx` (including DOM-ref callout projection, WebGL-unavailable fallback, `prefers-reduced-motion` static storyboard, and mobile framing), and `src/pages/poc.jsx`.
4. **Phase D — Verification:** Run `npm test`, `npm run build` (`vite build && node scripts/prerender.mjs`), plus headless `--disable-gpu` check on `/poc` and live browser inspection at `1440×900`, `1280×720`, and `390×844` (forward scroll, mid-scroll hold, reverse scroll).

---

## 7. Performance & Accessibility Risks

| Risk | Severity | Likelihood | Mitigation |
|---|---|---|---|
| **`PageTransition` `transform`/`filter` breaking `position: sticky`** | High | High | Bypass `PageTransition` `transform`/`filter` on `/poc` in `MainLayout.jsx` / `PageTransition.jsx`. |
| **`Navbar` contrast failure across light → dark transition** | High | High | Scroll-progress-synced contrast + subtle frosted pill on `/poc` (`>= 4.5:1` in both themes). |
| **`prerender.mjs --disable-gpu` WebGL failure** | High | High | Safe `try/catch` + WebGL capability check + `React.lazy()` gate; render semantic HTML/SVG `<h1>` fallback. |
| **Frame-rate-dependent smoothing (60Hz vs 120Hz)** | Medium | High | Use delta-time exponential damping (`1 - Math.exp(-lambda * Math.min(dt, 0.05))`). |
| **Wireframe Z-fighting in Act 03** | Medium | Medium | Set `transparent: true` and `depthWrite: false` on fading outer shells; project HUD callouts via DOM refs (zero React re-renders). |
| **Mobile GPU overdraw / HUD crowding** | Medium | High | Cap `dpr <= 1.5` on mobile, widen `FOV` (`42° → 54°` portrait), and show 1 active capability callout at a time in Act 03. |
| **Memory leaks on route exit** | Medium | Medium | Dispose all geometries, materials (including arrays), `ResizeObserver`, listeners, and `WebGLRenderer` on unmount. |

---

## 8. Three-Agent Review Summary

- **Auditor (`REQUIRES TARGETED FIXES BEFORE IMPLEMENTATION` → Integrated):** Identified four concrete `External/` integration blockers—`PageTransition.jsx` `transform`/`filter` breaking `position: sticky`, `.brand-page-glow` / `AnnouncementBar` / `Footer` / `Back to top` layering in `MainLayout.jsx`, missing `/poc` entry in `routeMeta.js` (causing a `404` document title), and `Navbar.jsx` contrast inversion in both themes—plus delta-time exponential damping, `depthWrite: false` wireframe Z-fighting prevention, and `React.lazy` `vendor-three` gating. **All Auditor fixes are now incorporated into §§1, 4, 6, and 7.**
- **Challenger (Creative Critique → Integrated):** Challenged generic cuboid repetition, X-axis camera ping-pong, hard overlay fade gaps, squeezed Act 03 scroll budget, indistinguishable Act 03 blocks, and a pasted 2D `.webp` Identity overlay. Proposed: (1) 5 distinct functional domain silhouettes + directional signal pulses, (2) a unidirectional clockwise orbital arc + persistent in-place morphing narrative slab + 30% Act 03 runway (`0.32–0.62`), (3) 5 recognizable 3D capability archetypes (including `3×2` matrix with 1 Workhub tile), (4) 3 named Act 04 satellite clusters, and (5) a 3D architectural keystone portal cradling Act 05 Identity. **All Challenger upgrades are now incorporated into §§2, 3, 4, and 5.**
- **Researcher (`VERIFIED` on stack/tokens/Cula alignment; flagged `PageTransition` conflict, `routeMeta.js` gap, and `SCROLL TO BEGIN ↓` affordance):** Independently verified `External/package.json` (`react@^19.0.0`, `motion@^14.12.0`), `vite-plugin-pages`, `index.css` tokens, `Navbar.jsx` contrast risk, `prerender.mjs --disable-gpu`, and Cula architectural alignment without carbon-removal imitation. **All Researcher findings and the `SCROLL TO BEGIN ↓` opening cue are incorporated.**
