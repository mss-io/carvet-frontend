import { useEffect, useState } from 'react'
import { CarCards, type CompareVehicle } from '../components/compare/CarCards'
import { CarPicker } from '../components/compare/CarPicker'
import { buildCompareCatalog, searchCompareCatalog, type CompareModelGroup } from '../components/compare/compare-search'
import { CompareResults } from '../components/compare/CompareResults'
import { Icon } from '../components/Icon'
import { hashParam, toNumber } from '../lib/carvet'
import { compareAddState } from '../lib/compare-state'
import { loadCars } from '../lib/data'
import { defaultFuelPriceInputs, gradesInCompare, type FuelPriceInputs } from '../lib/fuel-prices'
import type { FuelCode } from '../lib/types'
import { pageMeta } from '../lib/seo'
import type { Route } from './+types/compare'

export function meta(_args: Route.MetaArgs) {
  return pageMeta({ page: 'Compare', path: '/compare' })
}

function parseAddedVehicle(hash: string): CompareVehicle | null {
  const raw = hashParam(hash, 'add')
  if (!raw) return null
  const p = new URLSearchParams(raw)
  const year = Number(p.get('year'))
  const engine = Number(p.get('engine'))
  const cyl = Number(p.get('cyl'))
  const comb = Number(p.get('comb'))
  const co2 = Number(p.get('co2'))
  const make = p.get('make') ?? ''
  const model = p.get('model') ?? ''
  const cls = p.get('cls') ?? ''
  const trans = p.get('trans') ?? ''
  const fuel = (p.get('fuel') ?? 'X') as FuelCode
  if (!make || !cls || !Number.isFinite(year) || !Number.isFinite(comb) || !Number.isFinite(co2)) {
    return null
  }
  return {
    year,
    make,
    model: model || cls,
    cls,
    engine: Number.isFinite(engine) ? engine : 0,
    cyl: Number.isFinite(cyl) ? cyl : 4,
    trans,
    fuel,
    city: comb,
    hwy: comb,
    comb,
    co2,
    predicted: p.get('predicted') === '1',
  }
}

export default function Compare() {
  const [catalog, setCatalog] = useState<CompareModelGroup[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [selectedGroup, setSelectedGroup] = useState<CompareModelGroup | null>(null)
  const [selectedYear, setSelectedYear] = useState('')
  const [selectedVariantIndex, setSelectedVariantIndex] = useState('')
  const [selected, setSelected] = useState<CompareVehicle[]>([])
  const [km, setKm] = useState('20000')
  const [prices, setPrices] = useState<FuelPriceInputs>(defaultFuelPriceInputs)

  useEffect(() => {
    const added = parseAddedVehicle(location.hash)
    // Apply #add=... from Predict only after mount so hydration matches prerendered HTML.
    // oxlint-disable-next-line react/set-state-in-effect
    if (added) setSelected((prev) => (prev.length ? prev : [added]))

    let cancelled = false
    loadCars().then(
      (cars) => {
        if (!cancelled) setCatalog(buildCompareCatalog(cars))
      },
      (err) => {
        console.error('Failed to load cars', err)
        if (!cancelled) setFailed(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  const variantRecs = selectedGroup && selectedYear ? (selectedGroup.byYear.get(Number(selectedYear)) ?? []) : []
  const current = selectedVariantIndex === '' ? null : (variantRecs[Number(selectedVariantIndex)] ?? null)
  const addState = compareAddState(selected, current)

  function handleSelectGroup(group: CompareModelGroup | null) {
    setSelectedGroup(group)
    if (!group || group.years.length === 0) {
      setSelectedYear('')
      setSelectedVariantIndex('')
      return
    }
    // Default to the latest year and first version so adding takes fewer clicks.
    const latestYear = group.years[0]
    setSelectedYear(String(latestYear))
    const recs = group.byYear.get(latestYear) ?? []
    setSelectedVariantIndex(recs.length > 0 ? '0' : '')
  }

  function handleSelectYear(yearStr: string) {
    setSelectedYear(yearStr)
    const recs = selectedGroup && yearStr ? (selectedGroup.byYear.get(Number(yearStr)) ?? []) : []
    setSelectedVariantIndex(recs.length > 0 ? '0' : '')
  }

  function handleClear() {
    setSelectedGroup(null)
    setSelectedYear('')
    setSelectedVariantIndex('')
  }

  function add() {
    if (!current || addState.disabled) return
    setSelected([...selected, current])
    handleClear()
  }

  function handleQuickStart() {
    if (!catalog) return
    const g63 = searchCompareCatalog(catalog, 'mercedes-benz amg g 63 4x4 squared suv', 1)[0]
    const chiron = searchCompareCatalog(catalog, 'bugatti chiron super sport', 1)[0]
    const picks: CompareVehicle[] = []
    for (const group of [g63, chiron]) {
      if (!group) continue
      const first = group.byYear.get(group.years[0])?.[0]
      if (first) picks.push(first)
    }
    if (picks.length) setSelected(picks)
  }

  const kmNum = toNumber(km)

  const cardsGridClass =
    selected.length <= 1
      ? 'grid grid-cols-1 gap-space-md'
      : selected.length === 2
        ? 'grid grid-cols-1 sm:grid-cols-2 gap-space-md'
        : selected.length === 3
          ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-space-md'
          : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md'

  return (
    <>
      <section className="flex flex-col gap-2">
        <span className="chip bg-surface-container-low text-primary w-fit font-code uppercase">Compare</span>
        <h1 className="text-headline-xl-mobile md:font-headline-xl md:text-headline-xl">Compare cars side by side</h1>
        <p className="font-body-lg text-body-lg text-on-surface-variant max-w-2xl">
          Add 2 to 4 cars below to see which one is greener and cheaper to run.
        </p>
      </section>

      <CarPicker
        status={failed ? 'error' : catalog ? 'ready' : 'loading'}
        catalog={catalog ?? []}
        selectedGroup={selectedGroup}
        selectedYear={selectedYear}
        variants={variantRecs}
        selectedVariantIndex={selectedVariantIndex}
        addDisabled={addState.disabled}
        addNote={addState.note}
        km={km}
        grades={gradesInCompare(selected.map((r) => r.fuel))}
        prices={prices}
        onSelectGroup={handleSelectGroup}
        onSelectYear={handleSelectYear}
        onSelectVariant={setSelectedVariantIndex}
        onClear={handleClear}
        onAdd={add}
        onKm={setKm}
        onPrice={(fuel, v) => setPrices({ ...prices, [fuel]: v })}
      />

      <section id="cards" className={cardsGridClass}>
        <CarCards
          selected={selected}
          km={kmNum}
          prices={prices}
          readyForQuickStart={Boolean(catalog && catalog.length > 0)}
          onRemove={(i) => setSelected(selected.filter((_, j) => j !== i))}
          onQuickStart={handleQuickStart}
        />
      </section>

      {selected.length > 0 && <CompareResults selected={selected} km={kmNum} prices={prices} />}

      <section className="rounded-xl bg-surface-container-low p-space-lg flex gap-3 font-body-sm text-body-sm text-on-surface-variant">
        <Icon name="info" className="text-xl text-primary" />
        <p>
          Official figures come from Natural Resources Canada fuel-consumption data (Open Government Licence – Canada).
          Real-world results vary with driving style, load, weather and maintenance. Fuel prices are editable estimates,
          not live pump prices.
        </p>
      </section>
    </>
  )
}
