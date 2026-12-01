# Vite Dynamic Import Navigation Lag

## Symptom
When navigating between pages in a client-side Single Page Application (SPA), clicking a link or sidebar menu item produces a noticeable freeze or lag (500ms to 2.5 seconds) before the new route is displayed.

## Root cause / pattern
This bottleneck stems from the intersection of Vite's unbundled development architecture, route-level dynamic imports (`React.lazy` / `import()`), and lack of link prefetching:

1. **Unbundled Waterfall in Dev**: In development mode, Vite does not bundle files. When a user clicks a route that is dynamically imported, Vite transforms and serves files on-the-fly. This triggers an on-demand network waterfall of 30–80 separate HTTP requests for the target page component and all of its unique sub-imports (icons, UI inputs, helpers) right on the click event.
2. **Missing Prefetch in Raw Vite**: Unlike frameworks such as Next.js or Remix which automatically inject `<link rel="modulepreload">` for links in the viewport, raw Vite with `vite-plugin-pages` performs zero prefetching by default.
3. **Mid-Navigation Dependency Pre-Bundling**: If an unvisited page imports a third-party dependency (e.g. `jspdf`, `html2canvas`, `xlsx`, `recharts`) that wasn't included in Vite's startup scan, navigating to that page causes Vite to halt the dev server to pre-bundle the package, freezing navigation for multiple seconds.

## Where it can occur
Client-side routers using file-based routing (`vite-plugin-pages`, `~react-pages`, React Router dynamic routes).

## Prevention rule
1. **Background Idle Route Preloading**:
   Schedule an idle preload queue using `window.requestIdleCallback` after the main application shell hydrates:
   ```javascript
   export function scheduleIdleRoutePreload(routeList) {
     const queue = [...routeList];
     const process = (deadline) => {
       while (deadline.timeRemaining() > 0 && queue.length > 0) {
         const route = queue.shift();
         if (typeof route.preload === 'function') route.preload();
         if (typeof route.element?.type?._load === 'function') route.element.type._load();
       }
       if (queue.length > 0) requestIdleCallback(process);
     };
     setTimeout(() => requestIdleCallback(process), 800);
   }
   ```
2. **Hover Intent Prefetching**:
   Trigger module prefetching on navigation link hover (`onMouseEnter` > 50ms) to ensure the chunk is already in browser cache before the user completes the mouse-up/click action.
3. **Pre-bundle Heavy Sub-Page Packages**:
   In `Frontend/vite.config.js`, explicitly declare heavy libraries in `optimizeDeps.include`:
   ```javascript
   optimizeDeps: {
     include: [
       'react', 'react-dom', 'react-router-dom', 'lucide-react',
       'axios', 'clsx', 'tailwind-merge', 'react-hot-toast',
       'recharts', 'xlsx'
     ],
   }
   ```

## Verification steps
1. Open Chrome DevTools > Network tab (disable cache unchecked).
2. Hover over a sidebar link. Observe that module chunk requests resolve in the background.
3. Click the link. Verify page change executes smoothly without triggering new blocking network waterfalls.

## Code references
- [`Frontend/src/layouts/baseLayouts.jsx`](../../../Frontend/src/layouts/baseLayouts.jsx)
- [`Frontend/src/layouts/sidebar.jsx`](../../../Frontend/src/layouts/sidebar.jsx)
- [`Frontend/vite.config.js`](../../../Frontend/vite.config.js)

## Related modules
- [Frontend Core Module Brain](../../Frontend_Core/MODULE_BRAIN.md)

## Confidence and status
Confirmed. Required routing standard across all Axinix Vite applications.
