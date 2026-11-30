# Select Dropdowns and No-Match Hint Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace every native `<select>` and the Make `<datalist>` with one shared tom-select style `Select` component (#18), and show a friendly no-match hint on Predict's **Find a car** (#19). Ship as 2.0.7.

**Architecture:** A controlled React `Select` (ARIA combobox on a single `<input>`, plus a listbox panel) whose logic lives in pure, unit-tested `select-state.ts` helpers. `VehicleForm` and `ExploreFilters` swap to it. Make becomes list-only through a pure `canonicalMake()` normalizer applied wherever Make is set from outside the form. #19 adds a small presentational `NoMatchHint` used by `CarSearchPicker`.

**Tech Stack:** React 19 + React Compiler, React Router 8 (prerendered, `ssr: false`), Tailwind 4 theme tokens, Vitest (node env, `renderToString`).

**Spec:** `docs/superpowers/specs/2026-11-29-select-dropdowns-design.md`

## Global Constraints

- No new dependencies. No CDN.
- Theme tokens only, no hex colours in JSX.
- No `useMemo`/`useCallback`. No `window`/`document` access during render: measuring, listeners and `scrollIntoView` only in effects or event handlers.
- The closed control must render identically on prerender and client (use `useId()` for generated ids).
- No em-dashes in UI prose (`app/routes/no-em-dash.test.tsx`).
- Numbers formatted with `en-CA` (no new number formatting expected).
- Tests: Vitest node env; component tests use `renderToString` and strip `<!-- -->`.
- Searchable: Make, Vehicle class (Predict), Transmission, Explore Vehicle class. Not searchable: Cylinders, Fuel type (Predict), Explore Fuel type.
- Copy (exact): Make placeholder `Choose a make`; empty/unknown make error `Choose a make from the list.`; no-results row `No matches`; #19 heading `No match in our data.`; #19 body `That's fine. Fill in the specs in Your vehicle and click Predict for an estimate, even for cars that were never tested.` (with **Your vehicle** and **Predict** bold); #19 button `Fill in Your vehicle`.
- Full verification: `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build`.

## Review Focus

- **Value not in options** (an old hash, or meta reloading with a different list): the control shows the placeholder (or empty), never crashes, and submit shows the field error. Test in Task 2.
- **Mouse pick**: pressing an option must not blur-close the panel before the click lands. Options use `onMouseDown={e => e.preventDefault()}`. Check manually in Task 3 (`npm run dev`).
- **Filter with zero hits**: shows `No matches`, Enter does nothing, ArrowDown keeps active at -1. Test in Task 1.
- **Little room below** (bottom of the viewport on mobile): the panel opens above. Test `panelPlacement` in Task 1.
- **Two selects**: opening one closes the other (document `pointerdown` outside closes). Check manually in Task 3.

---

### Task 1: Pure select logic

**Files:**
- Create: `app/components/select-state.ts`
- Test: `app/components/select-state.test.ts`

**Interfaces:**
- Produces:
  - `export interface SelectOption { value: string; label: string }`
  - `filterOptions(options: SelectOption[], query: string): SelectOption[]`: trimmed, case-insensitive substring on `label`; empty query returns `options` unchanged.
  - `moveActive(current: number, move: 'next' | 'prev' | 'first' | 'last', length: number): number`: wraps on next/prev; -1 when `length <= 0`; from -1, `next` goes to 0 and `prev` to the last.
  - `typeAheadIndex(options: SelectOption[], buffer: string, from: number): number`: first index after `from` (wrapping, including `from` last) whose label starts with `buffer`, case-insensitive; -1 if none.
  - `type SelectAction = 'open' | 'close' | 'pick' | 'next' | 'prev' | 'first' | 'last' | 'none'`
  - `keyToAction(key: string, opts: { open: boolean; searchable: boolean; altKey: boolean }): SelectAction`
  - `panelPlacement(rect: { top: number; bottom: number }, viewportHeight: number, panelHeight: number): 'below' | 'above'`

- [ ] **Step 1: Write failing tests** in `select-state.test.ts`:

```ts
const opts = [{ value: 'a', label: 'Acura' }, { value: 'b', label: 'Alfa Romeo' }, { value: 't', label: 'Toyota' }]
it('filters by case-insensitive substring and returns all for blank query', () => {
  expect(filterOptions(opts, 'toy').map((o) => o.value)).toEqual(['t'])
  expect(filterOptions(opts, ' ROM ').map((o) => o.value)).toEqual(['b'])
  expect(filterOptions(opts, '  ')).toBe(opts)
  expect(filterOptions(opts, 'zzz')).toEqual([])
})
it('moves the active index with wrap, Home/End, and empty lists', () => {
  expect(moveActive(-1, 'next', 3)).toBe(0)
  expect(moveActive(-1, 'prev', 3)).toBe(2)
  expect(moveActive(2, 'next', 3)).toBe(0)
  expect(moveActive(0, 'prev', 3)).toBe(2)
  expect(moveActive(1, 'first', 3)).toBe(0)
  expect(moveActive(1, 'last', 3)).toBe(2)
  expect(moveActive(0, 'next', 0)).toBe(-1)
})
it('type-ahead finds the next label starting with the buffer, wrapping', () => {
  expect(typeAheadIndex(opts, 'a', -1)).toBe(0)
  expect(typeAheadIndex(opts, 'a', 0)).toBe(1)
  expect(typeAheadIndex(opts, 'a', 1)).toBe(0)
  expect(typeAheadIndex(opts, 'TO', 0)).toBe(2)
  expect(typeAheadIndex(opts, 'x', 0)).toBe(-1)
})
it('maps keys to actions for closed, open, searchable and non-searchable', () => {
  const closed = { open: false, searchable: true, altKey: false }
  expect(keyToAction('ArrowDown', closed)).toBe('open')
  expect(keyToAction('Enter', closed)).toBe('open')
  expect(keyToAction(' ', closed)).toBe('none') // searchable: space types
  expect(keyToAction(' ', { ...closed, searchable: false })).toBe('open')
  const open = { open: true, searchable: true, altKey: false }
  expect(keyToAction('ArrowDown', open)).toBe('next')
  expect(keyToAction('ArrowUp', open)).toBe('prev')
  expect(keyToAction('Home', open)).toBe('first')
  expect(keyToAction('End', open)).toBe('last')
  expect(keyToAction('Enter', open)).toBe('pick')
  expect(keyToAction('Escape', open)).toBe('close')
  expect(keyToAction('Tab', open)).toBe('close')
  expect(keyToAction('ArrowUp', { ...open, altKey: true })).toBe('close')
})
it('opens above only when below is too short and above has more room', () => {
  expect(panelPlacement({ top: 100, bottom: 144 }, 800, 256)).toBe('below')
  expect(panelPlacement({ top: 600, bottom: 644 }, 800, 256)).toBe('above')
  expect(panelPlacement({ top: 50, bottom: 94 }, 200, 256)).toBe('below') // neither fits: keep the larger side
})
```

Note: on searchable inputs, Home/End while open move the active row (tom-select behaviour), not the caret.

- [ ] **Step 2:** Run `npx vitest run app/components/select-state.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement the functions in `select-state.ts`. `panelPlacement` picks `'above'` when `viewportHeight - bottom < panelHeight && top > viewportHeight - bottom`.
- [ ] **Step 4:** Re-run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(select): add pure select state helpers`.

### Task 2: `Select` component

**Files:**
- Create: `app/components/Select.tsx`
- Test: `app/components/Select.test.tsx`

**Interfaces:**
- Consumes: Task 1 exports; `Icon` (`chevron-down`, `circle-check`).
- Produces:

```ts
export function Select(props: {
  id?: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  searchable?: boolean
  placeholder?: string
  invalid?: boolean
  describedBy?: string
  ariaLabel?: string
  className?: string // extra classes on the control, e.g. 'font-code'
  disabled?: boolean
}): JSX.Element
```

Structure: `<div class="relative">` containing an `<input id role="combobox" aria-expanded aria-controls={listId} aria-activedescendant aria-autocomplete={searchable ? 'list' : 'none'} aria-haspopup="listbox" readOnly={!searchable || !open} autoComplete="off" class="field pr-10 cursor-pointer text-left ..."/>`, a chevron `<Icon>` absolutely positioned at the right (pointer-events-none, `rotate-180` when open), and, only while open, `<ul role="listbox" id={listId}>` with `<li role="option" id={`${baseId}-opt-${i}`} aria-selected>` rows. The input value is the selected label when closed, the query when open (searchable), or the selected label (non-searchable). Panel: `absolute left-0 right-0 z-30 max-h-64 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg py-1`, with `top-full mt-1` or `bottom-full mb-1` from `panelPlacement` (measured in an effect on open, panel height 256). Row: `px-3 py-2 font-body-sm text-body-sm flex items-center justify-between gap-2 cursor-pointer`; active `bg-surface-container-low`; selected `text-primary font-medium` with `circle-check` icon. Zero filtered rows: one non-option `<li class="px-3 py-2 text-on-surface-variant">No matches</li>`.

Behaviour: open on click/focus-click and per `keyToAction`. On open, the active row is the selected option (or 0). Typing in a searchable input sets the query (opening it if closed) and resets active to 0. Non-searchable: printable keys use `typeAheadIndex` (500 ms buffer); when closed, picking via type-ahead calls `onChange` directly, like a native select. Pick calls `onChange(option.value)` only if it changed, then closes and clears the query. `close` clears the query without calling `onChange`. A document `pointerdown` listener (added in an effect only while open) closes on outside press. An effect scrolls the active row into view (`block: 'nearest'`). Options use `onMouseDown={(e) => e.preventDefault()}` and `onClick` to pick; `onMouseEnter` sets active.

- [ ] **Step 1: Write failing render tests** in `Select.test.tsx` (strip `<!-- -->`):
  - `renders the selected label, combobox ARIA and the chevron when closed`: `value="t"` → the output matches `role="combobox"`, `aria-expanded="false"`, `value="Toyota"`, and contains no `role="listbox"`.
  - `shows the placeholder and empty value when the value is not in the options`: `value="Nope"`, `placeholder="Choose a make"` → `placeholder="Choose a make"` and `value=""`.
  - `wires invalid, describedBy, id, ariaLabel and extra classes onto the input`: `id="fMake" invalid describedBy="errMake" ariaLabel="Filter" className="font-code"` → `id="fMake"`, `aria-invalid="true"`, `aria-describedby="errMake"`, `aria-label="Filter"`, a class containing `font-code`, and `border-error`.
  - `is read-only when not searchable`: `searchable={false}` → `readOnly=""`.
- [ ] **Step 2:** Run `npx vitest run app/components/Select.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement `Select.tsx` as above.
- [ ] **Step 4:** Re-run. Expected: PASS. Run `npm run lint && npm run typecheck`. Expected: clean.
- [ ] **Step 5:** Commit `feat(select): add shared tom-select style Select component`.

### Task 3: Use `Select` in the Predict form; Make list-only

**Files:**
- Modify: `app/components/predict/VehicleForm.tsx` (Make input and datalist, the four `<select>`s)
- Modify: `app/components/predict/picker-state.ts` (`canonicalMake`, empty-make message)
- Modify: `app/routes/predict.tsx` (hash effect around line 113, `applyHint` ~160, `handlePickVariant` ~165)
- Test: `app/components/predict/VehicleForm.test.tsx`, `app/components/predict/picker-state.test.ts`

**Interfaces:**
- Consumes: `Select`, `SelectOption`.
- Produces: `canonicalMake(input: string, makes: readonly string[]): string`, which returns the list value matching `input.trim()` case-insensitively, else `''`.

- [ ] **Step 1: Write failing tests.**
  - `picker-state.test.ts`, `canonicalMake`: `('toyota', ['Toyota'])` → `'Toyota'`; `('  BMW ', ['BMW'])` → `'BMW'`; `('Toyta', ['Toyota'])` → `''`; `('', ['Toyota'])` → `''`.
  - Extend `rejects empty or unknown make…`: `expect(empty.errors.make?.message).toBe('Choose a make from the list.')`.
  - `VehicleForm.test.tsx`, new `renders every select field as a shared combobox and no datalist`: for each id `fMake`, `fClass`, `fCyl`, `fTrans`, `fFuel`, the output matches `id="<id>"[^>]*role="combobox"` (attribute order may differ; assert both `id="fMake"` and the count of `role="combobox"` is 5); the output does not contain `<datalist` or `<select`; it contains `value="Toyota"` and `value="4 cylinders"`. The `fMake` input is not read-only, and `fCyl` is.
  - The existing `Use Toyota` / `aria-invalid="true"` test must still pass.
- [ ] **Step 2:** Run `npx vitest run app/components/predict`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - `VehicleForm`: Make → `<Select id="fMake" searchable placeholder="Choose a make" options={options.makes} …>`; Class `searchable`; Cylinders `className="font-code"`, options `options.cylinders.map(c => ({ value: String(c), label: `${c} cylinders` }))`, `onChange={(v) => onChange({ cyl: Number(v) })}`; Transmission `searchable`; Fuel not searchable. Keep labels' `htmlFor`, `invalid`/`describedBy` mirroring today's `aria-*`, the low-data note, and every `FieldErrorBlock`. Remove the `<datalist>`.
  - `validateVehicleForm`: the empty-make message becomes `Choose a make from the list.` (unknown-make message and hint unchanged).
  - `predict.tsx`: where `specPatch.make` is applied, `applyHint` for `make`, and `handlePickVariant`, pass Make through `canonicalMake(x, formOptions.makes.map(m => m.value))`. A non-match becomes `''`, and the existing validation then shows `Choose a make from the list.` For `handlePickVariant`, if the result is `''`, keep the variant's original make (the API is the source of truth for picked cars and validation will flag it).
- [ ] **Step 4:** Run `npx vitest run app/components/predict app/routes`. Expected: PASS. Then `npm run dev`, open `/predict`, and check: mouse pick, keyboard pick, Escape, typing "toy" in Make, two selects (opening one closes the other), the panel flips near the viewport bottom, and `#make=toyota` resolves to Toyota while `#make=zzz` shows the placeholder and the error on Predict.
- [ ] **Step 5:** Commit `feat(predict): use shared Select for all vehicle fields and make Make list-only (#18)`.

### Task 4: Use `Select` in Explore filters

**Files:**
- Modify: `app/components/explore/ExploreFilters.tsx`
- Test: `app/components/explore/ExploreFilters.test.tsx` (create if absent)

- [ ] **Step 1: Write a failing test**, `renders both filters as shared comboboxes`: render with `fuel="all" vehicleClass="all" classes={['Compact','Minivan']}` → 2 × `role="combobox"`, `aria-label="Filter by fuel type"`, `aria-label="Filter by vehicle class"`, `value="All fuel types"`, `value="All classes"`, no `<select`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Swap both selects to `Select`. Fuel options: `[{ value: 'all', label: 'All fuel types' }, ...entries as `${code} - ${label}`]`, not searchable. Class: `all` plus classes, `searchable`. Keep the wrapping `<label>` and `ariaLabel`.
- [ ] **Step 4:** Run `npx vitest run app/components/explore app/routes`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(explore): use shared Select for filters (#18)`.

### Task 5: No-match hint on Find a car (#19)

**Files:**
- Create: `app/components/predict/NoMatchHint.tsx`
- Test: `app/components/predict/NoMatchHint.test.tsx`
- Modify: `app/components/predict/CarSearchPicker.tsx` (`EMPTY_SEARCH_MESSAGE`, lines 17, 199, 300-302; new prop)
- Modify: `app/routes/predict.tsx` (pass `onFillForm`)

**Interfaces:**
- Produces: `export const NO_MATCH_ANNOUNCEMENT = "No match in our data. That's fine. Fill in the specs in Your vehicle and click Predict for an estimate, even for cars that were never tested."`; `NoMatchHint({ onFillForm }: { onFillForm: () => void })`; `CarSearchPickerProps.onFillForm: () => void`.

- [ ] **Step 1: Write a failing test**, `renders the friendly no-match hint with a fill-in button and no em-dash`: the output contains `No match in our data.`, `<strong>Your vehicle</strong>`, `<strong>Predict</strong>`, `even for cars that were never tested.`, `>Fill in Your vehicle</button>`, and contains no `—`. Also check `NO_MATCH_ANNOUNCEMENT` contains no `—`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.** `NoMatchHint`: `rounded-lg bg-surface-container-low p-3 flex gap-2`, with an `info` icon (`text-primary`), a bold first line, the body sentence in `font-body-sm text-body-sm text-on-surface-variant`, and a `type="button"` secondary button (`btn-secondary h-9 px-3 text-body-sm w-fit`) that calls `onFillForm`. In `CarSearchPicker`, replace the grey `<p>` with `<NoMatchHint onFillForm={onFillForm} />` and use `NO_MATCH_ANNOUNCEMENT` in `statusAnnouncement`; delete `EMPTY_SEARCH_MESSAGE`. In `predict.tsx`, `onFillForm` does `document.getElementById('formTitle')?.scrollIntoView({ behavior: 'smooth', block: 'start' })` then `document.getElementById('fYear')?.focus({ preventScroll: true })`.
- [ ] **Step 4:** Run `npx vitest run app/components/predict app/routes`. Expected: PASS (including `no-em-dash`). In `npm run dev`, search "zzzz" and check that the hint shows and the button focuses Model year.
- [ ] **Step 5:** Commit `feat(predict): show a friendly no-match hint on Find a car (#19)`.

### Task 6: Docs, version, full verification

**Files:**
- Modify: `AGENTS.md` (intentional-changes list), `package.json`, `package-lock.json`

- [ ] **Step 1:** In AGENTS.md, change "free-entry Year/Make inputs" to "free-entry Year input and a list-only Make picker", and add a bullet: `Shared Select (app/components/Select.tsx, select-state.ts): every select box (Predict vehicle fields, Explore filters) is a tom-select style combobox with type-to-filter on long lists; no native <select> or <datalist>. Find a car shows a no-match hint (NoMatchHint.tsx) pointing to the manual form.` Add `app/components/select-state.ts` to the pure-logic list under Tests.
- [ ] **Step 2:** `npm version 2.0.7 --no-git-tag-version`. Expected: both package files are at 2.0.7.
- [ ] **Step 3:** Run `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build`. Expected: all pass.
- [ ] **Step 4:** Commit `chore: bump version to 2.0.7`.
