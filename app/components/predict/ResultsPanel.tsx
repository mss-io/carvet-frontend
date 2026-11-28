import { fmt, fmtSigned } from '../../lib/carvet'
import type { Prediction } from '../../lib/types'
import { Co2BandChip } from '../Co2BandChip'
import { Icon } from '../Icon'

export type ResultState =
  | { kind: 'idle' }
  | { kind: 'result'; prediction: Prediction }
  | { kind: 'pending' }
  | { kind: 'error'; message: string }

export const IDLE_MESSAGE = 'Pick a car or click Predict to see an estimate.'

export function ResultsPanel({
  state,
  previous,
  accuracySummary,
}: {
  state: ResultState
  /** Last shown prediction, kept (dimmed) while a new one is pending. */
  previous: Prediction | null
  accuracySummary: string | null
}) {
  const pending = state.kind === 'pending'
  const shown = state.kind === 'result' ? state.prediction : pending ? previous : null

  return (
    <section
      id="resultsPanel"
      className="card flex flex-col gap-space-md"
      aria-labelledby="resTitle"
      aria-live="polite"
      aria-busy={pending}
    >
      <div className="flex flex-col gap-1">
        <h2 id="resTitle" className="font-headline-sm text-headline-sm">
          Estimate
        </h2>
        {shown?.label && (
          <p id="outVehicle" className="font-body-sm text-body-sm text-tertiary">
            {shown.label}
          </p>
        )}
      </div>

      {state.kind === 'error' ? (
        <p className="font-body-sm text-body-sm text-error" role="alert">
          {state.message}
        </p>
      ) : !shown ? (
        <p className="font-body-sm text-body-sm text-on-surface-variant">
          {pending ? 'Estimating…' : IDLE_MESSAGE}
        </p>
      ) : (
        <div className={`flex flex-col gap-space-md ${pending ? 'opacity-60' : ''}`}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
            <div className="rounded-xl bg-surface-container-low p-space-md flex flex-col gap-2">
              <div className="flex justify-between items-start">
                <span className="eyebrow">CO₂ emissions</span>
                <span
                  title="Bands: under 100 low · 100–165 moderate · 165–225 elevated · over 225 severe (g/km). Dataset mean 274 g/km."
                >
                  <Co2BandChip gkm={shown.co2Gkm} />
                </span>
              </div>
              <p>
                <span id="outCo2" className="text-display-mobile md:font-display md:text-display tabular-nums">
                  {fmt(shown.co2Gkm)}
                </span>{' '}
                <span className="font-title text-title text-tertiary">g/km</span>
              </p>
              <div className="flex h-2 rounded-full overflow-hidden" aria-hidden="true">
                <span className="flex-1 bg-band-low"></span>
                <span className="flex-1 bg-band-moderate"></span>
                <span className="flex-1 bg-band-elevated"></span>
                <span className="flex-1 bg-band-severe"></span>
              </div>
              <p className="flex justify-between font-label-sm text-label-sm text-tertiary" aria-hidden="true">
                <span>Low</span>
                <span>Severe</span>
              </p>
            </div>

            <div className="rounded-xl bg-surface-container-low p-space-md flex flex-col justify-between gap-2">
              <span className="eyebrow">Combined fuel</span>
              <p>
                <span id="outFuel" className="text-display-mobile md:font-display md:text-display tabular-nums">
                  {fmt(shown.fuelL100km, 2)}
                </span>{' '}
                <span className="font-title text-title text-tertiary">L/100 km</span>
              </p>
            </div>
          </div>

          {shown.official && (
            <div className="rounded-xl border border-slate-200 bg-surface p-space-md flex flex-col gap-3">
              <span className="eyebrow">Official rating vs predicted</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg bg-white p-3 border border-slate-100 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow">Combined fuel</span>
                    <span className="chip bg-surface-container-low text-on-surface-variant font-code tabular-nums">
                      {fmtSigned(shown.fuelL100km - shown.official.fuelL100km, 2)} L/100
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="font-label-sm text-label-sm text-tertiary">Official</p>
                      <p className="font-headline-sm text-headline-sm tabular-nums">
                        {fmt(shown.official.fuelL100km, 1)}{' '}
                        <span className="font-code text-code text-tertiary">L/100</span>
                      </p>
                    </div>
                    <div>
                      <p className="font-label-sm text-label-sm text-tertiary">Predicted</p>
                      <p className="font-headline-sm text-headline-sm text-primary tabular-nums">
                        {fmt(shown.fuelL100km, 2)}{' '}
                        <span className="font-code text-code text-tertiary">L/100</span>
                      </p>
                    </div>
                  </div>
                </div>
                <div className="rounded-lg bg-white p-3 border border-slate-100 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow">CO₂ emissions</span>
                    <span className="chip bg-surface-container-low text-on-surface-variant font-code tabular-nums">
                      {fmtSigned(shown.co2Gkm - shown.official.co2Gkm)} g/km
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="font-label-sm text-label-sm text-tertiary">Official</p>
                      <p className="font-headline-sm text-headline-sm tabular-nums">
                        {fmt(shown.official.co2Gkm)}{' '}
                        <span className="font-code text-code text-tertiary">g/km</span>
                      </p>
                    </div>
                    <div>
                      <p className="font-label-sm text-label-sm text-tertiary">Predicted</p>
                      <p className="font-headline-sm text-headline-sm text-primary tabular-nums">
                        {fmt(shown.co2Gkm)}{' '}
                        <span className="font-code text-code text-tertiary">g/km</span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {shown.warnings.length > 0 && (
            <ul className="flex flex-col gap-2" aria-label="Prediction notes">
              {shown.warnings.map((w, idx) => (
                <li
                  key={`${w.field}-${w.code}-${idx}`}
                  className="rounded-lg bg-surface-container-low border border-slate-200 px-3 py-2 flex items-start gap-2 font-body-sm text-body-sm text-on-surface-variant"
                >
                  <Icon name="triangle-alert" className="text-band-elevated mt-0.5" />
                  <span>{w.msg}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1">
        {shown && accuracySummary && (
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            <strong className="font-semibold text-on-surface">How accurate is this?</strong> {accuracySummary}
          </p>
        )}
        <p className="font-label-sm text-label-sm text-tertiary">Estimate, not an official NRCan rating.</p>
      </div>
    </section>
  )
}
