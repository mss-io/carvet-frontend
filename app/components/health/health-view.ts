// Pure view logic for the /api/health dashboard.

export interface HealthPayload {
  status: string | null
  version: string | null
  modelVersion: string | null
  modelShaOk: boolean | null
  searchRows: number | null
  db: string | null
  uptimeS: number | null
}

export type OverallState = 'checking' | 'operational' | 'degraded' | 'limited' | 'down'

export interface HealthSample {
  /** Epoch ms when the response arrived. */
  at: number
  /** Round-trip time in ms, or null when the request never completed. */
  latencyMs: number | null
  /** HTTP status, or 0 for a network failure. */
  httpStatus: number
  payload: HealthPayload | null
  /** Raw JSON body as received, for the raw view. */
  raw: unknown
}

export interface CheckRow {
  key: string
  label: string
  description: string
  state: 'ok' | 'warn' | 'fail' | 'unknown'
  value: string
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null)

export function parseHealth(body: unknown): HealthPayload | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const b = body as Record<string, unknown>
  const payload: HealthPayload = {
    status: str(b.status),
    version: str(b.version),
    modelVersion: str(b.model_version),
    modelShaOk: bool(b.model_sha256_ok),
    searchRows: num(b.search_rows),
    db: str(b.db),
    uptimeS: num(b.uptime_s),
  }
  // A body with none of the known fields (for example a proxy error) is not a health payload.
  return Object.values(payload).every((v) => v === null) ? null : payload
}

const isOk = (v: string | null) => v !== null && v.toLowerCase() === 'ok'

/**
 * Derived from the same rows the Components list shows, so the hero and the list always agree.
 * 'down' is reserved for "no health report at all"; any parsed report is operational or degraded.
 */
export function overallState(sample: HealthSample | null): OverallState {
  if (!sample) return 'checking'
  if (!sample.payload) return sample.httpStatus === 429 ? 'limited' : 'down'
  const problem = buildChecks(sample).some((c) => c.state === 'warn' || c.state === 'fail')
  return problem ? 'degraded' : 'operational'
}

export const STATE_COPY: Record<OverallState, { title: string; text: string }> = {
  checking: { title: 'Checking status…', text: 'Contacting the CarVet API.' },
  operational: {
    title: 'All systems operational',
    text: 'The prediction API, database and model are healthy.',
  },
  degraded: {
    title: 'Degraded service',
    text: 'The API returned a health report, but at least one component reports a problem.',
  },
  limited: {
    title: 'Rate limited, retrying',
    text: 'Too many requests from this browser in the last minute. The next check will try again.',
  },
  down: {
    title: 'API unreachable',
    text: 'The prediction service did not return a health report. Predict and search may be unavailable.',
  },
}

export function buildChecks(sample: HealthSample | null): CheckRow[] {
  const p = sample?.payload ?? null
  const api: CheckRow = {
    key: 'api',
    label: 'API service',
    description: 'Reports its own status through the Cloudflare Worker proxy.',
    ...apiRow(sample),
  }
  const db: CheckRow = {
    key: 'db',
    label: 'Database',
    description: 'Vehicle lookup store used by search and variants.',
    state: p?.db == null ? 'unknown' : isOk(p.db) ? 'ok' : 'fail',
    value: p?.db ?? 'Unknown',
  }
  const model: CheckRow = {
    key: 'model',
    label: 'Model integrity',
    description: 'SHA-256 of the loaded model artefact matches the published checksum.',
    state: p?.modelShaOk == null ? 'unknown' : p.modelShaOk ? 'ok' : 'fail',
    value: p?.modelShaOk == null ? 'Unknown' : p.modelShaOk ? 'Verified' : 'Mismatch',
  }
  const search: CheckRow = {
    key: 'search',
    label: 'Search index',
    description: 'Vehicles available to the Find a car picker.',
    state: p?.searchRows == null ? 'unknown' : p.searchRows > 0 ? 'ok' : 'fail',
    value: p?.searchRows == null ? 'Unknown' : `${formatCount(p.searchRows)} rows`,
  }
  return [api, db, model, search]
}

export function formatVersion(version: string | null | undefined): string | null {
  const clean = str(version)
  if (!clean) return null
  return clean.startsWith('v') || clean.startsWith('V') ? `v${clean.slice(1)}` : `v${clean}`
}

export function resolveBackendVersion(
  payload: HealthPayload | null,
  meta: { version?: string } | null,
): string | null {
  return formatVersion(payload?.version ?? meta?.version)
}

function apiRow(sample: HealthSample | null): Pick<CheckRow, 'state' | 'value'> {
  if (!sample) return { state: 'unknown', value: 'Pending' }
  const p = sample.payload
  if (!p) {
    if (sample.httpStatus === 429) return { state: 'unknown', value: 'Rate limited' }
    return { state: 'fail', value: sample.httpStatus === 0 ? 'No response' : `HTTP ${sample.httpStatus}` }
  }
  const ver = formatVersion(p.version)
  const http = sample.httpStatus >= 400 ? `HTTP ${sample.httpStatus}` : null
  const parts = (head: string) => [head, ver, http].filter(Boolean).join(' · ')
  if (p.status === null) return { state: 'warn', value: parts('Not reported') }
  return { state: isOk(p.status) && !http ? 'ok' : 'warn', value: parts(p.status) }
}

export function formatCount(n: number): string {
  return n.toLocaleString('en-CA')
}

export function formatUptime(totalSeconds: number | null): string {
  if (totalSeconds === null || !Number.isFinite(totalSeconds) || totalSeconds < 0) return '—'
  const s = Math.floor(totalSeconds)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m ${sec}s`
  if (m > 0) return `${m}m ${sec}s`
  return `${sec}s`
}

/** Uptime advanced locally from the last report, so the counter ticks between checks. */
export function liveUptime(sample: HealthSample | null, now: number): number | null {
  const base = sample?.payload?.uptimeS ?? null
  if (base === null || !sample) return null
  return base + Math.max(0, (now - sample.at) / 1000)
}

export function formatLatency(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—'
  return `${Math.round(ms).toLocaleString('en-CA')} ms`
}

/** For latency inside a sentence, where a bare '—' would be an em-dash in prose. */
export function describeLatency(ms: number | null): string {
  return ms === null || !Number.isFinite(ms) ? 'no response' : formatLatency(ms)
}

/** Whether the auto-refresh tick should start a check now. */
export function isCheckDue(opts: {
  autoRefresh: boolean
  checking: boolean
  hidden: boolean
  lastAt: number | null
  now: number | null
  intervalMs: number
}): boolean {
  const { autoRefresh, checking, hidden, lastAt, now, intervalMs } = opts
  if (!autoRefresh || checking || hidden || lastAt === null || now === null) return false
  return now - lastAt >= intervalMs
}

export const HISTORY_LIMIT = 30

export function pushSample(history: readonly HealthSample[], sample: HealthSample, limit = HISTORY_LIMIT): HealthSample[] {
  const next = [...history, sample]
  return next.length > limit ? next.slice(next.length - limit) : next
}

export interface LatencySummary {
  min: number | null
  avg: number | null
  max: number | null
  successRate: number | null
}

export function summarize(history: readonly HealthSample[]): LatencySummary {
  // Only round trips that came back with a health report reflect API latency; a Worker
  // 429 or proxy error answers in a few ms and would drag Min and Avg down.
  const lat = history
    .filter((s) => s.payload !== null)
    .map((s) => s.latencyMs)
    .filter((v): v is number => v !== null)
  // Rate-limited checks say nothing about the API itself, so they do not count either way.
  const judged = history.filter((s) => overallState(s) !== 'limited')
  const ok = judged.filter((s) => overallState(s) === 'operational').length
  return {
    min: lat.length ? Math.min(...lat) : null,
    avg: lat.length ? lat.reduce((a, b) => a + b, 0) / lat.length : null,
    max: lat.length ? Math.max(...lat) : null,
    successRate: judged.length ? ok / judged.length : null,
  }
}

/** Bar heights (0..1) for the check history strip; failed checks draw full height. */
export function barHeights(history: readonly HealthSample[]): number[] {
  const max = Math.max(1, ...history.map((s) => s.latencyMs ?? 0))
  return history.map((s) => (s.latencyMs === null ? 1 : Math.max(0.08, s.latencyMs / max)))
}

export function formatClock(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
}

export function formatPercent(ratio: number | null): string {
  if (ratio === null) return '—'
  return `${(ratio * 100).toLocaleString('en-CA', { maximumFractionDigits: 1 })}%`
}
