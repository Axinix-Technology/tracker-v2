# UI Micro-Animations & Direction-Aware Spatial Transitions

## Purpose
Establishes the engineering implementation standard for:
1. Sub-2ms compositor-thread tactile button depression feedback.
2. Spatial, direction-aware page router transitions (drill-down forward, backward unwind, lateral peer cross-fade).
3. Fluid component entrance and exit transitions preventing abrupt visual pops.

## When to use
- Every interactive button, CTA, and clickable icon across the ERP interface.
- Route view rendering in `Frontend/src/layouts/baseLayouts.jsx`.
- Header Back buttons on create/edit/detail screens.
- Modals, dropdowns, card grids, dynamic table rows, and alert banners.

## Scope and assumptions
- Frontend: Tailwind CSS v4, React Router v7, React 19.
- GPU hardware-accelerated transforms (`translate3d`, `scale`, `opacity`).

## Architecture & Kinematics

### 1. Universal Tactile Feedback (< 2ms Response)
Button physical feedback must occur in < 2ms directly within the browser's compositor thread using pure CSS `:active`:
```css
button:not(:disabled),
[role="button"]:not([aria-disabled="true"]),
.btn:not(:disabled) {
  transition: transform 60ms cubic-bezier(0.2, 0, 0, 1),
              filter 60ms cubic-bezier(0.2, 0, 0, 1);
  will-change: transform;
  touch-action: manipulation;
}

button:not(:disabled):active,
[role="button"]:not([aria-disabled="true"]):active,
.btn:not(:disabled):active {
  transform: scale(0.965) translateY(1px) !important;
  filter: brightness(0.92);
}
```

### 2. Direction-Aware Navigation Context (`Frontend/src/context/navigationContext.jsx`)
Tracks URL depth and user navigation actions to automatically resolve transition direction:
```javascript
if (currSegments > prevSegments || currentPath.includes('/create') || currentPath.includes('/new')) {
  setDirection('forward');
} else {
  setDirection('lateral');
}
```

### 3. Spatial Page Transitions (`<PageTransition>`)
Wrap route content inside `baseLayouts.jsx`:
```jsx
<PageTransition>
  {children}
</PageTransition>
```
CSS Keyframe mapping:
- **`FORWARD` (`.page-enter-forward`)**: View slides in from the right (`translate3d(24px, 0, 0)`).
- **`BACKWARD` (`.page-enter-backward`)**: View re-enters from the left (`translate3d(-24px, 0, 0)`).
- **`LATERAL` (`.page-enter-fade`)**: Cross-fades with a subtle 8px vertical lift (`translate3d(0, 8px, 0)`).

### 4. Standardized `<BackButton>` Component
Drop-in component that automatically triggers the backward spatial transition:
```jsx
import { BackButton } from '../../components/ui';

<BackButton fallback="/tasks" label="Back to Tasks" />
```

### 5. Fluid Element Entrance/Exit (`<AnimateEnter>`)
Prevents jarring DOM insertions:
```jsx
import { AnimateEnter } from '../../components/ui';

<AnimateEnter type="fade-up" delay={50}>
  <SummaryCard />
</AnimateEnter>
```

## Verification
1. Click any button: Verify instant tactile depression with zero delay.
2. Navigate from List to Create/Form: Verify view enters smoothly from the right.
3. Click Back: Verify view slides back from the left.
4. Toggle Sidebar routes: Verify smooth ambient cross-fade (without a blocking 300ms full-screen loader).

## Code references
- [`Frontend/src/index.css`](../../../Frontend/src/index.css)
- [`Frontend/src/layouts/baseLayouts.jsx`](../../../Frontend/src/layouts/baseLayouts.jsx)

## Related modules
- [Frontend Core Module Brain](../../Frontend_Core/MODULE_BRAIN.md)
