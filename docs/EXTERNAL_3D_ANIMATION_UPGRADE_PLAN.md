# External 3D Scroll Animation — Incremental Upgrade Plan

## Overview

This document outlines small, safe, incremental upgrades to the scroll-driven Three.js 3D storytelling experience in `External/src/components/poc/`. The existing architecture—scene construction (`sceneBuilder.js`), pure timeline evaluation (`timelineEvaluator.js`), WebGL render loop (`PersistentCanvas.jsx`), HUD/fallback (`HTMLOverlay.jsx`), and scroll container (`AxinixExperience.jsx`)—is preserved without rewrites or dependency changes.

---

## Current State vs. Planned State

| Area | Current Behavior (Now) | Planned Behavior (After Upgrades) |
| --- | --- | --- |
| **HUD DOM Writes** (`AxinixExperience.jsx`) | `handleSyncHud` writes `style.width`, `style.opacity`, theme colors (`slabRef`, `actLabelRef`, `actRailRef`), callout `style.transform`, and `textContent` on **every `requestAnimationFrame` tick**, even when idle or settled. Only `setActiveAct` and `axinix:poc-env` are guarded. | A `hudCacheRef` stores the last written values. DOM writes are skipped unless values meaningfully change (e.g., `>= 0.25px` for callout coordinates, formatted `%` change for progress bar, boolean/index change for visibility, theme, or active capability text). |
| **Timeline Boundaries** (`timelineEvaluator.js` & `poc-timeline.test.mjs`) | `clamp01(v)` clamps `< 0` and `> 1`, but `NaN` or non-finite inputs pass through `Math.max`/`Math.min` as `NaN`. Boundary continuity at act/module/cluster transitions is not explicitly tested. | `clamp01` guards non-finite inputs (`!Number.isFinite(v)` → `0`). Act boundaries (`0.0`, `0.12`, `0.32`, `0.62`, `0.86`, `1.0`), `CAPABILITY_MODULES` focus windows, and `EXPANSION_CLUSTERS` ramps are audited and covered in `External/tests/poc-timeline.test.mjs`. |
| **Long Frame Pauses** (`PersistentCanvas.jsx`) | `dampProgress` caps `dt` at `0.05s` and `webglcontextrestored` resets `lastTime`, but `visibilitychange` is not handled when a background tab resumes. | A `visibilitychange` listener resets `lastTime = performance.now()` when the tab becomes visible again, preventing stale delta spikes while keeping `dampProgress` (`lambda = 8.5`, `0.05s` cap) intact. |
| **Callout Visibility** (`PersistentCanvas.jsx`) | `visible` only checks `projVec.z < 1 && focus > 0.25`. Anchors behind the near plane (`projVec.z <= -1`) or outside the horizontal/vertical viewport (`|x| > 1` or `|y| > 1`) stay `visible: true` and get clamped to screen edges. | `visible` requires `projVec.z > -1 && projVec.z < 1` and `Math.abs(projVec.x) <= 1.02 && Math.abs(projVec.y) <= 1.02` (in addition to `focus > 0.25`), hiding off-screen or behind-camera callouts cleanly. |
| **Performance Telemetry** (`PersistentCanvas.jsx` & `AxinixExperience.jsx`) | `?debugCamera=1` displays `p`, `az`, `r`, `fov`, and `lum` only. No frame-time or draw-call metrics exist. | When `?debugCamera=1` is enabled, `debugRef` also displays frame delta (`ms`) and `renderer.info.render` counts (`calls`, `tris`). Scene geometry, materials, shadows, and DPR remain untouched. |
| **Accessibility & Fallback** (`AxinixExperience.jsx` & `HTMLOverlay.jsx`) | `shouldReduceMotion` and `!webglReady` render `StaticArchitecturalFallback` with all 5 acts, capabilities, clusters, and CTAs; act rail supports `aria-current="step"` and `focus-visible` rings. | Fully preserved across all edits with no regressions to reduced-motion, no-WebGL fallback, or keyboard focus behavior. |

---

## Incremental Implementation Steps

### 1. Skip Unnecessary HUD DOM Writes
- **Target:** `External/src/components/poc/AxinixExperience.jsx`
- Add `hudCacheRef` holding the last committed DOM values (`progressWidth`, `scrollCueOpacity`, `isDarkEnv`, `calloutVisible`, `calloutIdx`, `calloutX`, `calloutY`, `debugText`).
- In `handleSyncHud`:
  - Keep `state.activeActIndex !== lastActIdxRef.current` unchanged so React state updates strictly from the same `state` used to render the frame.
  - Gate `progressFillRef.current.style.width` on formatted width string equality.
  - Gate `scrollCueRef.current.style.opacity` on visibility boolean equality.
  - Gate theme color writes (`slabRef`, `actLabelRef`, `actRailRef`) on `dark !== cache.isDarkEnv`.
  - Gate `capabilityTagRef` `transform` on `Math.abs(clampedX - cache.calloutX) >= 0.25 || Math.abs(clampedY - cache.calloutY) >= 0.25`, `opacity` on visibility change, and `capTitleRef`/`capDetailRef` `textContent` on `bestIdx !== cache.calloutIdx`.

### 2. Harden Timeline Boundaries
- **Target:** `External/src/components/poc/timelineEvaluator.js`, `External/tests/poc-timeline.test.mjs`
- Update `clamp01(v)` to return `0` when `!Number.isFinite(v)`.
- Audit `ACT_RANGES`, `CAPABILITY_MODULES`, and `EXPANSION_CLUSTERS` transitions for continuity and valid numeric outputs.
- Add unit tests in `External/tests/poc-timeline.test.mjs` covering `< 0`, `> 1`, `NaN`/`Infinity`, act boundary continuity, and module/cluster transition ranges.

### 3. Handle Long Frame Pauses Smoothly
- **Target:** `External/src/components/poc/PersistentCanvas.jsx`, `External/tests/poc-timeline.test.mjs`
- Add a `document.visibilitychange` listener in `PersistentCanvas.jsx` that resets `lastTime = performance.now()` when `!document.hidden` (and clean it up on unmount).
- Add a unit test in `External/tests/poc-timeline.test.mjs` confirming `dampProgress(0, 1, 10)` advances smoothly according to the `0.05s` delta cap rather than jumping to `1`.

### 4. Handle Callout Visibility Edge Cases
- **Target:** `External/src/components/poc/PersistentCanvas.jsx`
- Update `projected` calculation in `tick`:
  - Check `projVec.z > -1 && projVec.z < 1` and `Math.abs(projVec.x) <= 1.02 && Math.abs(projVec.y) <= 1.02` alongside `state.geometry.capabilityFocus[idx] > 0.25`.
- Preserve existing viewport clamping and callout styling in `AxinixExperience.jsx` and `HTMLOverlay.jsx`.

### 5. Measure Before Optimizing Scene Complexity
- **Target:** `External/src/components/poc/PersistentCanvas.jsx`, `External/src/components/poc/AxinixExperience.jsx`
- Only when `debugEnabled` (`?debugCamera=1`) is true:
  - Pass `{ dtMs: dt * 1000, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }` to `onSyncHud`.
  - Append `| ms=... | calls=... | tris=...` to `debugRef.current.textContent`.
- Do not modify `sceneBuilder.js` geometry, materials, shadows, or DPR.

### 6. Preserve Accessibility, Fallback, and Verify
- Confirm `shouldReduceMotion`, `webglReady`, `StaticArchitecturalFallback`, `aria-current="step"`, and `focus-visible` styles remain intact.
- Run `npm test` and `npm run build` in `External/` after edits to verify all tests and static prerendering pass.
