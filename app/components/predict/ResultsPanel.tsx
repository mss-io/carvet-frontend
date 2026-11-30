import { Link } from 'react-router'
import { fmt, fmtSigned } from '../../lib/carvet'
import type { Prediction } from '../../lib/types'
import { GLOSSARY } from '../../lib/glossary'
import { Co2BandChip } from '../Co2BandChip'
import { Icon } from '../Icon'
import { InfoTooltip } from '../InfoTooltip'

export type ResultState =
  | { kind: 'idle' }
  | { kind: 'result'; prediction: Prediction }
  | { kind: 'pending' }
  | { kind: 'error'; message: string }

export const IDLE_MESSAGE = 'Pick a car or click Predict to see an estimate.'

/** Maps CO2 g/km onto 0..100% aligned with the 4 equal-width band segments (<100, 100–165, 165–225, 225+). */
function co2MarkerPercent(gkm: number): number {
  if (gkm <= 0) return 0
  if (gkm < 100) return (gkm / 100) * 25
  if (gkm <= 165) return 25 + ((gkm - 100) / 65) * 25
  if (gkm <= 225) return 50 + ((gkm - 165) / 60) * 25
  return Math.min(98, 75 + ((gkm - 225) / 125) * 25)
}

/** Maps combined fuel (L/100 km) onto 0..100% across a 4..20 L/100 km scale. */
function fuelMarkerPercent(l100: number): number {
  const clamped = Math.min(20, Math.max(4, l100))
  return ((clamped - 4) / 16) * 100
}

export function ResultsPanel({
  state,
  previous,
  accuracySummary,
  typicalRmse,
  compareHref,
}: {
  state: ResultState
  /** Last shown prediction, kept (dimmed) while a new one is pending. */
  previous: Prediction | null
  accuracySummary: string | null
  typicalRmse: number
  compareHref: string | null
}) {
  const pending = state.kind === 'pending'
  const shown = state.kind === 'result' ? state.prediction : pending ? previous : null

  const hasOfficial = Boolean(shown?.official)
  const headlineCo2 = shown ? (shown.official ? shown.official.co2Gkm : shown.co2Gkm) : null
  const headlineFuel = shown ? (shown.official ? shown.official.fuelL100km : shown.fuelL100km) : null
  const fuelDelta = shown?.official ? shown.fuelL100km - shown.official.fuelL100km : null
  const co2Delta = shown?.official ? shown.co2Gkm - shown.official.co2Gkm : null
  const outsideTypicalError = fuelDelta !== null && Math.abs(fuelDelta) > typicalRmse

  return (
    <section
      id="resultsPanel"
      className="card flex flex-col gap-space-md scroll-mt-24"
      aria-labelledby="resTitle"
      aria-live="polite"
      aria-busy={pending}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h2 id="resTitle" className="font-headline-sm text-headline-sm">
              {hasOfficial ? 'Official rating' : 'Estimate'}
            </h2>
            {hasOfficial && (
              <span className="chip bg-surface-container-low text-primary font-code">NRCan official</span>
            )}
          </div>
          {shown?.label && (
            <p id="outVehicle" className="font-body-sm text-body-sm text-on-surface-variant">
              {shown.label}
            </p>
          )}
        </div>
        {shown && compareHref && (
          <Link to={compareHref} className="btn-secondary h-9 px-3 text-body-sm">
            <Icon name="git-compare" /> Compare this
          </Link>
        )}
      </div>

      {state.kind === 'error' ? (
        <p className="font-body-sm text-body-sm text-error" role="alert">
          {state.message}
        </p>
      ) : !shown || headlineCo2 === null || headlineFuel === null ? (
        <p className="font-body-sm text-body-sm text-on-surface-variant">
          {pending ? 'Estimating…' : IDLE_MESSAGE}
        </p>
      ) : (
        <div className={`flex flex-col gap-space-md ${pending ? 'opacity-60' : ''}`}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
            <div className="rounded-xl bg-surface-container-low p-space-md flex flex-col gap-2">
              <div className="flex justify-between items-start">
                <span className="eyebrow">
                  CO₂ emissions
                  <InfoTooltip label={GLOSSARY.co2} name="What is CO₂?" />
                </span>
                <span title="Bands: under 100 low · 100–165 moderate · 165–225 elevated · over 225 severe (g/km). Dataset mean 274 g/km.">
                  <Co2BandChip gkm={headlineCo2} />
                </span>
              </div>
              <p>
                <span id="outCo2" className="text-display-mobile md:font-display md:text-display tabular-nums">
                  {fmt(headlineCo2)}
                </span>{' '}
                <span className="font-title text-title text-on-surface-variant">g/km</span>
              </p>
              <div className="relative pt-1" aria-hidden="true">
                <div className="flex h-2 rounded-full overflow-hidden">
                  <span className="flex-1 bg-band-low"></span>
                  <span className="flex-1 bg-band-moderate"></span>
                  <span className="flex-1 bg-band-elevated"></span>
                  <span className="flex-1 bg-band-severe"></span>
                </div>
                <span
                  className="absolute top-0 w-3 h-4 -ml-1.5 rounded-full bg-on-surface border-2 border-white shadow-sm"
                  style={{ left: `${co2MarkerPercent(headlineCo2)}%` }}
                />
              </div>
              <p className="grid grid-cols-4 text-center font-code text-label-sm text-on-surface-variant" aria-hidden="true">
                <span>&lt;100</span>
                <span>100–165</span>
                <span>165–225</span>
                <span>225+</span>
              </p>
            </div>

            <div className="rounded-xl bg-surface-container-low p-space-md flex flex-col gap-2">
              <div className="flex justify-between items-start">
                <span className="eyebrow">
                  Combined fuel
                  <InfoTooltip label={GLOSSARY.combined} name="What is Combined fuel?" />
                </span>
                <span className="font-code text-label-sm text-on-surface-variant">
                  {hasOfficial ? 'Lab rated' : 'Predicted'}
                </span>
              </div>
              <p>
                <span id="outFuel" className="text-display-mobile md:font-display md:text-display tabular-nums">
                  {fmt(headlineFuel, hasOfficial ? 1 : 2)}
                </span>{' '}
                <span className="font-title text-title text-on-surface-variant">L/100 km</span>
              </p>
              <div className="relative pt-1" aria-hidden="true">
                <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                  <div
                    className="h-full bg-slate-500 rounded-full"
                    style={{ width: `${fuelMarkerPercent(headlineFuel)}%` }}
                  />
                </div>
                <span
                  className="absolute top-0 w-3 h-4 -ml-1.5 rounded-full bg-on-surface border-2 border-white shadow-sm"
                  style={{ left: `${fuelMarkerPercent(headlineFuel)}%` }}
                />
              </div>
              <p className="flex justify-between font-code text-label-sm text-on-surface-variant" aria-hidden="true">
                <span>4 L/100</span>
                <span>12</span>
                <span>20+ L/100</span>
              </p>
            </div>
          </div>

          {shown.official && fuelDelta !== null && co2Delta !== null && (
            <div className="rounded-xl border border-slate-200 bg-surface p-space-md flex flex-col gap-3">
              <span className="eyebrow">Official rating vs predicted</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg bg-white p-3 border border-slate-100 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow">
                  CO₂ emissions
                  <InfoTooltip label={GLOSSARY.co2} name="What is CO₂?" />
                </span>
                    <span className="chip bg-surface-container-low text-on-surface-variant font-code tabular-nums">
                      {fmtSigned(co2Delta)} g/km
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="font-label-sm text-label-sm text-on-surface-variant">Official</p>
                      <p className="font-headline-sm text-headline-sm tabular-nums">
                        {fmt(shown.official.co2Gkm)}{' '}
                        <span className="font-code text-code text-on-surface-variant">g/km</span>
                      </p>
                    </div>
                    <div>
                      <p className="font-label-sm text-label-sm text-on-surface-variant">Predicted</p>
                      <p className="font-headline-sm text-headline-sm text-on-surface tabular-nums">
                        {fmt(shown.co2Gkm)}{' '}
                        <span className="font-code text-code text-on-surface-variant">g/km</span>
                      </p>
                    </div>
                  </div>
                </div>
                <div className="rounded-lg bg-white p-3 border border-slate-100 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow">
                  Combined fuel
                  <InfoTooltip label={GLOSSARY.combined} name="What is Combined fuel?" />
                </span>
                    <span className="chip bg-surface-container-low text-on-surface-variant font-code tabular-nums">
                      {fmtSigned(fuelDelta, 2)} L/100
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="font-label-sm text-label-sm text-on-surface-variant">Official</p>
                      <p className="font-headline-sm text-headline-sm tabular-nums">
                        {fmt(shown.official.fuelL100km, 1)}{' '}
                        <span className="font-code text-code text-on-surface-variant">L/100</span>
                      </p>
                    </div>
                    <div>
                      <p className="font-label-sm text-label-sm text-on-surface-variant">Predicted</p>
                      <p className="font-headline-sm text-headline-sm text-on-surface tabular-nums">
                        {fmt(shown.fuelL100km, 2)}{' '}
                        <span className="font-code text-code text-on-surface-variant">L/100</span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              {outsideTypicalError && (
                <p className="rounded-lg bg-surface-container-low border border-slate-200 px-3 py-2 flex items-start gap-2 font-body-sm text-body-sm text-on-surface-variant">
                  <Icon name="triangle-alert" className="text-band-elevated mt-0.5" />
                  <span>
                    {`This model estimate differs from the official rating by ${fmt(Math.abs(fuelDelta), 2)} L/100 km, which is above the model's typical error (${fmt(typicalRmse, 2)} L/100 km).`}
                  </span>
                </p>
              )}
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
        <p className="font-label-sm text-label-sm text-on-surface-variant">
          {hasOfficial
            ? 'Official NRCan rating shown above; model prediction shown for comparison.'
            : 'Estimate, not an official NRCan rating.'}
        </p>
      </div>
    </section>
  )
}
