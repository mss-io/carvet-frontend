# CarVet Prediction API, Car Picker & Worker Proxy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect `/predict` to the live CarVet prediction API through a same-origin Cloudflare Worker proxy with Cloudflare Access auth, rate limiting, a search-based car picker, and live validation/warnings—built in two phases with an explicit UI approval gate before connecting the backend.

**Architecture:** Approach A (separate pure logic from thin shells). Pure rules live in `worker/proxy.ts`, `app/lib/api.ts`, `app/components/predict/meta-options.ts`, and `app/components/predict/picker-state.ts`, all unit-tested in Vitest (Node). Phase 1 builds the final Predict UI against a temporary preview stub inside `app/lib/data.ts` and stops for owner visual approval; Phase 2 replaces those stubs with `app/lib/api.ts`, adds the Cloudflare Worker (`worker/`), configures local dev proxies, and updates docs.

**Tech Stack:** React 19.3, React Router 8.5 (`ssr: false`, prerendered), Vite 8, TypeScript 6, Tailwind CSS 4.3, React Compiler 1.0 (Babel 7), Wrangler 4.152 (Cloudflare Workers + Static Assets + Rate Limiting), Vitest 5, Oxlint.

**Spec:** `docs/superpowers/specs/2026-11-28-predict-api-worker-design.md`. Read it first for the full wire contract and decisions.

---

## Task Overview & Complexity

| Phase | Task | Description | Complexity | Key Deliverables |
| --- | --- | --- | --- | --- |
| **Phase 1: Final UI** | **Task 1** | Shared API/Prediction types, pure Predict helpers (`meta-options`, `picker-state`, `predict-hash`), and temporary UI preview stubs in `data.ts` | **Medium** | `types.ts`, `meta-options.ts`, `picker-state.ts`, `predict-hash.ts`, preview stubs in `data.ts`, unit tests |
| **Phase 1: Final UI** | **Task 2** | Final Predict UI (`CarSearchPicker`, `VehicleForm`, `ResultsPanel`, `RunningCost`, `predict.tsx`), remove `PresetButtons`, verify build & SSR tests | **High** | Accessible search picker, free-entry Year/Make, inline errors + hint buttons, official-vs-predicted & warnings UI |
| *Gate* | **UI Approval** | **STOP here** — owner reviews the final Predict UI locally before backend wiring begins | — | Visual & UX sign-off |
| **Phase 2: Backend & Worker** | **Task 3** | Typed HTTP API client (`app/lib/api.ts`) and live `app/lib/data.ts` wiring (replacing Phase 1 stubs) | **Medium** | `api.ts` + unit tests (mapping, field errors, hints, 429, network/5xx), live `data.ts` |
| **Phase 2: Backend & Worker** | **Task 4** | Cloudflare Worker proxy (`worker/proxy.ts`, `worker/index.ts`), `wrangler.jsonc`, `wrangler types`, `tsconfig.worker.json` | **High** | Allowlist, 2 KB cap, per-IP rate limits, Access headers, 10 s timeout, non-JSON 502, Worker unit tests |
| **Phase 2: Backend & Worker** | **Task 5** | Local dev proxy (`vite.config.ts`, `.gitignore`), docs (`AGENTS.md`, `README.md`, `docs/cloudflare-deploy.md`), full verification & live backend checks | **Low** | Dev proxy, docs, full `lint`/`typecheck`/`test`/`build`/`check:build`, live smoke checks & mockup visual diff |

---

## Global Constraints

- **One branch, one PR:** Create and work on a single feature branch (e.g., `feat/predict-api-worker`) off `main`. Never commit to `main`.
- **Static pages stay static:** Keep `ssr: false` and prerendering for all routes. No route loaders/actions calling the API. Only `/api/*` runs Worker code.
- **Data seam:** All app data access goes through `app/lib/data.ts`. Keep `predict(spec, options?)` exported from `app/lib/data.ts` backward-compatible with `predict(spec)`.
- **No hand-editing generated files:** Do not edit `app/data/stats.json`, `app/data/cars.json`, or `app/components/icons.ts`.
- **Theme & formatting:** Use Tailwind theme tokens (`bg-primary`, `text-error`, `text-on-surface-variant`, etc.), never hex colours in JSX. Format all numbers with `en-CA` (`fmt`, `fmtSigned`, `formatMoney`).
- **Hydration safety:** Never touch `window`/`document` or fetch `/api/*` during render. Load `/api/meta` and URL hash params in `useEffect` after mount.
- **React Compiler & Babel 7:** Keep React Compiler active (`check:build` asserts `react.memo_cache_sentinel`); do not add manual `useMemo`/`useCallback` for performance. Stay on Babel 7.
- **No CDN scripts or font links** and **no new runtime npm dependencies**.
- **Scope boundary:** Explore and Compare data sources remain untouched (`stats.json`, `cars.json`, R2 CSV).
- **Do not run `npm run deploy`.** Secrets (`ACCESS_CLIENT_ID`, `ACCESS_CLIENT_SECRET`) are already configured in Cloudflare by the owner; never commit secrets or `.dev.vars`.

## Review Focus

1. **Chunked / spoofed `Content-Length` over 2 KB on `POST /api/predict`:** A client sending a >2048-byte body without a `Content-Length` header (or with a lied small `Content-Length`) must still be rejected with `413` `too_large` before reaching upstream. *Pinned by Task 4 Step 1 (`rejects body > 2048 bytes even without Content-Length`).*
2. **Cloudflare Access HTML 403/login page or 302 redirect from upstream:** If secrets are missing/invalid and Access answers with HTML or a 302 redirect instead of JSON, the Worker must return `502` JSON (`upstream_error`) and never leak upstream HTML. *Pinned by Task 4 Step 1 (`returns 502 on non-JSON HTML or redirect upstream response`).*
3. **Editing a form field after picking a car from search (including reverting or changing engine precision):** Editing any of the 7 fields so the form no longer equals the picked variant must immediately drop `vehicle_id` and `official` so `POST /api/predict` omits `vehicle_id` and does not show a mismatched "Official vs predicted" card. *Pinned by Task 1 Step 2 (`formMatchesVariant`) and Task 3 Step 1 (`omits vehicle_id when not provided`).*
4. **Typing blank or non-numeric values into the free-entry Year or Engine fields (e.g., `""`, `"abc"`, `"2026.5"`):** Must not send `"2026"` as a string or `NaN` (`null` in JSON) silently; valid integers like `2027` must be sent as JSON number `2027` so the backend returns its `out_of_range` 422, while blank/non-numeric inputs show a clear inline field error. *Pinned by Task 1 Step 2 (`validateLocalNumericFields`) and Task 3 Step 1 (`specToApiBody`).*
5. **Out-of-order search or vehicle responses while typing quickly:** An older slow `/api/search` or `/api/vehicles` reply arriving after a newer query must be dropped and must never overwrite newer results or selected variants. *Pinned by Task 1 Step 2 (`picker-state.test.ts` with `createLatestGuard`).*

---

## File Structure

```text
wrangler.jsonc                                  Modify: main, ASSETS binding, run_worker_first, API_ORIGIN, observability, ratelimits
worker-configuration.d.ts                       Create (generated by `npx wrangler types`)
tsconfig.json                                   Modify: add reference to tsconfig.worker.json
tsconfig.worker.json                            Create: TS config for worker/ + worker-configuration.d.ts
vitest.config.ts                                Modify: include worker/**/*.test.ts
vite.config.ts                                  Modify: add dev server.proxy for /api -> http://localhost:8000
.gitignore                                      Modify: add .dev.vars (keep existing .private/)

worker/
  proxy.ts                                      Create: pure proxy handler (allowlist, 2 KB cap, rate limits, Access headers, timeout, JSON check)
  proxy.test.ts                                 Create: unit tests for all Worker rules with fake fetch & fake limiters
  index.ts                                      Create: thin Cloudflare Worker fetch entrypoint

app/lib/
  types.ts                                      Modify: new Prediction, PredictionWarning, OfficialRating, ApiMeta, SearchMatch, VehicleVariant, FieldError
  api.ts                                        Create (Phase 2): typed client for /api/{meta,predict,search,vehicles}, snake_case mapping, parseApiError, ApiError
  api.test.ts                                   Create (Phase 2): unit tests with fake fetch
  data.ts                                       Modify: Phase 1 preview stubs -> Phase 2 live api.ts exports (keeping predict() signature)
  data.test.ts                                  Modify: update predict() tests for new Prediction shape & live client delegation

app/components/
  PresetButtons.tsx                             Delete (Phase 1): unused once Predict presets are removed
  predict/
    meta-options.ts (+ .test.ts)                Create (Phase 1): buildFormOptions(meta, stats) with (few examples) & fuel labels
    picker-state.ts (+ .test.ts)                Create (Phase 1): pure picker state, formMatchesVariant, keyboard nav, local numeric checks
    predict-hash.ts (+ .test.ts)                Modify (Phase 1): keep #km= and #price=, drop #preset=
    CarSearchPicker.tsx                         Create (Phase 1): accessible combobox + year/variant picker
    VehicleForm.tsx                             Modify (Phase 1): slider+number Year, text+datalist Make, meta options, inline errors + hint buttons
    ResultsPanel.tsx                            Modify (Phase 1): idle prompt, CO2 + combined fuel (no City/Hwy), Official vs predicted, warnings, accuracy note
    RunningCost.tsx                             Modify (Phase 1): use prediction.fuelL100km and prediction.co2Gkm

app/routes/
  predict.tsx                                   Modify (Phase 1): remove presets, wire CarSearchPicker + updated components + meta fetch
  predict.test.tsx                              Modify (Phase 1): update prerender assertions for new initial UI

AGENTS.md                                       Modify (Phase 2): document /api/* Worker exception and layout
README.md                                       Modify (Phase 2): document local backend dev (Vite proxy + wrangler dev / .dev.vars)
docs/cloudflare-deploy.md                       Modify (Phase 2): document Worker proxy, Access secrets, API_ORIGIN, 502 detection, smoke test, 100k/day note
```

---

## Phase 1: Final Predict UI (Stop for UI Approval After Task 2)

> **Branch setup before Task 1 Step 1:** Run `git checkout -b feat/predict-api-worker` and commit `docs/superpowers/specs/2026-11-28-predict-api-worker-design.md` and `docs/superpowers/plans/2026-11-28-predict-api-worker.md` first (do not stage the unrelated `.gitignore` `.private/` edit until Task 5, or keep `.private/` intact).

### Task 1: Shared types, pure Predict helpers & temporary Phase 1 preview stubs

**Files:**
- Modify: `app/lib/types.ts`
- Create: `app/components/predict/meta-options.ts`
- Create: `app/components/predict/meta-options.test.ts`
- Create: `app/components/predict/picker-state.ts`
- Create: `app/components/predict/picker-state.test.ts`
- Modify: `app/components/predict/predict-hash.ts`
- Modify: `app/components/predict/predict-hash.test.ts`
- Modify: `app/lib/data.ts`
- Modify: `app/lib/data.test.ts`

**Interfaces:**
- Produces (`app/lib/types.ts`):
  - `PredictionWarning { field: string; code: "low_data" | "note" | (string & {}); msg: string }`
  - `OfficialRating { fuelL100km: number; co2Gkm: number }`
  - `Prediction { fuelL100km: number; co2Gkm: number; modelVersion: string; warnings: PredictionWarning[]; label: string; official?: OfficialRating }`
  - `ApiNumericField { type: "int" | "float"; min: number; max: number }`
  - `ApiCategoryField { type: "category"; values: string[]; low_data: string[]; labels?: Record<string, string> }`
  - `ApiMeta` matching the exact `GET /api/meta` JSON wire contract in the spec
  - `SearchMatch { make: string; model: string; score: number; years: number[] }`
  - `VehicleVariant { vehicleId: number; year: number; make: string; model: string; cls: string; engine: number; cyl: number; trans: string; fuel: FuelCode; official: OfficialRating }`
  - `FieldError { field?: keyof VehicleSpec; message: string; hint?: string; type?: string }`
  - `PredictOptions { vehicleId?: number; label?: string; official?: OfficialRating }`
- Produces (`app/components/predict/meta-options.ts`):
  - `OptionItem { value: string; label: string; lowData: boolean }`
  - `FormOptions { yearRange: { min: number; max: number }; engineRange: { min: number; max: number }; cylinders: number[]; makes: OptionItem[]; classes: OptionItem[]; transmissions: OptionItem[]; fuels: OptionItem[]; lowDataMakes: Set<string>; accuracySummary: string | null }`
  - `buildFormOptions(meta: ApiMeta | null, fallback: Stats): FormOptions`
  - `formatVariantLabel(v: VehicleVariant, fuelLabels: Record<string, string>, includeClass: boolean): string`
- Produces (`app/components/predict/picker-state.ts`):
  - `FormValues { year: string; make: string; cls: string; engine: string; cyl: number; trans: string; fuel: string }`
  - `DEFAULT_FORM_VALUES: FormValues` (`2026`, `Toyota`, `Sport utility vehicle: Small`, `2.5`, `4`, `AV`, `X`)
  - `variantToFormValues(v: VehicleVariant): FormValues`
  - `formMatchesVariant(values: FormValues, variant: VehicleVariant | null): boolean`
  - `validateNumericInputs(values: FormValues): { spec: VehicleSpec | null; errors: Partial<Record<keyof VehicleSpec, FieldError>> }`
  - `nextActiveIndex(current: number, delta: 1 | -1, length: number): number`
  - `sortYearsDescending(years: number[]): number[]`
- Produces (`app/components/predict/predict-hash.ts`):
  - `readPredictHash(hash: string): { km: string | null; price: string | null }`
- Produces (`app/lib/data.ts`):
  - `ApiError` class (`status: number`, `errors: FieldError[]`, `formError: string | null`)
  - `fetchMeta(): Promise<ApiMeta>`
  - `searchCars(q: string, options?: { year?: number; make?: string; limit?: number }): Promise<SearchMatch[]>`
  - `fetchVehicleVariants(params: { make: string; model: string; year: number }): Promise<VehicleVariant[]>`
  - `predict(spec: VehicleSpec, options?: PredictOptions): Promise<Prediction>`
  - *(Phase 1 only: these 4 functions use lightweight in-memory preview stubs so the owner can test every UI state — reference car `5.83 / 134`, `"toyta rav4"` search + official vs predicted, year `2027` error, make `"toyota"` `"Use Toyota"` hint, E85 warning — before Phase 2 replaces them with `app/lib/api.ts`.)*

- [ ] **Step 1: Update `app/lib/types.ts`**
  Replace `Prediction` (dropping `city`, `hwy`, `source`) and add `PredictionWarning`, `OfficialRating`, `ApiNumericField`, `ApiCategoryField`, `ApiMeta`, `SearchMatch`, `VehicleVariant`, `FieldError`, and `PredictOptions` with the exact shapes listed under Interfaces.

- [ ] **Step 2: Write failing unit tests for `meta-options.ts`, `picker-state.ts`, and `predict-hash.ts`**
  - `app/components/predict/meta-options.test.ts`:
    - When `meta` is `null`, falls back to `stats.domains` (`yearRange: 1995..2026`, `engineRange: 0.8..8.4`, `cylinders: [2,3,4,5,6,8,10,12,16]`, `accuracySummary: null`, fuel labels formatted as `"Regular gasoline (X)"`).
    - When `meta` is provided, uses `meta.fields` ranges/values, appends `" (few examples)"` to `low_data` entries in `makes`, `classes`, `transmissions`, and `fuels` (e.g., `"Natural gas (N) (few examples)"`), keeps `value` exact, filters `cylinders` to `[min, max]`, and exposes `accuracySummary`.
    - `formatVariantLabel` includes engine, cylinders, transmission, fuel label, and optionally class when `includeClass` is true.
  - `app/components/predict/picker-state.test.ts`:
    - `formMatchesVariant` returns `true` when all 7 fields match `variantToFormValues(v)` (including `"2.50"` matching `2.5` at 0.1 L precision), and returns `false` when any single field (year, make, cls, engine, cyl, trans, or fuel) changes.
    - `validateNumericInputs` accepts integer year `2027` (so server range validation runs), rejects blank `""`, `"abc"`, or decimal `"2026.5"` under `year`, and rejects blank `""` or `"abc"` under `engine`.
    - `nextActiveIndex` wraps forward and backward across `0..length-1` and returns `-1` when `length === 0`.
    - `sortYearsDescending` returns a new sorted array newest-first without mutating input.
    - Stale-response guard test using `createLatestGuard()` verifying an older search/vehicle request id is ignored after a newer request starts.
  - `app/components/predict/predict-hash.test.ts`:
    - Update tests for `readPredictHash(hash)` returning `{ km, price }` (no `preset`).

- [ ] **Step 3: Run tests to verify they fail**
  Run: `npx vitest run app/components/predict/`
  Expected: FAIL (missing modules / mismatched signatures).

- [ ] **Step 4: Implement `meta-options.ts`, `picker-state.ts`, and updated `predict-hash.ts`**
  Implement exact signatures from Interfaces. Keep all functions pure and free of DOM/browser globals.

- [ ] **Step 5: Add Phase 1 preview stubs & `ApiError` to `app/lib/data.ts` and update `app/lib/data.test.ts`**
  In `app/lib/data.ts`:
  - Export `ApiError` (`status`, `errors`, `formError`).
  - Implement temporary Phase 1 preview stubs for `fetchMeta()`, `searchCars()`, `fetchVehicleVariants()`, and `predict(spec, options?)`:
    - `fetchMeta()`: returns realistic `ApiMeta` built from `stats.domains` with sample `low_data` (`N` for fuel, rare makes from `stats.rareMakes`), E85 note, and the spec's `accuracy.summary`.
    - `searchCars(q)`: filters a small preview catalog (including `Toyota RAV4` with years `[2023, 2024]` matching `"rav4"` / `"toyta"`, `Ford F-150`, `Honda Civic`) and returns `[]` for unknown queries.
    - `fetchVehicleVariants({ make, model, year })`: returns 1–2 preview variants (e.g., 2023 Toyota RAV4 with `vehicleId: 27043`, `official: { fuelL100km: 7.9, co2Gkm: 184 }`, plus a second hybrid/AWD variant so the multi-variant dropdown is previewable).
    - `predict(spec, options?)`: simulates 422 `out_of_range` when `spec.year < 1995 || spec.year > 2026`, simulates 422 `unknown_category` with `hint` when `spec.make` differs only by case from a known make (e.g., `"toyota"` → hint `"Toyota"`), adds the E85 warning when `spec.fuel === "E"`, returns `5.83 / 134` for the 2026 Toyota reference car, and returns a deterministic estimate for other specs, attaching `options?.official` and `options?.label`.
  - Update `app/lib/data.test.ts` to test the new `predict()` shape (`fuelL100km`, `co2Gkm`, `modelVersion`, `warnings`, `label`, optional `official`).

- [ ] **Step 6: Run Vitest on all unit tests so far**
  Run: `npx vitest run app/lib/ app/components/predict/`
  Expected: PASS.

- [ ] **Step 7: Commit**
  ```bash
  git add app/lib/types.ts app/lib/data.ts app/lib/data.test.ts app/components/predict/meta-options.ts app/components/predict/meta-options.test.ts app/components/predict/picker-state.ts app/components/predict/picker-state.test.ts app/components/predict/predict-hash.ts app/components/predict/predict-hash.test.ts
  git commit -m "feat(predict): add API types, pure predict helpers and Phase 1 UI preview stubs"
  ```

---

### Task 2: Final Predict UI components & `/predict` route (ends Phase 1)

**Files:**
- Create: `app/components/predict/CarSearchPicker.tsx`
- Modify: `app/components/predict/VehicleForm.tsx`
- Modify: `app/components/predict/ResultsPanel.tsx`
- Modify: `app/components/predict/RunningCost.tsx`
- Modify: `app/routes/predict.tsx`
- Modify: `app/routes/predict.test.tsx`
- Delete: `app/components/PresetButtons.tsx`

**Interfaces:**
- Consumes: Task 1 exports from `app/lib/types.ts`, `app/lib/data.ts`, `app/components/predict/meta-options.ts`, `app/components/predict/picker-state.ts`, `app/components/predict/predict-hash.ts`, `app/lib/latest-guard.ts`.
- Produces:
  - `CarSearchPicker({ fuelLabels, picked, onPickVariant, onClear }: CarSearchPickerProps)`
  - `VehicleForm({ values, options, metaUnavailable, pending, fieldErrors, formError, onChange, onApplyHint, onSubmit }: VehicleFormProps)`
  - `ResultsPanel({ state, previous, accuracySummary }: ResultsPanelProps)` where `ResultState = { kind: 'idle' } | { kind: 'pending' } | { kind: 'result'; prediction: Prediction } | { kind: 'error'; message: string }`
  - `RunningCost({ prediction, km, price, onKmChange, onPriceChange })`

- [ ] **Step 1: Write updated prerender tests in `app/routes/predict.test.tsx`**
  Assert that `renderToString(<Predict />)` (with `<!-- -->` stripped):
  - Renders the heading `"Predict CO₂ and fuel use."` and the `"Find a car"` search box (`role="combobox"`).
  - Does **not** render the removed `"Try an example"` / `aria-pressed="true"` preset strip.
  - Renders free-entry Year (`type="number"`) and Make (`list="fMakeList"`).
  - Renders the idle Estimate prompt (no `"City"` or `"Highway"` sub-boxes, no `"NaN"`).
  - Keeps the `meta()` title `"CarVet · Predict"` and description.

- [ ] **Step 2: Run `predict.test.tsx` to verify it fails**
  Run: `npx vitest run app/routes/predict.test.tsx`
  Expected: FAIL against old Predict markup.

- [ ] **Step 3: Create `app/components/predict/CarSearchPicker.tsx`**
  - Card titled **"Find a car"** (styled with `.card` and Tailwind theme tokens, placed above `VehicleForm` in the left 5-col stack).
  - Search input (`id="carSearch"`, `role="combobox"`, `aria-expanded`, `aria-controls="carSearchList"`, `aria-activedescendant`, `aria-autocomplete="list"`).
  - Debounces 250 ms via `setTimeout` inside `useEffect` (cleaned up on unmount/change) when `query.trim().length >= 2`; calls `searchCars(trimmed)` gated by `createLatestGuard()`.
  - Keyboard handlers: `ArrowDown` / `ArrowUp` (via `nextActiveIndex`), `Enter` (picks active item), `Escape` (closes list).
  - Screen-reader `aria-live="polite"` status message announcing match count, loading, error, or exact empty text: `"No car found. Try another spelling or fill in the form below."`.
  - After picking a `SearchMatch`, shows a **Year** `<select>` (sorted descending via `sortYearsDescending`; auto-selects when `years.length === 1`). Selecting a year calls `fetchVehicleVariants` gated by a second `createLatestGuard()`.
  - If 0 variants: shows `"No configurations listed for that year."`. If 1 variant: calls `onPickVariant(variants[0])` automatically. If >1 variants: shows a **Version** `<select>` using `formatVariantLabel` and calls `onPickVariant` on choice.
  - When `picked` is active, displays a compact picked-vehicle summary chip with a **Clear** button calling `onClear()`.

- [ ] **Step 4: Update `app/components/predict/VehicleForm.tsx`**
  - Uses `options: FormOptions` (from `buildFormOptions`) instead of importing `stats.domains` directly.
  - When `metaUnavailable` is true, renders a subtle inline notice: `"Live vehicle options are unavailable right now; using cached lists."`.
  - **Model year:** slider (`min={options.yearRange.min}`, `max={options.yearRange.max}`, clamped value) + `<input id="fYear" type="number" className="field w-28 font-code">` bound to `values.year`.
  - **Make:** `<input id="fMake" type="text" list="fMakeList" className="field">` + `<datalist id="fMakeList">` populated from `options.makes` (low-data items labelled with `" (few examples)"`), plus a small helper line if `options.lowDataMakes.has(values.make.trim())`.
  - **Vehicle class, Transmission, Fuel type:** `<select>`s rendered from `options.classes`, `options.transmissions`, `options.fuels` (keeping exact `o.value` and showing `o.label`).
  - **Engine size:** `<input id="fEngine" type="number" step="0.1" min={options.engineRange.min} max={options.engineRange.max}>`.
  - **Cylinders:** existing radio pill buttons from `options.cylinders`.
  - **Field errors & hints:** render a helper `FieldErrorBlock` under every field showing `err.message` in `text-error` (wired with `aria-invalid` and `aria-describedby`), plus a secondary `"Use {err.hint}"` button calling `onApplyHint(field, err.hint)` when `err.hint` exists.
  - Show `formError` (when present) in an `role="alert"` block above the submit button.

- [ ] **Step 5: Update `app/components/predict/ResultsPanel.tsx` and `app/components/predict/RunningCost.tsx`**
  - In `ResultsPanel.tsx`:
    - Handle `state.kind === 'idle'` with a clear prompt (`"Find a car or enter specs, then click Predict."`).
    - Remove the **City** and **Highway** boxes from the Fuel use card; display combined `fmt(shown.fuelL100km, 2)` `L/100 km` and `fmt(shown.co2Gkm)` `g/km` with `Co2BandChip`.
    - When `shown?.official` exists, render an **"Official rating vs predicted"** section comparing `official.fuelL100km` vs `shown.fuelL100km` (`fmt(val, 2)` + `fmtSigned` delta) and `official.co2Gkm` vs `shown.co2Gkm` (`fmt` + `fmtSigned` delta).
    - When `shown?.warnings.length`, render a warning callout list (using Tailwind theme tokens and `Icon name="triangle-alert"`) showing each `w.msg`.
    - When `accuracySummary` is present, render it once near the bottom of `ResultsPanel` as the "how accurate is this" note alongside `"Estimate, not an official NRCan rating."`.
  - In `RunningCost.tsx`:
    - Replace `prediction.comb` with `prediction.fuelL100km` and `prediction.co2` with `prediction.co2Gkm`.

- [ ] **Step 6: Wire `app/routes/predict.tsx` and delete `app/components/PresetButtons.tsx`**
  - Remove `PresetButtons` from the hero and delete `app/components/PresetButtons.tsx`.
  - Initialise `values` with `DEFAULT_FORM_VALUES`, `state` with `{ kind: 'idle' }`, `picked` with `null`.
  - After mount (`useEffect`): read `#km=` / `#price=` via `readPredictHash(location.hash)`, and call `fetchMeta()` (storing `meta` on success or setting `metaUnavailable = true` on failure).
  - Left column (`lg:col-span-5 flex flex-col gap-space-lg`): stack `<CarSearchPicker />` directly above `<VehicleForm />`.
  - On `edit(patch)`: update `values`, clear the edited field's error, and if `picked && !formMatchesVariant(nextValues, picked)` set `picked = null`.
  - On `applyHint(field, hint)`: update that field (parsing `cyl` as number if ever needed, else string), clear that field's error, and check `formMatchesVariant`.
  - On `submit()`:
    1. Run `validateNumericInputs(values)`; if invalid, display those field errors and return without calling `predict`.
    2. Compute `matched = picked && formMatchesVariant(values, picked) ? picked : null`.
    3. Call `predict(spec, matched ? { vehicleId: matched.vehicleId, label: vehicleName(matched), official: matched.official } : undefined)` gated by `createLatestGuard()`.
    4. On success: clear errors, set `{ kind: 'result', prediction }`, update `previous`, scroll `#resultsPanel` into view.
    5. On `ApiError`: split `err.errors` into `fieldErrors` (where `e.field` is set) and `formError` (loc-less error or `err.formError`). If field errors exist, keep previous result visible (or idle) and highlight the fields; if only a form/network/429 error exists, show it in `ResultsPanel` (`{ kind: 'error', message }`).

- [ ] **Step 7: Run full Phase 1 verification**
  Run: `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build`
  Expected: all 5 commands exit 0 with zero errors.

- [ ] **Step 8: Commit Phase 1**
  ```bash
  git add -A app/
  git commit -m "feat(predict): build final Predict UI with car search picker and live validation UX"
  ```

---

## ⏸️ UI APPROVAL GATE — STOP HERE

**Before starting Task 3:**
1. Tell the owner Phase 1 (final UI with preview stubs) is ready and how to inspect it (`npm run dev` → open `/predict` to test search `"toyta rav4"`, variant picker + official vs predicted, reference car `5.83 / 134`, year `2027` error, make `"toyota"` `"Use Toyota"` hint, and E85 warning).
2. **Wait for the owner's explicit UI approval** before beginning Phase 2 (Tasks 3–5). If the owner asks for UI tweaks, apply them on this branch before moving to Phase 2.

---

## Phase 2: Backend Connection, Cloudflare Worker & Docs (After UI Approval)

### Task 3: Typed API client (`app/lib/api.ts`) & live `app/lib/data.ts` wiring

**Files:**
- Create: `app/lib/api.ts`
- Create: `app/lib/api.test.ts`
- Modify: `app/lib/data.ts`
- Modify: `app/lib/data.test.ts`

**Interfaces:**
- Consumes: `app/lib/types.ts` (Task 1).
- Produces (`app/lib/api.ts`, re-exported via `app/lib/data.ts`):
  - `ApiError` class (`status: number`, `errors: FieldError[]`, `formError: string | null`)
  - `API_TO_SPEC_FIELD: Record<string, keyof VehicleSpec>`
  - `specToApiBody(spec: VehicleSpec, vehicleId?: number): Record<string, string | number>`
  - `parseApiError(status: number, body: unknown): { errors: FieldError[]; formError: string | null }`
  - `fetchMeta(fetchImpl?: typeof fetch): Promise<ApiMeta>`
  - `predictApi(spec: VehicleSpec, options?: PredictOptions, fetchImpl?: typeof fetch): Promise<Prediction>`
  - `searchCars(q: string, options?: { year?: number; make?: string; limit?: number }, fetchImpl?: typeof fetch): Promise<SearchMatch[]>`
  - `fetchVehicleVariants(params: { make: string; model: string; year: number }, fetchImpl?: typeof fetch): Promise<VehicleVariant[]>`

- [ ] **Step 1: Write failing unit tests in `app/lib/api.test.ts`**
  Cover all spec cases using a fake `fetch`:
  - `specToApiBody` maps all 7 `VehicleSpec` fields to snake_case (`model_year`, `make`, `vehicle_class`, `engine_size_l`, `cylinders`, `transmission`, `fuel_type`) with numeric types preserved; includes `vehicle_id` only when provided.
  - `parseApiError`:
    - 422 field error (`loc: ["body", "model_year"]`, `out_of_range`) → `{ field: "year", message, type: "out_of_range" }`.
    - 422 hint error (`loc: ["body", "make"]`, `ctx: { hint: "Toyota" }`) → `{ field: "make", message, hint: "Toyota" }`.
    - 422 numeric hint (`ctx: { hint: 2026 }`) → `hint: "2026"`.
    - 422 loc-less error (`loc: []`) → `formError` set and `field` undefined.
    - 429 → `formError: "Too many requests, try again in a minute."`.
    - 500 / 502 / non-JSON body → `formError: "The prediction service is not reachable right now."`.
  - `predictApi`:
    - Sends `POST /api/predict` with `Content-Type: application/json`, maps `fuel_l_100km`, `co2_g_km`, `model_version`, `warnings`, attaches `options.official` and `options.label` (defaulting `label` to `"${spec.year} ${spec.make} · ${spec.cls}"`).
    - Throws `ApiError` with parsed field errors on 422, 429 message on 429, and `"The prediction service is not reachable right now."` when `fetch` rejects (network error).
  - `fetchMeta`, `searchCars` (builds query string with `q`, optional `year`/`make`/`limit`, unwraps `results`), and `fetchVehicleVariants` (unwraps `results`, maps snake_case to camelCase `VehicleVariant`, handles 404).

- [ ] **Step 2: Run `api.test.ts` to verify it fails**
  Run: `npx vitest run app/lib/api.test.ts`
  Expected: FAIL (`Cannot find module './api'`).

- [ ] **Step 3: Implement `app/lib/api.ts`**
  Implement all functions with clean error handling (catch `fetch` rejections and non-JSON responses into `ApiError(0, [], "The prediction service is not reachable right now.")`). Never auto-correct values.

- [ ] **Step 4: Replace Phase 1 stubs in `app/lib/data.ts` with `app/lib/api.ts` and update `app/lib/data.test.ts`**
  - In `app/lib/data.ts`: remove all Phase 1 preview stub arrays/logic; re-export `ApiError`, `parseApiError`, `fetchMeta`, `searchCars`, `fetchVehicleVariants` from `./api`, and implement `export function predict(spec: VehicleSpec, options?: PredictOptions): Promise<Prediction> { return predictApi(spec, options); }`.
  - Update `app/lib/data.test.ts` to mock/stub `globalThis.fetch` for `predict()` tests while keeping `matchesSpec`, `loadCsv`, and `loadCars` tests passing.

- [ ] **Step 5: Run tests & typecheck**
  Run: `npx vitest run app/lib/ && npm run typecheck`
  Expected: PASS.

- [ ] **Step 6: Commit**
  ```bash
  git add app/lib/api.ts app/lib/api.test.ts app/lib/data.ts app/lib/data.test.ts
  git commit -m "feat(api): add typed CarVet API client and wire data.ts to live endpoints"
  ```

---

### Task 4: Cloudflare Worker proxy (`worker/`) & Wrangler config

**Files:**
- Modify: `wrangler.jsonc`
- Create: `worker-configuration.d.ts` (via `npx wrangler types`)
- Create: `tsconfig.worker.json`
- Modify: `tsconfig.json`
- Modify: `vitest.config.ts`
- Create: `worker/proxy.ts`
- Create: `worker/proxy.test.ts`
- Create: `worker/index.ts`

**Interfaces:**
- Produces (`worker/proxy.ts`):
  - `RateLimiter { limit(options: { key: string }): Promise<{ success: boolean }> }`
  - `ProxyEnv { ASSETS: { fetch(req: Request): Promise<Response> }; API_ORIGIN: string; SEARCH_LIMITER: RateLimiter; PREDICT_LIMITER: RateLimiter; ACCESS_CLIENT_ID?: string; ACCESS_CLIENT_SECRET?: string }`
  - `handleRequest(request: Request, env: ProxyEnv, fetchImpl?: typeof fetch): Promise<Response>`
- Produces (`worker/index.ts`):
  - `export default { fetch(request: Request, env: Env) { return handleRequest(request, env) } } satisfies ExportedHandler<Env>`

- [ ] **Step 1: Update `wrangler.jsonc`, generate `worker-configuration.d.ts`, and configure TypeScript & Vitest**
  - Update `wrangler.jsonc` with `main: "worker/index.ts"`, `assets` (`directory: "./build/client"`, `binding: "ASSETS"`, `not_found_handling: "404-page"`, `html_handling: "drop-trailing-slash"`, `run_worker_first: ["/api/*"]`), `vars: { API_ORIGIN: "https://carvet-api.mss.io" }`, `observability: { enabled: true }`, and `ratelimits` (`SEARCH_LIMITER` `namespace_id: "1001"` 60/60s, `PREDICT_LIMITER` `namespace_id: "1002"` 30/60s).
  - Run `npx wrangler types` to generate `worker-configuration.d.ts`.
  - Create `tsconfig.worker.json` (targeting `es2023`, `module: "esnext"`, `moduleResolution: "bundler"`, `noEmit: true`, `include: ["worker", "worker-configuration.d.ts"]`), add `{ "path": "./tsconfig.worker.json" }` to `tsconfig.json`, and add `"worker/**/*.test.ts"` to `vitest.config.ts`.

- [ ] **Step 2: Write failing unit tests in `worker/proxy.test.ts`**
  Using standard `Request`/`Response`, a fake `fetch`, and fake `SEARCH_LIMITER`/`PREDICT_LIMITER`, assert:
  - Non-`/api/*` requests delegate to `env.ASSETS.fetch`.
  - Allowlist: `GET /api/meta`, `GET /api/health`, `GET /api/search?q=rav4`, `GET /api/vehicles?make=Toyota&model=RAV4&year=2023`, `POST /api/predict` strip `/api`, preserve query strings, and forward to `API_ORIGIN`.
  - Unknown `/api/foo` and `/api/internal/reload` return `404` in shared error shape (`type: "not_found"`) without calling upstream.
  - Wrong method on known path (e.g., `POST /api/meta`, `GET /api/predict`) returns `405` with `Allow` header and shared error shape (`type: "method_not_allowed"`).
  - `POST /api/predict` body limit:
    - 2048-byte body succeeds.
    - `Content-Length: 2049` returns `413` (`type: "too_large"`) before calling upstream.
    - 2049-byte body with **no** `Content-Length` (or lied small `Content-Length`) returns `413` (`type: "too_large"`) before calling upstream.
  - Rate limiting:
    - Uses `CF-Connecting-IP` as key, routes `/api/predict` to `PREDICT_LIMITER` and the 4 GET routes to `SEARCH_LIMITER`.
    - When `success: false`, returns `429` with `Retry-After: 60` and `{ detail: [{ loc: [], msg: "Too many requests. Try again in a minute.", type: "rate_limited" }] }`.
  - Header hygiene & Cloudflare Access:
    - Strips `Cookie`, `Authorization`, `X-Custom`, `Origin`, `Referer`; forwards only `Content-Type` and `Accept`.
    - Sends `CF-Access-Client-Id` and `CF-Access-Client-Secret` ONLY when both secrets are non-empty; omits both when either is missing/empty.
  - Upstream failures:
    - Network error / timeout (`AbortError`) → `502` shared error shape, no stack trace.
    - Non-JSON upstream (HTML 403 Cloudflare Access page, or 302 redirect, or invalid JSON with `application/json` header) → `502` shared error shape, never leaking HTML.
    - Valid upstream JSON error (e.g., 422 or 404 from backend) → returned with exact status and JSON body unchanged.

- [ ] **Step 3: Run `worker/proxy.test.ts` to verify it fails**
  Run: `npx vitest run worker/proxy.test.ts`
  Expected: FAIL (`Cannot find module './proxy'`).

- [ ] **Step 4: Implement `worker/proxy.ts` and `worker/index.ts`**
  - Implement `handleRequest` in `worker/proxy.ts` matching all rules in the spec: exact allowlist table, 404/405, rate limit check, 2048-byte streaming body reader for `POST /api/predict`, minimal forwarded headers + conditional Access headers, `redirect: "manual"`, `AbortSignal.timeout(10_000)`, JSON validation before returning response.
  - Implement thin `worker/index.ts` delegating `fetch(request, env)` to `handleRequest(request, env)`.

- [ ] **Step 5: Run Worker tests, lint & typecheck**
  Run: `npx vitest run worker/ && npm run lint && npm run typecheck`
  Expected: PASS.

- [ ] **Step 6: Commit**
  ```bash
  git add wrangler.jsonc worker-configuration.d.ts tsconfig.json tsconfig.worker.json vitest.config.ts worker/
  git commit -m "feat(worker): add /api/* Cloudflare Worker proxy with allowlist, rate limits and Access auth"
  ```

---

### Task 5: Local dev proxy, documentation & full verification

**Files:**
- Modify: `vite.config.ts`
- Modify: `.gitignore`
- Modify: `AGENTS.md`
- Modify: `README.md`
- Modify: `docs/cloudflare-deploy.md`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: complete local dev setup, updated docs, and green verification across all automated checks and live backend smoke checks.

- [ ] **Step 1: Add Vite dev proxy and update `.gitignore`**
  - In `vite.config.ts`: add `server: { proxy: { '/api': { target: 'http://localhost:8000', changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') } } }`.
  - In `.gitignore`: add `.dev.vars` (preserving `.private/`).

- [ ] **Step 2: Update `AGENTS.md`, `README.md`, and `docs/cloudflare-deploy.md`**
  - `AGENTS.md`: update the static-only rule to note `worker/index.ts` handles `/api/*` only while all pages stay prerendered/static (no route loaders/actions calling the API); add `worker/` to Layout; note the Predict intentional differences from the mockup (no City/Highway, car search picker, warnings, official vs predicted, free-entry Year/Make, removed example presets).
  - `README.md`: document running the local backend (`CARVET_ADMIN_HOST=localhost uv run uvicorn app.main:app --reload`), `npm run dev` (`/api/*` Vite proxy to `http://localhost:8000`), and `npm run preview` (`wrangler dev` with `API_ORIGIN=http://localhost:8000` in `.dev.vars`), plus updated Project structure (`worker/`).
  - `docs/cloudflare-deploy.md`: document the `/api/*` Worker proxy, Cloudflare Access service-token secrets (`ACCESS_CLIENT_ID`, `ACCESS_CLIENT_SECRET`), `API_ORIGIN`, non-JSON Access 403/login detection returning `502`, post-deploy verification checklist (search + reference car `2026 Toyota`, `Sport utility vehicle: Small`, `2.5 L`, `4 cyl`, `AV`, `X` → `5.83 L/100 km` and `134 g/km`), and note that only `/api/*` calls count against Cloudflare's free plan 100k requests/day quota.

- [ ] **Step 3: Run full automated verification suite**
  Run: `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build`
  Expected: all 5 checks pass with exit code 0.

- [ ] **Step 4: Live local backend & visual verification**
  With the local backend running on `http://localhost:8000` (and `.dev.vars` containing `API_ORIGIN=http://localhost:8000` for `npm run preview`):
  - Verify `GET /api/health` through `wrangler dev`.
  - Verify the reference car (`2026 Toyota`, `Sport utility vehicle: Small`, `2.5 L`, `4 cyl`, `AV`, `X`) predicts `5.83 L/100 km` and `134 g/km`.
  - Verify `"toyta rav4"` finds `Toyota RAV4`; picking a year & variant prefills the form and shows **Official rating vs predicted**; editing a field drops `vehicle_id` and hides official vs predicted.
  - Verify model year `2027` shows the range error under Year; make `"toyota"` shows `"Use Toyota"` button that fills `"Toyota"`; fuel `E` (E85) shows the accuracy warning.
  - Visually compare `/predict` (and `/`, `/explore`, `/compare`) against `.mockup/` for everything that did not intentionally change.

- [ ] **Step 5: Commit docs & dev config**
  ```bash
  git add vite.config.ts .gitignore AGENTS.md README.md docs/cloudflare-deploy.md
  git commit -m "docs: document /api/* Worker proxy, Cloudflare Access secrets and local dev"
  ```
