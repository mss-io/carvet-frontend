# Select dropdowns redesign and search no-match hint (issues #18, #19), design

Release: patch 2.0.7. Covers two issues: #18 (select boxes) and #19 (no-match hint on Find a car), described in the last section.

## Intent

Issue #18: the select boxes on Predict "look weird", and Make in particular is wrong. It is a free-text input backed by a browser `<datalist>`, so it has no chevron and its suggestion popup looks different in every browser. The native `<select>`s (Class, Cylinders, Transmission, Fuel) add their own padding and arrow on top of `.field`, so their text sits further in than in the Year and Engine inputs. The user wants every select box on the site to look and behave like tom-select: a clean control with a chevron, a styled dropdown panel, and type-to-filter.

## Goals

- One shared, accessible `Select` component used by every select box on the site:
  - Predict `VehicleForm`: Make, Vehicle class, Cylinders, Transmission, Fuel type.
  - Explore `ExploreFilters`: Fuel type, Vehicle class (and any other `<select>` found there).
- A tom-select style look: same height, border, radius, font and left text inset as `.field` inputs, a chevron icon on the right that flips when the panel is open, the focus ring from `.field:focus`, and a floating panel with hover/active highlight, a check mark on the selected option, and a muted "No matches" row.
- Type to filter, built into the control (tom-select single-select style: the control itself becomes a text box while open). Filtering is a case-insensitive substring match on the label.
- Make becomes pick-from-list only. Free entry goes away.

## Non-goals

- No multi-select or tags, no remote or async options, no option groups.
- No change to how the **Find a car** search picker (`CarSearchPicker`) searches or picks, beyond the #19 no-match hint below, and no change to the year range slider.
- No new dependencies (no tom-select, Downshift, Headless UI).

## Anti-goals

- No regression in keyboard or screen-reader use compared with a native select.
- No hydration mismatch, and no `window`/`document` access during render.
- No hex colours in JSX. Theme tokens only.

## Approaches

- **A. Own React `Select` component (picked).** Written like the existing `CarSearchPicker`: ARIA combobox plus listbox, pure state helpers unit-tested, Tailwind tokens. No dependency, and it fits React control and prerendering.
- B. tom-select. It manipulates the DOM directly, outside React, so syncing it with controlled form state and hydrating the prerendered page is fragile. It also ships its own CSS that would need overriding. Rejected.
- C. A headless library such as Downshift. Workable, but it adds a dependency for a pattern the codebase already implements. Rejected.

The user picked A and asked for every select box to share it.

## Behaviour

Closed control (button-like, `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`):

```
┌──────────────────────────────────────┐
│ Toyota                             ⌄ │
└──────────────────────────────────────┘
```

Open, with search (Make):

```
┌──────────────────────────────────────┐
│ toy▏                               ⌃ │   ← control turns into a text box
├──────────────────────────────────────┤
│ Toyota                             ✓ │   ← active row highlighted
│                                      │
└──────────────────────────────────────┘
  (no hits → "No matches")
```

- Open with click, Enter, Space (when not searchable), Alt+ArrowDown or ArrowDown/Up. While open: ArrowUp/Down move the active row (wrapping, skipping nothing), Home/End jump, Enter picks, Escape closes and restores the previous value, Tab picks nothing and closes. Typing filters when searchable; when not searchable, typing a letter jumps to the first option starting with it (native-select parity).
- Clicking outside closes it. Picking an option closes it and returns focus to the control.
- The panel opens below the control and is clamped to the viewport (flip above when there is not enough room below), max height about 16rem with scroll, and the active row scrolls into view.
- The search box is turned on by a prop: on for Make (56), Vehicle class (17), Transmission (30) and Explore's class filter; off for Cylinders (9) and Fuel (5). The builder may tune this, but the threshold is "long enough that scrolling hurts".
- `disabled`, `aria-invalid` and `aria-describedby` work as they do today, so the existing error border and `FieldErrorBlock` wiring keeps working. `<label htmlFor>` must still point at the control.
- Options keep their current labels, including "(few examples)" for low-data values, `font-code` for Cylinders, and the code-in-brackets labels for Transmission and Fuel.
- Render-safe: the closed control renders identically on prerender and on the client. The panel and any measuring happen only after interaction.

## Make specifics

- Make becomes a `Select` with search on, options from `options.makes`, and no empty default unless the current value is empty. Placeholder "Choose a make".
- Remove the `<datalist>` and the free-entry path.
- Incoming values from the `#make=` hash, the Compare link, the **Find a car** picker, or an API hint: use the matching list value, ignoring case and surrounding spaces (`preferListMake()`). If there is no match, keep the raw value (revised after code review): the control shows it as-is, and validation shows "Unknown make 'X'" with a "Use <hint>" button for close typos. This keeps the one-click typo fix and does not lose a make the live API knows but the fallback list lacks. An empty make shows "Choose a make from the list."
- Keep the "Few training examples for this make." note.
- Keep `FieldErrorBlock` for Make so API 422 errors still show. The "Use <hint>" button may still appear if the API sends a hint. Applying it goes through the same normalizer.
- Update AGENTS.md's intentional-changes list: Make is no longer free entry, and all select boxes use the shared `Select`.

## Constraints

- AGENTS.md conventions: theme tokens, `en-CA`, no `useMemo`/`useCallback`, React Router v8, no CDN, pure logic in tested modules (state helpers go in something like `app/components/select-state.ts` with `select-state.test.ts`).
- Tests use `renderToString` in a node environment, so interaction logic must live in pure helpers: filtering, active-index movement, type-ahead, and the value normalizer. Add a render test that the closed control shows the selected label, the ARIA attributes, and the error wiring.
- Full verification: `npm run lint && npm run typecheck && npm test && npm run build && npm run check:build`.
- Bump the version to 2.0.7 in `package.json` and `package-lock.json`, as in earlier patch releases.

## Issue #19: no-match hint on Find a car

Problem: **Find a car** only searches cars in the NRCan dataset. When nothing matches, `CarSearchPicker` shows one small grey line ("No car found. Try another spelling or fill in the form below."). A non-technical user may think the tool is broken, when the manual form is the main way to predict untested cars.

Change, in `CarSearchPicker` only (the Compare `CarPicker` keeps its message, since Compare needs a car from the data):

```
┌ ⓘ ─────────────────────────────────────────────┐
│ No match in our data.                            │
│ That's fine. Fill in the specs in Your vehicle   │
│ and click Predict for an estimate, even for      │
│ cars that were never tested.                     │
│ [ Fill in Your vehicle ]                         │
└──────────────────────────────────────────────────┘
```

- Show it in the same case as today: not searching, no search error, a search has run, and zero matches.
- Styled as a soft info box (info icon, `bg-surface-container-low` or a similar token, rounded, body-sm), with the first line bold.
- Copy: "**No match in our data.** That's fine. Fill in the specs in **Your vehicle** and click **Predict** for an estimate, even for cars that were never tested." The repo test forbids em-dashes in UI prose, so the issue's suggested em-dash becomes a full stop.
- A small secondary button, "Fill in Your vehicle", scrolls the form into view and focuses the first field (Model year). This is my call: it turns the hint into a direct path. It runs only in the click handler, so it is render-safe.
- The screen-reader status line announces the same hint as plain text (one constant, so the visible and announced text cannot drift).
- Test: a render test (or pure view helper) shows the hint for an empty result and not otherwise, and the copy contains no em-dash.

## Left to the builder

- File location and name of the component (suggest `app/components/Select.tsx`), and whether the panel is rendered inline (absolute) or in a portal. Inline is preferred if clamping works.
- Exact styles for the chevron, check mark and panel shadow, matching existing card and tooltip tokens.
- The exact searchable threshold if a list's size differs from the counts above.
