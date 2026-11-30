# Fuel price per grade (issue #20), release 2.0.8

## Intent

Compare uses one fuel price ($1.65/L) for every car, so premium, diesel and E85 cars show the wrong running cost and the comparison is skewed. Each car's cost should use the price of its own fuel grade. Annual distance stays shared.

## Goals

- Compare: one price input per fuel grade **present among the compared cars**, applied to every car on that grade.
- Predict: the single price input defaults to the selected fuel's price.
- Frontend only. No API or Worker changes.

## Non-goals

- Live or regional prices (would need a backend or outside data source).
- Octane detail (89/91/93). NRCan only has Regular (X) and Premium (Z).
- A per-car price override.
- Home: the "at $1.65/L" card stays as it is.

## Approaches

1. **Show only the grades in the comparison (picked).** Inputs appear and disappear as cars are added or removed, and each grade keeps its typed value. Least clutter, and every input on screen matters.
2. Always show all four grade inputs. Simpler, but most inputs do nothing most of the time.
3. One price plus fixed markups per grade. One input, but users can't enter the price they actually pay.

Per grade was chosen over per car (the issue author's preference) because it means fewer inputs and two cars on the same fuel can't end up with different prices.

## Design

- **`app/lib/fuel-prices.ts`** (pure, unit-tested):
  - `DEFAULT_FUEL_PRICES: Record<FuelCode, number>`: X 1.65, Z 1.95, D 2.00, E 1.40, N 1.65 (N is not in the dataset; included only to make the type complete, my call).
  - `gradesInCompare(fuels: FuelCode[]): FuelCode[]`: unique grades in a fixed order (X, Z, D, E, N); an empty list gives `['X']`.
  - Price strings are formatted the same way the inputs show them (`'1.65'`).
- **Compare** (`app/routes/compare.tsx`): replace `price` state with `prices: Record<FuelCode, string>`, seeded from the defaults. `CarPicker` renders one "<Fuel label> (CAD / litre)" input per `gradesInCompare(selected)` next to Annual distance. `CarCards`, `CompareResults` and `Verdict` get the price map and use each car's own `fuel` in `annualCost`.
- **Verdict "cost gap" chip:** its tooltip now says the gap uses each car's fuel price.
- **Predict** (`app/routes/predict.tsx`): the price follows `DEFAULT_FUEL_PRICES[fuel]` whenever the fuel changes, until the user edits the price. A price from the URL hash counts as a user edit.
- **Footnote** on Compare: prices are editable estimates, not live prices.
- UI prose has no em-dashes. Numbers use `en-CA`.
- **Release:** bump `package.json` to 2.0.8 and add a line to the AGENTS.md "Mockup & UX evolution" list.

## Tests

- `fuel-prices.test.ts`: defaults, grade order, deduplication, empty fallback.
- Compare route `renderToString`: with no cars, a single Regular price input at 1.65.
- Per-grade cost: a Z car uses the Z price and an X car uses the X price (pure helper or component test).
- Predict: the default follows the fuel, and an edited or hash-supplied price is not overwritten.

## Left to the builder

- Exact input layout and wrapping on narrow screens (follow the existing two-column grid).
- Whether the price map is passed as a map or as a `priceFor(fuel)` function.
- `compareDeltas` and `cumulative` in `carvet.ts` have no callers outside tests; leave them unchanged.
