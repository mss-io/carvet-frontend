import type { ApiMeta } from '../../lib/types'
import { Icon } from '../Icon'
import { accuracyTiles, formatTrainedAt, inputRows } from './model-view'

export interface ModelCardProps {
  meta: ApiMeta | null
  unavailable: boolean
}

export function ModelCard({ meta, unavailable }: ModelCardProps) {
  if (!meta) {
    return (
      <section aria-labelledby="modelTitle" className="card flex flex-col gap-2">
        <h2 id="modelTitle" className="font-headline-sm text-headline-sm">
          Model
        </h2>
        <p className="font-body-sm text-body-sm text-on-surface-variant">
          {unavailable ? 'Model details are unavailable right now.' : 'Loading model details…'}
        </p>
      </section>
    )
  }

  const tiles = accuracyTiles(meta)
  const rows = inputRows(meta)
  const notes = Array.isArray(meta.notes) ? meta.notes : []
  const trained = formatTrainedAt(meta.trained_at)

  return (
    <section aria-labelledby="modelTitle" className="card flex flex-col gap-space-md">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="grid place-items-center size-10 shrink-0 rounded-xl bg-surface-container-low text-primary text-lg">
            <Icon name="brain-circuit" />
          </span>
          <div>
            <h2 id="modelTitle" className="font-headline-sm text-headline-sm">
              Model
            </h2>
            <p className="font-body-sm text-body-sm text-on-surface-variant">What the prediction API accepts and how accurate it is.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="chip bg-surface-container-low text-primary font-code">{meta.model_version}</span>
          {trained && (
            <span className="chip bg-surface-container-low text-on-surface-variant">
              <Icon name="calendar" /> Trained {trained}
            </span>
          )}
        </div>
      </div>

      {tiles.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-lg bg-surface-container-low p-3">
              <span className="eyebrow">{t.label}</span>
              <p className="font-headline-sm text-headline-sm tabular-nums">{t.value}</p>
              <p className="font-body-sm text-body-sm text-on-surface-variant">{t.sub}</p>
            </div>
          ))}
        </div>
      )}
      {meta.accuracy?.summary && (
        <p className="font-body-sm text-body-sm text-on-surface-variant">{meta.accuracy.summary}</p>
      )}

      <div>
        <h3 className="font-title text-title mb-1">Accepted inputs</h3>
        <ul className="flex flex-col divide-y divide-slate-200">
          {rows.map((r) => (
            <li key={r.key} className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3 py-3">
              <div className="sm:col-span-3">
                <p className="font-title text-title">{r.label}</p>
                <p className="eyebrow">{r.kind}</p>
              </div>
              <div className="sm:col-span-9 flex flex-col gap-1.5">
                <p className="font-code text-code">{r.accepted}</p>
                {r.labelled.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {r.labelled.map((l) => (
                      <span key={l.code} className="chip bg-surface-container-low text-on-surface-variant">
                        <span className="font-code text-primary">{l.code}</span> {l.label}
                      </span>
                    ))}
                  </div>
                )}
                {r.lowData.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-body-sm text-body-sm text-on-surface-variant">Low data:</span>
                    {r.lowData.map((v) => (
                      <span key={v} className="chip chip-moderate">
                        {v}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {notes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {notes.map((n) => (
            <li key={`${n.field}-${n.value}`} className="estimate-note w-fit">
              <Icon name="triangle-alert" /> {n.msg}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
