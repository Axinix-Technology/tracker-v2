# Main-Thread Button Press Stutter

## Symptom
Buttons across the user interface feel unresponsive, sluggish, or laggy when clicked. Tactile depression animations take 16ms–100ms to visually reflect the click, especially during heavy data processing or table rendering.

## Root cause / pattern
Attempting to handle button press states or micro-animations via JavaScript event handlers (`onMouseDown`, `onMouseUp`, `onClick`, React state dispatches).

1. JavaScript runs on a single main browser thread shared with React virtual DOM reconciliation, AST evaluation, and network response parsing.
2. If a button click dispatches an action or occurs while the main thread is re-rendering a table, the animation frame is delayed, destroying the tactile physical feel.
3. On touch devices, mobile browsers introduce an artificial 300ms click delay unless `touch-action: manipulation` is configured.

## Where it can occur
All interactive UI elements: form submit buttons, filter toggles, sidebar menu items, table pagination controls.

## Prevention rule
1. **Compositor-Thread CSS `:active` Directives**:
   Micro-interactions and button depression states must be executed exclusively in CSS using the `:active` pseudo-class. Browsers handle CSS `:active` state changes directly inside the GPU/compositor pipeline in **< 1ms**, completely bypassing the JavaScript main thread.
2. **Universal Selectors**:
   Apply hardware-accelerated transforms globally in `Frontend/src/index.css`:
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
3. **Never manage button active state in React component state** unless physically storing persistent toggle selections.

## Verification steps
1. Open Chrome DevTools > Performance tab.
2. Start CPU 6x slowdown throttling.
3. Click any button or table action. Verify in the frame timeline that the button visually compresses on the very first 60fps/120fps frame (< 2ms) without waiting for JavaScript Task completion.

## Code references
- [`Frontend/src/index.css`](../../../Frontend/src/index.css)
- [`Frontend/src/styles/tokens.css`](../../../Frontend/src/styles/tokens.css)

## Related modules
- [Frontend Core Module Brain](../../Frontend_Core/MODULE_BRAIN.md)

## Confidence and status
Confirmed. Universal engineering directive across all Axinix frontend interfaces.
