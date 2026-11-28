export interface HBarItem {
  label: string
  value: number
  color: string
  badge?: string
}

/** Horizontal bar chart with zero baseline and scale axis. */
export function HBarChart({ unit, items }: { unit: string; items: HBarItem[] }) {
  const max = Math.max(...items.map((i) => i.value)) || 1
  const mid = Math.round(max / 2)
  return (
    <div className="flex flex-col gap-3">
      {items.map((it, i) => {
        const pct = Math.round((it.value / max) * 1000) / 10
        // Keyed by position: labels need not be unique (same make+model, different year).
        return (
          <div key={i} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2 font-body-sm text-body-sm">
              <span className="text-on-surface flex items-center gap-2">
                <span>{it.label}</span>
                {it.badge && <span className="chip chip-low">{it.badge}</span>}
              </span>
              <span className="font-code text-code tabular-nums text-on-surface">
                {it.value} {unit}
              </span>
            </div>
            <svg className="block w-full h-3" role="img" aria-label={`${it.label}: ${it.value} ${unit}`}>
              <rect className="fill-surface-container" x="0" y="0" width="100%" height="12" rx="6" />
              <rect data-bar width={`${pct}%`} height="12" rx="6" fill={it.color} />
            </svg>
          </div>
        )
      })}
      <div className="flex justify-between border-t border-slate-200 pt-1.5 font-code text-label-sm text-on-surface-variant">
        <span>0 {unit}</span>
        <span>{mid} {unit}</span>
        <span>{max} {unit}</span>
      </div>
    </div>
  )
}
