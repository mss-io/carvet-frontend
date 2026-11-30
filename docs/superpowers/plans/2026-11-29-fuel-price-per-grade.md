# Fuel Price per Grade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Running cost on Compare and Predict uses the fuel price for each car's own fuel grade (issue #20), shipped as 2.0.8.

**Architecture:** A pure module `app/lib/fuel-prices.ts` holds the default prices and the grade and price helpers. Compare swaps its single `price` string for a `FuelPriceInputs` map and shows one input per grade among the compared cars. Predict derives its displayed price from the result's fuel until the user types a price.

**Tech Stack:** React Router 8 (`ssr: false`, prerender), React 19 with the React Compiler, TypeScript, Vitest (node, `renderToString`).

**Spec:** `docs/superpowers/specs/2026-11-29-fuel-price-per-grade-design.md`

## Global Constraints

- Defaults (CAD/L): X `1.65`, Z `1.95`, D `2.00`, E `1.40`, N `1.65`.
- Grade order everywhere: X, Z, D, E, N.
- Annual distance stays one shared input.
- Frontend only: no changes to `worker/`, the API client or `wrangler.jsonc`.
- No em-dashes in UI prose (`app/routes/no-em-dash.test.tsx`). Numbers use `en-CA`. Tailwind tokens, not hex.
- No `useMemo`/`useCallback`. No `window`/`document` during render.
- Do not touch the Home "at $1.65/L" card.
- Issue #20 already has the agreed approach. If the plan changes during implementation, post a follow-up comment on #20 (`gh issue comment 20 -R mss-io/carvet-frontend`).

## Review Focus

1. **A cleared or invalid grade price** (`''`, `-1`, `abc`): only cars on that grade show `—` for cost. Other cars still compute, the Verdict "cheapest" ignores the null car, and no `NaN` appears. Tested in Task 2.
2. **A car from Predict with an unknown fuel code in the `#add=` hash** (e.g. `fuel=Q`): it's treated as Regular for pricing. A Regular input exists and its cost isn't null. Tested in Task 1.
3. **Predict: price typed, then fuel changed and re-predicted**: the typed price stays. Clearing the input to `''` stays `''` (shows the existing validation error) and doesn't snap back to the default. Tested in Task 3.
4. **Predict: fuel changed in the form but not yet re-predicted**: the default follows the fuel of the **shown result**, not the unsubmitted form. Otherwise the cost would mix the old prediction with the new fuel's price. Tested in Task 3.
5. **Compare: a grade's input disappears (its last car removed) and comes back**: the input shows the value typed earlier, because the whole map stays in state. Tested in Task 2 by rendering `CarPicker` with a non-default map value.

---

### Task 1: `fuel-prices` module

**Files:**
- Create: `app/lib/fuel-prices.ts`
- Test: `app/lib/fuel-prices.test.ts`

**Interfaces:**
- Consumes: `FuelCode` from `app/lib/types.ts`; `toNumber` from `app/lib/carvet.ts`.
- Produces:
  - `type FuelPriceInputs = Record<FuelCode, string>`
  - `const DEFAULT_FUEL_PRICES: Record<FuelCode, number>`
  - `function defaultFuelPriceInputs(): FuelPriceInputs`: fresh object, values `toFixed(2)` (`'1.65'`, `'1.95'`, `'2.00'`, `'1.40'`, `'1.65'`)
  - `function normalizeFuel(code: string): FuelCode`: known codes unchanged; anything else becomes `'X'`
  - `function gradesInCompare(fuels: string[]): FuelCode[]`: normalized, unique, in grade order; `[]` gives `['X']`
  - `function priceForFuel(prices: FuelPriceInputs, fuel: string): number | null`: `toNumber(prices[normalizeFuel(fuel)])`
  - `function defaultPriceInput(fuel: string): string`: `defaultFuelPriceInputs()[normalizeFuel(fuel)]`

- [ ] **Step 1: Write the failing tests** in `app/lib/fuel-prices.test.ts`:
  - `defaults match the spec`: `DEFAULT_FUEL_PRICES` equals `{ X: 1.65, Z: 1.95, D: 2.0, E: 1.4, N: 1.65 }`; `defaultFuelPriceInputs().D === '2.00'` and `.E === '1.40'`.
  - `defaultFuelPriceInputs returns a fresh object`: mutating one result doesn't change the next.
  - `gradesInCompare orders and dedupes`: `['D', 'X', 'Z', 'X']` gives `['X', 'Z', 'D']`; `['E', 'N']` gives `['E', 'N']`.
  - `gradesInCompare falls back to Regular`: `[]` gives `['X']`; `['Q']` gives `['X']` (Review Focus 2).
  - `priceForFuel uses the car's grade`: with defaults, `'Z'` gives `1.95` and `'Q'` gives `1.65`; with `{ ...defaults, Z: '' }` `'Z'` gives `null`, and `'-1'` / `'abc'` give `null`.
  - `defaultPriceInput`: `'D'` gives `'2.00'`, `'Q'` gives `'1.65'`.

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run app/lib/fuel-prices.test.ts`
Expected: FAIL, cannot resolve `./fuel-prices`.

- [ ] **Step 3: Implement `app/lib/fuel-prices.ts`** with the exports above. The grade order is a module constant `FUEL_ORDER: FuelCode[] = ['X', 'Z', 'D', 'E', 'N']`, also used by `normalizeFuel`.

- [ ] **Step 4: Run it to make sure it passes**

Run: `npx vitest run app/lib/fuel-prices.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/lib/fuel-prices.ts app/lib/fuel-prices.test.ts
git commit -m "feat(fuel): add per-grade fuel price defaults and helpers (#20)"
```

---

### Task 2: Compare uses per-grade prices

**Files:**
- Modify: `app/routes/compare.tsx` (`price` state at :60, `priceNum` at :133, props at :164-185, footnote at :187-193)
- Modify: `app/components/compare/CarPicker.tsx` (props :20-45, price input :310-321)
- Modify: `app/components/compare/CarCards.tsx` (props :26-40, cost at :59)
- Modify: `app/components/compare/CompareResults.tsx` (`Verdict` :12-23, chip title :68, `CompareResults` :83-107)
- Test: `app/routes/compare.test.tsx`

**Interfaces:**
- Consumes: `FuelPriceInputs`, `defaultFuelPriceInputs`, `gradesInCompare`, `priceForFuel` from Task 1; `fuelLabel` from `app/lib/vehicle-labels.ts`.
- Produces (prop changes; `price` is removed everywhere in Compare):
  - `CarPicker`: `grades: FuelCode[]`, `prices: FuelPriceInputs`, `onPrice: (fuel: FuelCode, v: string) => void`
  - `CarCards`: `prices: FuelPriceInputs`
  - `CompareResults` and `Verdict`: `prices: FuelPriceInputs`

- [ ] **Step 1: Write the failing tests** in `app/routes/compare.test.tsx`:
  - Update the prerender test: expect `'id="cmpPrice-X"'` and `'value="1.65"'`, and `not.toContain('id="cmpPrice-Z"')`. Expect the label `'Regular gasoline price (CAD / litre)'` and the footnote `'Fuel prices are editable estimates, not live pump prices.'`.
  - Update the tooltip test to pass `prices={defaultFuelPriceInputs()}` instead of `price={1.65}`.
  - `uses each car's own fuel price`: build two records from `stats.presets.predict[0].record`, one `{ fuel: 'X', comb: 10 }` and one `{ fuel: 'Z', comb: 10 }`. Render `CarCards` with km `20000` and `{ ...defaultFuelPriceInputs(), X: '1.00', Z: '2.00' }`. The output contains `fmt(2000)` and `fmt(4000)` (the cost text, formatted the way `CarCards` formats it).
  - `a blank grade price only blanks that grade` (Review Focus 1): the same records with `Z: ''`. `CarCards` still shows the X cost, `CompareResults` output has no `NaN`, and the verdict names the X car as cheapest (`'is cheapest to run'` next to its `vehicleName`, or `'greenest & cheapest'` if it's also greenest; choose records whose `co2` makes the expected string unambiguous).
  - `picker shows one input per grade with the given values` (Review Focus 5): render `CarPicker` (with the props the prerender already uses: `status="ready"`, empty catalog, no-op callbacks) with `grades={['X', 'D']}` and `prices={{ ...defaultFuelPriceInputs(), D: '2.49' }}`. Expect `id="cmpPrice-X"`, `id="cmpPrice-D"`, `value="2.49"`, the label `'Diesel price (CAD / litre)'`, and no `cmpPrice-Z`.
  - Verdict chip title: when the gap chip renders, its `title` is `'Yearly fuel-cost gap between the cheapest and most expensive car, using each car's fuel price'`.

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run app/routes/compare.test.tsx`
Expected: FAIL (no `cmpPrice-X` id; `prices` prop unknown, so the costs don't match).

- [ ] **Step 3: Implement**
  - `compare.tsx`: `const [prices, setPrices] = useState<FuelPriceInputs>(defaultFuelPriceInputs)`. Pass `grades={gradesInCompare(selected.map((r) => r.fuel))}`, `prices`, and `onPrice={(fuel, v) => setPrices({ ...prices, [fuel]: v })}` to `CarPicker`. Pass `prices` to `CarCards` and `CompareResults`. Delete `priceNum`. Append the footnote sentence to the existing info paragraph.
  - `CarPicker.tsx`: replace the single price `<label>` with one per grade, same classes and attributes as today. The label text is `` `${fuelLabel(g)} price (CAD / litre)` ``, `id={`cmpPrice-${g}`}`, `key={g}`. The distance input stays first in the existing `sm:grid-cols-2` grid, and extra inputs wrap.
  - `CarCards.tsx` and `CompareResults.tsx`: every `annualCost(r.comb, km, price)` becomes `annualCost(r.comb, km, priceForFuel(prices, r.fuel))`. Update the chip `title` to the exact copy above.

- [ ] **Step 4: Run them to make sure they pass**

Run: `npx vitest run app/routes/compare.test.tsx app/routes/no-em-dash.test.tsx && npm run typecheck`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add app/routes/compare.tsx app/routes/compare.test.tsx app/components/compare/
git commit -m "feat(compare): price each car by its fuel grade (#20)"
```

---

### Task 3: Predict defaults the price to the result's fuel

**Files:**
- Modify: `app/lib/fuel-prices.ts` (add one helper)
- Modify: `app/routes/predict.tsx` (`price` state at :45, hash at :115-118, `RunningCost` props at :277-279)
- Test: `app/lib/fuel-prices.test.ts`

**Interfaces:**
- Consumes: `defaultPriceInput` from Task 1.
- Produces: `function predictPriceInput(userPrice: string | null, fuel: string): string`. It returns `userPrice` when it isn't `null` (an empty string counts as typed), otherwise `defaultPriceInput(fuel)`.

- [ ] **Step 1: Write the failing tests** in `app/lib/fuel-prices.test.ts`:
  - `predictPriceInput follows the fuel until typed`: `(null, 'Z')` gives `'1.95'`; `(null, 'D')` gives `'2.00'`.
  - `predictPriceInput keeps a typed price` (Review Focus 3): `('1.80', 'D')` gives `'1.80'`; `('', 'Z')` gives `''`.

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run app/lib/fuel-prices.test.ts`
Expected: FAIL, `predictPriceInput` is not exported.

- [ ] **Step 3: Implement**
  - Add `predictPriceInput` to `fuel-prices.ts`.
  - `predict.tsx`: replace `const [price, setPrice] = useState('1.65')` with `const [userPrice, setUserPrice] = useState<string | null>(null)`. The hash effect calls `setUserPrice(priceHash)` when `priceHash !== null`. Compute `const priceFuel = resultSnapshot?.values.fuel ?? values.fuel` (Review Focus 4: the shown result's fuel wins) and `const price = predictPriceInput(userPrice, priceFuel)`. Pass `price={price}` and `onPriceChange={setUserPrice}` to `RunningCost`. This is derived during render, so don't add an effect.

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx vitest run app/lib/fuel-prices.test.ts app/routes/predict.test.tsx && npm run typecheck`
Expected: PASS. The Predict prerender still shows `value="1.65"`, because the default form fuel is `X`.

- [ ] **Step 5: Commit**

```bash
git add app/lib/fuel-prices.ts app/lib/fuel-prices.test.ts app/routes/predict.tsx
git commit -m "feat(predict): default fuel price to the result's fuel grade (#20)"
```

---

### Task 4: Release 2.0.8

**Files:**
- Modify: `package.json` (`"version": "2.0.7"` to `"2.0.8"`), and `package-lock.json` through `npm version`
- Modify: `AGENTS.md` (add a bullet after "Shared Select" in "Mockup & UX evolution")

- [ ] **Step 1: Bump the version**

Run: `npm version 2.0.8 --no-git-tag-version`
Expected: prints `v2.0.8`. `package.json` and `package-lock.json` both say `2.0.8`.

- [ ] **Step 2: Add the AGENTS.md bullet**, exact text:

```
  - Fuel price per grade (`app/lib/fuel-prices.ts`, issue #20): Compare shows one price input per fuel grade among the compared cars (defaults X 1.65, Z 1.95, D 2.00, E 1.40) and prices each car by its own grade; annual distance stays shared. Predict's price defaults to the shown result's fuel until the user types one. Prices are editable estimates, not live.
```

- [ ] **Step 3: Full verification**

Run: `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build`
Expected: every command exits 0; tests all pass.

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json AGENTS.md
git commit -m "chore: bump version to 2.0.8"
```

- [ ] **Step 5: Sync issue #20.** If anything differs from the approach posted on #20 (defaults, copy, scope), post a short follow-up comment saying what changed. If nothing differs, skip this step.
