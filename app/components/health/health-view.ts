// Pure view logic for the /api/health dashboard.

export interface HealthPayload {
  status: string | null
  modelVersion: string | null
  modelShaOk: boolean | null
  searchRows: number | null
  db: string | null
  uptimeS: number | null
}

export type OverallState = 'checking' | 'operational' | 'degraded' | 'down'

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

export function overallState(sample: HealthSample | null): OverallState {
  if (!sample) return 'checking'
  const p = sample.payload
  if (!p || p.status === null) return 'down'
  if (!isOk(p.status)) return sample.httpStatus >= 500 && !isOk(p.db) ? 'down' : 'degraded'
  if (sample.httpStatus >= 400) return 'degraded'
  if (p.db !== null && !isOk(p.db)) return 'degraded'
  if (p.modelShaOk === false) return 'degraded'
  return 'operational'
}

export const STATE_COPY: Record<OverallState, { title: string; text: string }> = {
  checking: { title: 'Checking status…', text: 'Contacting the CarVet API.' },
  operational: {
    title: 'All systems operational',
    text: 'The prediction API, database and model are healthy.',
  },
  degraded: {
    title: 'Degraded service',
    text: 'The API is answering, but at least one component reports a problem.',
  },
  down: {
    title: 'API unreachable',
    text: 'The prediction service did not return a health report. Predict and search may be unavailable.',
  },
}

export function buildChecks(sample: HealthSample | null): CheckRow[] {
  const p = sample?.payload ?? null
  const reached = sample !== null && sample.httpStatus !== 0
  const api: CheckRow = {
    key: 'api',
    label: 'API service',
    description: 'Reports its own status through the Cloudflare Worker proxy.',
    state: !sample ? 'unknown' : !p ? 'fail' : isOk(p.status) ? 'ok' : 'warn',
    value: !sample ? 'Pending' : p?.status ?? (reached ? `HTTP ${sample.httpStatus}` : 'No response'),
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
  const lat = history.map((s) => s.latencyMs).filter((v): v is number => v !== null)
  const ok = history.filter((s) => overallState(s) === 'operational').length
  return {
    min: lat.length ? Math.min(...lat) : null,
    avg: lat.length ? lat.reduce((a, b) => a + b, 0) / lat.length : null,
    max: lat.length ? Math.max(...lat) : null,
    successRate: history.length ? ok / history.length : null,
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
