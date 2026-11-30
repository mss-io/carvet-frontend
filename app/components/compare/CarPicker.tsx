import { useState, type KeyboardEvent } from 'react'
import type { FuelPriceInputs } from '../../lib/fuel-prices'
import type { FuelCode, VehicleRecord } from '../../lib/types'
import { fuelLabel, transLabel } from '../../lib/vehicle-labels'
import { Icon } from '../Icon'
import { nextActiveIndex } from '../predict/picker-state'
import { searchCompareCatalog, type CompareModelGroup } from './compare-search'

const MAX_VISIBLE_YEARS = 8

export function CarPicker({
  status,
  catalog,
  selectedGroup,
  selectedYear,
  variants,
  selectedVariantIndex,
  addDisabled,
  addNote,
  km,
  grades,
  prices,
  onSelectGroup,
  onSelectYear,
  onSelectVariant,
  onClear,
  onAdd,
  onKm,
  onPrice,
}: {
  status: 'loading' | 'ready' | 'error'
  catalog: CompareModelGroup[]
  selectedGroup: CompareModelGroup | null
  selectedYear: string
  variants: VehicleRecord[]
  selectedVariantIndex: string
  addDisabled: boolean
  addNote: string | null
  km: string
  grades: FuelCode[]
  prices: FuelPriceInputs
  onSelectGroup: (group: CompareModelGroup | null) => void
  onSelectYear: (year: string) => void
  onSelectVariant: (index: string) => void
  onClear: () => void
  onAdd: () => void
  onKm: (v: string) => void
  onPrice: (fuel: FuelCode, v: string) => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [showAllYears, setShowAllYears] = useState(false)

  const locked = status !== 'ready'
  const trimmed = query.trim()
  const matches = !locked && trimmed.length >= 2 ? searchCompareCatalog(catalog, trimmed) : []

  function pickGroup(group: CompareModelGroup) {
    setOpen(false)
    setActiveIndex(-1)
    setShowAllYears(false)
    onSelectGroup(group)
  }

  function handleClear() {
    setQuery('')
    setOpen(false)
    setActiveIndex(-1)
    setShowAllYears(false)
    onClear()
  }

  function handleAdd() {
    onAdd()
    setQuery('')
    setOpen(false)
    setActiveIndex(-1)
    setShowAllYears(false)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault()
        setOpen(false)
        setActiveIndex(-1)
      }
      return
    }
    if (!open || matches.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => nextActiveIndex(prev, 1, matches.length))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => nextActiveIndex(prev, -1, matches.length))
    } else if (e.key === 'Enter' && activeIndex >= 0 && activeIndex < matches.length) {
      e.preventDefault()
      pickGroup(matches[activeIndex])
    }
  }

  const yearsDesc = selectedGroup ? selectedGroup.years : []
  const visibleYears = showAllYears ? yearsDesc : yearsDesc.slice(0, MAX_VISIBLE_YEARS)
  const hiddenYearCount = Math.max(0, yearsDesc.length - visibleYears.length)
  const activeOptionId = open && activeIndex >= 0 ? `compareSearchOption-${activeIndex}` : undefined

  return (
    <section className="card flex flex-col gap-space-md" aria-labelledby="comparePickerTitle">
      <div className="flex items-center justify-between gap-2">
        <h2 id="comparePickerTitle" className="font-headline-sm text-headline-sm flex items-center gap-2">
          <Icon name="car" className="text-primary" /> Add a car
        </h2>
        {(selectedGroup || query) && (
          <button
            type="button"
            className="font-label-md text-label-md text-tertiary hover:text-on-surface flex items-center gap-1"
            onClick={handleClear}
          >
            <Icon name="x" /> Clear
          </button>
        )}
      </div>

      {status === 'error' && (
        <p className="font-body-sm text-body-sm text-error" role="alert">
          Couldn’t load the car list. Please reload the page.
        </p>
      )}

      <div className="flex flex-col gap-1.5 relative">
        <label htmlFor="compareSearch" className="font-label-md text-label-md">
          Search by make or model
        </label>
        <input
          id="compareSearch"
          type="text"
          role="combobox"
          aria-expanded={open && matches.length > 0}
          aria-controls="compareSearchList"
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          autoComplete="off"
          disabled={locked}
          placeholder={status === 'loading' ? 'Loading cars…' : 'Search make or model, e.g. rav4'}
          className="field"
          value={query}
          onChange={(e) => {
            const val = e.target.value
            setQuery(val)
            setOpen(val.trim().length >= 2)
            setActiveIndex(0)
            if (selectedGroup) onSelectGroup(null)
          }}
          onFocus={() => {
            if (matches.length > 0 && !selectedGroup) setOpen(true)
          }}
          onKeyDown={handleKeyDown}
        />

        {open && matches.length > 0 && (
          <ul
            id="compareSearchList"
            role="listbox"
            aria-label="Matching vehicles"
            className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-sm divide-y divide-slate-100"
          >
            {matches.map((g, idx) => {
              const isActive = idx === activeIndex
              const minY = g.years[g.years.length - 1]
              const maxY = g.years[0]
              const yearSpan = minY === maxY ? String(minY) : `${minY}–${maxY}`
              return (
                <li
                  key={g.key}
                  id={`compareSearchOption-${idx}`}
                  role="option"
                  aria-selected={isActive}
                  className={`px-3 py-2 cursor-pointer flex items-center justify-between gap-2 font-body-sm text-body-sm ${
                    isActive ? 'bg-surface-container text-on-surface' : 'hover:bg-surface-container-low text-on-surface'
                  }`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    pickGroup(g)
                  }}
                >
                  <span className="font-title text-body-md">
                    {g.make} {g.model}
                  </span>
                  <span className="font-code text-code text-tertiary">{yearSpan}</span>
                </li>
              )
            })}
          </ul>
        )}

        <p className="sr-only" role="status" aria-live="polite">
          {!locked && trimmed.length >= 2 && matches.length === 0
            ? 'No car found. Try another spelling.'
            : open && matches.length > 0
              ? `${matches.length} ${matches.length === 1 ? 'match' : 'matches'} found.`
              : ''}
        </p>

        {!locked && trimmed.length >= 2 && matches.length === 0 && !selectedGroup && (
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            No car found. Try another spelling.
          </p>
        )}
      </div>

      {selectedGroup && (
        <div className="flex flex-col gap-3 rounded-lg bg-surface-container-low p-3">
          <span className="font-title text-body-md text-on-surface">
            {selectedGroup.make} {selectedGroup.model}
          </span>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="font-label-md text-label-md mb-1.5">Year</legend>
            <div id="pYear" className="flex flex-wrap gap-1.5">
              {visibleYears.map((y) => {
                const yearStr = String(y)
                const active = selectedYear === yearStr
                return (
                  <button
                    key={y}
                    type="button"
                    aria-pressed={active}
                    className={`px-2.5 h-8 rounded-lg border font-code text-code transition-colors ${
                      active
                        ? 'bg-primary-container border-primary-container text-on-primary'
                        : 'bg-white border-slate-200 text-on-surface hover:bg-surface-container'
                    }`}
                    onClick={() => onSelectYear(yearStr)}
                  >
                    {y}
                  </button>
                )
              })}
              {hiddenYearCount > 0 && (
                <button
                  type="button"
                  className="px-2.5 h-8 rounded-lg border border-dashed border-slate-300 bg-white hover:bg-surface-container font-label-sm text-label-sm text-tertiary"
                  onClick={() => setShowAllYears(true)}
                >
                  {`+${hiddenYearCount} older`}
                </button>
              )}
            </div>
          </fieldset>

          {variants.length > 1 && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="font-label-md text-label-md mb-1.5">Version</legend>
              <div id="pVariant" className="flex flex-col gap-1.5">
                {variants.map((r, i) => {
                  const idxStr = String(i)
                  const active = selectedVariantIndex === idxStr
                  return (
                    <button
                      key={`${r.engine}-${r.cyl}-${r.trans}-${r.fuel}-${i}`}
                      type="button"
                      aria-pressed={active}
                      className={`w-full text-left px-3 py-2 rounded-lg border font-body-sm text-body-sm transition-colors ${
                        active
                          ? 'bg-primary-container border-primary-container text-on-primary'
                          : 'bg-white border-slate-200 text-on-surface hover:bg-surface-container'
                      }`}
                      onClick={() => onSelectVariant(idxStr)}
                    >
                      {`${r.engine.toFixed(1)} L · ${r.cyl} cyl · ${transLabel(r.trans)} · ${fuelLabel(r.fuel)}`}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          )}
        </div>
      )}

      <button
        id="addBtn"
        type="button"
        className="btn-primary w-full"
        disabled={addDisabled}
        style={addDisabled ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
        onClick={handleAdd}
      >
        <Icon name="git-compare" /> Add this car
      </button>

      {addNote && (
        <p id="maxNote" className="font-body-sm text-body-sm text-tertiary">
          {addNote}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
        <label className="flex flex-col gap-1 font-label-md text-label-md">
          Annual distance (km)
          <input
            id="cmpKm"
            type="number"
            min="0"
            step="500"
            className="field font-code"
            value={km}
            onChange={(e) => onKm(e.target.value)}
          />
        </label>
        {grades.map((g) => (
          <label key={g} className="flex flex-col gap-1 font-label-md text-label-md">
            {`${fuelLabel(g)} price (CAD / litre)`}
            <input
              id={`cmpPrice-${g}`}
              type="number"
              min="0"
              step="0.01"
              className="field font-code"
              value={prices[g]}
              onChange={(e) => onPrice(g, e.target.value)}
            />
          </label>
        ))}
      </div>
    </section>
  )
}
