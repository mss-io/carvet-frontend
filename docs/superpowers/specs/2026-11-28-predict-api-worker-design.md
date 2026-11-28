# CarVet frontend: Prediction API, Car Picker & Cloudflare Worker Proxy

Date: 2026-11-28
Target repo: `carvet-frontend` (React Router 8, `ssr: false`, prerendered static pages served by a Cloudflare Worker)

## Intent

CarVet currently renders static pages with a placeholder `predict()` function that only matches four hardcoded example records in `stats.json`. This project connects the `/predict` page to the real CarVet backend API, adds a search-based car picker so visitors can look up existing NRCan vehicles and compare official ratings against model predictions, and introduces a thin Cloudflare Worker proxy on `/api/*` that authenticates to the backend via Cloudflare Access and enforces rate limits and request hygiene.

All HTML pages remain statically prerendered. Explore and Compare continue using `stats.json`, `cars.json`, and the R2 CSV unchanged.

## Goals

1. **Same-origin Cloudflare Worker proxy (`worker/`):** handle `/api/*` only, forwarding an explicit method + path allowlist to `API_ORIGIN` (`https://carvet-api.mss.io`) with Cloudflare Access service-token headers (when secrets are set), 2 KB body limit on `POST /api/predict`, per-IP rate limiting, 10 s timeout, and non-JSON upstream detection.
2. **Typed API client (`app/lib/api.ts`, exposed via `app/lib/data.ts`):** implement `GET /api/meta`, `POST /api/predict`, `GET /api/search`, and `GET /api/vehicles` with `VehicleSpec` ↔ snake_case mapping and unified error/hint parsing.
3. **Live Predict page (`/predict`):**
   - Replace the 4 static "Try an example" preset buttons with a keyboard-accessible, screen-reader-announced **Find a car** search picker above the form.
   - Populate dropdowns, ranges, fuel labels, low-data markers, and the accuracy summary from `GET /api/meta` after mount (falling back to `stats.json` while loading or on failure).
   - Use free-entry inputs for Model year (slider + number box) and Make (text box + `<datalist>`) so users can enter arbitrary values and trigger real server 422 validation errors and `"Use <hint>"` buttons.
   - Display combined fuel (`L/100 km`) and CO₂ (`g/km`) only (remove City and Highway), model warnings, the accuracy note, and **Official rating vs predicted** when predicting an unedited variant chosen from the car picker.
4. **Local development & docs:** add a Vite dev proxy (`/api/*` → `http://localhost:8000`), `.dev.vars` support for `npm run preview` (`wrangler dev`), and update `AGENTS.md`, `README.md`, and `docs/cloudflare-deploy.md`.
5. **Verification:** full unit test coverage for Worker rules, API client mapping/error parsing, picker stale-response handling, and the `vehicle_id` edit rule; all lint, typecheck, test, build, and `check:build` checks green; live local backend smoke test and visual check against the mockup.

## Non-goals

- Changing the backend API contract or backend code.
- Changing Explore or Compare data sources (`stats.json`, `cars.json`, R2 CSV).
- End-user authentication or accounts.
- Adding server-side rendering (SSR) or React Router route loaders/actions.

## Anti-goals (failure even if it technically works)

- Forwarding `/api/internal/*`, cookies, or arbitrary client headers to the backend.
- Passing Cloudflare Access HTML login/403 pages or raw upstream error text through to the browser instead of a clean 502 JSON error.
- Silently auto-correcting user inputs instead of offering an explicit `"Use <hint>"` button.
- Breaking static prerendering or hydration (e.g., reading `window`/`document` or fetching `/api/meta` during render).
- Regressing Explore, Compare, Home, or the untouched parts of Predict visually against the mockup.

## Constraints

- React Router 8 (`ssr: false`), prerendered static HTML in `build/client`.
- Tailwind theme tokens (`bg-primary`, `text-error`, `text-on-surface-variant`, etc.) — no hex colours in JSX.
- All numbers formatted with the `en-CA` locale (`fmt`, `fmtSigned`, `formatMoney`).
- No `window`/`document` access during render; browser-only state and fetches run after mount in `useEffect`.
- React Compiler stays on via Babel 7 (`@rolldown/plugin-babel`); do not add manual `useMemo`/`useCallback` for performance.
- No CDN scripts or font links.
- All app data access continues to go through `app/lib/data.ts`.
- Do not hand-edit `app/data/stats.json`, `app/data/cars.json`, or `app/components/icons.ts`.
- Do not run `npm run deploy`.

## Approaches

We evaluated two ways to structure the code (having already ruled out React Router server loaders because pages must stay statically prerendered, and third-party data-fetching libraries because 4 simple endpoints do not justify extra dependencies):

1. **Approach A — Separate pure logic from thin shells *(Owner's choice)***
   - **Worker (`worker/`):** Put routing, allowlist, 2 KB body cap, header filtering, rate-limit handling, and error formatting in pure functions (`worker/proxy.ts`) with injectable `fetch`, keeping `worker/index.ts` as a minimal Cloudflare Worker entrypoint.
   - **Data layer (`app/lib/`):** Put the typed HTTP client, snake_case mapping, and error/hint parser in `app/lib/api.ts` (injectable `fetch`), and re-export/wrap them through `app/lib/data.ts` (preserving `predict()`).
   - **Predict UI (`app/components/predict/`):** Keep picker state/rules (`picker-state.ts`) and meta-to-options helpers (`meta-options.ts`) in pure TypeScript files separate from the React components (`CarSearchPicker.tsx`, `VehicleForm.tsx`, `ResultsPanel.tsx`, `RunningCost.tsx`).
   - *Trade-off:* Slightly more small files, but every non-trivial rule is fast to unit-test in this repo's Node-only Vitest environment, matching the existing `explore` and `compare` architecture.
2. **Approach B — Fewer, larger files**
   - Put all proxy logic inside `worker/index.ts`, all API calls directly inside `app/lib/data.ts`, and picker/form logic directly inside the React components.
   - *Trade-off:* Fewer files, but awkward to unit-test thoroughly in Node without a DOM runner and blurs Cloudflare/React glue with domain logic.

The owner selected **Approach A**.

---

## Detailed Design

### Part A: Cloudflare Worker Proxy (`worker/`)

#### Configuration (`wrangler.jsonc` & TypeScript)

Update `wrangler.jsonc`:

```jsonc
{
  "name": "carvet",
  "main": "worker/index.ts",
  "compatibility_date": "2026-10-01",
  "assets": {
    "directory": "./build/client",
    "binding": "ASSETS",
    "not_found_handling": "404-page",
    "html_handling": "drop-trailing-slash",
    "run_worker_first": ["/api/*"]
  },
  "vars": {
    "API_ORIGIN": "https://carvet-api.mss.io"
  },
  "observability": {
    "enabled": true
  },
  "ratelimits": [
    {
      "name": "SEARCH_LIMITER",
      "namespace_id": "1001",
      "simple": { "limit": 60, "period": 60 }
    },
    {
      "name": "PREDICT_LIMITER",
      "namespace_id": "1002",
      "simple": { "limit": 30, "period": 60 }
    }
  ]
}
```

- Generate Cloudflare `Env` types via `npx wrangler types` into `worker-configuration.d.ts` (committed or gitignored — assistant's call: commit `worker-configuration.d.ts` and add a `tsconfig.worker.json` referenced in `tsconfig.json` so `npm run typecheck` checks `worker/` cleanly without requiring `wrangler types` during CI).
- Type `ACCESS_CLIENT_ID?: string` and `ACCESS_CLIENT_SECRET?: string` as optional on the proxy env interface (`ProxyEnv`) because they are runtime secrets set via `wrangler secret put` and absent in local development.
- Add `worker/**/*.test.ts` to `vitest.config.ts` so `npm test` runs Worker unit tests alongside app tests.

#### Shared Error Shape

Every error generated by the Worker returns `Content-Type: application/json` with:

```json
{ "detail": [{ "loc": [], "msg": "<plain message>", "type": "<error_type>" }] }
```

#### Request Handling Rules (`worker/proxy.ts`)

1. **Non-`/api/*` paths:** delegate to `env.ASSETS.fetch(request)`.
2. **Exact path + method allowlist** (check path against exact pathname; never forward `/api/internal/*` or any other path):
   - `/api/meta`: allowed `GET`, limiter `SEARCH_LIMITER`
   - `/api/health`: allowed `GET`, limiter `SEARCH_LIMITER`
   - `/api/search`: allowed `GET`, limiter `SEARCH_LIMITER`
   - `/api/vehicles`: allowed `GET`, limiter `SEARCH_LIMITER`
   - `/api/predict`: allowed `POST`, limiter `PREDICT_LIMITER`
   - If pathname is not in the 5-entry map → `404` (`type: "not_found"`, `msg: "Not found."`).
   - If pathname is in the map but `request.method` does not match → `405` with `Allow: <METHOD>` header (`type: "method_not_allowed"`, `msg: "Method not allowed."`).
3. **Per-IP rate limiting:**
   - Key: `request.headers.get("CF-Connecting-IP") ?? "unknown"`.
   - Call `await limiter.limit({ key })`.
   - If `!success` → `429` with `Retry-After: 60` and `{ "detail": [{ "loc": [], "msg": "Too many requests. Try again in a minute.", "type": "rate_limited" }] }`.
4. **2 KB body cap on `POST /api/predict` (before calling upstream):**
   - Limit: `2048` bytes.
   - Check `Content-Length` header first: if present and parsed integer > `2048`, return `413` (`type: "too_large"`, `msg: "Request body exceeds the 2 KB limit."`).
   - Read the request body incrementally (streaming reader counting bytes, aborting as soon as total exceeds `2048` bytes, with fallback to `arrayBuffer()` if `body` is null) so an untruthful or missing `Content-Length` header cannot bypass the cap or buffer a large payload. If > `2048` bytes → `413` (`type: "too_large"`).
5. **Upstream forwarding:**
   - Strip leading `/api` from `url.pathname`, preserve `url.search`, combine with `env.API_ORIGIN` (stripping any trailing slash on `API_ORIGIN`).
   - Build a fresh `Headers` object containing only:
     - `Accept`: forwarded from client if present, else `application/json`
     - `Content-Type`: forwarded from client if present (on `POST`)
     - `CF-Access-Client-Id` and `CF-Access-Client-Secret`: set **only** when both `env.ACCESS_CLIENT_ID` and `env.ACCESS_CLIENT_SECRET` are non-empty strings.
   - Do **not** forward `Cookie`, `Authorization`, `Origin`, `Referer`, or any other client headers.
   - Call `fetch(upstreamUrl, { method, headers, body, redirect: "manual", signal: AbortSignal.timeout(10_000) })`.
6. **Upstream response & failure handling:**
   - If `fetch` throws (network error, DNS failure, timeout/AbortError) → `502` (`type: "upstream_unavailable"`, `msg: "The prediction service is not reachable right now."`).
   - If upstream returns a redirect (3xx, e.g., Cloudflare Access login redirect) or its `Content-Type` does not contain `application/json`, or its body is not valid JSON → `502` (`type: "upstream_error"`, `msg: "The prediction service returned an unexpected response."`). Never pass upstream HTML or non-JSON text through to the browser.
   - Otherwise, return a `Response` with the upstream `status`, `Content-Type: application/json`, and the exact upstream JSON body text unchanged.

---

### Backend Wire Contract (Read-only Reference)

Behind the Worker, the browser calls same-origin `/api/<path>`. Every error (from the API or Worker) uses `{ "detail": [{ "loc": [...], "msg": "...", "type": "...", "ctx": {...}? }] }`.

1. **`GET /api/meta`**
   ```json
   {
     "model_version": "v1",
     "trained_at": "2026-11-28",
     "fields": {
       "model_year":    { "type": "int",   "min": 1995, "max": 2026 },
       "engine_size_l": { "type": "float", "min": 0.8,  "max": 8.4 },
       "cylinders":     { "type": "int",   "min": 2,    "max": 16 },
       "make":          { "type": "category", "values": ["..."], "low_data": ["..."] },
       "vehicle_class": { "type": "category", "values": ["..."], "low_data": [] },
       "transmission":  { "type": "category", "values": ["..."], "low_data": ["..."] },
       "fuel_type":     { "type": "category", "values": ["D","E","N","X","Z"], "low_data": ["N"],
                          "labels": { "D": "Diesel", "E": "E85", "N": "Natural gas",
                                      "X": "Regular gasoline", "Z": "Premium gasoline" } }
     },
     "notes": [{ "field": "fuel_type", "value": "E", "msg": "..." }],
     "accuracy": {
       "typical_rmse": 0.631,
       "new_vehicle_rmse": 0.888,
       "within_1_0": 0.907,
       "summary": "Typical error 0.63 L/100 km; about 0.89 for a vehicle unlike anything in the data."
     },
     "co2_factors": { "D": 26.95, "E": 16.01, "N": 18.89, "X": 23.02, "Z": 23.03 }
   }
   ```

2. **`POST /api/predict`** (JSON body, max 2 KB, exact types — numeric fields must be JSON numbers, not strings; `vehicle_id` optional, included only after an unedited search pick)
   - Request: `{ "model_year": 2026, "make": "Toyota", "vehicle_class": "Sport utility vehicle: Small", "engine_size_l": 2.5, "cylinders": 4, "transmission": "AV", "fuel_type": "X", "vehicle_id": 27043 }`
   - 200 Response: `{ "fuel_l_100km": 5.83, "co2_g_km": 134, "model_version": "v1", "warnings": [{ "field": "fuel_type", "code": "note", "msg": "..." }] }`
     - Warning codes: `"low_data"` and `"note"`.
     - Note: the API does **not** return `official` or `label` in `POST /api/predict`; the frontend attaches `official` (from `/api/vehicles`) and constructs `label` client-side (from the picked variant's `"{year} {make} {model}"` when picked & unedited, or `"{year} {make} · {cls}"` when entered manually).
   - 422 Response: `{ "detail": [{ "loc": ["body", "model_year"], "msg": "...", "type": "out_of_range", "ctx": { "min": 1995.0, "max": 2026.0, "value": 2027 } }, { "loc": ["body", "make"], "msg": "Unknown make 'toyota'. Did you mean 'Toyota'?", "type": "unknown_category", "ctx": { "hint": "Toyota" } }] }`
     - Other 422 types: `int_type`, `float_type`, `finite_number`, `missing`, `extra_forbidden`, `string_type`.

3. **`GET /api/search?q=<text>&year=<int>&make=<exact>&limit=<1-10>`** (`q` 2–50 chars after trimming, else 422 `query_length` with `loc: ["query", "q"]`; `year`, `make`, `limit` optional)
   - 200 Response: `{ "query": "toyta rav4", "results": [{ "make": "Toyota", "model": "RAV4", "score": 95.2, "years": [1997, 1998, 2023] }] }`

4. **`GET /api/vehicles?make=<exact>&model=<exact>&year=<int>`**
   - 200 Response: `{ "results": [{ "vehicle_id": 27043, "model_year": 2023, "make": "Toyota", "model": "RAV4", "vehicle_class": "Sport utility vehicle: Small", "engine_size_l": 2.5, "cylinders": 4, "transmission": "AS8", "fuel_type": "X", "official": { "fuel_l_100km": 7.9, "co2_g_km": 184 } }] }`
   - 404 Response (unknown make/model): `{ "detail": [{ "loc": [], "msg": "Unknown make or model.", "type": "not_found" }] }`
   - Known name with no rows that year: 200 with `{ "results": [] }`.

5. **`GET /api/health`**
   - 200 Response: `{ "status": "ok", "model_version": "v1", "model_sha256_ok": true, ... }` (proxied by Worker for smoke tests; not called by the UI).

### Part B: Frontend App

#### 1. Types (`app/lib/types.ts`)

- Replace `Prediction` with:
  ```ts
  export interface PredictionWarning {
    field: string;
    code: "low_data" | "note" | (string & {});
    msg: string;
  }

  export interface OfficialRating {
    fuelL100km: number;
    co2Gkm: number;
  }

  export interface Prediction {
    fuelL100km: number;
    co2Gkm: number;
    modelVersion: string;
    warnings: PredictionWarning[];
    label: string;
    official?: OfficialRating;
  }
  ```
- Remove `city`, `hwy`, and `source` from `Prediction`. `VehicleRecord` keeps `city` and `hwy` unchanged for Compare and `stats.json`/`cars.json`.
- Add API types:
  - `ApiMeta` (numeric ranges `model_year`, `engine_size_l`, `cylinders`; category fields `make`, `vehicle_class`, `transmission`, `fuel_type` with `values`, `low_data`, and `fuel_type.labels`; `notes`; `accuracy`; `co2_factors`; `model_version`; `trained_at`).
  - `SearchMatch` (`{ make: string; model: string; score: number; years: number[] }`).
  - `VehicleVariant` (`{ vehicleId: number; year: number; make: string; model: string; cls: string; engine: number; cyl: number; trans: string; fuel: FuelCode; official: OfficialRating }`).
  - `FieldError` (`{ field?: keyof VehicleSpec; message: string; hint?: string; type?: string }`).

#### 2. API Client & Data Layer (`app/lib/api.ts` & `app/lib/data.ts`)

- `app/lib/api.ts` implements pure, unit-tested helpers with injectable `fetchImpl`:
  - **Spec mapping:** `specToApiBody(spec, vehicleId?)` maps:
    - `year` → `model_year`
    - `make` → `make`
    - `cls` → `vehicle_class`
    - `engine` → `engine_size_l`
    - `cyl` → `cylinders`
    - `trans` → `transmission`
    - `fuel` → `fuel_type`
    - optional `vehicleId` → `vehicle_id` (omitted when undefined)
  - **Reverse field mapping:** `API_TO_SPEC_FIELD` maps `model_year` → `year`, `make` → `make`, `vehicle_class` → `cls`, `engine_size_l` → `engine`, `cylinders` → `cyl`, `transmission` → `trans`, `fuel_type` → `fuel`.
  - **Error parsing (`parseApiError` & `ApiError`):**
    - `429` → form-level error `"Too many requests, try again in a minute."`.
    - `>= 500` or network failure → form-level error `"The prediction service is not reachable right now."`.
    - `4xx` with `{ detail: [...] }` → maps each item: if `loc[0] === "body"` and `loc[1]` maps to a `VehicleSpec` key, produces `{ field, message: item.msg, hint: (typeof item.ctx?.hint === "string" || typeof item.ctx?.hint === "number") ? String(item.ctx.hint) : undefined, type: item.type }`; otherwise produces a loc-less error `{ message: item.msg, type: item.type }` for the form-level message. (In the current backend, `unknown_category` provides string `ctx.hint`, while `out_of_range` provides `min`/`max`/`value` with no `hint`; accepting string or number defensively ensures numeric hints work if ever added.)
    - Non-JSON or unexpected error body → falls back to `"The prediction service is not reachable right now."`.
  - **Endpoints:**
    - `fetchMeta(fetchImpl?)`: `GET /api/meta` → `ApiMeta`.
    - `predictApi(spec, options?, fetchImpl?)`: `POST /api/predict` → `Prediction` (maps `fuel_l_100km` → `fuelL100km`, `co2_g_km` → `co2Gkm`, `model_version` → `modelVersion`, `warnings`; attaches client-supplied `options.official` and `options.label ?? "${spec.year} ${spec.make} · ${spec.cls}"`; throws `ApiError` on non-2xx or network error).
    - `searchCars(q, options?, fetchImpl?)`: `GET /api/search?q=...` (supporting optional `year`, `make`, `limit` query params) → `SearchMatch[]` (unwrapped from `response.results`).
    - `fetchVehicleVariants(params, fetchImpl?)`: `GET /api/vehicles?make=...&model=...&year=...` → `VehicleVariant[]` (unwrapped from `response.results` and mapped from snake_case wire keys to camelCase).
- `app/lib/data.ts`:
  - Keeps all existing exports (`stats`, `CSV_URL`, `loadCars`, `loadCsv`, `matchesSpec`).
  - Exports `predict(spec: VehicleSpec, options?: PredictOptions): Promise<Prediction>` calling `predictApi` (backward-compatible with `predict(spec)`), plus re-exports `fetchMeta`, `searchCars`, `fetchVehicleVariants`, `ApiError`, and `parseApiError`.

#### 3. Meta Options & Fallback (`app/components/predict/meta-options.ts`)

- Pure builder `buildFormOptions(meta: ApiMeta | null, fallbackStats: Stats)` returns:
  - `yearRange: { min, max }`
  - `engineRange: { min, max }`
  - `cylinders: number[]` (existing NRCan cylinder set `[2, 3, 4, 5, 6, 8, 10, 12, 16]` filtered to `min..max`)
  - `makes: { value: string; label: string; lowData: boolean }[]`
  - `classes: { value: string; label: string; lowData: boolean }[]`
  - `transmissions: { value: string; label: string; lowData: boolean }[]`
  - `fuels: { value: string; label: string; lowData: boolean }[]` (formatted as `"Regular gasoline (X)"`, plus `" (few examples)"` when in `low_data`, e.g., `"Natural gas (N) (few examples)"`)
  - `accuracySummary: string | null`
- For `makes`, `classes`, and `transmissions`, options in `low_data` get `" (few examples)"` appended to `label` while keeping `value` exact.
- `/api/meta` is fetched once in `useEffect` on mount (never during prerender).
  - While loading: form renders with `stats.json` fallback lists and remains usable.
  - If `/api/meta` fails: form stays usable with `stats.json` lists and displays a calm inline note ("Live vehicle options are unavailable right now; using cached lists.").

#### 4. Car Search Picker (`app/components/predict/CarSearchPicker.tsx` & `picker-state.ts`)

- **Placement:** at the top of the left 5-column stack, directly above `VehicleForm` (see layout sketch approved with the owner).
- **Search flow:**
  1. User types in the search box (`placeholder="Search make or model, e.g. rav4"`).
  2. When `query.trim().length < 2`, clear search results without calling `/api/search`.
  3. When `query.trim().length >= 2`, debounce 250 ms, then call `searchCars(trimmed)` guarded by `createLatestGuard()` so out-of-order responses are discarded.
  4. If results are empty, announce and display: `"No car found. Try another spelling or fill in the form below."`
  5. Keyboard support on the combobox/listbox:
     - `ArrowDown` / `ArrowUp`: move highlighted match (wrapping cleanly).
     - `Enter`: select highlighted match.
     - `Escape`: close the results list.
     - Screen-reader attributes: `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `role="listbox"`, `role="option"`, `aria-selected`, plus an `aria-live="polite"` status region announcing result counts or the empty message.
- **Year & Variant selection flow:**
  1. Selecting a match (`{ make, model, years }`) displays a Year `<select>` populated with `years` sorted descending (newest first). If `years.length === 1`, auto-select that year immediately; otherwise show a `"Choose a year…"` placeholder and fetch on selection.
  2. Choosing a year calls `fetchVehicleVariants({ make, model, year })` guarded by its own `createLatestGuard()`.
  3. If 0 variants come back, show `"No configurations found for that year."`
  4. If 1 variant comes back, automatically prefill the 7 form fields and store `pickedVariant` (including `vehicleId` and `official`).
  5. If >1 variants come back, show a Version `<select>` listing each variant (`{engine.toFixed(1)} L · {cyl} cyl · {trans} · {fuelLabel}` — including class if variants span multiple classes). Picking one prefills the form and stores `pickedVariant`.
  6. Show a compact summary chip of the picked car with a Clear button so the user can reset or search again.
- **`vehicle_id` & `official` rule (`picker-state.ts`):**
  - Pure helper `formMatchesVariant(values: FormValues, variant: VehicleVariant): boolean` compares all 7 fields (parsing `year` and `engine` numerically, comparing engine at `0.1 L` precision).
  - Editing any of the 7 form fields so `formMatchesVariant` is false drops `vehicle_id` and `official` (the next `POST /api/predict` omits `vehicle_id`, and the result will not show the official-vs-predicted comparison).

#### 5. Vehicle Form (`app/components/predict/VehicleForm.tsx`)

- **Model year (owner's decision):** keep the range slider (`min`..`max` from meta, clamped to range for the slider thumb) paired with an `<input type="number" className="field w-28 font-code">` (replacing `<select>`) so users can type out-of-range years like `2027` directly. Store `year` in `FormValues` as `string` while editing so typing/clearing digits feels natural, and parse to a number on submit (if non-integer or empty, show an inline client error under Model year without sending invalid strings).
- **Make (owner's decision):** replace `<select>` with `<input id="fMake" type="text" list="fMakeList" className="field">` backed by `<datalist id="fMakeList">` containing all meta makes (with `(few examples)` in option text for low-data makes, plus a subtle low-data helper note beneath the field when the current value is a low-data make). Users can pick from the list or type `"toyota"` directly.
- **Vehicle class, Transmission, Fuel type:** `<select>` populated from `buildFormOptions` (with `(few examples)` tags and fuel labels like `"Regular gasoline (X)"`).
- **Engine size:** `<input type="number" step="0.1">` with `min`/`max` from meta (stored as `string` as today; parsed to number on submit, with inline validation if empty/non-numeric).
- **Cylinders:** existing radio pill buttons (`[2, 3, 4, 5, 6, 8, 10, 12, 16]` filtered to `meta` min..max).
- **Field errors & hints:**
  - Each field checks `fieldErrors[fieldKey]`. When present, mark the control `aria-invalid="true"` and `aria-describedby`, render the server's `message` in `text-error font-body-sm text-body-sm`, and if `hint` exists render a secondary button (`Use {hint}`) that fills that field with `hint` and clears that field's error. Never auto-correct silently.
  - Editing a field clears its field-level error.
- **Form-level error:** if a loc-less error occurs on submit (e.g., 429, 5xx, network error, or non-field 422), display it cleanly in an `role="alert"` banner and/or `ResultsPanel`.

#### 6. Results Panel (`app/components/predict/ResultsPanel.tsx`) & Running Cost

- **Initial / idle state (owner's decision: no example presets):** before the first prediction, `ResultsPanel` shows a calm prompt (`"Find a car on the left or enter specs, then click Predict."`) and `RunningCost` displays `—` for totals.
- **Result state:**
  - **CO₂ emissions card:** `co2Gkm` formatted with `fmt`, `Co2BandChip`, and the 4-colour band bar (unchanged visually from mockup).
  - **Fuel use card:** combined `fuelL100km` formatted with `fmt(val, 2)` (so `5.83` displays as `5.83 L/100 km`, matching the reference car expectation `5.83` / `134`), with **City** and **Highway** boxes removed.
  - **Official rating vs predicted:** rendered inside `ResultsPanel` only when `prediction.official` is present (i.e., an unedited variant picked from the car search picker). Shows Official vs Predicted for both Combined fuel (`L/100 km`) and CO₂ (`g/km`), plus the signed difference (`fmtSigned`).
  - **Warnings:** when `prediction.warnings.length > 0`, render a clear warning block (using Tailwind tokens / `.estimate-note`-compatible styling and the `triangle-alert` icon) listing each warning's `msg`.
  - **Accuracy note:** show `meta.accuracy.summary` once near the bottom of `ResultsPanel` (labelled e.g. "Model accuracy: ...") alongside `"Estimate, not an official NRCan rating."`. (`meta.notes`, `meta.co2_factors`, `meta.model_version`, and `meta.trained_at` are typed on `ApiMeta` but not separately rendered; field-specific notes such as E85 appear via `warnings[]` returned by `POST /api/predict`, and the collapsed "About these estimates" card stays unchanged for mockup parity.)
- **RunningCost:** reads `prediction.fuelL100km` and `prediction.co2Gkm` instead of `comb` and `co2`.
- **Hero & URL hash (`app/routes/predict.tsx`, `predict-hash.ts`):**
  - Remove the "Try an example" preset button strip from the hero (and remove the now-unused `app/components/PresetButtons.tsx`).
  - Keep `#km=...&price=...` URL hash reading in `predict-hash.ts` (applied after mount in `useEffect`), dropping the `#preset=` parameter.
  - Default form values on initial load: `2026`, `Toyota`, `Sport utility vehicle: Small`, `2.5`, `4`, `AV`, `X` (the reference car, ready to click Predict immediately).

---

### Local Development & Documentation

- **`vite.config.ts`:** add `server.proxy` forwarding `/api` to `http://localhost:8000` with `rewrite: (path) => path.replace(/^\/api/, '')`.
- **`.gitignore`:** add `.dev.vars` (preserving the existing local `.private/` addition).
- **Local `wrangler dev` (`npm run preview`):** developers create a local `.dev.vars` containing `API_ORIGIN=http://localhost:8000` (no Access secrets needed locally).
- **Docs to update:**
  - `AGENTS.md`: update the static-only rule to state that a small Cloudflare Worker (`worker/index.ts`) handles `/api/*` only, while all pages remain prerendered/static (no route loaders/actions calling the API). Mention `worker/` in Layout and Predict's intentional differences from the mockup.
  - `README.md`: document local dev with the backend (`CARVET_ADMIN_HOST=localhost uv run uvicorn app.main:app --reload`), `npm run dev` proxy, `npm run preview` with `.dev.vars`, and the updated Predict architecture.
  - `docs/cloudflare-deploy.md`: document the Worker proxy, Cloudflare Access service-token secrets (`ACCESS_CLIENT_ID`, `ACCESS_CLIENT_SECRET`), `API_ORIGIN`, non-JSON Access 403/login detection (502), post-deploy smoke test (search + reference car `2026 Toyota / Sport utility vehicle: Small / 2.5 L / 4 cyl / AV / X` → `5.83 L/100 km` and `134 g/km`), and the note that only `/api/*` calls count against Cloudflare's free plan 100k requests/day limit.

---

### Decisions Made vs Left to the Builder

- **Decided by the owner:**
  - Model year = slider + `<input type="number">`; Make = `<input type="text">` + `<datalist>` (so `2027` and `"toyota"` can be tested live in the UI).
  - Remove the 4 static "Try an example" preset buttons; let the new car search picker take their place.
  - Production `API_ORIGIN` = `https://carvet-api.mss.io`.
  - Approach A (separate pure logic modules from thin Worker/React shells).
- **Assistant's calls (marked for owner review):**
  - Default initial form values set to the reference car (`2026 Toyota / Sport utility vehicle: Small / 2.5 L / 4 cyl / AV / X`) with an idle prompt in `ResultsPanel` until Predict is clicked.
  - `ResultsPanel` formats predicted fuel to 2 decimal places (`5.83 L/100 km`) so the reference car displays `5.83` / `134` accurately.
  - Commit `worker-configuration.d.ts` (from `npx wrangler types`) and add `tsconfig.worker.json` referenced by `tsconfig.json` so `npm run typecheck` validates `worker/` cleanly.
  - Remove unused `app/components/PresetButtons.tsx` while keeping `pickPreset` in `app/lib/carvet.ts` so existing helper tests stay untouched.
  - Car search picker sits at the top of the left 5-col stack above `VehicleForm` so `ResultsPanel` stays aligned at the top of the right column on desktop.
- **Left to the builder:**
  - Exact CSS spacing, icon choices from `app/components/icons.ts`, and wording of non-specified helper labels (e.g., idle prompt text, clear button label).
  - Exact internal decomposition of helper functions inside `worker/proxy.ts`, `app/lib/api.ts`, `picker-state.ts`, and `meta-options.ts`.
  - Exact Vitest mock structures and test fixture data.
