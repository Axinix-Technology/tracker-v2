# 3D Scroll Animation — Incremental Upgrade Plan

## Overview & Scope

This document details small, safe, incremental upgrades to the scroll-driven Three.js experience in `External/src/components/poc/` while preserving the existing architecture:

- **Preserved unchanged:** Procedural 3D scene (`sceneBuilder.js`), 5-act timeline & keyframe curves (`timelineEvaluator.js`), WebGL renderer setup, `StaticArchitecturalFallback`, and `HTMLOverlay` layout/styling.
- **Target files:**
  - `External/src/components/poc/AxinixExperience.jsx`
  - `External/src/components/poc/PersistentCanvas.jsx`
  - `External/src/components/poc/timelineEvaluator.js`
  - `External/tests/poc-timeline.test.mjs`

---

## Differences: Current vs. Planned

| Area | Current Implementation | Planned Upgrade |
| :--- | :--- | :--- |
| **1. HUD DOM Writes** | `handleSyncHud` in `AxinixExperience.jsx` writes `style.width`, `style.opacity`, theme colors (`slabRef`, `actLabelRef`, `actRailRef`), `capabilityTagRef.style.transform`, and `capTitleRef`/`capDetailRef` `textContent` on **every** `requestAnimationFrame` tick (only `setActiveAct` and `axinix:poc-env` are guarded). | Add a `hudCacheRef` storing the last written HUD state. Skip DOM writes unless values meaningfully change (`>= 0.25px` for callout `x`/`y`, changed formatted `%` for progress bar, changed `dark` boolean for theme, changed `bestIdx` for callout copy, or changed visibility). |
| **2. Timeline Boundaries** | `clamp01(rawProgress)` clamps `< 0` and `> 1`, but `Math.max(0, Math.min(1, NaN))` returns `NaN`. Boundary continuity at act/module/cluster transitions is only partially tested. | Guard `clamp01` against non-finite inputs (`!Number.isFinite(v) -> 0`). Audit all `ACT_RANGES` boundaries (`0.0, 0.12, 0.32, 0.62, 0.86, 1.0`), `CAPABILITY_MODULES` focus windows, and `EXPANSION_CLUSTERS` ramps. Add focused boundary tests to `External/tests/poc-timeline.test.mjs`. |
| **3. Long Frame Pauses** | `dampProgress` caps `dt` at `0.05s`, and `webglcontextrestored` resets `lastTime`, but there is no `visibilitychange` listener when a background tab resumes. | Add a `document.visibilitychange` listener in `PersistentCanvas.jsx` that resets `lastTime = performance.now()` when the tab becomes visible again, preventing stale delta spikes while keeping `lambda = 8.5` damping identical. Add a large-`dt` test to `poc-timeline.test.mjs`. |
| **4. Callout Visibility Edge Cases** | `PersistentCanvas.jsx` checks `projVec.z < 1 && focus > 0.25`. Anchors behind the near plane (`projVec.z <= -1`) or outside the viewport (`\|x\| > 1`, `\|y\| > 1`) remain `visible: true` and get clamped onto screen edges in `AxinixExperience.jsx`. | Tighten `visible` to require `projVec.z > -1 && projVec.z < 1` and `Math.abs(projVec.x) <= 1.02 && Math.abs(projVec.y) <= 1.02` in addition to `focus > 0.25`, so off-screen/behind-camera anchors hide cleanly instead of pinning to viewport edges. |
| **5. Profiling & Telemetry** | `?debugCamera=1` (`debugRef`) displays `p`, `az`, `r`, `fov`, and `lum`, with no frame-time or renderer draw-call metrics. | When `debugEnabled` (`?debugCamera=1`) is active, record frame delta (`ms`) and `renderer.info.render.calls` / `triangles` after `renderer.render(...)`, appending them to `debugRef.current.textContent`. Zero changes to geometry, materials, shadows, or DPR. |
| **6. Accessibility & Fallback** | `shouldReduceMotion` and `!webglReady` render `StaticArchitecturalFallback`; `HTMLOverlay` provides keyboard-navigable act buttons with `aria-current="step"` and `focus-visible` rings. | Preserve all fallback paths, act summaries, `aria-current="step"`, and `focus-visible` keyboard behavior without regression. |

---

## Incremental Implementation Plan

### Step 1 — Skip unnecessary HUD DOM writes (`AxinixExperience.jsx`)
1. Introduce `hudCacheRef` in `AxinixExperience.jsx` holding:
   - `progressWidth`: `null`
   - `scrollCueVisible`: `null`
   - `isDarkEnv`: `null`
   - `calloutVisible`: `false`
   - `calloutIdx`: `-1`
   - `calloutX`: `null`
   - `calloutY`: `null`
   - `debugText`: `null`
2. In `handleSyncHud`:
   - Keep `state.activeActIndex !== lastActIdxRef.current` unchanged (single source of truth from the rendered `state`).
   - Only write `progressFillRef.current.style.width` when the rounded percentage string changes.
   - Only write `scrollCueRef.current.style.opacity` when `state.progress < 0.04` flips.
   - Only write `slabRef`, `actLabelRef`, and `actRailRef` color styles when `dark !== cache.isDarkEnv`.
   - For the projected callout (`capabilityTagRef`):
     - If `bestIdx >= 0`, update `capTitleRef.textContent` and `capDetailRef.textContent` only when `bestIdx !== cache.calloutIdx`.
     - Update `transform` only when `!cache.calloutVisible || Math.abs(clampedX - cache.calloutX) >= 0.25 || Math.abs(clampedY - cache.calloutY) >= 0.25`.
     - Update `opacity` to `'1'` or `'0'` only when `isVisible !== cache.calloutVisible`.
3. Review diff to confirm zero React `setState` calls are added per frame.

### Step 2 — Harden timeline boundaries (`timelineEvaluator.js`, `poc-timeline.test.mjs`)
1. Update `clamp01(v)` in `timelineEvaluator.js` to return `0` when `!Number.isFinite(v)` before clamping to `[0, 1]`.
2. Verify all `ACT_RANGES` boundaries (`0.0`, `0.12`, `0.32`, `0.62`, `0.86`, `1.0`), `CAPABILITY_MODULES` focus transitions (`0.35`–`0.59`), and `EXPANSION_CLUSTERS` ramps (`0.60`–`0.75`) produce finite values with no missing fields or discontinuities.
3. Add unit tests in `External/tests/poc-timeline.test.mjs` covering:
   - `evaluateTimeline(-0.5)`, `evaluateTimeline(1.5)`, `evaluateTimeline(NaN)`, `evaluateTimeline(Infinity)`.
   - Continuity across act boundaries (`0.12 ± 1e-4`, `0.32 ± 1e-4`, `0.62 ± 1e-4`, `0.86 ± 1e-4`).
   - Smooth, bounded `[0, 1]` values for `capabilityFocus`, `expansionRise`, `bridgeGrowth`, and `keystoneReveal`.

### Step 3 — Handle long frame pauses smoothly (`PersistentCanvas.jsx`, `poc-timeline.test.mjs`)
1. In `PersistentCanvas.jsx`, register a `document.visibilitychange` listener inside the `useEffect` setup:
   - When `document.visibilityState === 'visible'`, reset `lastTime = performance.now()`.
   - Remove the listener in the `useEffect` cleanup.
2. Ensure `dt` in `tick` is guarded if negative (`Math.max(0, (now - lastTime) / 1000)`), while preserving `dampProgress(renderProgress, target, dt, 8.5)` and its `0.05s` cap.
3. Add a `dampProgress` test in `External/tests/poc-timeline.test.mjs` confirming a large `dt` (e.g., `10` seconds) is capped and does not jump straight to `target`.

### Step 4 — Handle callout visibility edge cases (`PersistentCanvas.jsx`)
1. In `PersistentCanvas.jsx`, inside `rig.capabilityGroups.map(...)`:
   - Check `const inDepth = projVec.z > -1 && projVec.z < 1;`
   - Check `const inViewport = Math.abs(projVec.x) <= 1.02 && Math.abs(projVec.y) <= 1.02;`
   - Set `visible: inDepth && inViewport && state.geometry.capabilityFocus[idx] > 0.25`.
2. Confirm `AxinixExperience.jsx` hides the callout cleanly (`opacity = '0'`) when no projected anchor is `visible`.

### Step 5 — Optional debug-only frame-time & draw-call telemetry (`PersistentCanvas.jsx`, `AxinixExperience.jsx`)
1. In `PersistentCanvas.jsx`, when `debugEnabled` (`?debugCamera=1`) is true:
   - Compute `frameMs = dt * 1000` (with a lightweight exponential moving average for readability) and read `renderer.info.render.calls` and `renderer.info.render.triangles`.
   - Pass `{ frameMs, calls, triangles }` as a 4th argument to `onSyncHud(state, projected, debugEnabled, debugMetrics)`.
2. In `AxinixExperience.jsx`, append `| ms=... | calls=... | tris=...` to `debugRef.current.textContent` when `debugEnabled` is true (gated by `hudCacheRef` so it only updates when text changes).
3. Do not alter any geometry, materials, shadow maps, or pixel-ratio settings.

### Step 6 — Verification
1. Run `npm test` in `External/` to verify `poc-timeline.test.mjs` and existing tests pass.
2. Run `npm run build` in `External/` to verify production bundle and static prerendering succeed.
3. Manually verify:
   - Reduced-motion (`prefers-reduced-motion: reduce`) and WebGL-unavailable fallback paths still render `StaticArchitecturalFallback` with all 5 acts.
   - Keyboard navigation on the Story Acts rail (`Tab`, `Enter`/`Space`, `aria-current="step"`, `focus-visible` rings) continues to work.
   - `?debugCamera=1` displays the expanded telemetry bar, and normal mode leaves it hidden.
