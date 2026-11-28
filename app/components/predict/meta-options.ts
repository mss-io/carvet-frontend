import type { ApiMeta, Stats, VehicleVariant } from '../../lib/types'
import { transLabel } from '../../lib/vehicle-labels'

export interface OptionItem {
  value: string
  label: string
  lowData: boolean
}

export interface FormOptions {
  yearRange: { min: number; max: number }
  engineRange: { min: number; max: number }
  cylinders: number[]
  makes: OptionItem[]
  classes: OptionItem[]
  transmissions: OptionItem[]
  fuels: OptionItem[]
  fuelLabels: Record<string, string>
  lowDataMakes: Set<string>
  accuracySummary: string | null
  typicalRmse: number
}

const KNOWN_CYLINDERS = [2, 3, 4, 5, 6, 8, 10, 12, 16]

function formatTransOption(code: string): string {
  const readable = transLabel(code)
  return readable && readable !== code ? `${readable} (${code})` : code
}

function toOptionItems(values: string[], lowData: string[], formatLabel?: (v: string) => string): OptionItem[] {
  const lowSet = new Set(lowData)
  return values.map((value) => {
    const isLow = lowSet.has(value)
    const base = formatLabel ? formatLabel(value) : value
    return {
      value,
      label: isLow ? `${base} (few examples)` : base,
      lowData: isLow,
    }
  })
}

export function buildFormOptions(meta: ApiMeta | null, fallback: Stats): FormOptions {
  if (!meta) {
    const years = fallback.domains.years
    const fuelLabels: Record<string, string> = {}
    for (const f of fallback.domains.fuels) fuelLabels[f.code] = f.label
    return {
      yearRange: { min: years[0] ?? 1995, max: years[years.length - 1] ?? 2026 },
      engineRange: { min: fallback.domains.engine.min, max: fallback.domains.engine.max },
      cylinders: fallback.domains.cylinders.slice(),
      makes: toOptionItems(fallback.domains.makes, []),
      classes: toOptionItems(fallback.domains.classes, []),
      transmissions: toOptionItems(fallback.domains.transmissions, [], formatTransOption),
      fuels: fallback.domains.fuels.map((f) => ({
        value: f.code,
        label: `${f.label} (${f.code})`,
        lowData: false,
      })),
      fuelLabels,
      lowDataMakes: new Set(),
      accuracySummary: null,
      typicalRmse: 0.631,
    }
  }

  const f = meta.fields
  const cylMin = f.cylinders.min
  const cylMax = f.cylinders.max
  const cylinders = KNOWN_CYLINDERS.filter((c) => c >= cylMin && c <= cylMax)
  const fuelLabels = f.fuel_type.labels ?? {}

  return {
    yearRange: { min: f.model_year.min, max: f.model_year.max },
    engineRange: { min: f.engine_size_l.min, max: f.engine_size_l.max },
    cylinders: cylinders.length ? cylinders : [cylMin],
    makes: toOptionItems(f.make.values, f.make.low_data),
    classes: toOptionItems(f.vehicle_class.values, f.vehicle_class.low_data),
    transmissions: toOptionItems(f.transmission.values, f.transmission.low_data, formatTransOption),
    fuels: toOptionItems(f.fuel_type.values, f.fuel_type.low_data, (code) => {
      const name = fuelLabels[code]
      return name ? `${name} (${code})` : code
    }),
    fuelLabels,
    lowDataMakes: new Set(f.make.low_data),
    accuracySummary: meta.accuracy.summary || null,
    typicalRmse: meta.accuracy.typical_rmse || 0.631,
  }
}

export function formatVariantLabel(
  v: VehicleVariant,
  fuelLabels: Record<string, string>,
  includeClass: boolean,
): string {
  const fuelName = fuelLabels[v.fuel]
  const fuelText = fuelName ? `${fuelName} (${v.fuel})` : v.fuel
  const parts = [`${v.engine.toFixed(1)} L`, `${v.cyl} cyl`, formatTransOption(v.trans), fuelText]
  if (includeClass) parts.unshift(v.cls)
  return parts.join(' · ')
}
