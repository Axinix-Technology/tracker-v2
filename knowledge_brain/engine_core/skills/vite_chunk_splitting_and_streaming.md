# Vite Chunk Splitting & Server-Side Excel Streaming

## Purpose
Defines the standard frontend bundle chunk-splitting configuration, icon tree-shaking strategy, and server-side Excel streaming export architecture.

## When to use
- Configuring or updating `Frontend/vite.config.js`
- Importing icons from `lucide-react` or icon packs
- Implementing tabular Excel exports for business lists and reports

## Scope and assumptions
- Frontend: Vite 7 + Rollup manual chunks
- Backend: Django with `openpyxl` binary streaming

## Prerequisites
- `Frontend/vite.config.js`
- `openpyxl` available in `backend/.venv` for server-side `.xlsx` generation

## Procedure

### 1. Chunk Splitting Strategy
When bundling a dense ERP frontend, monolithic builds can exceed 1.2 MB if code-splitting is not configured.
In `Frontend/vite.config.js`, configure `manualChunks` to split vendor dependencies:
- `vendor-react`: `react`, `react-dom`, `scheduler`
- `vendor-router`: `react-router`, `react-router-dom`
- `vendor-icons-lucide`: `lucide-react`
- `vendor-network`: `axios`, `js-cookie`, `jwt-decode`
- `vendor-ui`: `clsx`, `tailwind-merge`, `react-hot-toast`

Result:
- Core `index.js` shrinks significantly.
- Warning `(!) Some chunks are larger than 500 kB after minification` is resolved.

### 2. Tree-Shaking Icon Libraries
Never import the full icon library (`import * as Icons from 'lucide-react'`). Use explicit named imports or an explicit `ICON_MAP` dictionary mapping only the icons used in the application. Rollup then tree-shakes unused SVG icon definitions out of the bundle.

### 3. Server-Side Excel Streaming
Offload spreadsheet compilation from the client to Python backend using `openpyxl`:
- Endpoint: `POST /api/export/excel/` (or dedicated export view respecting active filters)
- Request Payload: `{ filename: string, columns: [{ header, key }], data: [{ ... }] }`
- Response: `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` stream with auto-width columns, formatted headers, and zebra-striped rows.
- Strictly respects column visibility and active search/date/filter state.

## Security and safety constraints
- Enforce authentication, tenant isolation, and active policy scope on server-side export endpoints.
- Never allow arbitrary formula injection in exported spreadsheet cells.

## Verification
1. Run `npm run build` in `Frontend/` and inspect generated chunk sizes.
2. Verify Excel export downloads a genuine `.xlsx` file (not `.csv`) matching active table filters and visible columns.

## Common failure modes
- Using `import * as Icons from 'lucide-react'` pulls the entire icon set into `vendor-icons-lucide` (~580 kB).
- Labeling a client-side CSV generator as an "Excel" button confuses users and breaks formatting.

## References
- [`Frontend/vite.config.js`](../../../Frontend/vite.config.js)
- [`Frontend/src/components/Common/TableGenerator.jsx`](../../../Frontend/src/components/Common/TableGenerator.jsx)

## Maintenance
Maintained by Axinix Commercial Engineering Team. Adopted into tracker-v2: November 2026.
