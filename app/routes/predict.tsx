import { useEffect, useState } from 'react'
import { CarSearchPicker } from '../components/predict/CarSearchPicker'
import { buildFormOptions } from '../components/predict/meta-options'
import {
  DEFAULT_FORM_VALUES,
  formMatchesVariant,
  validateNumericInputs,
  variantToFormValues,
  type FormValues,
} from '../components/predict/picker-state'
import { readPredictHash } from '../components/predict/predict-hash'
import { ResultsPanel, type ResultState } from '../components/predict/ResultsPanel'
import { RunningCost } from '../components/predict/RunningCost'
import { VehicleForm } from '../components/predict/VehicleForm'
import { vehicleName } from '../lib/carvet'
import { ApiError, fetchMeta, predict, stats } from '../lib/data'
import { createLatestGuard } from '../lib/latest-guard'
import type { ApiMeta, FieldError, Prediction, VehicleSpec, VehicleVariant } from '../lib/types'
import type { Route } from './+types/predict'

export function meta(_args: Route.MetaArgs) {
  return [
    { title: 'CarVet · Predict' },
    {
      name: 'description',
      content:
        'CarVet — predicting vehicle CO₂ emissions and fuel consumption from specifications, by Team Moneyball.',
    },
  ]
}

const GENERIC_ERROR = 'The prediction service is not reachable right now.'

export default function Predict() {
  const [values, setValues] = useState<FormValues>(DEFAULT_FORM_VALUES)
  const [picked, setPicked] = useState<VehicleVariant | null>(null)
  const [km, setKm] = useState('20000')
  const [price, setPrice] = useState('1.65')

  const [apiMeta, setApiMeta] = useState<ApiMeta | null>(null)
  const [metaUnavailable, setMetaUnavailable] = useState(false)

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof VehicleSpec, FieldError>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [state, setState] = useState<ResultState>({ kind: 'idle' })
  const [previous, setPrevious] = useState<Prediction | null>(null)
  const [guard] = useState(createLatestGuard)

  const formOptions = buildFormOptions(apiMeta, stats)

  // Apply URL hash and load /api/meta only after mount so prerender and hydration agree.
  useEffect(() => {
    const { km: kmHash, price: priceHash } = readPredictHash(location.hash)
    // oxlint-disable-next-line react/set-state-in-effect
    if (kmHash !== null) setKm(kmHash)
    if (priceHash !== null) setPrice(priceHash)

    let cancelled = false
    fetchMeta()
      .then((m) => {
        if (!cancelled) {
          setApiMeta(m)
          setMetaUnavailable(false)
        }
      })
      .catch(() => {
        if (!cancelled) setMetaUnavailable(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  function edit(patch: Partial<FormValues>) {
    const next = { ...values, ...patch }
    setValues(next)
    setFormError(null)
    setFieldErrors((prev) => {
      const copy = { ...prev }
      for (const k of Object.keys(patch) as (keyof VehicleSpec)[]) {
        delete copy[k]
      }
      return copy
    })
    if (picked && !formMatchesVariant(next, picked)) {
      setPicked(null)
    }
  }

  function applyHint(field: keyof VehicleSpec, hint: string) {
    const patch: Partial<FormValues> = field === 'cyl' ? { cyl: Number(hint) } : { [field]: hint }
    edit(patch)
  }

  async function runPrediction(formValues: FormValues, pickedVariant: VehicleVariant | null) {
    const { spec, errors: localErrors } = validateNumericInputs(formValues)
    if (!spec) {
      setFieldErrors(localErrors)
      setFormError(null)
      return
    }

    const id = guard.next()
    setFieldErrors({})
    setFormError(null)
    setState({ kind: 'pending' })

    const matched = pickedVariant && formMatchesVariant(formValues, pickedVariant) ? pickedVariant : null
    try {
      const prediction = await predict(
        spec,
        matched
          ? { vehicleId: matched.vehicleId, label: vehicleName(matched), official: matched.official }
          : undefined,
      )
      if (!guard.isLatest(id)) return
      setState({ kind: 'result', prediction })
      setPrevious(prediction)
      document.getElementById('resultsPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (err) {
      if (!guard.isLatest(id)) return
      if (err instanceof ApiError) {
        const nextFieldErrors: Partial<Record<keyof VehicleSpec, FieldError>> = {}
        const locless: string[] = []
        for (const item of err.errors) {
          if (item.field) {
            nextFieldErrors[item.field] = item
          } else {
            locless.push(item.message)
          }
        }
        const hasFieldErrors = Object.keys(nextFieldErrors).length > 0
        const topMessage = err.formError ?? (locless.length ? locless.join(' ') : null)
        setFieldErrors(nextFieldErrors)
        setFormError(hasFieldErrors ? topMessage : null)
        if (hasFieldErrors) {
          setState(previous ? { kind: 'result', prediction: previous } : { kind: 'idle' })
        } else {
          setState({ kind: 'error', message: topMessage ?? GENERIC_ERROR })
        }
      } else {
        setState({ kind: 'error', message: GENERIC_ERROR })
      }
    }
  }

  function handlePickVariant(variant: VehicleVariant) {
    const nextValues = variantToFormValues(variant)
    setPicked(variant)
    setValues(nextValues)
    setFieldErrors({})
    setFormError(null)
    void runPrediction(nextValues, variant)
  }

  function handleClearPicked() {
    setPicked(null)
  }

  function submit() {
    void runPrediction(values, picked)
  }

  return (
    <>
      {/* [Hero] */}
      <section className="flex flex-col gap-space-md">
        <div className="max-w-2xl flex flex-col gap-2">
          <h1 className="text-headline-xl-mobile md:font-headline-xl md:text-headline-xl">Predict CO₂ and fuel use.</h1>
          <p className="font-body-lg text-body-lg text-on-surface-variant">
            Enter a vehicle's specs. Get emissions, fuel use and running cost.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
        <div className="lg:col-span-5 flex flex-col gap-space-lg">
          <CarSearchPicker
            fuelLabels={formOptions.fuelLabels}
            picked={picked}
            onPickVariant={handlePickVariant}
            onClear={handleClearPicked}
          />
          <VehicleForm
            values={values}
            options={formOptions}
            metaUnavailable={metaUnavailable}
            pending={state.kind === 'pending'}
            fieldErrors={fieldErrors}
            formError={formError}
            onChange={edit}
            onApplyHint={applyHint}
            onSubmit={submit}
          />
        </div>
        <div className="lg:col-span-7 flex flex-col gap-space-lg">
          <ResultsPanel state={state} previous={previous} accuracySummary={formOptions.accuracySummary} />
          <RunningCost
            prediction={state.kind === 'result' ? state.prediction : null}
            km={km}
            price={price}
            onKmChange={setKm}
            onPriceChange={setPrice}
          />
        </div>
      </div>

      {/* [About these estimates] */}
      <details className="card">
        <summary className="cursor-pointer font-title text-title">About these estimates</summary>
        <div className="flex flex-col gap-2 mt-3 font-body-sm text-body-sm text-on-surface-variant">
          <p>
            A regression model trained on 29,215 NRCan lab-tested vehicles (1995–2026, gas, diesel and hybrid) predicts
            CO₂ and fuel use from seven specs.
          </p>
          <p>
            Results are estimates, not official ratings for any specific vehicle. CarVet uses public data and collects
            no personal information.
          </p>
        </div>
      </details>
    </>
  )
}
