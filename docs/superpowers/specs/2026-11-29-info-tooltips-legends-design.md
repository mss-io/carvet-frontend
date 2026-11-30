# Info Tooltips and Feature Legends Design (v2.0.6)

**Issues:** [mss-io/carvet-frontend#15](https://github.com/mss-io/carvet-frontend/issues/15), [mss-io/carvet-frontend#16](https://github.com/mss-io/carvet-frontend/issues/16)
**Scope:** Small change, patch release 2.0.6. One PR closes both issues (#16 includes #15's legends).

## Intent & Why

Non-expert users see "Combined fuel", "CO₂", L/100 km and g/km on every page with no explanation, and the Home "seven input features" cards show only counts for Transmission and Vehicle class, so codes like `A8`, `M6`, `AV` stay cryptic. Explain the jargon once, consistently, everywhere it appears.

## Goals, Non-Goals, Anti-Goals

- **Goals:**
  - A reusable `InfoTooltip` ("?" button) placed next to Combined fuel and CO₂ labels on Home, Predict, Compare and Explore.
  - Help text written once, in one shared module.
  - Code legends on the Home Transmission and Vehicle class feature cards, matching the Fuel type card style.
- **Non-Goals:** changing chart aria-labels, data dictionary prose, the footer, or any API/Worker behaviour.
- **Anti-Goals:**
  - A tooltip that cannot be opened on touch devices (iOS Safari does not focus buttons on tap).
  - A tooltip that causes horizontal page scroll at phone width.
  - Raw palette colours (`slate-800`, `text-white`) in JSX; em-dashes in UI prose (breaks `no-em-dash.test.tsx`).
  - Duplicating help text per page.

## Constraints

- Prerendered static app: no `window`/`document` during render; `useId` is fine.
- Tailwind theme tokens only; React Compiler on (no `useMemo`/`useCallback`).
- Component tests via `renderToString`, node environment.

## Approaches

- **A. Issue #16 snippet as-is:** hover/focus-only CSS tooltip with raw slate colours and fixed centred `w-56` box. Rejected: fails on iOS tap, can overflow phone width, violates the theme-token rule.
- **B. Native `title` attribute:** zero code. Rejected: invisible on touch, slow on desktop, not styleable.
- **C. Accessible token-based `InfoTooltip` (selected):** button shows text on hover/focus, toggles on tap/click, closes on Escape, `aria-describedby` link, width clamped to the viewport. Help text lives in `app/lib/glossary.ts`.

## Decided Design

1. **`app/components/InfoTooltip.tsx`**
   - Props: `label` (help text) and an accessible name for the button (e.g. "What is Combined fuel?").
   - `<button type="button">` "?" with `aria-describedby` pointing at a `role="tooltip"` span (always in the DOM so prerender and SR users get it).
   - Visible on hover and `focus-within` (CSS); `open` state toggled by click so taps work; Escape and blur close it.
   - Theme tokens for colours (e.g. inverse-surface / on-surface style tokens available in the theme); width capped with `max-w-[min(14rem,calc(100vw-2rem))]` or equivalent so it never causes horizontal scroll.
2. **`app/lib/glossary.ts`** exports the help strings (no em-dashes):
   - Combined: "Combined = a blend of city (55%) and highway (45%) driving, in L/100 km. Lower is better."
   - CO₂: "Tailpipe CO₂ emissions in grams per km driven. Lower is better."
3. **Placements:**
   - Home: example record "CO₂" and "Combined fuel".
   - Predict `ResultsPanel`: CO₂ and Combined fuel labels in both the estimate and the official rating blocks.
   - Compare: `CarCards` "CO₂ emissions" and "Fuel use" (Combined text); `CompareResults` CO₂ chart header.
   - Explore: `KpiCards` "Mean CO₂ (g/km)" and "Mean fuel (L/100 km)"; "Primary target: Combined fuel" in `explore.tsx`.
4. **Home feature legends (`app/routes/home.tsx`):**
   - Transmission: count plus a legend derived from `TRANS_BASE` in `app/lib/vehicle-labels.ts` (export it or a legend helper), e.g. `A auto · AM automated manual · AS auto select shift · AV CVT · M manual · # = gears`.
   - Vehicle class: count plus `e.g. Two-seater · Compact · SUV · Pickup · Minivan`.
5. **Tests:** `InfoTooltip` render test (button, tooltip role, aria link, label text); glossary has no em-dashes (covered by existing test if prose scanned, else add); Home renders both legends; legend helper unit test.
6. **Release:** bump `package.json` to 2.0.6; PR body `Closes #15` and `Closes #16`.

## Left to the Builder

Exact token names for tooltip colours, tooltip positioning tweaks, button accessible-name wording, and exact legend abbreviations within the above.
