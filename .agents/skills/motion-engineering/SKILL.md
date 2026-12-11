---
name: motion-engineering
description: Engineers purposeful web motion, scroll-linked transitions, micro-interactions and animated SVG while protecting performance and accessibility. Use when implementing animation or interaction choreography. Do not use to add decorative motion to a static page without a user or narrative benefit.
---

# Motion Engineering

Treat motion as interface behavior and information design.

## Decide whether motion is needed

For each animation, state:
- What changes?
- What does the movement communicate?
- What triggers it?
- What happens when motion is disabled?
- What is the performance cost?

If the answer is only "it looks cool", remove it or make it a restrained optional accent.

## Implementation rules

- Respect `prefers-reduced-motion: reduce`.
- Avoid scroll hijacking, forced scroll snapping and long blocking sequences.
- Prefer CSS transitions for simple state changes.
- Use IntersectionObserver for viewport entry detection.
- Animate `transform` and `opacity` where possible.
- Avoid animating layout properties such as `top`, `left`, `width` and `height` unless necessary.
- Keep event listeners passive where appropriate and clean up observers/listeners.
- Avoid continuous animation when the element is offscreen.
- Do not animate essential text in a way that delays reading.
- Ensure focus, hover, active and disabled states remain clear.

## Scroll-linked scenes

- Keep the underlying content in normal document flow where possible.
- Make sticky scenes robust at short viewport heights.
- Provide a non-sticky mobile layout if the scene becomes cramped.
- Keep the page usable when JavaScript fails.
- Test scroll behavior on touch devices and with reduced motion enabled.

## Verification

Measure for jank and layout shift. Inspect console errors. Test keyboard navigation and reduced-motion mode. Report actual tests performed; never claim a performance score without measurement.
