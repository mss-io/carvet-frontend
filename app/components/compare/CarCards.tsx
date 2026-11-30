import { Link } from 'react-router'
import { annualCost, fmt, vehicleName } from '../../lib/carvet'
import { priceForFuel, type FuelPriceInputs } from '../../lib/fuel-prices'
import { GLOSSARY } from '../../lib/glossary'
import type { VehicleRecord } from '../../lib/types'
import { carImage, fuelLabel, transLabel } from '../../lib/vehicle-labels'
import { Icon } from '../Icon'
import { InfoTooltip } from '../InfoTooltip'

export interface CompareVehicle extends VehicleRecord {
  predicted?: boolean
}

function predictHrefFor(r: VehicleRecord): string {
  const params = new URLSearchParams({
    year: String(r.year),
    make: r.make,
    cls: r.cls,
    engine: r.engine.toFixed(1),
    cyl: String(r.cyl),
    trans: r.trans,
    fuel: r.fuel,
  })
  return `/predict#${params.toString()}`
}

export function CarCards({
  selected,
  km,
  prices,
  readyForQuickStart,
  onRemove,
  onQuickStart,
}: {
  selected: CompareVehicle[]
  km: number | null
  prices: FuelPriceInputs
  readyForQuickStart: boolean
  onRemove: (index: number) => void
  onQuickStart: () => void
}) {
  if (!selected.length) {
    return (
      <div className="card col-span-full text-center flex flex-col items-center gap-3 py-8">
        <Icon name="git-compare" className="text-2xl text-primary" />
        <p className="font-body-md text-body-md text-on-surface-variant">
          No cars yet. Use the selector above to add your first car.
        </p>
        {readyForQuickStart && (
          <button type="button" className="btn-secondary" onClick={onQuickStart}>
            Try G 63 vs Chiron
          </button>
        )}
      </div>
    )
  }
  const minCo2 = Math.min(...selected.map((r) => r.co2))
  return selected.map((r, i) => {
    const win = selected.length >= 2 && r.co2 === minCo2
    const cost = annualCost(r.comb, km, priceForFuel(prices, r.fuel))
    return (
      <div key={i} className="card flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 min-h-7">
          <div className="flex flex-wrap items-center gap-1.5">
            {win && (
              <span className="chip chip-low">
                <Icon name="leaf" /> Lower CO₂
              </span>
            )}
            {r.predicted && (
              <span className="chip bg-surface-container-low text-on-surface-variant font-code">Predicted</span>
            )}
          </div>
          <button
            type="button"
            aria-label={`Remove ${vehicleName(r)}`}
            title="Remove car"
            className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
            onClick={() => onRemove(i)}
          >
            <Icon name="x" />
          </button>
        </div>

        <img src={carImage(r.cls)} alt={r.cls} className="w-full max-h-28 object-contain" />
        <h3 className="font-title text-title">{`${r.year} ${r.make}`}</h3>
        <p className="font-body-sm text-body-sm text-on-surface-variant">{r.model}</p>

        <div className="metric-box box-co2 mt-1">
          <span className="eyebrow">
            CO₂ emissions
            <InfoTooltip label={GLOSSARY.co2} name="What is CO₂?" />
          </span>
          <p>
            <span className={`text-display-mobile tabular-nums ${win ? 'text-primary' : 'text-on-surface'}`}>{r.co2}</span>{' '}
            <span className="text-on-surface-variant">g/km</span>
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="metric-box box-fuel">
            <span className="eyebrow">
              Fuel use
              <InfoTooltip label={GLOSSARY.combined} name="What is Combined fuel?" />
            </span>
            <p className="font-title text-title tabular-nums">
              {r.comb.toFixed(1)} <span className="font-body-sm text-on-surface-variant">L/100km</span>
            </p>
          </div>
          <div className="metric-box box-cost">
            <span className="eyebrow">Fuel / year</span>
            <p className="font-title text-title tabular-nums">{cost == null ? '—' : `$${fmt(cost)}`}</p>
          </div>
        </div>
        <p className="font-body-sm text-body-sm text-on-surface-variant flex-1">
          {`${r.cls} · ${r.engine.toFixed(1)}L · ${r.cyl}cyl · ${transLabel(r.trans)} · ${fuelLabel(r.fuel)}`}
        </p>
        <Link
          to={predictHrefFor(r)}
          className="font-label-md text-label-md text-primary hover:underline flex items-center gap-1 pt-2 border-t border-slate-100 w-fit"
        >
          <Icon name="brain-circuit" /> Open in Predict
        </Link>
      </div>
    )
  })
}
