import { annualCo2Tonnes, annualCost, fmt, formatMoney } from '../../lib/carvet'
import type { Prediction } from '../../lib/types'
import { validateRunningCostInputs } from './running-cost-validation'

export function RunningCost({
  prediction,
  km,
  price,
  onKmChange,
  onPriceChange,
}: {
  /** Current result, or null while idle, errored or pending (outputs show —). */
  prediction: Prediction | null
  km: string
  price: string
  onKmChange: (v: string) => void
  onPriceChange: (v: string) => void
}) {
  const { km: kmN, price: priceN, errors } = validateRunningCostInputs(km, price)
  const cost = prediction ? annualCost(prediction.fuelL100km, kmN, priceN) : null
  const co2T = prediction ? annualCo2Tonnes(prediction.co2Gkm, kmN) : null

  return (
    <section className="card flex flex-col gap-space-md" aria-labelledby="calcTitle">
      <h2 id="calcTitle" className="font-headline-sm text-headline-sm">
        Running cost
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-md">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="calcKm" className="font-label-md text-label-md">
            Km per year
          </label>
          <input
            id="calcKm"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            className={`field font-code ${errors.km ? 'border-error' : ''}`}
            aria-invalid={errors.km ? true : undefined}
            aria-describedby={errors.km ? 'errCalcKm' : undefined}
            value={km}
            onChange={(e) => onKmChange(e.target.value)}
          />
          {errors.km && (
            <p id="errCalcKm" className="font-body-sm text-body-sm text-error" role="alert">
              {errors.km}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="calcPrice" className="font-label-md text-label-md">
            Fuel price ($/L)
          </label>
          <input
            id="calcPrice"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className={`field font-code ${errors.price ? 'border-error' : ''}`}
            aria-invalid={errors.price ? true : undefined}
            aria-describedby={errors.price ? 'errCalcPrice' : undefined}
            value={price}
            onChange={(e) => onPriceChange(e.target.value)}
          />
          {errors.price && (
            <p id="errCalcPrice" className="font-body-sm text-body-sm text-error" role="alert">
              {errors.price}
            </p>
          )}
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-md">
        <div className="min-w-0 rounded-xl bg-surface-container-low p-space-md">
          <span className="eyebrow">Fuel per year</span>
          <p id="outAnnualCost" className="font-headline-md text-headline-md tabular-nums break-words">
            {formatMoney(cost)}
          </p>
          <p className="font-code text-code text-tertiary">CAD</p>
        </div>
        <div className="min-w-0 rounded-xl bg-surface-container-low p-space-md">
          <span className="eyebrow">CO₂ per year</span>
          <p id="outAnnualCo2" className="font-headline-md text-headline-md tabular-nums break-words">
            {fmt(co2T, 2)}
          </p>
          <p className="font-code text-code text-tertiary">tonnes</p>
        </div>
        <div className="min-w-0 rounded-xl bg-surface-container-low p-space-md">
          <span className="eyebrow">Fuel over 5 years</span>
          <p id="out5yCost" className="font-headline-md text-headline-md text-on-surface tabular-nums break-words">
            {formatMoney(cost === null ? null : cost * 5)}
          </p>
          <p className="font-code text-code text-on-surface-variant">CAD</p>
        </div>
      </div>
    </section>
  )
}
