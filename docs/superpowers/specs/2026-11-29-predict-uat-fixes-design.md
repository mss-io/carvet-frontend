# Predict Page UAT Fixes Design

**Issue:** [mss-io/carvet-frontend#13](https://github.com/mss-io/carvet-frontend/issues/13) (sub-issue of [#10](https://github.com/mss-io/carvet-frontend/issues/10))  
**Related backend issue:** [mss-io/carvet-backend#6](https://github.com/mss-io/carvet-backend/issues/6) (resolved in v1.0.3)  
**Scope:** Small change (7 UAT items on `/predict`: `INP-01`, `INP-02`, `INP-03`, `INP-04`, `VAL-01`, `VAL-02`, `VAL-03`)

## Intent & Why

Phase 4 UAT on `/predict` surfaced 8 failed test cases around input validation, numeric boundaries, form reset convenience, and layout overflow under extreme numbers. Tightening client-side validation and input controls makes the form predictable, prevents broken layouts, and gives immediate feedback without unnecessary failed API calls.

## Goals, Non-Goals, and Anti-Goals

- **Goals:**
  - Validate **Make**, **Model year**, and **Engine size** client-side against live `/api/meta` options (with static `stats.json` fallback) before calling `/api/predict`.
  - Add a **Clear / Reset** button in the **Your vehicle** card header.
  - Validate **Km per year** and **Fuel price ($/L)** in **Running cost** for empty, non-numeric, negative, and out-of-range values with clear inline errors.
  - Prevent large numbers from overflowing the Running cost output tiles.
- **Non-Goals:**
  - Filtering `/api/search` results in `CarSearchPicker` (deferred to backend fix [mss-io/carvet-backend#6](https://github.com/mss-io/carvet-backend/issues/6)).
  - Changing **Estimate** when **Running cost** inputs change (**ML-03** is marked Pending while awaiting requester clarification).
  - Modifying backend API contracts or Worker proxy rules.
- **Anti-Goals:**
  - Silently swallowing invalid input into `—` with no explanation.
  - Relying on browser-dependent `<input type="number">` quirks where typing `"abc"` or `"$50k"` collapses to an empty string or allows `"e"`/`"+"`/`"-"`.
  - Introducing em-dashes (`—`) into any UI prose or error messages (breaks `no-em-dash.test.tsx`; standalone `—` numeric placeholder remains allowed).

## Constraints

- Static prerendered React Router 8 app (`ssr: false`): no `window`/`document` or `/api/*` calls during render.
- Use Tailwind theme tokens (`border-error`, `text-error`, etc.), no raw hex colours in JSX.
- Format numbers with `en-CA` locale.
- Keep validation logic pure and unit-tested under `app/components/predict/`.

## Approaches Considered

### Approach A: Strict `<select>` for Make + controlled numeric inputs
- Replaces Make's `<input list>` with a `<select>` matching Class, Cylinders, Transmission, and Fuel.
- *Tradeoff:* Impossible to type an invalid make, but removes keyboard type-to-filter and the free-text typo recovery flow.

### Approach B: Keep Make free-text + client-side validation on Make and all numeric fields *(Selected)*
- Keeps Make as a free-text `<input list="fMakeList">` so users can still type to filter makes, while validating against `options.makes` client-side before submit (and surfacing a closest-match `"Use <make>"` hint when applicable, plus keeping API 422 handling intact).
- Switches numeric inputs to controlled `type="text"` with `inputMode="numeric"` / `"decimal"` and pure validation helpers.
- Waits on [mss-io/carvet-backend#6](https://github.com/mss-io/carvet-backend/issues/6) for `/api/search` fuzzy-match tightening rather than adding a duplicate frontend search filter.
- *Why selected:* Preserves the intentional Make typing UX while cleanly addressing all 7 frontend UAT findings and keeping search logic in the backend where it belongs.

## Decided Behavior

- **INP-01 (Make validation):**
  - Keep `<input list="fMakeList">` in `VehicleForm`.
  - Validate `values.make` client-side against `options.makes` (case-insensitive exact match normalizes or suggests the canonical make; empty or unknown make blocks submit with an inline error and closest-match `"Use <make>"` button when a reasonable match exists).
  - `/api/search` false positives wait for `mss-io/carvet-backend#6`.
- **INP-02 (Clear / Reset button on "Your vehicle"):**
  - Add a **Reset** button in the top-right of the **Your vehicle** card header (aligned with the `Your vehicle` heading, matching `CarSearchPicker`'s header pattern).
  - Clicking it resets all 7 form fields to `DEFAULT_FORM_VALUES`, clears field/form errors, and unlinks any picked vehicle from `CarSearchPicker`. *(Proposed call: resets to defaults rather than blank so the form stays immediately usable.)*
- **INP-03 (Model year limits):**
  - Use `type="text"` + `inputMode="numeric"` + `maxLength={4}` on `#fYear` so users cannot type 5+ digits like `202222`.
  - Validate client-side against `options.yearRange` (`min`–`max`, fallback `1995–2026`) and whole-number syntax before submit.
- **INP-04 (Engine size validation):**
  - Use `type="text"` + `inputMode="decimal"` on `#fEngine`.
  - Validate client-side for required, valid decimal number, and range within `options.engineRange` (`min`–`max`, fallback `0.8–8.4 L`) before submit.
- **VAL-01 (Empty Running cost fields):**
  - When **Km per year** or **Fuel price ($/L)** is empty, show a clear inline error (`role="alert"`) beneath that input with `border-error` styling and `aria-invalid`/`aria-describedby`.
- **VAL-02 (Running cost limits & layout overflow):**
  - Enforce sensible bounds client-side: **Km per year** `0` to `500,000`, **Fuel price ($/L)** `0` to `20` (proposed calls; easily adjusted).
  - Negative or over-limit values show an inline error and set the calculated outputs to `—` instead of computing astronomical numbers.
  - Add `min-w-0` and `break-words` on the three Running cost output tiles as defense-in-depth against overflow.
- **VAL-03 (Text/symbols in numeric fields):**
  - Because Year, Engine size, Km per year, and Fuel price use `type="text"` with strict numeric regex parsing (rejecting letters, currency symbols like `$50k`, scientific notation `1e5`, and whitespace garbage), invalid text is never silently coerced to `""` and always produces a clear inline error.

## What's Left to the Builder

- Exact helper module naming and signatures (e.g., extending `app/components/predict/picker-state.ts` for vehicle validation and adding `app/components/predict/running-cost-validation.ts` for Running cost validation).
- Simple closest-match helper for Make typo hints (e.g., prefix / edit-distance match against `options.makes`).
- Unit tests for all new pure validation functions and updated `VehicleForm` / `RunningCost` / `Predict` render tests.
