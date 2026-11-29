import { Link } from 'react-router'
import { Icon } from '../Icon'
import { EXPLORE_FUEL_LABELS } from './explore-view'

export function ExploreFilters({
  fuel,
  vehicleClass,
  classes,
  resultsSummary,
  activeFilterSummary,
  status,
  onFuel,
  onClass,
  onReset,
}: {
  fuel: string
  vehicleClass: string
  classes: string[]
  resultsSummary: string
  activeFilterSummary: string
  status: string
  onFuel: (fuel: string) => void
  onClass: (vehicleClass: string) => void
  onReset: () => void
}) {
  const hasFilter = fuel !== 'all' || vehicleClass !== 'all'
  const predictParams = new URLSearchParams()
  if (fuel !== 'all') predictParams.set('fuel', fuel)
  if (vehicleClass !== 'all') predictParams.set('cls', vehicleClass)
  const predictHref = `/predict${predictParams.toString() ? `#${predictParams.toString()}` : ''}`

  return (
    <section className="card flex flex-col gap-space-md" aria-label="Filters">
      <div className="flex flex-col md:flex-row md:items-end gap-space-md">
        <p className="flex items-center gap-2 font-label-md text-label-md" style={{ lineHeight: '40px' }}>
          <Icon name="sliders-horizontal" className="text-primary" /> Filters
        </p>
        <label className="flex-1 flex flex-col gap-1 font-label-sm text-label-sm text-on-surface-variant">
          Fuel type
          <select className="field" aria-label="Filter by fuel type" value={fuel} onChange={(e) => onFuel(e.target.value)}>
            <option value="all">All fuel types</option>
            {Object.entries(EXPLORE_FUEL_LABELS).map(([code, label]) => (
              <option key={code} value={code}>{`${code} - ${label}`}</option>
            ))}
          </select>
        </label>
        <label className="flex-1 flex flex-col gap-1 font-label-sm text-label-sm text-on-surface-variant">
          Vehicle class
          <select
            className="field"
            aria-label="Filter by vehicle class"
            value={vehicleClass}
            onChange={(e) => onClass(e.target.value)}
          >
            <option value="all">All classes</option>
            {classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={!hasFilter}
          className={`reset-filters h-11 px-4 rounded-lg font-label-md text-label-md transition-colors ${
            hasFilter
              ? 'border border-slate-200 bg-white text-on-surface hover:bg-surface-container-low'
              : 'text-tertiary opacity-50'
          }`}
          onClick={onReset}
        >
          Reset filters
        </button>
      </div>
      <div className="rounded-lg bg-surface-container-low p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" aria-live="polite">
        <div className="flex flex-col gap-1">
          <p className="font-label-md text-label-md">{resultsSummary}</p>
          <p className="font-body-sm text-body-sm text-on-surface-variant">{activeFilterSummary}</p>
        </div>
        {hasFilter && (
          <Link to={predictHref} className="btn-secondary h-9 px-3 text-body-sm w-fit">
            <Icon name="brain-circuit" /> Predict with these filters
          </Link>
        )}
      </div>
      {status && (
        <p className="font-body-sm text-body-sm text-on-surface-variant" role="status">
          {status}
        </p>
      )}
    </section>
  )
}
