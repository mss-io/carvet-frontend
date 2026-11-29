import type { ApiMeta } from '../../lib/types'
import { Icon } from '../Icon'
import type { IconName } from '../icons'
import {
  HISTORY_LIMIT,
  STATE_COPY,
  barHeights,
  buildChecks,
  formatClock,
  formatCount,
  describeLatency,
  formatLatency,
  formatPercent,
  formatUptime,
  formatVersion,
  liveUptime,
  overallState,
  resolveBackendVersion,
  summarize,
  type CheckRow,
  type HealthSample,
  type OverallState,
} from './health-view'
import { ModelCard } from './ModelCard'

const HERO: Record<OverallState, string> = {
  checking: 'bg-linear-to-br from-inverse-surface to-tertiary text-on-primary',
  operational: 'bg-linear-to-br from-primary to-secondary text-on-primary',
  degraded: 'bg-linear-to-br from-band-moderate to-band-elevated text-on-surface',
  limited: 'bg-linear-to-br from-tertiary to-inverse-surface text-on-primary',
  down: 'bg-linear-to-br from-error to-band-severe text-on-primary',
}

const HERO_ICON: Record<OverallState, IconName> = {
  checking: 'activity',
  operational: 'shield-check',
  degraded: 'triangle-alert',
  limited: 'history',
  down: 'x',
}

const BAR: Record<OverallState, string> = {
  checking: 'bg-slate-300',
  operational: 'bg-primary-container',
  degraded: 'bg-band-moderate',
  limited: 'bg-tertiary',
  down: 'bg-error',
}

const CHECK_STYLE: Record<CheckRow['state'], { icon: IconName; iconClass: string; chip: string; label: string }> = {
  ok: { icon: 'circle-check', iconClass: 'text-primary-container', chip: 'chip-low', label: 'Healthy' },
  warn: { icon: 'triangle-alert', iconClass: 'text-band-elevated', chip: 'chip-moderate', label: 'Warning' },
  fail: { icon: 'x', iconClass: 'text-error', chip: 'chip-severe', label: 'Failing' },
  unknown: { icon: 'info', iconClass: 'text-tertiary', chip: 'bg-surface-container-low text-tertiary', label: 'Unknown' },
}

const CHECK_ICON: Record<string, IconName> = {
  api: 'zap',
  db: 'database',
  model: 'cpu',
  search: 'list',
}

export interface HealthDashboardProps {
  history: readonly HealthSample[]
  checking: boolean
  now: number | null
  nextAt: number | null
  autoRefresh: boolean
  appVersion: string
  meta: ApiMeta | null
  metaUnavailable: boolean
  onCheckNow: () => void
  onToggleAutoRefresh: () => void
}

function Kpi({ icon, label, value, sub }: { icon: IconName; label: string; value: string; sub: string }) {
  return (
    <div className="card p-4 md:p-5 flex flex-col gap-2 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow">{label}</span>
        <span className="grid place-items-center size-8 rounded-lg bg-surface-container-low text-primary">
          <Icon name={icon} />
        </span>
      </div>
      <p className="font-metric-stat text-headline-lg md:text-metric-stat tabular-nums truncate">{value}</p>
      <p className="font-body-sm text-body-sm text-on-surface-variant truncate">{sub}</p>
    </div>
  )
}

export function HealthDashboard({
  history,
  checking,
  now,
  nextAt,
  autoRefresh,
  appVersion,
  meta,
  metaUnavailable,
  onCheckNow,
  onToggleAutoRefresh,
}: HealthDashboardProps) {
  const latest = history.at(-1) ?? null
  const state = overallState(latest)
  const copy = STATE_COPY[state]
  const p = latest?.payload ?? null
  const checks = buildChecks(latest)
  const healthyCount = checks.filter((c) => c.state === 'ok').length
  const summary = summarize(history)
  const heights = barHeights(history)
  const padding = Math.max(0, HISTORY_LIMIT - history.length)
  const uptime = now === null ? null : liveUptime(latest, now)
  const secondsToNext = nextAt !== null && now !== null ? Math.max(0, Math.ceil((nextAt - now) / 1000)) : null
  const backendVersion = resolveBackendVersion(p, meta)
  const frontendVersion = formatVersion(appVersion) ?? appVersion

  return (
    <>
      {/* [Header] */}
      <section className="flex flex-col md:flex-row md:items-end md:justify-between gap-space-md">
        <div className="flex flex-col gap-2">
          <span className="chip bg-surface-container-low text-primary w-fit font-code uppercase">System status</span>
          <h1 className="text-headline-xl-mobile md:font-headline-xl md:text-headline-xl">System health</h1>
          <p className="font-body-lg text-body-lg text-on-surface-variant max-w-2xl">
            Live checks of the API behind Predict, Find a car and Compare, refreshed every 30 seconds, plus details of the model it serves.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-secondary"
            aria-pressed={autoRefresh}
            onClick={onToggleAutoRefresh}
          >
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${autoRefresh ? 'bg-primary-container' : 'bg-slate-300'}`}
            />
            Auto-refresh {autoRefresh ? 'on' : 'off'}
          </button>
          <button type="button" className="btn-primary" onClick={onCheckNow} disabled={checking}>
            <Icon name="rotate-ccw" className={checking ? 'motion-safe:animate-spin' : undefined} />
            {checking ? 'Checking…' : 'Check now'}
          </button>
        </div>
      </section>

      {/* [Overall status] */}
      <section
        aria-label="Overall status"
        className={`relative overflow-hidden rounded-xl shadow-lg p-space-lg md:p-space-xl ${HERO[state]}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-white/10 blur-2xl"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-space-lg">
          <div className="flex items-start gap-4">
            <span className="relative grid place-items-center size-14 shrink-0 rounded-2xl bg-white/15 text-3xl">
              <Icon name={HERO_ICON[state]} />
              {state === 'operational' && (
                <span aria-hidden="true" className="absolute -right-1 -top-1 flex size-3.5">
                  <span className="absolute inline-flex size-full rounded-full bg-on-primary-container opacity-75 motion-safe:animate-ping" />
                  <span className="relative inline-flex size-3.5 rounded-full bg-on-primary-container" />
                </span>
              )}
            </span>
            <div className="flex flex-col gap-1">
              {/* Only the status copy is live; the per-second countdown below would be re-announced every tick. */}
              <div aria-live="polite" aria-atomic="true" className="flex flex-col gap-1">
                <h2 className="font-headline-lg text-headline-lg">{copy.title}</h2>
                <p className="font-body-md text-body-md opacity-90">{copy.text}</p>
              </div>
              <p className="font-code text-code opacity-80 mt-1">
                {latest ? `Last checked ${formatClock(latest.at)}` : 'Waiting for the first check'}
                {secondsToNext !== null && latest && ` · next in ${secondsToNext}s`}
                {!autoRefresh && latest && ' · auto-refresh paused'}
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-2 sm:gap-3 lg:min-w-96">
            {[
              ['Components', latest ? `${healthyCount}/${checks.length}` : '—'],
              ['Response', formatLatency(latest?.latencyMs ?? null)],
              ['HTTP', latest ? (latest.httpStatus === 0 ? 'None' : String(latest.httpStatus)) : '—'],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-white/15 px-3 py-2">
                <dt className="font-label-sm text-label-sm uppercase opacity-80">{label}</dt>
                <dd className="font-headline-sm text-headline-sm tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* [KPIs] */}
      <section aria-label="Key figures" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md">
        <Kpi icon="history" label="Uptime" value={formatUptime(uptime)} sub="Since the API process last started" />
        <Kpi
          icon="zap"
          label="Response time"
          value={formatLatency(latest?.latencyMs ?? null)}
          sub={summary.avg === null ? 'Round trip from this browser' : `Average ${formatLatency(summary.avg)} this session`}
        />
        <Kpi
          icon="car"
          label="Search index"
          value={p?.searchRows == null ? '—' : formatCount(p.searchRows)}
          sub="Vehicles available to Find a car"
        />
        <Kpi
          icon="brain-circuit"
          label="Model"
          value={p?.modelVersion ?? '—'}
          sub={p?.modelShaOk == null ? 'Checksum not reported' : p.modelShaOk ? 'SHA-256 checksum verified' : 'Checksum mismatch'}
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md">
        {/* [Components] */}
        <section aria-labelledby="componentsTitle" className="card lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="componentsTitle" className="font-headline-sm text-headline-sm">
              Components
            </h2>
            <span className="font-code text-code text-on-surface-variant">
              {latest ? `${healthyCount} of ${checks.length} healthy` : 'Pending'}
            </span>
          </div>
          <ul className="flex flex-col divide-y divide-slate-200">
            {checks.map((c) => {
              const s = CHECK_STYLE[c.state]
              return (
                <li key={c.key} className="flex items-center gap-3 py-3">
                  <span className="grid place-items-center size-10 shrink-0 rounded-xl bg-surface-container-low text-primary text-lg">
                    <Icon name={CHECK_ICON[c.key] ?? 'activity'} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-title text-title">{c.label}</p>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">{c.description}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className={`chip ${s.chip}`}>
                      <Icon name={s.icon} className={s.iconClass} /> {s.label}
                    </span>
                    <span className="font-code text-code text-on-surface-variant">{c.value}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>

        {/* [Response history] */}
        <section aria-labelledby="historyTitle" className="card lg:col-span-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="historyTitle" className="font-headline-sm text-headline-sm">
              Recent checks
            </h2>
            <span className="font-code text-code text-on-surface-variant">
              last {HISTORY_LIMIT} · this session
            </span>
          </div>
          <div
            role="img"
            aria-label={
              history.length
                ? `${history.length} checks, ${summary.successRate === null ? 'none judged' : `${formatPercent(summary.successRate)} fully healthy`}, average ${describeLatency(summary.avg)}`
                : 'No checks yet'
            }
            className="flex items-end gap-1 h-32 rounded-lg bg-surface-container-low p-2"
          >
            {Array.from({ length: padding }, (_, i) => (
              <span key={`pad-${i}`} className="flex-1 h-1 rounded-sm bg-slate-200" />
            ))}
            {history.map((s, i) => {
              const st = overallState(s)
              return (
                <span
                  key={s.at}
                  title={`${formatClock(s.at)} · ${describeLatency(s.latencyMs)} · ${STATE_COPY[st].title}`}
                  className={`flex-1 rounded-sm transition-[height] ${BAR[st]}`}
                  style={{ height: `${Math.round(heights[i] * 100)}%` }}
                />
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-body-sm text-body-sm text-on-surface-variant">
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-sm bg-primary-container" /> Healthy
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-sm bg-band-moderate" /> Degraded
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-sm bg-error" /> Down
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-sm bg-tertiary" /> Rate limited
            </span>
          </div>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              ['Min', formatLatency(summary.min)],
              ['Avg', formatLatency(summary.avg)],
              ['Max', formatLatency(summary.max)],
              ['Healthy', formatPercent(summary.successRate)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-surface-container-low px-2 py-2">
                <dt className="eyebrow">{label}</dt>
                <dd className="font-title text-title tabular-nums truncate">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* [Model, from /api/meta] */}
      <ModelCard meta={meta} unavailable={metaUnavailable} />

      {/* [Raw response] */}
      <details className="card">
        <summary className="cursor-pointer font-title text-title flex items-center gap-2">
          <Icon name="file-text" className="text-primary" /> Raw response
        </summary>
        <p className="font-body-sm text-body-sm text-on-surface-variant mt-2">
          This page reads two JSON endpoints that scripts and monitors can call directly:{' '}
          <code className="font-code text-code bg-surface-container-low rounded px-1.5 py-0.5">/api/health</code> and{' '}
          <code className="font-code text-code bg-surface-container-low rounded px-1.5 py-0.5">/api/meta</code>. Latest
          health response:
        </p>
        <pre className="font-code text-code bg-inverse-surface text-on-primary rounded-lg p-4 mt-3 overflow-x-auto">
          {latest ? JSON.stringify(latest.raw, null, 2) : 'No response yet.'}
        </pre>
      </details>

      <p className="font-code text-code text-tertiary text-center">
        CarVet frontend {frontendVersion}
        {backendVersion && ` · Backend ${backendVersion}`}
      </p>
    </>
  )
}
