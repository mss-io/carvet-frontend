# AGENTS.md

Guidance for AI coding tools and contributors. This file is the source of truth.

## Overview

CarVet is a React Router 8 app (`ssr: false`) prerendered to static files and served by a Cloudflare Worker with static assets. All pages remain static (no route loaders or actions calling the API, no SSR). A small Cloudflare Worker (`worker/index.ts`) runs **only** for `/api/*` requests, proxying an explicit allowlist to `API_ORIGIN` through Cloudflare Access with rate limiting and a 2 KB body cap on `POST /api/predict`.

## Commands

- Install: `npm install`
- Dev: `npm run dev` (proxies `/api/*` to `$API_ORIGIN`, default `http://10.100.10.105:30001`, via `vite.config.ts`; `API_ORIGIN=http://localhost:8000 npm run dev` for a local backend)
- Build: `npm run build`
- Test: `npm test` (runs `app/**/*.test.{ts,tsx}` and `worker/**/*.test.ts`)
- Lint: `npm run lint`
- Typecheck: `npm run typecheck`
- Check build output: `npm run check:build`
- Preview built site locally: `npm run preview` (`wrangler dev`; put `API_ORIGIN=http://10.100.10.105:30001` in `.dev.vars`)

## Layout

- `app/routes/` route modules; `app/components/` UI, with `explore/`, `predict/`, `compare/` subfolders
- `app/lib/` pure logic, the API client (`api.ts`), and the data layer (`data.ts`)
- `app/data/` generated JSON; `scripts/` build helpers; `docs/` deploy guide and specs/plans
- `worker/` Cloudflare Worker `/api/*` proxy (`index.ts`, pure `proxy.ts`, `proxy.test.ts`)

## Conventions

- Use Tailwind theme tokens (`bg-primary`, `text-on-surface-variant`), not hex colours in JSX. Exception: chart series colours.
- All data access goes through `app/lib/data.ts` (including the R2 CSV URL, `predict()`, `fetchMeta()`, `searchCars()`, and `fetchVehicleVariants()`).
- Generated files: do not hand-edit `app/data/stats.json`, `app/data/cars.json`, `app/components/icons.ts`, or `worker-configuration.d.ts` (regenerate Worker types with `npx wrangler types` after changing `wrangler.jsonc`).
- Format numbers with the `en-CA` locale everywhere, so prerendered and client output agree.
- Do not touch `window`/`document` or call `/api/*` during render (prerender and hydration). Apply browser-only state and fetches after mount.
- React Compiler is on: do not add `useMemo`/`useCallback` for performance. Babel stays on 7.
- Follow React Router v8 docs, not v7 examples.
- No CDN scripts or font links; everything comes from npm or `public/`.

### Mockup & UX evolution

- Original reference: https://github.com/mssio/carvet-mockup at commit `2d4e53efb27c09553a4ad3f91d1107a08c5f81bf`.
- Intentional changes beyond the mockup:
  - Predict connects to the live CarVet API (`/api/meta`, `/api/predict`, `/api/search`, `/api/vehicles`): removes City/Highway boxes and static example presets, adds the **Find a car** search picker, shows **Official rating vs predicted**, model warnings, accuracy summary, a free-entry Year input and a list-only Make picker, with inline 422 errors and `"Use <hint>"` buttons.
  - Phase 2 model alignment (`app/lib/model-facts.ts`, `app/routes/no-em-dash.test.tsx`): deduplicated dataset counts, no em-dashes in UI prose, and `"previews": {}` in `wrangler.jsonc`.
  - `/health` status page (`app/routes/health.tsx`, `app/components/health/`): polls `/api/health` every 30 s after mount (service checks, uptime, response-time history) and fetches `/api/meta` once (model version, training date, accuracy, accepted inputs, low-data values). Linked from the footer. `/api/health` and `/api/meta` stay plain JSON.
  - Site-wide UX polish: consistent right-aligned header across all pages, unified H1/pill styling, H1 + accuracy stat on Home, improved Explore filters/KPIs/charts, search-and-pill picker + cross-page Predict↔Compare links on Compare.
  - Social link previews (`app/lib/seo.ts`): every prerendered route's `meta` (Home, Explore, Predict, Compare, Health) uses `pageMeta()` for title, description, Open Graph and Twitter card tags with absolute `https://carvet.mss.io` URLs. The share image `public/og-image.png` (1200x630) is generated from `scripts/og-image.svg` with `node scripts/og-image.mjs`; do not hand-edit the PNG.
  - Jargon help (`app/components/InfoTooltip.tsx`, `app/lib/glossary.ts`): a "?" tooltip next to Combined fuel and CO₂ labels on Home, Predict, Compare and Explore, with all help text in `glossary.ts`. Home feature cards show a Transmission code legend (from `transmissionLegend()` in `app/lib/vehicle-labels.ts`) and Vehicle class examples.
  - Shared Select (`app/components/Select.tsx`, `app/components/select-state.ts`): every select box (Predict vehicle fields, Explore filters) is a tom-select style combobox with type-to-filter on long lists; no native `<select>` or `<datalist>`. Make is picked from the list; incoming makes (hash, API hint, Find a car) go through `preferListMake()` in `picker-state.ts`, which uses the list spelling ignoring case and otherwise keeps the raw value so validation can show it with a "Did you mean" hint. Find a car shows a no-match hint (`app/components/predict/NoMatchHint.tsx`) pointing to the manual form.
  - Fuel price per grade (`app/lib/fuel-prices.ts`, issue #20): Compare shows one price input per fuel grade among the compared cars (defaults X 1.65, Z 1.95, D 2.00, E 1.40) and prices each car by its own grade; annual distance stays shared. Predict's price defaults to the shown result's fuel until the user types one. Prices are editable estimates, not live.

### Tests

- Vitest, node environment. Component tests use `renderToString` and strip `<!-- -->` before asserting text.
- Keep logic pure and unit-tested: in `worker/proxy.ts`, `app/lib/*`, `app/components/select-state.ts`, and `app/components/**/*-{view,state,options,search,hash}.ts`.

## Verification before claiming done

Run `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build`.

## Do not

- Run `npm run deploy` (Cloudflare does this); see `docs/cloudflare-deploy.md`.
- Commit `.dev.vars` or Cloudflare Access secrets (`ACCESS_CLIENT_ID`, `ACCESS_CLIENT_SECRET`).
