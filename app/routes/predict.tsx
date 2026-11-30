import { useEffect, useState } from 'react'
import { CarSearchPicker } from '../components/predict/CarSearchPicker'
import { buildFormOptions } from '../components/predict/meta-options'
import {
  buildCompareHref,
  DEFAULT_FORM_VALUES,
  formMatchesVariant,
  preferListMake,
  specToFormValues,
  validateVehicleForm,
  variantToFormValues,
  type FormValues,
} from '../components/predict/picker-state'
import { readPredictHash } from '../components/predict/predict-hash'
import { ResultsPanel, type ResultState } from '../components/predict/ResultsPanel'
import { RunningCost } from '../components/predict/RunningCost'
import { VehicleForm } from '../components/predict/VehicleForm'
import { vehicleName } from '../lib/carvet'
import { ApiError, fetchMeta, predict, stats } from '../lib/data'
import { predictPriceInput } from '../lib/fuel-prices'
import { createLatestGuard } from '../lib/latest-guard'
import type { ApiMeta, FieldError, Prediction, VehicleSpec, VehicleVariant } from '../lib/types'
import { pageMeta } from '../lib/seo'
import type { Route } from './+types/predict'

export function meta(_args: Route.MetaArgs) {
  return pageMeta({ page: 'Predict', path: '/predict' })
}

const GENERIC_ERROR = 'The prediction service is not reachable right now.'

function scrollResultsIfOffscreen() {
  const el = document.getElementById('resultsPanel')
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.top < 72 || rect.top > window.innerHeight - 120) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

export default function Predict() {
  const [values, setValues] = useState<FormValues>(DEFAULT_FORM_VALUES)
  const [picked, setPicked] = useState<VehicleVariant | null>(null)
  const [pickerResetKey, setPickerResetKey] = useState(0)
  const [km, setKm] = useState('20000')
  // null until the user types a price (or the hash carries one); until then it follows the shown result's fuel.
  const [userPrice, setUserPrice] = useState<string | null>(null)

  const [apiMeta, setApiMeta] = useState<ApiMeta | null>(null)
  const [metaUnavailable, setMetaUnavailable] = useState(false)

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof VehicleSpec, FieldError>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [state, setState] = useState<ResultState>({ kind: 'idle' })
  const [previous, setPrevious] = useState<Prediction | null>(null)
  const [resultSnapshot, setResultSnapshot] = useState<{ values: FormValues; model: string | null } | null>(null)
  const [guard] = useState(createLatestGuard)

  const formOptions = buildFormOptions(apiMeta, stats)
  const makeValues = formOptions.makes.map((m) => m.value)

  async function runPrediction(formValues: FormValues, pickedVariant: VehicleVariant | null, shouldScroll: boolean) {
    const { spec, errors: localErrors } = validateVehicleForm(formValues, formOptions)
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
      setResultSnapshot({ values: specToFormValues(spec), model: matched ? matched.model : null })
      if (shouldScroll) scrollResultsIfOffscreen()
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

  // Apply URL hash, load /api/meta, and predict initial defaults after mount.
  useEffect(() => {
    const { km: kmHash, price: priceHash, specPatch } = readPredictHash(location.hash)
    // oxlint-disable-next-line react/set-state-in-effect
    if (kmHash !== null) setKm(kmHash)
    if (priceHash !== null) setUserPrice(priceHash)

    // Use the list spelling for a hash make; keep an unknown one so validation can offer a hint.
    if (specPatch.make !== undefined) specPatch.make = preferListMake(specPatch.make, makeValues)
    const initialValues: FormValues = { ...DEFAULT_FORM_VALUES, ...specPatch }
    if (Object.keys(specPatch).length > 0) setValues(initialValues)

    void runPrediction(initialValues, null, false)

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
    // oxlint-disable-next-line react-hooks/exhaustive-deps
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
      guard.next()
      setPicked(null)
      if (state.kind === 'pending') {
        setState(previous ? { kind: 'result', prediction: previous } : { kind: 'idle' })
      }
    }
  }

  function applyHint(field: keyof VehicleSpec, hint: string) {
    const patch: Partial<FormValues> =
      field === 'cyl'
        ? { cyl: Number(hint) }
        : field === 'make'
          ? { make: preferListMake(hint, makeValues) }
          : { [field]: hint }
    edit(patch)
  }

  function handlePickVariant(variant: VehicleVariant) {
    const picked = variantToFormValues(variant)
    // Keep the API's make when it is not in the list; validation then flags it.
    const nextValues = { ...picked, make: preferListMake(picked.make, makeValues) }
    setPicked(variant)
    setValues(nextValues)
    setFieldErrors({})
    setFormError(null)
    void runPrediction(nextValues, variant, false)
  }

  function fillForm() {
    document.getElementById('formTitle')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    document.getElementById('fYear')?.focus({ preventScroll: true })
  }

  function handleClearPicked() {
    guard.next()
    setPicked(null)
    if (state.kind === 'pending') {
      setState(previous ? { kind: 'result', prediction: previous } : { kind: 'idle' })
    }
  }

  function handleReset() {
    guard.next()
    setPickerResetKey((k) => k + 1)
    setValues(DEFAULT_FORM_VALUES)
    setPicked(null)
    setFieldErrors({})
    setFormError(null)
    if (state.kind === 'pending') {
      setState(previous ? { kind: 'result', prediction: previous } : { kind: 'idle' })
    }
  }

  function submit() {
    void runPrediction(values, picked, true)
  }

  const activePrediction = state.kind === 'result' ? state.prediction : null
  const compareHref =
    activePrediction && resultSnapshot
      ? buildCompareHref(resultSnapshot.values, activePrediction, resultSnapshot.model)
      : null

  return (
    <>
      {/* [Hero] */}
      <section className="flex flex-col gap-2">
        <span className="chip bg-surface-container-low text-primary w-fit font-code uppercase">Predict</span>
        <div className="max-w-2xl flex flex-col gap-2">
          <h1 className="text-headline-xl-mobile md:font-headline-xl md:text-headline-xl">Predict CO₂ and fuel use.</h1>
          <p className="font-body-lg text-body-lg text-on-surface-variant">
            Enter a vehicle's specs to estimate emissions, fuel use and running cost.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
        <div className="lg:col-span-5 flex flex-col gap-space-lg">
          <CarSearchPicker
            key={pickerResetKey}
            fuelLabels={formOptions.fuelLabels}
            picked={picked}
            onFillForm={fillForm}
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
            onReset={handleReset}
            onSubmit={submit}
          />
        </div>
        <div className="lg:col-span-7 flex flex-col gap-space-lg">
          <ResultsPanel
            state={state}
            previous={previous}
            accuracySummary={formOptions.accuracySummary}
            typicalRmse={formOptions.typicalRmse}
            compareHref={compareHref}
          />
          <RunningCost
            prediction={
              activePrediction
                ? {
                    ...activePrediction,
                    fuelL100km: activePrediction.official
                      ? activePrediction.official.fuelL100km
                      : activePrediction.fuelL100km,
                    co2Gkm: activePrediction.official ? activePrediction.official.co2Gkm : activePrediction.co2Gkm,
                  }
                : null
            }
            km={km}
            price={predictPriceInput(userPrice, resultSnapshot?.values.fuel ?? values.fuel)}
            onKmChange={setKm}
            onPriceChange={setUserPrice}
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
