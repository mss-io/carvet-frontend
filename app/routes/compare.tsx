import { useEffect, useState } from 'react'
import { CarCards } from '../components/compare/CarCards'
import { CarPicker } from '../components/compare/CarPicker'
import { buildCompareCatalog, type CompareModelGroup } from '../components/compare/compare-search'
import { CompareResults } from '../components/compare/CompareResults'
import { Icon } from '../components/Icon'
import { toNumber } from '../lib/carvet'
import { compareAddState } from '../lib/compare-state'
import { loadCars } from '../lib/data'
import type { VehicleRecord } from '../lib/types'
import type { Route } from './+types/compare'

export function meta(_args: Route.MetaArgs) {
  return [
    { title: 'CarVet · Compare' },
    {
      name: 'description',
      content:
        'CarVet — predicting vehicle CO₂ emissions and fuel consumption from specifications, by Team Moneyball.',
    },
  ]
}

export default function Compare() {
  const [catalog, setCatalog] = useState<CompareModelGroup[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [selectedGroup, setSelectedGroup] = useState<CompareModelGroup | null>(null)
  const [selectedYear, setSelectedYear] = useState('')
  const [selectedVariantIndex, setSelectedVariantIndex] = useState('')
  const [selected, setSelected] = useState<VehicleRecord[]>([])
  const [km, setKm] = useState('20000')
  const [price, setPrice] = useState('1.65')

  useEffect(() => {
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
    if (!group) {
      setSelectedYear('')
      setSelectedVariantIndex('')
      return
    }
    if (group.years.length === 1) {
      const onlyYear = group.years[0]
      setSelectedYear(String(onlyYear))
      const recs = group.byYear.get(onlyYear) ?? []
      setSelectedVariantIndex(recs.length === 1 ? '0' : '')
    } else {
      setSelectedYear('')
      setSelectedVariantIndex('')
    }
  }

  function handleSelectYear(yearStr: string) {
    setSelectedYear(yearStr)
    const recs = selectedGroup && yearStr ? (selectedGroup.byYear.get(Number(yearStr)) ?? []) : []
    setSelectedVariantIndex(recs.length === 1 ? '0' : '')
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

  const kmNum = toNumber(km)
  const priceNum = toNumber(price)

  return (
    <>
      <section className="flex flex-col gap-2">
        <span className="chip bg-secondary-container text-on-secondary-container w-fit font-code uppercase">Compare</span>
        <h1 className="text-display-mobile md:font-display md:text-display">Compare cars side by side</h1>
        <p className="font-body-lg text-body-lg text-on-surface-variant max-w-2xl">
          Add 2 to 4 cars below and see which one is greener and cheaper to run.
        </p>
        <span className="estimate-note">
          <Icon name="shield-check" /> Based on official NRCan data
        </span>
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
        price={price}
        onSelectGroup={handleSelectGroup}
        onSelectYear={handleSelectYear}
        onSelectVariant={setSelectedVariantIndex}
        onClear={handleClear}
        onAdd={add}
        onKm={setKm}
        onPrice={setPrice}
      />

      <section id="cards" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md">
        <CarCards
          selected={selected}
          km={kmNum}
          price={priceNum}
          onRemove={(i) => setSelected(selected.filter((_, j) => j !== i))}
        />
      </section>

      {selected.length > 0 && <CompareResults selected={selected} km={kmNum} price={priceNum} />}

      <section className="rounded-xl bg-surface-container-low p-space-lg flex gap-3 font-body-sm text-body-sm text-on-surface-variant">
        <Icon name="info" className="text-xl text-primary" />
        <p>
          Figures come from Natural Resources Canada fuel-consumption data and are for comparison only; real-world results vary
          with driving style, load, weather and maintenance.
        </p>
      </section>
    </>
  )
}
