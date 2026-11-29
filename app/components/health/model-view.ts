// Pure view logic for the model section of /health, built from /api/meta.
import type { ApiCategoryField, ApiMeta, ApiNumericField } from '../../lib/types'

export interface InputRow {
  key: string
  label: string
  kind: 'Numeric' | 'Categorical'
  accepted: string
  /** Category values with a code and a human label, for example fuel types. */
  labelled: { code: string; label: string }[]
  lowData: string[]
}

const FIELD_ORDER: { key: keyof ApiMeta['fields']; label: string; unit?: string; grouping?: boolean; digits?: number }[] = [
  { key: 'model_year', label: 'Model year', grouping: false },
  { key: 'make', label: 'Make' },
  { key: 'vehicle_class', label: 'Vehicle class' },
  { key: 'engine_size_l', label: 'Engine size', unit: 'L', digits: 1 },
  { key: 'cylinders', label: 'Cylinders' },
  { key: 'transmission', label: 'Transmission' },
  { key: 'fuel_type', label: 'Fuel type' },
]

function fmtNum(n: number, digits = 0, grouping = true): string {
  return n.toLocaleString('en-CA', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: grouping })
}

export function inputRows(meta: ApiMeta): InputRow[] {
  const rows: InputRow[] = []
  for (const f of FIELD_ORDER) {
    const field = meta.fields?.[f.key] as ApiNumericField | ApiCategoryField | undefined
    if (!field) continue
    if (field.type === 'category') {
      const values = Array.isArray(field.values) ? field.values : []
      const labels = field.labels ?? {}
      rows.push({
        key: f.key,
        label: f.label,
        kind: 'Categorical',
        accepted: `${fmtNum(values.length)} ${values.length === 1 ? 'value' : 'values'}`,
        labelled: values.filter((v) => labels[v]).map((v) => ({ code: v, label: labels[v] })),
        lowData: Array.isArray(field.low_data) ? field.low_data : [],
      })
    } else {
      const unit = f.unit ? ` ${f.unit}` : ''
      rows.push({
        key: f.key,
        label: f.label,
        kind: 'Numeric',
        accepted: `${fmtNum(field.min, f.digits, f.grouping)} to ${fmtNum(field.max, f.digits, f.grouping)}${unit}`,
        labelled: [],
        lowData: [],
      })
    }
  }
  return rows
}

/** `trained_at` is a calendar date; format it in UTC so no time zone shifts the day. */
export function formatTrainedAt(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
}

export interface AccuracyTile {
  label: string
  value: string
  sub: string
}

export function accuracyTiles(meta: ApiMeta): AccuracyTile[] {
  const a = meta.accuracy
  if (!a) return []
  const err = (n: number) => (Number.isFinite(n) ? `${fmtNum(n, 2)} L/100 km` : '—')
  return [
    { label: 'Typical error', value: err(a.typical_rmse), sub: 'Root-mean-square error, typical vehicle' },
    { label: 'Unfamiliar vehicles', value: err(a.new_vehicle_rmse), sub: 'RMSE for a vehicle unlike the training data' },
    {
      label: 'Within 1 L/100 km',
      value: Number.isFinite(a.within_1_0) ? `${fmtNum(a.within_1_0 * 100, 1)}%` : '—',
      sub: 'Share of predictions this close to the rating',
    },
  ]
}
