# CarVet

CarVet by Team Moneyball estimates vehicle CO2 emissions and fuel consumption. It is built on the Natural Resources Canada (NRCan) Fuel Consumption Ratings dataset (Open Government Licence - Canada).

## Pages

- `/` Home: overview, accuracy highlights, and entry points.
- `/explore` Explore: dataset filters, KPIs, and Chart.js charts over the CSV loaded from R2.
- `/predict` Predict: search for a vehicle or enter seven specs to call the live CarVet prediction API, view official vs predicted ratings, model warnings, and running cost.
- `/compare` Compare: search and compare up to four cars (including predicted configurations sent from Predict) side by side.

## Tech stack

React 19, React Router 8 (framework mode, `ssr: false`, prerendered), Vite 8, TypeScript 6, Tailwind CSS 4, Chart.js 4 with react-chartjs-2, PapaParse, Fontsource fonts (Inter, JetBrains Mono, Plus Jakarta Sans), React Compiler (Babel 7), Vitest 5, Oxlint, Wrangler 4 (Cloudflare Workers with static assets and `/api/*` proxy).

## Prerequisites

Node >=22.22 (see `.node-version`).

## Local development

### 1. Run the CarVet backend locally

In the backend repository (see its `docs/local-mac.md` or `docs/local-windows.md`):

```sh
CARVET_ADMIN_HOST=localhost uv run uvicorn app.main:app --reload
```

This serves the API on `http://localhost:8000`. Without a local backend, the dev setup defaults to the shared dev backend at `http://10.100.10.105:30001`.

### 2. Run the frontend dev server (Vite proxy)

```sh
npm install
npm run dev                                  # shared dev backend
API_ORIGIN=http://localhost:8000 npm run dev # local backend from step 1
```

`vite.config.ts` proxies `/api/*` to `API_ORIGIN` (default `http://10.100.10.105:30001`, stripping `/api`), so the app calls the same `/api/*` paths as in production with no CORS needed.

### 3. Preview with the real Cloudflare Worker (`wrangler dev`)

Create a git-ignored `.dev.vars` file in the repo root:

```sh
API_ORIGIN=http://10.100.10.105:30001
```

Then run:

```sh
npm run preview
```

This builds the static site and runs `worker/index.ts` locally on `http://localhost:8787` against your local backend (without requiring Cloudflare Access secrets).

`npm install` on npm 11 prints install-scripts warnings for esbuild, fsevents and workerd. They are harmless.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | React Router dev server (`http://localhost:5173`, proxies `/api/*` → `$API_ORIGIN`, default `http://10.100.10.105:30001`) |
| `npm run build` | Generate route types, typecheck, prerender to `build/client`, create `404.html` |
| `npm run preview` | Build, then serve static assets + Worker with `wrangler dev` (`http://localhost:8787`) |
| `npm run deploy` | `wrangler deploy` (used by Cloudflare; do not run casually) |
| `npm run typecheck` | Generate route types and run `tsc -b` (app, node config, and worker) |
| `npm run lint` | Oxlint |
| `npm test` | Vitest (node environment, covers `app/` and `worker/`) |
| `npm run check:build` | Sanity-check the build output (pages, 404, Open Graph tags + og-image, React Compiler active in route chunks) |
| `node scripts/og-image.mjs` | Re-render `public/og-image.png` from `scripts/og-image.svg` after editing it |

The build prints a chunk-size warning for the lazily loaded `cars.json` chunk on `/compare`. That is expected.

## Project structure

```text
app/
  root.tsx, routes.ts, app.css     shell, route table, Tailwind theme tokens
  routes/                          home, explore, predict, compare, not-found (+ tests)
  components/                      shared UI (header, footer, charts, icons)
    explore/ predict/ compare/     page-specific components and pure view/state logic
  lib/                             pure logic, typed API client (api.ts), data seam (data.ts)
  data/                            generated stats.json and cars.json
worker/
  index.ts                         Cloudflare Worker entrypoint (/api/* only)
  proxy.ts (+ .test.ts)            allowlist, 2 KB cap, rate limiting, Access auth, 502 guard
public/                            logo, images, og-image.png (social link preview)
scripts/                           convert-mockup-data, postbuild, check-build
docs/cloudflare-deploy.md          deployment & Cloudflare Access guide
wrangler.jsonc                     Worker config (static assets + /api/* proxy + rate limits)
```

## Data sources

- Predict calls same-origin `/api/*` endpoints (`/api/meta`, `/api/predict`, `/api/search`, `/api/vehicles`) via `app/lib/data.ts` → `app/lib/api.ts`.
- `app/data/stats.json` and `app/data/cars.json` feed Home, Explore's fallback KPIs, and Compare. Do not hand-edit them.
- Explore loads the full CSV at runtime from R2 (`CSV_URL` in `app/lib/data.ts`).

## Deployment

See [docs/cloudflare-deploy.md](docs/cloudflare-deploy.md) for Cloudflare Access secrets, `API_ORIGIN`, R2 CORS, and post-deploy verification.

See also [AGENTS.md](AGENTS.md) for contributor and AI-tool conventions.
