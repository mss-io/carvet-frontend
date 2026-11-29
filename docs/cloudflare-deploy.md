# Deploying CarVet to Cloudflare

CarVet serves prerendered static pages from `./build/client` alongside a small Cloudflare Worker (`worker/index.ts`) that runs **only** for `/api/*` requests (`run_worker_first: ["/api/*"]`). Static page requests are served directly from Cloudflare Assets and do not invoke the Worker; only `/api/*` calls count against the Cloudflare Workers free plan's 100,000 requests/day limit.

## How the `/api/*` Worker proxy works

- **Allowlist:** only `GET /api/meta`, `GET /api/health`, `GET /api/search`, `GET /api/vehicles`, and `POST /api/predict` are forwarded (with `/api` stripped) to `API_ORIGIN` (`https://carvet-api.mss.io`). Unknown paths (including `/api/internal/*`) return `404`; wrong methods return `405`.
- **Rate limits (`wrangler.jsonc`):**
  - `SEARCH_LIMITER`: 60 requests / 60 s per client IP (`search`, `vehicles`, `meta`, `health`).
  - `PREDICT_LIMITER`: 30 requests / 60 s per client IP (`predict`).
  - Over-limit replies return `429` with `Retry-After: 60` and the shared JSON error shape.
- **Request hygiene:** `POST /api/predict` rejects bodies over 2048 bytes with `413`. Cookies and other browser headers are stripped; only `Accept` and `Content-Type` are forwarded.
- **Cloudflare Access service auth:** The backend (`carvet-api.mss.io`) is behind a Cloudflare Access application with a Service Auth policy for the `carvet-worker` service token. The Worker attaches `CF-Access-Client-Id` and `CF-Access-Client-Secret` whenever both secrets are configured. If the secrets are missing or invalid, Access replies with an HTML 403/login page (or 302 redirect); the Worker detects non-JSON/redirect replies and returns a clean `502` JSON error instead of passing HTML through to the browser.

## Required secrets & variables

1. **`API_ORIGIN`** is set in `wrangler.jsonc` (`"https://carvet-api.mss.io"`).
2. **Cloudflare Access secrets** (never commit to git): set `ACCESS_CLIENT_ID` and `ACCESS_CLIENT_SECRET` via CLI or Workers Builds dashboard:
   ```sh
   npx wrangler secret put ACCESS_CLIENT_ID
   npx wrangler secret put ACCESS_CLIENT_SECRET
   ```

## Local preview with the Worker

Create a git-ignored `.dev.vars` file in the repo root:

```sh
API_ORIGIN=http://10.100.10.105:30001
```

With the dev backend at `http://10.100.10.105:30001` reachable (or a local one via `CARVET_ADMIN_HOST=localhost uv run uvicorn app.main:app --reload`, with `API_ORIGIN=http://localhost:8000`), run `npm run preview` (`npm run build && wrangler dev`). Because `ACCESS_CLIENT_ID` and `ACCESS_CLIENT_SECRET` are unset in `.dev.vars`, the Worker forwards directly to `http://10.100.10.105:30001` without Access headers.

## R2 CORS (Explore page CSV)

If the R2 bucket behind `https://sait-r2.mss.io` does not send CORS headers for your site origin, `/explore` cannot load `carvet/mockup/combined-output.csv` and shows an error status (static KPI cards still render). Add a CORS policy on that R2 bucket in the Cloudflare dashboard:

```json
[
  {
    "AllowedOrigins": [
      "https://carvet.<account>.workers.dev",
      "http://localhost:5173",
      "http://localhost:8787"
    ],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3600
  }
]
```

## Deployment checklist

1. Push the branch or merge to `main` on GitHub.
2. In Cloudflare dashboard → Workers & Pages → Import a repository:
   - Build command: `npm run build`
   - Deploy command: `npm run deploy` (`wrangler deploy`)
   - Preview command: `npx wrangler preview` (requires `"previews": {}` in `wrangler.jsonc`, already present)
   - Node version: `.node-version` (`22`, React Router 8 requires `>=22.22`).
3. Confirm `ACCESS_CLIENT_ID` and `ACCESS_CLIENT_SECRET` secrets are set and `API_ORIGIN` matches your backend hostname.
4. **Post-deploy smoke test:**
   - Open `https://<your-site>/api/health` → expect `200` JSON with `"status": "ok"`.
   - Open `/predict`, search `toyta rav4`, pick a year and variant → confirm the form fills and **Official rating vs predicted** appears.
   - Run a prediction for the reference car (`2026`, `Toyota`, `Sport utility vehicle: Small`, `2.5` L, `4` cylinders, `AV`, `X`) → expect **`5.83` L/100 km** and **`134` g/km**.

## Things you may notice

- `wrangler.jsonc` sets `html_handling: "drop-trailing-slash"`: `/explore` is served directly from `explore/index.html`, and `/explore/` redirects to `/explore`.
- Unknown non-`/api/*` URLs get `404.html` with status 404; the client router renders the not-found page.
- `npm run build` prints a Vite chunk-size warning for the lazily loaded `cars.json` chunk used by `/compare`. Expected.
