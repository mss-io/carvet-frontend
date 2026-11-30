import { annualCost, fmt, vehicleName } from '../../lib/carvet'
import { priceForFuel, type FuelPriceInputs } from '../../lib/fuel-prices'
import { fuelLabel, transLabel } from '../../lib/vehicle-labels'
import { GLOSSARY } from '../../lib/glossary'
import type { VehicleRecord } from '../../lib/types'
import { HBarChart } from '../HBarChart'
import { Icon } from '../Icon'
import { InfoTooltip } from '../InfoTooltip'

const GREEN = '#2e7d32'
const GREY = '#64748b'

function Verdict({ selected, km, prices }: { selected: VehicleRecord[]; km: number | null; prices: FuelPriceInputs }) {
  if (selected.length < 2) {
    return (
      <p id="verdict" className="font-headline-md text-headline-md text-white">
        Add one more car to see which is greener and cheaper.
      </p>
    )
  }
  const greenest = selected.reduce((a, b) => (b.co2 < a.co2 ? b : a))
  const worst = selected.reduce((a, b) => (b.co2 > a.co2 ? b : a))
  const withCost = selected
    .map((r) => ({ r, c: annualCost(r.comb, km, priceForFuel(prices, r.fuel)) }))
    .filter((x): x is { r: VehicleRecord; c: number } => x.c != null)
  // Rank by cost only when every car has one; a blank grade price would otherwise skew the claim.
  const allCosted = withCost.length > 0 && withCost.length === selected.length
  const cheapest = allCosted ? withCost.reduce((a, b) => (b.c < a.c ? b : a)) : null
  const costliest = allCosted ? withCost.reduce((a, b) => (b.c > a.c ? b : a)) : null

  const co2Drop = worst.co2 > 0 ? Math.round(((worst.co2 - greenest.co2) / worst.co2) * 100) : 0
  const saveYr = cheapest && costliest ? costliest.c - cheapest.c : 0
  const sameWinner = cheapest && greenest === cheapest.r
  const gName = vehicleName(greenest)
  const cName = cheapest ? vehicleName(cheapest.r) : null

  return (
    <div id="verdict">
      <p className="font-headline-md text-headline-md text-white flex items-center gap-2 flex-wrap">
        {sameWinner ? (
          <>
            <Icon name="shield-check" className="text-on-primary-container" />
            <span>{`${gName}: greenest & cheapest to run`}</span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <Icon name="leaf" className="text-on-primary-container" />
              {`${gName} is greenest`}
            </span>
            {cName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="banknote" className="text-on-primary-container" />
                  {`${cName} is cheapest to run`}
                </span>
              </>
            )}
          </>
        )}
      </p>
      {(co2Drop > 0 || saveYr > 0) && (
        <div className="flex flex-wrap gap-2 mt-3">
          {co2Drop > 0 && (
            <span className="chip bg-white text-on-surface" title="Lowest vs highest CO₂ in this comparison">
              <Icon name="leaf" className="text-primary" /> {`${co2Drop}% less CO₂`}
            </span>
          )}
          {saveYr > 0 && (
            <span className="chip bg-white text-on-surface" title="Yearly fuel-cost gap between the cheapest and most expensive car, using each car's fuel price">
              <Icon name="banknote" className="text-primary" /> {`Save $${fmt(saveYr)} / year`}
            </span>
          )}
          {saveYr > 0 && (
            <span className="chip bg-white text-on-surface">
              <Icon name="calendar" className="text-primary" /> {`$${fmt(saveYr * 5)} over 5 years`}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export function CompareResults({
  selected,
  km,
  prices,
}: {
  selected: VehicleRecord[]
  km: number | null
  prices: FuelPriceInputs
}) {
  const minCo2 = Math.min(...selected.map((r) => r.co2))
  const cost = (r: VehicleRecord) => {
    const c = annualCost(r.comb, km, priceForFuel(prices, r.fuel))
    return c == null ? '—' : `$${fmt(c)}`
  }
  const specs: [string, (r: VehicleRecord) => string | number][] = [
    ['CO₂ (g/km)', (r) => r.co2],
    ['Fuel combined (L/100km)', (r) => r.comb.toFixed(1)],
    ['Fuel / year', cost],
    ['Engine (L)', (r) => r.engine.toFixed(1)],
    ['Cylinders', (r) => r.cyl],
    ['Transmission', (r) => transLabel(r.trans)],
    ['Fuel type', (r) => fuelLabel(r.fuel)],
    ['Class', (r) => r.cls],
  ]
  return (
    <>
      <section
        id="resultSection"
        className="rounded-xl bg-primary-container p-space-lg flex flex-col justify-center gap-2"
        style={{ minHeight: '140px' }}
      >
        <span className="eyebrow text-on-primary-container">Result</span>
        <Verdict selected={selected} km={km} prices={prices} />
      </section>

      <section id="chartSection" className="card">
        <span className="eyebrow">
          CO₂ emissions (lower is better)
          <InfoTooltip label={GLOSSARY.co2} name="What is CO₂?" />
        </span>
        <h2 className="font-title text-title mb-3 flex items-center gap-2">
          <Icon name="leaf" className="text-primary text-xl" /> Carbon emissions by car
        </h2>
        <div id="chartCompare">
          <HBarChart
            unit="g/km"
            items={selected.map((r) => {
              const isWinner = selected.length >= 2 && r.co2 === minCo2
              return {
                label: `${r.year} ${r.make} ${r.model}`,
                value: r.co2,
                color: isWinner ? GREEN : GREY,
                badge: isWinner ? 'Lower' : undefined,
              }
            })}
          />
        </div>
      </section>

      <details id="detailsSection" className="card">
        <summary className="font-title text-title cursor-pointer">See full specs</summary>
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-left">
            <tbody id="specTable">
              <tr className="eyebrow">
                <th className="p-2 text-left">Spec</th>
                {selected.map((r, i) => (
                  <th key={i} className="p-2 text-left">{`${r.year} ${r.make} ${r.model}`}</th>
                ))}
              </tr>
              {specs.map(([label, get]) => (
                <tr key={label} className="border-t border-slate-100">
                  <td className="p-2 font-label-md text-label-md">{label}</td>
                  {selected.map((r, i) => (
                    <td key={i} className="p-2 tabular-nums">
                      {get(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}
