import type { FormEvent } from 'react'
import type { FieldError, VehicleSpec } from '../../lib/types'
import { Icon } from '../Icon'
import type { FormOptions } from './meta-options'
import type { FormValues } from './picker-state'

export type { FormValues }

function FieldErrorBlock({
  id,
  field,
  error,
  onApplyHint,
}: {
  id: string
  field: keyof VehicleSpec
  error?: FieldError
  onApplyHint: (field: keyof VehicleSpec, hint: string) => void
}) {
  if (!error) return null
  return (
    <div id={id} className="flex flex-col gap-1.5" role="alert">
      <p className="font-body-sm text-body-sm text-error">{error.message}</p>
      {error.hint && (
        <div>
          <button
            type="button"
            className="px-3 py-1 rounded-lg border border-slate-200 bg-surface-container-low hover:bg-surface-container font-label-md text-label-md text-on-surface"
            onClick={() => onApplyHint(field, error.hint!)}
          >
            {`Use ${error.hint}`}
          </button>
        </div>
      )}
    </div>
  )
}

export function VehicleForm({
  values,
  options,
  metaUnavailable,
  pending,
  fieldErrors,
  formError,
  onChange,
  onApplyHint,
  onSubmit,
}: {
  values: FormValues
  options: FormOptions
  metaUnavailable: boolean
  pending: boolean
  fieldErrors: Partial<Record<keyof VehicleSpec, FieldError>>
  formError: string | null
  onChange: (patch: Partial<FormValues>) => void
  onApplyHint: (field: keyof VehicleSpec, hint: string) => void
  onSubmit: () => void
}) {
  function submit(e: FormEvent) {
    e.preventDefault()
    onSubmit()
  }

  const parsedYear = Number(values.year)
  const sliderYear = Number.isFinite(parsedYear)
    ? Math.min(options.yearRange.max, Math.max(options.yearRange.min, Math.round(parsedYear)))
    : options.yearRange.max

  const isLowDataMake = options.lowDataMakes.has(values.make.trim())

  return (
    <section className="card flex flex-col gap-space-md" aria-labelledby="formTitle">
      <h2 id="formTitle" className="font-headline-sm text-headline-sm">
        Your vehicle
      </h2>

      {metaUnavailable && (
        <p className="font-body-sm text-body-sm text-tertiary flex items-center gap-1.5">
          <Icon name="info" /> Live vehicle options are unavailable right now; using cached lists.
        </p>
      )}

      <form id="predictForm" className="flex flex-col gap-4" noValidate onSubmit={submit}>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="fYear" className="font-label-md text-label-md">
            Model year
          </label>
          <div className="flex items-center gap-3">
            <input
              id="fYearRange"
              type="range"
              min={options.yearRange.min}
              max={options.yearRange.max}
              className="w-full accent-primary"
              aria-label="Model year slider"
              value={sliderYear}
              onChange={(e) => onChange({ year: e.target.value })}
            />
            <input
              id="fYear"
              type="number"
              min={options.yearRange.min}
              max={options.yearRange.max}
              step="1"
              className={`field w-28 font-code ${fieldErrors.year ? 'border-error' : ''}`}
              aria-invalid={fieldErrors.year ? true : undefined}
              aria-describedby={fieldErrors.year ? 'errYear' : undefined}
              value={values.year}
              onChange={(e) => onChange({ year: e.target.value })}
            />
          </div>
          <FieldErrorBlock id="errYear" field="year" error={fieldErrors.year} onApplyHint={onApplyHint} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="fMake" className="font-label-md text-label-md">
            Make
          </label>
          <input
            id="fMake"
            type="text"
            list="fMakeList"
            placeholder="e.g. Toyota"
            className={`field ${fieldErrors.make ? 'border-error' : ''}`}
            aria-invalid={fieldErrors.make ? true : undefined}
            aria-describedby={fieldErrors.make ? 'errMake' : undefined}
            value={values.make}
            onChange={(e) => onChange({ make: e.target.value })}
          />
          <datalist id="fMakeList">
            {options.makes.map((m) => (
              <option key={m.value} value={m.value}>
                {m.lowData ? m.label : undefined}
              </option>
            ))}
          </datalist>
          {isLowDataMake && !fieldErrors.make && (
            <p className="font-label-sm text-label-sm text-tertiary">Few training examples for this make.</p>
          )}
          <FieldErrorBlock id="errMake" field="make" error={fieldErrors.make} onApplyHint={onApplyHint} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="fClass" className="font-label-md text-label-md">
            Vehicle class
          </label>
          <select
            id="fClass"
            className={`field ${fieldErrors.cls ? 'border-error' : ''}`}
            aria-invalid={fieldErrors.cls ? true : undefined}
            aria-describedby={fieldErrors.cls ? 'errClass' : undefined}
            value={values.cls}
            onChange={(e) => onChange({ cls: e.target.value })}
          >
            {options.classes.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <FieldErrorBlock id="errClass" field="cls" error={fieldErrors.cls} onApplyHint={onApplyHint} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="fEngine" className="font-label-md text-label-md">
              Engine size
            </label>
            <div className="relative">
              <input
                id="fEngine"
                type="number"
                min={options.engineRange.min}
                max={options.engineRange.max}
                step="0.1"
                className={`field pr-10 font-code ${fieldErrors.engine ? 'border-error' : ''}`}
                aria-invalid={fieldErrors.engine ? true : undefined}
                aria-describedby={fieldErrors.engine ? 'errEngine' : undefined}
                value={values.engine}
                onChange={(e) => onChange({ engine: e.target.value })}
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 px-1.5 rounded bg-slate-100 text-slate-500 font-code text-code">
                L
              </span>
            </div>
            <FieldErrorBlock id="errEngine" field="engine" error={fieldErrors.engine} onApplyHint={onApplyHint} />
          </div>

          <fieldset className="flex flex-col gap-1.5" aria-describedby={fieldErrors.cyl ? 'errCyl' : undefined}>
            <legend className="font-label-md text-label-md mb-1.5">Cylinders</legend>
            <div id="fCyl" className="flex flex-wrap gap-1">
              {options.cylinders.map((c) => (
                <label key={c} className="cursor-pointer">
                  <input
                    type="radio"
                    name="cyl"
                    value={c}
                    className="peer sr-only"
                    checked={values.cyl === c}
                    onChange={() => onChange({ cyl: c })}
                  />
                  <span className="inline-flex w-10 h-10 items-center justify-center rounded-lg border border-slate-200 font-code text-code peer-checked:bg-primary-container peer-checked:text-on-primary peer-focus-visible:ring-2 peer-focus-visible:ring-secondary">
                    {c}
                  </span>
                </label>
              ))}
            </div>
            <FieldErrorBlock id="errCyl" field="cyl" error={fieldErrors.cyl} onApplyHint={onApplyHint} />
          </fieldset>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="fTrans" className="font-label-md text-label-md">
            Transmission
          </label>
          <select
            id="fTrans"
            className={`field ${fieldErrors.trans ? 'border-error' : ''}`}
            aria-invalid={fieldErrors.trans ? true : undefined}
            aria-describedby={fieldErrors.trans ? 'errTrans' : undefined}
            value={values.trans}
            onChange={(e) => onChange({ trans: e.target.value })}
          >
            {options.transmissions.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <FieldErrorBlock id="errTrans" field="trans" error={fieldErrors.trans} onApplyHint={onApplyHint} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="fFuel" className="font-label-md text-label-md">
            Fuel type
          </label>
          <select
            id="fFuel"
            className={`field ${fieldErrors.fuel ? 'border-error' : ''}`}
            aria-invalid={fieldErrors.fuel ? true : undefined}
            aria-describedby={fieldErrors.fuel ? 'errFuel' : undefined}
            value={values.fuel}
            onChange={(e) => onChange({ fuel: e.target.value })}
          >
            {options.fuels.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
          <FieldErrorBlock id="errFuel" field="fuel" error={fieldErrors.fuel} onApplyHint={onApplyHint} />
        </div>

        {formError && (
          <p className="font-body-sm text-body-sm text-error" role="alert">
            {formError}
          </p>
        )}

        <button id="runBtn" type="submit" className="btn-primary w-full" disabled={pending}>
          {pending ? 'Estimating…' : 'Predict'}
        </button>
      </form>
    </section>
  )
}
