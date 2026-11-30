import { useEffect, useState, type KeyboardEvent } from 'react'
import { vehicleName } from '../../lib/carvet'
import { ApiError, fetchVehicleVariants, searchCars } from '../../lib/data'
import { createLatestGuard } from '../../lib/latest-guard'
import type { SearchMatch, VehicleVariant } from '../../lib/types'
import { Icon } from '../Icon'
import { formatVariantLabel } from './meta-options'
import { NO_MATCH_ANNOUNCEMENT, NoMatchHint } from './NoMatchHint'
import { nextActiveIndex, sortYearsDescending } from './picker-state'

export interface CarSearchPickerProps {
  fuelLabels: Record<string, string>
  picked: VehicleVariant | null
  onPickVariant: (variant: VehicleVariant) => void
  onClear: () => void
  /** Scrolls to the manual form and focuses its first field (no-match hint button). */
  onFillForm: () => void
}

export function CarSearchPicker({ fuelLabels, picked, onPickVariant, onClear, onFillForm }: CarSearchPickerProps) {
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<SearchMatch[]>([])
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState(false)

  const [selectedMatch, setSelectedMatch] = useState<SearchMatch | null>(null)
  const [selectedYear, setSelectedYear] = useState('')
  const [showAllYears, setShowAllYears] = useState(false)
  const [variants, setVariants] = useState<VehicleVariant[]>([])
  const [selectedVariantId, setSelectedVariantId] = useState('')
  const [loadingVariants, setLoadingVariants] = useState(false)
  const [variantError, setVariantError] = useState<string | null>(null)

  const [searchGuard] = useState(createLatestGuard)
  const [variantGuard] = useState(createLatestGuard)

  useEffect(() => {
    return () => {
      searchGuard.next()
      variantGuard.next()
    }
  }, [searchGuard, variantGuard])

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      searchGuard.next()
      // Resetting search dropdown state when the query drops below 2 chars.
      // oxlint-disable-next-line react/set-state-in-effect
      setMatches([])
      setOpen(false)
      setActiveIndex(-1)
      setSearching(false)
      setSearchError(null)
      setHasSearched(false)
      return
    }

    const id = searchGuard.next()
    setSearching(true)
    setSearchError(null)

    const timer = setTimeout(async () => {
      try {
        const res = await searchCars(trimmed)
        if (!searchGuard.isLatest(id)) return
        setMatches(res)
        setOpen(true)
        setActiveIndex(res.length > 0 ? 0 : -1)
        setHasSearched(true)
      } catch (err) {
        if (!searchGuard.isLatest(id)) return
        setMatches([])
        setOpen(false)
        setActiveIndex(-1)
        setSearchError(err instanceof ApiError ? err.message : 'Could not search vehicles right now.')
      } finally {
        if (searchGuard.isLatest(id)) setSearching(false)
      }
    }, 250)

    return () => clearTimeout(timer)
  }, [query, searchGuard])

  async function loadVariantsForYear(match: SearchMatch, year: number) {
    const id = variantGuard.next()
    setLoadingVariants(true)
    setVariantError(null)
    setVariants([])
    setSelectedVariantId('')
    try {
      const list = await fetchVehicleVariants({ make: match.make, model: match.model, year })
      if (!variantGuard.isLatest(id)) return
      setVariants(list)
      if (list.length === 1) {
        setSelectedVariantId(String(list[0].vehicleId))
        onPickVariant(list[0])
      }
    } catch (err) {
      if (!variantGuard.isLatest(id)) return
      setVariantError(err instanceof ApiError ? err.message : 'Could not load vehicle configurations.')
    } finally {
      if (variantGuard.isLatest(id)) setLoadingVariants(false)
    }
  }

  function pickMatch(match: SearchMatch) {
    searchGuard.next()
    variantGuard.next()
    setSearching(false)
    setLoadingVariants(false)
    if (picked) onClear()
    setSelectedMatch(match)
    setShowAllYears(false)
    setOpen(false)
    setActiveIndex(-1)
    setVariants([])
    setSelectedVariantId('')
    setVariantError(null)
    const yearsDesc = sortYearsDescending(match.years)
    if (yearsDesc.length === 1) {
      const onlyYear = yearsDesc[0]
      setSelectedYear(String(onlyYear))
      void loadVariantsForYear(match, onlyYear)
    } else {
      setSelectedYear('')
    }
  }

  function handleYearChange(yearStr: string) {
    setSelectedYear(yearStr)
    setVariants([])
    setSelectedVariantId('')
    setVariantError(null)
    if (!selectedMatch || !yearStr) return
    void loadVariantsForYear(selectedMatch, Number(yearStr))
  }

  function handleVariantChange(idStr: string) {
    setSelectedVariantId(idStr)
    const hit = variants.find((v) => String(v.vehicleId) === idStr)
    if (hit) onPickVariant(hit)
  }

  function handleClear() {
    searchGuard.next()
    variantGuard.next()
    setQuery('')
    setMatches([])
    setOpen(false)
    setActiveIndex(-1)
    setHasSearched(false)
    setSearchError(null)
    setSelectedMatch(null)
    setSelectedYear('')
    setShowAllYears(false)
    setVariants([])
    setSelectedVariantId('')
    setVariantError(null)
    onClear()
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
      pickMatch(matches[activeIndex])
    }
  }

  const yearsDesc = selectedMatch ? sortYearsDescending(selectedMatch.years) : []
  const MAX_VISIBLE_YEARS = 8
  const visibleYears = showAllYears ? yearsDesc : yearsDesc.slice(0, MAX_VISIBLE_YEARS)
  const hiddenYearCount = Math.max(0, yearsDesc.length - visibleYears.length)
  const multipleClasses = new Set(variants.map((v) => v.cls)).size > 1
  const activeOptionId = open && activeIndex >= 0 ? `carSearchOption-${activeIndex}` : undefined

  const statusAnnouncement = searching
    ? 'Searching vehicles…'
    : searchError
      ? searchError
      : hasSearched && matches.length === 0
        ? NO_MATCH_ANNOUNCEMENT
        : open && matches.length > 0
          ? `${matches.length} ${matches.length === 1 ? 'match' : 'matches'} found. Use arrow keys to choose.`
          : ''

  return (
    <section className="card flex flex-col gap-space-md" aria-labelledby="pickerTitle">
      <div className="flex items-center justify-between gap-2">
        <h2 id="pickerTitle" className="font-headline-sm text-headline-sm flex items-center gap-2">
          <Icon name="car" className="text-primary" /> Find a car
        </h2>
        {(picked || selectedMatch || query) && (
          <button
            type="button"
            className="font-label-md text-label-md text-tertiary hover:text-on-surface flex items-center gap-1"
            onClick={handleClear}
          >
            <Icon name="x" /> Clear
          </button>
        )}
      </div>

      <div className="flex flex-col gap-1.5 relative">
        <label htmlFor="carSearch" className="font-label-md text-label-md">
          Search by make or model
        </label>
        <input
          id="carSearch"
          type="text"
          role="combobox"
          aria-expanded={open && matches.length > 0}
          aria-controls="carSearchList"
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder="Search make or model, e.g. rav4"
          className="field"
          value={query}
          onChange={(e) => {
            variantGuard.next()
            setLoadingVariants(false)
            setQuery(e.target.value)
            setSelectedMatch(null)
            setSelectedYear('')
            setVariants([])
            setSelectedVariantId('')
            setVariantError(null)
          }}
          onFocus={() => {
            if (matches.length > 0 && !selectedMatch) setOpen(true)
          }}
          onKeyDown={handleKeyDown}
        />

        {open && matches.length > 0 && (
          <ul
            id="carSearchList"
            role="listbox"
            aria-label="Matching vehicles"
            className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-sm divide-y divide-slate-100"
          >
            {matches.map((m, idx) => {
              const isActive = idx === activeIndex
              const minY = Math.min(...m.years)
              const maxY = Math.max(...m.years)
              const yearSpan = minY === maxY ? String(minY) : `${minY}–${maxY}`
              return (
                <li
                  key={`${m.make}::${m.model}`}
                  id={`carSearchOption-${idx}`}
                  role="option"
                  aria-selected={isActive}
                  className={`px-3 py-2 cursor-pointer flex items-center justify-between gap-2 font-body-sm text-body-sm ${
                    isActive ? 'bg-surface-container text-on-surface' : 'hover:bg-surface-container-low text-on-surface'
                  }`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    pickMatch(m)
                  }}
                >
                  <span className="font-title text-body-md">
                    {m.make} {m.model}
                  </span>
                  <span className="font-code text-code text-tertiary">{yearSpan}</span>
                </li>
              )
            })}
          </ul>
        )}

        <p className="sr-only" role="status" aria-live="polite">
          {statusAnnouncement}
        </p>

        {searchError && (
          <p className="font-body-sm text-body-sm text-error" role="alert">
            {searchError}
          </p>
        )}

        {!searching && !searchError && hasSearched && matches.length === 0 && (
          <NoMatchHint onFillForm={onFillForm} />
        )}
      </div>

      {selectedMatch && (
        <div className="flex flex-col gap-3 rounded-lg bg-surface-container-low p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-title text-body-md text-on-surface">
              {selectedMatch.make} {selectedMatch.model}
            </span>
          </div>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="font-label-md text-label-md mb-1.5">Year</legend>
            <div id="pickerYear" className="flex flex-wrap gap-1.5">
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
                    onClick={() => handleYearChange(yearStr)}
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

          {loadingVariants && (
            <p className="font-body-sm text-body-sm text-tertiary">Loading configurations…</p>
          )}

          {variantError && (
            <p className="font-body-sm text-body-sm text-error" role="alert">
              {variantError}
            </p>
          )}

          {!loadingVariants && !variantError && selectedYear && variants.length === 0 && (
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              No configurations listed for that year.
            </p>
          )}

          {!loadingVariants && variants.length > 1 && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="font-label-md text-label-md mb-1.5">Version</legend>
              <div id="pickerVariant" className="flex flex-col gap-1.5">
                {variants.map((v) => {
                  const idStr = String(v.vehicleId)
                  const active = selectedVariantId === idStr
                  return (
                    <button
                      key={v.vehicleId}
                      type="button"
                      aria-pressed={active}
                      className={`w-full text-left px-3 py-2 rounded-lg border font-body-sm text-body-sm transition-colors ${
                        active
                          ? 'bg-primary-container border-primary-container text-on-primary'
                          : 'bg-white border-slate-200 text-on-surface hover:bg-surface-container'
                      }`}
                      onClick={() => handleVariantChange(idStr)}
                    >
                      {formatVariantLabel(v, fuelLabels, multipleClasses)}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          )}
        </div>
      )}

      {picked && (
        <div className="flex items-center gap-2 rounded-lg bg-surface-container px-3 py-1.5 w-fit">
          <Icon name="circle-check" className="text-primary" />
          <p className="font-label-md text-label-md text-on-surface">
            Linked: <span className="font-semibold">{vehicleName(picked)}</span>
          </p>
        </div>
      )}
    </section>
  )
}
