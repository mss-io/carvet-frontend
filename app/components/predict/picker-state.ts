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

export function variantToFormValues(v: VehicleVariant): FormValues {
  return {
    year: String(v.year),
    make: v.make,
    cls: v.cls,
    engine: v.engine.toFixed(1),
    cyl: v.cyl,
    trans: v.trans,
    fuel: v.fuel,
  }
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
    values.make === variant.make &&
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

export function findClosestMake(input: string, makes: readonly string[]): string | undefined {
  const needle = input.trim().toLowerCase()
  if (!needle) return undefined

  if (needle.length >= 2) {
    const prefixHit = makes.find((m) => m.toLowerCase().startsWith(needle))
    if (prefixHit) return prefixHit
  }

  let best: string | undefined
  let bestDist = 3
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
  let canonicalMake = makeTrimmed
  if (!makeTrimmed) {
    errors.make = { field: 'make', message: 'Enter a vehicle make (for example, Toyota).', type: 'value_error' }
  } else {
    const exact = makeValues.find((m) => m.toLowerCase() === makeTrimmed.toLowerCase())
    if (exact) {
      canonicalMake = exact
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
      make: canonicalMake,
      cls: values.cls,
      engine,
      cyl: values.cyl,
      trans: values.trans,
      fuel: values.fuel as FuelCode,
    },
    errors,
  }
}

export function validateNumericInputs(values: FormValues): {
  spec: VehicleSpec | null
  errors: Partial<Record<keyof VehicleSpec, FieldError>>
} {
  const errors: Partial<Record<keyof VehicleSpec, FieldError>> = {}
  const yearTrimmed = values.year.trim()
  const year = yearTrimmed === '' ? NaN : Number(yearTrimmed)
  if (!Number.isInteger(year)) {
    errors.year = { field: 'year', message: 'Enter a whole model year (for example, 2026).', type: 'int_type' }
  }

  const engineTrimmed = values.engine.trim()
  const engine = engineTrimmed === '' ? NaN : Number(engineTrimmed)
  if (!Number.isFinite(engine)) {
    errors.engine = { field: 'engine', message: 'Enter a valid engine size in litres.', type: 'float_type' }
  }

  if (errors.year || errors.engine) {
    return { spec: null, errors }
  }

  return {
    spec: {
      year,
      make: values.make,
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
