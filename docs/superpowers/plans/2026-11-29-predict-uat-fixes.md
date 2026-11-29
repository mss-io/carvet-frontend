# Predict Page UAT Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the 7 frontend UAT findings (`INP-01`, `INP-02`, `INP-03`, `INP-04`, `VAL-01`, `VAL-02`, `VAL-03`) on `/predict` by adding client-side validation for vehicle and running-cost inputs, controlled text numeric fields, a vehicle form Reset button, and tile overflow protection.

**Architecture:** Extract pure validation logic into `app/components/predict/picker-state.ts` (for Make, Model year, and Engine size) and a new `app/components/predict/running-cost-validation.ts` (for Km per year and Fuel price). Wire those validators into `VehicleForm.tsx`, `RunningCost.tsx`, and `app/routes/predict.tsx`, replacing `<input type="number">` with controlled `type="text"` (`inputMode="numeric"` / `"decimal"`) so invalid text is caught cleanly instead of collapsing to `""`.

**Tech Stack:** React 19, React Router 8 (`ssr: false`), TypeScript, Tailwind CSS v4, Vitest (`renderToString`).

**Spec:** [docs/superpowers/specs/2026-11-29-predict-uat-fixes-design.md](../specs/2026-11-29-predict-uat-fixes-design.md)

## Global Constraints

- Static prerendered React Router 8 app (`ssr: false`): do not touch `window`/`document` or call `/api/*` during render.
- Use Tailwind theme tokens (`border-error`, `text-error`, `text-tertiary`, `text-on-surface`), never raw hex colours in JSX.
- Format numbers with `en-CA` locale everywhere.
- No em-dashes (`—`) in UI prose or error messages (verified by `app/routes/no-em-dash.test.tsx`; standalone `—` numeric placeholder remains allowed).
- React Compiler is enabled: do not add `useMemo` or `useCallback` for performance.
- Verification command before finishing: `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build`.

## Review Focus

- **Case-only Make mismatch** (e.g. `"toyota"` vs `"Toyota"`): a user typing `"toyota"` in lowercase should succeed by normalizing to `"Toyota"`, not fail with an unknown-make error. Pinned in Task 1.
- **Scientific notation and currency strings in numeric fields** (e.g. `"1e5"`, `"2e3"`, `"$50k"`, `"12,000"`): must be rejected as non-numeric rather than parsed by `Number("1e5")`. Pinned in Tasks 1 and 2.
- **Leading/trailing whitespace around valid numbers** (e.g. `" 2024 "`, `" 2.5 "`, `" 20000 "`): should trim and validate cleanly rather than failing on stray spaces. Pinned in Tasks 1 and 2.
- **Zero values in Running cost** (`"0"` km/year or `"0"` fuel price): `0` is within `0..500,000` and `0..20` and must compute `$0` / `0.00` tonnes with no error. Pinned in Task 2.
- **Boundary values on Vehicle & Running cost** (`1995`, `2026`, `0.8`, `8.4`, `500000`, `20` accepted; `1994`, `2027`, `0.7`, `8.5`, `-1`, `500001`, `20.01` rejected): exact inclusive bounds must hold. Pinned in Tasks 1 and 2.

---

### Task 1: Vehicle form validation & closest-make hint

**Files:**
- Modify: `app/components/predict/picker-state.ts:54-87`
- Test: `app/components/predict/picker-state.test.ts:61-80`

**Interfaces:**
- Consumes: `FormOptions` from `app/components/predict/meta-options.ts`, `FieldError`, `FuelCode`, `VehicleSpec` from `app/lib/types.ts`.
- Produces:
  - `findClosestMake(input: string, makes: readonly string[]): string | undefined`
  - `validateVehicleForm(values: FormValues, options: Pick<FormOptions, 'yearRange' | 'engineRange' | 'makes'>): { spec: VehicleSpec | null; errors: Partial<Record<keyof VehicleSpec, FieldError>> }`

- [ ] **Step 1: Write failing tests in `app/components/predict/picker-state.test.ts`**

Replace the `validateNumericInputs` `describe` block with tests for `findClosestMake` and `validateVehicleForm`:

```ts
describe('findClosestMake', () => {
  const makes = ['Toyota', 'Honda', 'Ford', 'Hyundai', 'Mazda']

  it('finds typo and prefix matches within edit distance 2 and returns undefined for gibberish', () => {
    expect(findClosestMake('Toyta', makes)).toBe('Toyota')
    expect(findClosestMake('hond', makes)).toBe('Honda')
    expect(findClosestMake('asdfasdgf', makes)).toBeUndefined()
    expect(findClosestMake('', makes)).toBeUndefined()
  })
})

describe('validateVehicleForm', () => {
  const opts = {
    yearRange: { min: 1995, max: 2026 },
    engineRange: { min: 0.8, max: 8.4 },
    makes: [
      { value: 'Toyota', label: 'Toyota', lowData: false },
      { value: 'Honda', label: 'Honda', lowData: false },
    ],
  }

  it('accepts valid inclusive boundaries, trims whitespace, and normalizes make casing', () => {
    const low = validateVehicleForm({ ...DEFAULT_FORM_VALUES, year: ' 1995 ', engine: ' 0.8 ', make: ' toyota ' }, opts)
    expect(low.errors).toEqual({})
    expect(low.spec).toMatchObject({ year: 1995, engine: 0.8, make: 'Toyota' })

    const high = validateVehicleForm({ ...DEFAULT_FORM_VALUES, year: '2026', engine: '8.4', make: 'Honda' }, opts)
    expect(high.errors).toEqual({})
    expect(high.spec).toMatchObject({ year: 2026, engine: 8.4, make: 'Honda' })
  })

  it('rejects out-of-range, blank, fractional, negative, or non-numeric years', () => {
    for (const badYear of ['', '   ', 'abc', '$2020', '2e3', '2026.5', '-2020', '1994', '2027', '202222']) {
      const res = validateVehicleForm({ ...DEFAULT_FORM_VALUES, year: badYear }, opts)
      expect(res.spec).toBeNull()
      expect(res.errors.year?.field).toBe('year')
    }
  })

  it('rejects out-of-range, blank, negative, or non-numeric engine sizes', () => {
    for (const badEngine of ['', '   ', 'xyz', '$50k', '1e2', '-2', '0', '0.7', '8.5']) {
      const res = validateVehicleForm({ ...DEFAULT_FORM_VALUES, engine: badEngine }, opts)
      expect(res.spec).toBeNull()
      expect(res.errors.engine?.field).toBe('engine')
    }
  })

  it('rejects empty or unknown make and attaches a hint for close typos', () => {
    const empty = validateVehicleForm({ ...DEFAULT_FORM_VALUES, make: '   ' }, opts)
    expect(empty.spec).toBeNull()
    expect(empty.errors.make?.field).toBe('make')
    expect(empty.errors.make?.hint).toBeUndefined()

    const typo = validateVehicleForm({ ...DEFAULT_FORM_VALUES, make: 'Toyta' }, opts)
    expect(typo.spec).toBeNull()
    expect(typo.errors.make?.field).toBe('make')
    expect(typo.errors.make?.hint).toBe('Toyota')

    const junk = validateVehicleForm({ ...DEFAULT_FORM_VALUES, make: 'asdfasdgf' }, opts)
    expect(junk.spec).toBeNull()
    expect(junk.errors.make?.field).toBe('make')
    expect(junk.errors.make?.hint).toBeUndefined()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run app/components/predict/picker-state.test.ts`
Expected: FAIL because `findClosestMake` and `validateVehicleForm` are not exported.

- [ ] **Step 3: Implement `findClosestMake` and `validateVehicleForm` in `app/components/predict/picker-state.ts`**

- Implement `levenshtein(a: string, b: string): number` (standard 2-row DP) and `findClosestMake(input: string, makes: readonly string[]): string | undefined`:
  - Return `undefined` if trimmed input is empty.
  - Check case-insensitive prefix match first (when input length >= 2), then smallest Levenshtein distance `<= 2`.
- Replace `validateNumericInputs` with `validateVehicleForm(values: FormValues, options: Pick<FormOptions, 'yearRange' | 'engineRange' | 'makes'>)`:
  - `year`: trim, test `/^\d+$/`; if not matched, set error `"Enter a whole model year (for example, 2026)."`. Otherwise parse `Number(trimmed)` and check `options.yearRange.min <= year <= options.yearRange.max`; if out of range, set error `Model year must be between ${min} and ${max}.`.
  - `engine`: trim, test `/^\d+(?:\.\d+)?$/`; if not matched, set error `"Enter a valid engine size in litres."`. Otherwise parse `Number(trimmed)` and check `options.engineRange.min <= engine <= options.engineRange.max`; if out of range, set error `Engine size must be between ${min.toFixed(1)} and ${max.toFixed(1)} L.`.
  - `make`: trim; if empty, set error `"Enter a vehicle make (for example, Toyota)."`. Otherwise look up case-insensitive exact match in `options.makes`. If found, use its canonical `value`; if not found, compute `hint = findClosestMake(trimmed, makeValues)` and set error `Unknown make '${trimmed}'.` (or `Unknown make '${trimmed}'. Did you mean '${hint}'?` when `hint` exists) with `hint`.
  - Return `{ spec: null, errors }` if any error exists; otherwise return `{ spec, errors }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run app/components/predict/picker-state.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/components/predict/picker-state.ts app/components/predict/picker-state.test.ts
git commit -m "feat(predict): add client-side validation for make, year, and engine size"
```

---

### Task 2: Running cost validation & bounds

**Files:**
- Create: `app/components/predict/running-cost-validation.ts`
- Test: `app/components/predict/running-cost-validation.test.ts`

**Interfaces:**
- Consumes: none (pure TypeScript).
- Produces:
  - `KM_MIN = 0`, `KM_MAX = 500_000`
  - `PRICE_MIN = 0`, `PRICE_MAX = 20`
  - `RunningCostValidationResult` interface: `{ km: number | null; price: number | null; errors: { km?: string; price?: string } }`
  - `validateRunningCostInputs(kmRaw: string, priceRaw: string): RunningCostValidationResult`

- [ ] **Step 1: Write failing tests in `app/components/predict/running-cost-validation.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import { KM_MAX, PRICE_MAX, validateRunningCostInputs } from './running-cost-validation'

describe('validateRunningCostInputs', () => {
  it('accepts valid defaults, zero values, whitespace-padded values, and inclusive upper bounds', () => {
    expect(validateRunningCostInputs('20000', '1.65')).toEqual({ km: 20000, price: 1.65, errors: {} })
    expect(validateRunningCostInputs('0', '0')).toEqual({ km: 0, price: 0, errors: {} })
    expect(validateRunningCostInputs(' 500000 ', ' 20 ')).toEqual({ km: KM_MAX, price: PRICE_MAX, errors: {} })
  })

  it('reports empty km and fuel price with clear inline errors', () => {
    const res = validateRunningCostInputs('', '   ')
    expect(res.km).toBeNull()
    expect(res.price).toBeNull()
    expect(res.errors.km).toBe('Enter yearly kilometres.')
    expect(res.errors.price).toBe('Enter a fuel price.')
  })

  it('rejects non-numeric text, currency symbols, commas, and scientific notation', () => {
    for (const bad of ['abc', '$50k', '1e5', '12,000', '--5']) {
      const res = validateRunningCostInputs(bad, bad)
      expect(res.km).toBeNull()
      expect(res.price).toBeNull()
      expect(res.errors.km).toBe('Enter a valid number.')
      expect(res.errors.price).toBe('Enter a valid number.')
    }
  })

  it('rejects negative numbers and values above the upper bounds', () => {
    const neg = validateRunningCostInputs('-500', '-1.5')
    expect(neg.km).toBeNull()
    expect(neg.price).toBeNull()
    expect(neg.errors.km).toBe('Must be 0 or greater.')
    expect(neg.errors.price).toBe('Must be 0 or greater.')

    const over = validateRunningCostInputs('500001', '20.01')
    expect(over.km).toBeNull()
    expect(over.price).toBeNull()
    expect(over.errors.km).toBe('Enter a value up to 500,000 km.')
    expect(over.errors.price).toBe('Enter a value up to $20/L.')
  })

  it('validates each field independently so one invalid field does not hide the other valid value', () => {
    const res = validateRunningCostInputs('20000', '')
    expect(res.km).toBe(20000)
    expect(res.price).toBeNull()
    expect(res.errors.km).toBeUndefined()
    expect(res.errors.price).toBe('Enter a fuel price.')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run app/components/predict/running-cost-validation.test.ts`
Expected: FAIL because `running-cost-validation.ts` does not exist.

- [ ] **Step 3: Implement `app/components/predict/running-cost-validation.ts`**

- Export `KM_MIN = 0`, `KM_MAX = 500_000`, `PRICE_MIN = 0`, `PRICE_MAX = 20`, `RunningCostValidationResult`, and `validateRunningCostInputs(kmRaw: string, priceRaw: string): RunningCostValidationResult`.
- Parse helper: trim input; if empty return `{ value: null, error: emptyMsg }`; test `/^-?\d+(?:\.\d+)?$/` (if false, return `{ value: null, error: 'Enter a valid number.' }`); parse `Number(trimmed)`; if `< 0` return `{ value: null, error: 'Must be 0 or greater.' }`; if `> max` return `{ value: null, error: maxMsg }`; otherwise return `{ value: n }`.
- Use the exact error copy asserted in Step 1 (no em-dashes).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run app/components/predict/running-cost-validation.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/components/predict/running-cost-validation.ts app/components/predict/running-cost-validation.test.ts
git commit -m "feat(predict): add running cost input validation and bounds"
```

---

### Task 3: Wire `VehicleForm`, `RunningCost`, and `predict.tsx` + UI tests

**Files:**
- Modify: `app/components/predict/VehicleForm.tsx:39-190`
- Modify: `app/components/predict/RunningCost.tsx:1-79`
- Modify: `app/routes/predict.tsx:4-63,163-222`
- Modify: `app/components/predict/VehicleForm.test.tsx`
- Create: `app/components/predict/RunningCost.test.tsx`
- Modify: `app/routes/predict.test.tsx`

**Interfaces:**
- Consumes:
  - `validateVehicleForm` from `app/components/predict/picker-state.ts` (Task 1)
  - `validateRunningCostInputs` from `app/components/predict/running-cost-validation.ts` (Task 2)
- Produces:
  - `VehicleForm` adds `onReset: () => void` prop.
  - `RunningCost` props stay unchanged (`prediction`, `km`, `price`, `onKmChange`, `onPriceChange`).

- [ ] **Step 1: Write failing UI tests in `VehicleForm.test.tsx`, `RunningCost.test.tsx`, and `predict.test.tsx`**

1. In `app/components/predict/VehicleForm.test.tsx`, pass `onReset={() => {}}` in `render()` and add a test:
   - Asserts `Your vehicle` header includes a `Reset` button (`type="button"`).
   - Asserts `#fYear` uses `type="text"`, `inputMode="numeric"`, `maxLength="4"`.
   - Asserts `#fEngine` uses `type="text"`, `inputMode="decimal"`.
2. Create `app/components/predict/RunningCost.test.tsx` using `renderToString` (stripping `<!-- -->`):
   - Valid inputs (`km="20000"`, `price="1.65"`, sample prediction) render formatted CAD / tonnes with no `role="alert"`.
   - Empty inputs render `Enter yearly kilometres.`, `Enter a fuel price.`, `aria-invalid="true"`, and `—` outputs.
   - Extreme / negative / text inputs (`km="150000000000000000"`, `price="abc"`) render `Enter a value up to 500,000 km.`, `Enter a valid number.`, and `—` outputs.
   - Output tiles include `min-w-0` and `break-words`.
3. In `app/routes/predict.test.tsx`, update `'type="number"'` to `'inputMode="numeric"'` (or `'inputmode="numeric"'` as rendered by `renderToString` — note React SSR renders `inputMode` as `inputmode="numeric"`) and also assert `'Reset'`.

- [ ] **Step 2: Run UI tests to verify they fail**

Run: `npx vitest run app/components/predict/VehicleForm.test.tsx app/components/predict/RunningCost.test.tsx app/routes/predict.test.tsx`
Expected: FAIL on missing `Reset` button, `RunningCost` errors, and `type="text"` / `inputmode`.

- [ ] **Step 3: Update `VehicleForm.tsx`, `RunningCost.tsx`, and `predict.tsx`**

1. **`app/components/predict/VehicleForm.tsx`**:
   - Add `onReset: () => void` to props.
   - Wrap the `<h2>Your vehicle</h2>` in `<div className="flex items-center justify-between gap-2">` with a right-aligned `<button type="button" className="font-label-md text-label-md text-tertiary hover:text-on-surface flex items-center gap-1" onClick={onReset}>Reset</button>`.
   - Change `#fYear` from `type="number"` (removing `min`/`max`/`step`) to `type="text" inputMode="numeric" maxLength={4} autoComplete="off"`.
   - Change `#fEngine` from `type="number"` (removing `min`/`max`/`step`) to `type="text" inputMode="decimal" autoComplete="off"`.
2. **`app/components/predict/RunningCost.tsx`**:
   - Call `validateRunningCostInputs(km, price)` instead of `toNumber(km)` / `toNumber(price)`.
   - Switch `#calcKm` to `type="text" inputMode="numeric" autoComplete="off"` and `#calcPrice` to `type="text" inputMode="decimal" autoComplete="off"`.
   - Apply `border-error`, `aria-invalid={errors.km ? true : undefined}`, `aria-describedby={errors.km ? 'errCalcKm' : undefined}` (and matching for `price` / `errCalcPrice`), rendering `<p id="errCalcKm" className="font-body-sm text-body-sm text-error" role="alert">{errors.km}</p>` when present.
   - Add `min-w-0` to each of the 3 output tile `<div>`s and `break-words` to their `<p>` value elements.
3. **`app/routes/predict.tsx`**:
   - Replace `validateNumericInputs(formValues)` with `validateVehicleForm(formValues, formOptions)`.
   - Add `handleReset()`:
     - Calls `guard.next()`, `setValues(DEFAULT_FORM_VALUES)`, `setPicked(null)`, `setFieldErrors({})`, `setFormError(null)`.
     - If `state.kind === 'pending'`, restores `previous ? { kind: 'result', prediction: previous } : { kind: 'idle' }`.
   - Pass `onReset={handleReset}` to `<VehicleForm />`.

- [ ] **Step 4: Run tests and full verification suite**

Run: `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build`
Expected: All lint checks, typechecks, unit/component/no-em-dash tests, build, and build checks pass with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add app/components/predict/VehicleForm.tsx app/components/predict/VehicleForm.test.tsx app/components/predict/RunningCost.tsx app/components/predict/RunningCost.test.tsx app/routes/predict.tsx app/routes/predict.test.tsx
git commit -m "feat(predict): wire UAT input validation, reset button, and overflow guards"
```
