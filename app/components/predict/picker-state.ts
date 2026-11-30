import type { FieldError, FuelCode, Prediction, VehicleSpec, VehicleVariant } from '../../lib/types'
import type { FormOptions } from './meta-options'

export interface FormValues {
  year: string
  make: string
  cls: string
  engine: string
  cyl: number
  trans: string
  fuel: string
}

export const DEFAULT_FORM_VALUES: FormValues = {
  year: '2026',
  make: 'Toyota',
  cls: 'Sport utility vehicle: Small',
  engine: '2.5',
  cyl: 4,
  trans: 'AV',
  fuel: 'X',
}

export function specToFormValues(spec: VehicleSpec): FormValues {
  return {
    year: String(spec.year),
    make: spec.make,
    cls: spec.cls,
    engine: String(spec.engine),
    cyl: spec.cyl,
    trans: spec.trans,
    fuel: spec.fuel,
  }
}

export function variantToFormValues(v: VehicleVariant): FormValues {
  return {
    ...specToFormValues(v),
    engine: v.engine.toFixed(1),
  }
}

export function shouldAcceptYearEdit(prev: string, next: string, isPaste: boolean): boolean {
  if (isPaste) return true
  if (INT_PATTERN.test(next) && next.length > 4 && next.length > prev.length) return false
  return true
}

export function formMatchesVariant(values: FormValues, variant: VehicleVariant | null): boolean {
  if (!variant) return false
  const yearTrimmed = values.year.trim()
  const engineTrimmed = values.engine.trim()
  if (!yearTrimmed || !engineTrimmed) return false
  const year = Number(yearTrimmed)
  const engine = Number(engineTrimmed)
  if (!Number.isInteger(year) || !Number.isFinite(engine)) return false
  return (
    year === variant.year &&
    values.make.toLowerCase() === variant.make.toLowerCase() &&
    values.cls === variant.cls &&
    Math.round(engine * 10) === Math.round(variant.engine * 10) &&
    values.cyl === variant.cyl &&
    values.trans === variant.trans &&
    values.fuel === variant.fuel
  )
}

const INT_PATTERN = /^\d+$/
const DECIMAL_PATTERN = /^\d+(?:\.\d+)?$/

function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  let curr = new Array<number>(n + 1)
  for (let i = 1; i <= m; i++) {
    curr[0] = i
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
    }
    const tmp = prev
    prev = curr
    curr = tmp
  }
  return prev[n]
}

/** The list value matching `input` (trimmed, case-insensitive), or '' when the make is not in the list. */
export function canonicalMake(input: string, makes: readonly string[]): string {
  const needle = input.trim().toLowerCase()
  if (!needle) return ''
  return makes.find((m) => m.toLowerCase() === needle) ?? ''
}

/**
 * The list spelling when one matches; otherwise the input unchanged, so validation can still offer
 * a "Did you mean" hint and a make the live API knows survives the fallback list.
 */
export function preferListMake(input: string, makes: readonly string[]): string {
  return canonicalMake(input, makes) || input
}

export function findClosestMake(input: string, makes: readonly string[]): string | undefined {
  const needle = input.trim().toLowerCase()
  if (needle.length < 2) return undefined

  const prefixHit = makes.find((m) => m.toLowerCase().startsWith(needle))
  if (prefixHit) return prefixHit

  const maxDist = needle.length <= 3 ? 1 : 2
  let best: string | undefined
  let bestDist = maxDist + 1
  for (const make of makes) {
    const dist = levenshtein(needle, make.toLowerCase())
    if (dist < bestDist) {
      bestDist = dist
      best = make
    }
  }
  return best
}

export function validateVehicleForm(
  values: FormValues,
  options: Pick<FormOptions, 'yearRange' | 'engineRange' | 'makes'>,
): {
  spec: VehicleSpec | null
  errors: Partial<Record<keyof VehicleSpec, FieldError>>
} {
  const errors: Partial<Record<keyof VehicleSpec, FieldError>> = {}

  const yearTrimmed = values.year.trim()
  let year = NaN
  if (!INT_PATTERN.test(yearTrimmed)) {
    errors.year = { field: 'year', message: 'Enter a whole model year (for example, 2026).', type: 'int_type' }
  } else {
    year = Number(yearTrimmed)
    if (year < options.yearRange.min || year > options.yearRange.max) {
      errors.year = {
        field: 'year',
        message: `Model year must be between ${options.yearRange.min} and ${options.yearRange.max}.`,
        type: 'range',
      }
    }
  }

  const engineTrimmed = values.engine.trim()
  let engine = NaN
  if (!DECIMAL_PATTERN.test(engineTrimmed)) {
    errors.engine = { field: 'engine', message: 'Enter a valid engine size in litres.', type: 'float_type' }
  } else {
    engine = Number(engineTrimmed)
    if (engine < options.engineRange.min || engine > options.engineRange.max) {
      errors.engine = {
        field: 'engine',
        message: `Engine size must be between ${options.engineRange.min.toFixed(1)} and ${options.engineRange.max.toFixed(1)} L.`,
        type: 'range',
      }
    }
  }

  const makeTrimmed = values.make.trim()
  const makeValues = options.makes.map((m) => m.value)
  let resolvedMake = makeTrimmed
  if (!makeTrimmed) {
    errors.make = { field: 'make', message: 'Choose a make from the list.', type: 'value_error' }
  } else {
    const exact = canonicalMake(makeTrimmed, makeValues)
    if (exact) {
      resolvedMake = exact
    } else {
      const hint = findClosestMake(makeTrimmed, makeValues)
      errors.make = {
        field: 'make',
        message: hint ? `Unknown make '${makeTrimmed}'. Did you mean '${hint}'?` : `Unknown make '${makeTrimmed}'.`,
        type: 'value_error',
        ...(hint ? { hint } : {}),
      }
    }
  }

  if (errors.year || errors.engine || errors.make) {
    return { spec: null, errors }
  }

  return {
    spec: {
      year,
      make: resolvedMake,
      cls: values.cls,
      engine,
      cyl: values.cyl,
      trans: values.trans,
      fuel: values.fuel as FuelCode,
    },
    errors,
  }
}

export function nextActiveIndex(current: number, delta: 1 | -1, length: number): number {
  if (length <= 0) return -1
  if (current < 0 || current >= length) return delta > 0 ? 0 : length - 1
  return (current + delta + length) % length
}

export function sortYearsDescending(years: number[]): number[] {
  return years.slice().sort((a, b) => b - a)
}

export function buildCompareHref(values: FormValues, prediction: Prediction, model: string | null): string {
  const co2 = prediction.official ? prediction.official.co2Gkm : prediction.co2Gkm
  const comb = prediction.official ? prediction.official.fuelL100km : prediction.fuelL100km
  const params = new URLSearchParams({
    year: values.year,
    make: values.make,
    model: model || values.cls,
    cls: values.cls,
    engine: values.engine,
    cyl: String(values.cyl),
    trans: values.trans,
    fuel: values.fuel,
    comb: String(comb),
    co2: String(co2),
    predicted: prediction.official ? '0' : '1',
  })
  return `/compare#add=${encodeURIComponent(params.toString())}`
}
