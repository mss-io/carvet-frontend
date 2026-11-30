# Info Tooltips and Feature Legends Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship v2.0.6: a reusable accessible `InfoTooltip` next to Combined fuel / CO₂ labels on every page, plus Transmission and Vehicle class legends on the Home feature cards (closes #15, #16).

**Architecture:** Help copy lives in `app/lib/glossary.ts`; the transmission legend is derived from `TRANS_BASE` in `app/lib/vehicle-labels.ts`. `InfoTooltip` is a small client component whose open/close logic is a pure reducer in `app/components/info-tooltip-state.ts`. Pages import the component and the glossary strings.

**Tech Stack:** React Router 8 (prerendered, `ssr: false`), React 19 + React Compiler, Tailwind v4 theme tokens, Vitest (`renderToString`, node env).

**Spec:** `docs/superpowers/specs/2026-11-29-info-tooltips-legends-design.md`

## Global Constraints

- No em-dashes in UI prose (`app/routes/no-em-dash.test.tsx` scans text and `title|aria-label|alt|placeholder|content` attributes).
- Theme tokens only in JSX (`bg-inverse-surface`, `text-surface`, `text-tertiary`, `border-slate-300` already exists as a token, `ring-primary`); no `bg-slate-800`, no `text-white`.
- No `window`/`document` during render; `useId` is fine. No `useMemo`/`useCallback`.
- Component tests: `renderToString(...).replace(/<!-- -->/g, '')`.
- Tooltip must not cause horizontal page scroll at 375px width.
- Exact copy:
  - `GLOSSARY.combined` = `Combined = a blend of city (55%) and highway (45%) driving, in L/100 km. Lower is better.`
  - `GLOSSARY.co2` = `Tailpipe CO₂ emissions in grams per km driven. Lower is better.`
  - Vehicle class legend = `e.g. Two-seater · Compact · SUV · Pickup · Minivan`
- Verification before done: `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build`.

## Review Focus

1. Tap on a phone (Android: focus then click; iOS: no focus on tap) must open the tooltip, not open-then-immediately-close. Pinned by reducer tests in Task 2.
2. A tooltip near the right edge of a 2-column mobile grid (Explore KPIs) must stay on screen. Below `sm` the bubble is `fixed inset-x-4 bottom-4`; pinned by class assertion in Task 2.
3. Tooltip inside an `.eyebrow` label must not inherit uppercase/11px tracking. Root resets `normal-case tracking-normal`; class assertion in Task 2.
4. Two tooltips on one page must have distinct ids (`useId`). Assertion in Task 3 (Home has two).
5. Screen readers get the text while closed: the bubble stays in the DOM (`hidden` attr toggled), linked by `aria-describedby`. Assertion in Task 2.

---

### Task 1: Glossary copy and transmission legend

**Files:**
- Create: `app/lib/glossary.ts`, `app/lib/glossary.test.ts`
- Modify: `app/lib/vehicle-labels.ts`, `app/lib/vehicle-labels.test.ts`

**Interfaces:**
- Produces: `export const GLOSSARY: { combined: string; co2: string }`; `export const VEHICLE_CLASS_LEGEND: string` (in glossary.ts); `export function transmissionLegend(): string` (in vehicle-labels.ts).

- [ ] **Step 1: Write failing tests**

```ts
// glossary.test.ts
it('has exact help copy with no em-dashes', () => {
  expect(GLOSSARY.combined).toBe('Combined = a blend of city (55%) and highway (45%) driving, in L/100 km. Lower is better.')
  expect(GLOSSARY.co2).toBe('Tailpipe CO₂ emissions in grams per km driven. Lower is better.')
  expect(VEHICLE_CLASS_LEGEND).toBe('e.g. Two-seater · Compact · SUV · Pickup · Minivan')
  for (const s of [...Object.values(GLOSSARY), VEHICLE_CLASS_LEGEND]) expect(s).not.toContain('—')
})
// vehicle-labels.test.ts
it('builds a transmission legend from the code map', () => {
  expect(transmissionLegend()).toBe('A Automatic · AM Automated manual · AS Auto (select shift) · AV CVT · M Manual · # = gears')
})
```

- [ ] **Step 2:** `npx vitest run app/lib/glossary.test.ts app/lib/vehicle-labels.test.ts` → FAIL (missing exports).
- [ ] **Step 3:** Implement. `transmissionLegend` maps `Object.entries(TRANS_BASE)` to `` `${code} ${label}` ``, joins with `' · '`, appends `' · # = gears'`. Keep `TRANS_BASE` key order A, AM, AS, AV, M.
- [ ] **Step 4:** Re-run → PASS.
- [ ] **Step 5:** `git commit -m "feat(lib): add glossary copy and transmission legend"`

### Task 2: InfoTooltip component

**Files:**
- Create: `app/components/info-tooltip-state.ts`, `app/components/info-tooltip-state.test.ts`, `app/components/InfoTooltip.tsx`, `app/components/InfoTooltip.test.tsx`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `export type TooltipEvent = 'hover-in' | 'hover-out' | 'keyboard-focus' | 'blur' | 'click' | 'escape'`
  - `export function nextTooltipOpen(open: boolean, event: TooltipEvent): boolean`
  - `export function InfoTooltip({ label, name }: { label: string; name: string }): JSX.Element` where `name` is the button's accessible name, e.g. `"What is Combined fuel?"`.

- [ ] **Step 1: Write failing reducer tests** (`info-tooltip-state.test.ts`)

```ts
it('opens on hover-in and keyboard-focus, closes on hover-out, blur, escape', () => {
  expect(nextTooltipOpen(false, 'hover-in')).toBe(true)
  expect(nextTooltipOpen(false, 'keyboard-focus')).toBe(true)
  for (const e of ['hover-out', 'blur', 'escape'] as const) expect(nextTooltipOpen(true, e)).toBe(false)
})
it('click toggles', () => {
  expect(nextTooltipOpen(false, 'click')).toBe(true)
  expect(nextTooltipOpen(true, 'click')).toBe(false)
})
```

- [ ] **Step 2: Write failing render test** (`InfoTooltip.test.tsx`)

```tsx
const out = renderToString(<InfoTooltip label="Help text" name="What is X?" />).replace(/<!-- -->/g, '')
it('renders a labelled button linked to a hidden tooltip', () => {
  expect(out).toMatch(/<button[^>]*type="button"/)
  expect(out).toContain('aria-label="What is X?"')
  const id = out.match(/aria-describedby="([^"]+)"/)?.[1]
  expect(id).toBeTruthy()
  expect(out).toMatch(new RegExp(`id="${id}"[^>]*role="tooltip"|role="tooltip"[^>]*id="${id}"`))
  expect(out).toMatch(/role="tooltip"[^>]*hidden/)       // closed on prerender, still in DOM
  expect(out).toContain('Help text')
})
it('resets eyebrow casing and pins the bubble on small screens', () => {
  expect(out).toContain('normal-case')
  expect(out).toContain('tracking-normal')
  expect(out).toMatch(/fixed[^"]*inset-x-4[^"]*bottom-4/)
  expect(out).not.toMatch(/slate-800|text-white/)
})
```

- [ ] **Step 3:** Run both → FAIL.
- [ ] **Step 4: Implement.** Reducer is a switch. Component:
  - `useId()` for the bubble id; `useState(false)` for `open`; all transitions go through `nextTooltipOpen`.
  - Root `<span className="relative ml-1 inline-flex align-middle normal-case tracking-normal" onKeyDown={Escape → 'escape'}>`.
  - Button: `aria-label={name}`, `aria-describedby={id}`, `aria-expanded={open}`; `onPointerEnter`/`onPointerLeave` dispatch `hover-in`/`hover-out` only when `e.pointerType === 'mouse'`; `onFocus` dispatches `keyboard-focus` only when `e.currentTarget.matches(':focus-visible')` (avoids Android focus+click double toggle); `onBlur` → `blur`; `onClick` → `click`. Styling: `h-4 w-4 rounded-full border border-slate-300 text-[10px] font-semibold text-tertiary hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40`.
  - Bubble: `<span id={id} role="tooltip" hidden={!open} className="fixed inset-x-4 bottom-4 z-50 sm:absolute sm:inset-x-auto sm:bottom-full sm:left-1/2 sm:mb-2 sm:w-56 sm:-translate-x-1/2 rounded-md bg-inverse-surface px-3 py-2 font-body-sm text-body-sm text-surface shadow-lg">`.
- [ ] **Step 5:** Run → PASS.
- [ ] **Step 6:** `git commit -m "feat: add accessible InfoTooltip component"`

### Task 3: Home legends and tooltips

**Files:**
- Modify: `app/routes/home.tsx` (example record ~L144 and ~L153; feature cards ~L221 and ~L228; `Feature` component ~L68)
- Test: `app/routes/home.test.tsx`

**Interfaces:**
- Consumes: `GLOSSARY`, `VEHICLE_CLASS_LEGEND`, `transmissionLegend()`, `InfoTooltip`.
- Produces: `Feature` gains optional `legend?: string`, rendered as a second line in the same `codeBox` style under `value`.

- [ ] **Step 1: Failing test**

```tsx
it('explains transmission codes and vehicle classes', () => {
  expect(out).toContain('30 NRCan codes')
  expect(out).toContain(transmissionLegend())
  expect(out).toContain('17 NRCan classes')
  expect(out).toContain(VEHICLE_CLASS_LEGEND)
})
it('adds distinct help tooltips to the example record', () => {
  expect(out).toContain(GLOSSARY.combined)
  expect(out).toContain(GLOSSARY.co2)
  const ids = [...out.matchAll(/aria-describedby="([^"]+)"/g)].map((m) => m[1])
  expect(new Set(ids).size).toBe(ids.length)
  expect(ids.length).toBeGreaterThanOrEqual(2)
})
```

- [ ] **Step 2:** `npx vitest run app/routes/home.test.tsx` → FAIL.
- [ ] **Step 3:** Implement: `legend` prop on Transmission and Vehicle class cards; `<InfoTooltip label={GLOSSARY.co2} name="What is CO₂?" />` inside the "CO₂" eyebrow and `<InfoTooltip label={GLOSSARY.combined} name="What is Combined fuel?" />` inside the "Combined fuel" eyebrow.
- [ ] **Step 4:** Run home + `app/routes/no-em-dash.test.tsx` → PASS.
- [ ] **Step 5:** `git commit -m "feat(home): add feature code legends and metric tooltips (#15)"`

### Task 4: Tooltips on Predict, Compare, Explore

**Files:**
- Modify: `app/components/predict/ResultsPanel.tsx` (4 eyebrows: two "CO₂ emissions", two "Combined fuel"), `app/components/compare/CarCards.tsx` ("CO₂ emissions", "Fuel use"), `app/components/compare/CompareResults.tsx` ("CO₂ emissions (lower is better)" chart eyebrow), `app/components/explore/KpiCards.tsx` ("Mean CO₂ (g/km)", "Mean fuel (L/100 km)"), `app/routes/explore.tsx` ("Primary target: Combined fuel (L/100 km)" title)
- Test: `app/routes/predict.test.tsx`, `app/routes/compare.test.tsx`, `app/routes/explore.test.tsx`

**Interfaces:**
- Consumes: `GLOSSARY`, `InfoTooltip`. Use `GLOSSARY.combined` for every fuel label (including "Fuel use" and "Mean fuel"), `GLOSSARY.co2` for every CO₂ label. Button names: `"What is CO₂?"`, `"What is Combined fuel?"`.

- [ ] **Step 1: Failing tests.** In each route test, assert the prerendered output contains both `GLOSSARY.combined` and `GLOSSARY.co2`. For Predict, if the existing test renders `ResultsPanel` with a result/official rating fixture, also assert four `role="tooltip"` occurrences; otherwise assert on what the default render shows. Compare: render with the default selection the existing test uses.
- [ ] **Step 2:** Run the three route tests → FAIL.
- [ ] **Step 3:** Add the tooltips at each listed label. Where the label is a `<p className="font-title ...">` (Explore primary target), place `InfoTooltip` inside the `<p>` after the text.
- [ ] **Step 4:** `npm test` → PASS (includes no-em-dash).
- [ ] **Step 5:** `git commit -m "feat: add Combined fuel and CO₂ tooltips on Predict, Compare, Explore (#16)"`

### Task 5: Release 2.0.6

**Files:**
- Modify: `package.json`, `package-lock.json` (version only), `AGENTS.md` (one bullet under "Intentional changes beyond the mockup": `InfoTooltip` + `app/lib/glossary.ts` for Combined/CO₂ help; Home feature legends)

- [ ] **Step 1:** `npm version 2.0.6 --no-git-tag-version`.
- [ ] **Step 2:** Add the AGENTS.md bullet.
- [ ] **Step 3:** `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build` → all pass.
- [ ] **Step 4:** Manually check at 375px width (`npm run dev`): tap "?" on an Explore KPI in the right column opens a bottom bubble with no horizontal scroll; tap again closes; Tab + Escape works on desktop.
- [ ] **Step 5:** `git commit -m "chore: bump version to 2.0.6"`; push branch; open PR titled `fix: explain Combined fuel/CO₂ and transmission/class codes (v2.0.6)` with body including `Closes #15` and `Closes #16`.
