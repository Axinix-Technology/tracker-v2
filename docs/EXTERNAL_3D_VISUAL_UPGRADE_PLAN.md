# External 3D Scroll Animation — Visual Upgrade Plan

## Overview

This document outlines a 4-phase visual upgrade for the 5-act scroll-driven Three.js storytelling experience in `External/src/components/poc/`. All upgrades preserve the existing pure timeline architecture (`timelineEvaluator.js` → `sceneBuilder.js` → `PersistentCanvas.jsx` → `AxinixExperience.jsx` / `HTMLOverlay.jsx`), accessibility fallbacks (`shouldReduceMotion`, `StaticArchitecturalFallback`), and zero-`setState` render loop.

---

## Phase 1: Distinct Visual Identity & Lighting Mood per Act

Each act receives a dedicated lighting mood, fog density, and accent color temperature while preserving the light-to-dark luminance progression (`envLuminance > 0.8` at `p = 0.0` to `< 0.05` at `p = 1.0`).

| Act | Scroll Range | Composition & Mood | Background / Grid | Lighting & Accent Color |
| :--- | :--- | :--- | :--- | :--- |
| **01 · Foundations** | `0.00 – 0.12` | Grounded, precise daylight drafting space; 5 staggered plinths with crisp edges. | `#F8FAFC` / `#CBD5E1` | `ambient: 1.15`, `key: 0.95`, cool slate accent (`#64748B`, `accent: 0.05`), `rim: 0.0`. |
| **02 · Connection** | `0.12 – 0.32` | Structural alignment: plinths lock onto datum coordinates, beams extend, signal pulses awaken. | `#F1F5F9` → `#DCE4EE` / `#94A3B8` | Shift `coreAccentLight` to **Electric Cyan** (`#1CC7F4`), ramp `accent` (`0.15 → 0.55`). |
| **03 · Engineering Core** | `0.32 – 0.62` | Focused inspection: outer shell opens to wireframe; 5 capability archetypes separate into readable tiers. | `#DCE4EE` → `#1E2E48` / `#475569` | Lower `ambient` (`0.85 → 0.55`), boost `key` (`1.15`) + **Royal Blue / Cyan** core glow (`#0E77C6` → `#1CC7F4`, `accent: 0.95`). |
| **04 · Expansion** | `0.62 – 0.86` | Wide architectural network: 3 satellite clusters rise on radial bridges with **Aqua Teal** data links. | `#10203D` → `#09142B` / `#1E3A5F` | Tint `coreAccentLight` toward **Aqua Teal** (`#05B292`), increase `rim` (`0.65 → 0.85`). |
| **05 · Axinix Identity** | `0.86 – 1.00` | Unified monument: core, bridges, and gold keystone crown align into one balanced Axinix silhouette. | `#061126` / `#162E56` | Warm **Gold Keystone** (`#E5C378`) `rimLight` (`0.95 → 1.15`), balanced `key` (`1.05`), restrained `accent` (`0.60`). |

### Implementation Targets
- `External/src/components/poc/timelineEvaluator.js`:
  - Add `accentColor` (hex) and `fogDensity` to `ENV_STOPS`.
  - Interpolate `accentColorRgb` and `fogDensity` in `evaluateTimeline`.
- `External/src/components/poc/sceneBuilder.js`:
  - Apply `environment.accentColorRgb` to `rig.lights.coreAccentLight.color` and `environment.fogDensity` (scaled for mobile) to `rig.scene.fog.density` in `applyTimelineToScene`.

---

## Phase 2: Story-Driven Camera Choreography & Act 05 Hold

Refine camera keyframes so scale shifts reinforce the narrative while preserving strictly non-decreasing clockwise azimuth (`0 → 2π`) and safe core clearance (`radius >= 9.0`).

1. **Act 01 (`0.00 – 0.12`) — Close Foundation Framing:**
   - Begin closer (`radius: 12.5` desktop / `15.5` mobile, `elevation: 3.2`, `lookY: -0.6`) to emphasize grounded architectural mass.
2. **Act 02 (`0.12 – 0.32`) — Pull-Back Reveal for Connections:**
   - Pull outward (`12.5 → 15.8` desktop / `15.5 → 19.0` mobile) and rise (`3.2 → 4.6`) while sweeping azimuth (`0° → 78°`) so all 5 plinths, structural beams, and the rising core enter frame together.
3. **Act 03 (`0.32 – 0.62`) — Tight Orbit Around Engineering Modules:**
   - Move inward (`15.8 → 10.2` desktop / `19.0 → 13.0` mobile, `elevation: 2.3`, `lookY: 0.75`) and orbit smoothly (`78° → 212°`) as the 5 capability archetypes highlight sequentially.
4. **Act 04 (`0.62 – 0.86`) — Wide Network Pullback:**
   - Widen (`10.2 → 20.5` desktop / `13.0 → 36.0` mobile) and shift `lookZ` (`-0.5 → -2.2`) to frame all 3 `EXPANSION_CLUSTERS` and radial bridges.
5. **Act 05 (`0.86 – 1.00`) — Final Reveal + Readable Hold Window (`0.94 – 1.00`):**
   - Complete camera settle by `p = 0.94` (`radius: 23.5` desktop / `52.0` mobile, `azimuth: 344°`, `elevation: 7.0`, `fov: baseFov + 2.5`) and hold flat from `0.94 → 1.00` so the final Axinix identity composition remains steady and readable.

---

## Phase 3: Purposeful Scene Transformations & Material Contrast

1. **Act 01 → 02 Deterministic Plinth Seating:** Replace continuous `Math.sin` floating with a crisp datum slide and vertical seating snap as `foundationConverge` approaches `1`.
2. **Act 03 Per-Module Contrast:** Boost active module edge opacity and emissive highlight while calming inactive modules' edge opacity so the eye immediately reads the active discipline.
3. **Act 04 Staggered Cluster Unfold:** Stagger `bridgeGrowth` and `expansionRise` per cluster (`idx * 0.03` offset) so bridges extend before satellite clusters unfold.
4. **Act 05 Identity Convergence:** Synchronize keystone pillar rise, inner cyan lintel, crown cap, and outer shell framing by `p = 0.94`, holding cleanly through `1.00`.

---

## Phase 4: Supporting Structural Details & Verification

1. **Joint Collars (`Act 02`):** Small datum collars at the 5 foundation connection nodes that appear as `beamGrowth` completes.
2. **Restrained Datum Markers (`Act 04–05`):** Lightweight `THREE.Points` perimeter markers fading in during `expansionRise` to convey network scale without clutter.
3. **Verification:** Expand `External/tests/poc-timeline.test.mjs`, run `npm test` and `npm run build` in `External/`, and inspect `?debugCamera=1` on desktop and mobile viewports.
