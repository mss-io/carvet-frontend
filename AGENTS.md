# AGENTS.md

Guidance for AI coding tools and contributors. This file is the source of truth.

## Overview

CarVet is a React Router 8 app (`ssr: false`) prerendered to static files and served by a Cloudflare Worker with static assets. All pages remain static (no route loaders or actions calling the API, no SSR). A small Cloudflare Worker (`worker/index.ts`) runs **only** for `/api/*` requests, proxying an explicit allowlist to `API_ORIGIN` through Cloudflare Access with rate limiting and a 2 KB body cap on `POST /api/predict`.

## Commands

- Install: `npm install`
- Dev: `npm run dev` (proxies `/api/*` to `http://10.100.10.105:30001` via `vite.config.ts`)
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
  - Predict connects to the live CarVet API (`/api/meta`, `/api/predict`, `/api/search`, `/api/vehicles`): removes City/Highway boxes and static example presets, adds the **Find a car** search picker, shows **Official rating vs predicted**, model warnings, accuracy summary, and free-entry Year/Make inputs with inline 422 errors and `"Use <hint>"` buttons.
  - Phase 2 model alignment (`app/lib/model-facts.ts`, `app/routes/no-em-dash.test.tsx`): deduplicated dataset counts, no em-dashes in UI prose, and `"previews": {}` in `wrangler.jsonc`.
  - `/api/health` status dashboard (`app/routes/api-health.tsx`, `app/components/health/`): prerendered page the Worker serves when a `GET`/`HEAD` to `/api/health` sends `Accept: text/html`; every other client (including the page's own polling) still gets the upstream JSON. Both responses carry `Vary: Accept`. `vite.config.ts` mirrors this in dev via a proxy `bypass`, and sets `preview.proxy: {}` so prerender is not sent to the dev API.
  - Site-wide UX polish: consistent right-aligned header across all pages, unified H1/pill styling, H1 + accuracy stat on Home, improved Explore filters/KPIs/charts, search-and-pill picker + cross-page Predict↔Compare links on Compare.

### Tests

- Vitest, node environment. Component tests use `renderToString` and strip `<!-- -->` before asserting text.
- Keep logic pure and unit-tested: in `worker/proxy.ts`, `app/lib/*`, and `app/components/**/*-{view,state,options,search,hash}.ts`.

## Verification before claiming done

Run `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build`.

## Do not

- Run `npm run deploy` (Cloudflare does this); see `docs/cloudflare-deploy.md`.
- Commit `.dev.vars` or Cloudflare Access secrets (`ACCESS_CLIENT_ID`, `ACCESS_CLIENT_SECRET`).
