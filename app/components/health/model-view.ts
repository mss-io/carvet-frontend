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

/**
 * Shows the calendar date written in `trained_at`, ignoring any time or offset, so neither the
 * viewer's time zone nor UTC conversion can move it to another day. Null when there is nothing to show.
 */
export function formatTrainedAt(value: string | null | undefined): string | null {
  if (!value || !value.trim()) return null
  const day = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim())?.[1]
  if (!day) return value.trim()
  const d = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return value.trim()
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
