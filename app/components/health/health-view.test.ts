import { describe, expect, it } from 'vitest'
import {
  barHeights,
  buildChecks,
  describeLatency,
  isCheckDue,
  formatLatency,
  formatUptime,
  formatVersion,
  liveUptime,
  overallState,
  parseHealth,
  pushSample,
  resolveBackendVersion,
  summarize,
  type HealthSample,
} from './health-view'

const healthy = {
  status: 'ok',
  version: '1.0.2',
  model_version: 'v1',
  model_sha256_ok: true,
  search_rows: 29181,
  db: 'ok',
  uptime_s: 11082,
}

function sample(body: unknown, overrides: Partial<HealthSample> = {}): HealthSample {
  return { at: 1_000_000, latencyMs: 120, httpStatus: 200, payload: parseHealth(body), raw: body, ...overrides }
}

describe('parseHealth', () => {
  it('maps the API payload', () => {
    expect(parseHealth(healthy)).toEqual({
      status: 'ok',
      version: '1.0.2',
      modelVersion: 'v1',
      modelShaOk: true,
      searchRows: 29181,
      db: 'ok',
      uptimeS: 11082,
    })
  })
  it('rejects non-objects and bodies without known fields', () => {
    expect(parseHealth(null)).toBeNull()
    expect(parseHealth([1])).toBeNull()
    expect(parseHealth({ detail: [{ msg: 'x' }] })).toBeNull()
  })
  it('ignores wrongly typed fields', () => {
    expect(parseHealth({ status: 'ok', search_rows: '12' })?.searchRows).toBeNull()
  })
})

describe('overallState', () => {
  it('is checking before the first sample', () => {
    expect(overallState(null)).toBe('checking')
  })
  it('is operational when everything is ok', () => {
    expect(overallState(sample(healthy))).toBe('operational')
  })
  it('is degraded when the model checksum fails or the db is not ok', () => {
    expect(overallState(sample({ ...healthy, model_sha256_ok: false }))).toBe('degraded')
    expect(overallState(sample({ ...healthy, db: 'error' }))).toBe('degraded')
    expect(overallState(sample({ ...healthy, status: 'degraded' }, { httpStatus: 503 }))).toBe('degraded')
  })
  it('is down only when no health report came back', () => {
    expect(overallState(sample(null, { httpStatus: 0, latencyMs: null }))).toBe('down')
    expect(overallState(sample({ detail: [] }, { httpStatus: 502 }))).toBe('down')
  })
  it('is degraded, not down, for any parsed report with a problem', () => {
    expect(overallState(sample({ status: 'error', db: 'error', model_version: 'v1' }, { httpStatus: 503 }))).toBe('degraded')
    expect(overallState(sample({ db: 'ok', search_rows: 29181 }))).toBe('degraded')
  })
  it('agrees with the Components list when the search index is empty', () => {
    const s = sample({ ...healthy, search_rows: 0 })
    expect(buildChecks(s).find((r) => r.key === 'search')?.state).toBe('fail')
    expect(overallState(s)).toBe('degraded')
  })
  it('reports rate limiting separately from an outage', () => {
    const s = sample({ detail: [{ loc: [], msg: 'Too many requests.', type: 'rate_limited' }] }, { httpStatus: 429 })
    expect(overallState(s)).toBe('limited')
    expect(buildChecks(s)[0]).toMatchObject({ state: 'unknown', value: 'Rate limited' })
  })
})

describe('buildChecks', () => {
  it('reports all four components for a healthy payload', () => {
    const rows = buildChecks(sample(healthy))
    expect(rows.map((r) => [r.key, r.state, r.value])).toEqual([
      ['api', 'ok', 'ok · v1.0.2'],
      ['db', 'ok', 'ok'],
      ['model', 'ok', 'Verified'],
      ['search', 'ok', '29,181 rows'],
    ])
  })
  it('omits the version suffix when the payload does not report one', () => {
    const { version: _v, ...withoutVersion } = healthy
    expect(buildChecks(sample(withoutVersion))[0]).toMatchObject({ state: 'ok', value: 'ok' })
  })
  it('marks everything unknown while pending and the API failed when unreachable', () => {
    expect(buildChecks(null).every((r) => r.state === 'unknown')).toBe(true)
    const rows = buildChecks(sample(null, { httpStatus: 0 }))
    expect(rows[0]).toMatchObject({ state: 'fail', value: 'No response' })
  })
  it('shows an HTTP error status as a component problem so the list matches the hero', () => {
    const s = sample(healthy, { httpStatus: 503 })
    expect(buildChecks(s)[0]).toMatchObject({ state: 'warn', value: 'ok · v1.0.2 · HTTP 503' })
    expect(overallState(s)).toBe('degraded')
  })
  it('warns when the report has no status field', () => {
    expect(buildChecks(sample({ db: 'ok' }))[0]).toMatchObject({ state: 'warn', value: 'Not reported' })
  })
  it('flags a checksum mismatch', () => {
    expect(buildChecks(sample({ ...healthy, model_sha256_ok: false }))[2]).toMatchObject({ state: 'fail', value: 'Mismatch' })
  })
})

describe('formatting', () => {
  it('formats uptime compactly', () => {
    expect(formatUptime(42)).toBe('42s')
    expect(formatUptime(125)).toBe('2m 5s')
    expect(formatUptime(11082)).toBe('3h 4m 42s')
    expect(formatUptime(2 * 86400 + 3600 * 5 + 60 * 7)).toBe('2d 5h 7m')
    expect(formatUptime(null)).toBe('—')
  })
  it('formats latency', () => {
    expect(formatLatency(123.6)).toBe('124 ms')
    expect(formatLatency(1234)).toBe('1,234 ms')
    expect(formatLatency(null)).toBe('—')
  })
  it('describes missing latency in words for use inside sentences', () => {
    expect(describeLatency(null)).toBe('no response')
    expect(describeLatency(87)).toBe('87 ms')
  })
  it('advances uptime from the last report', () => {
    expect(liveUptime(sample(healthy), 1_000_000 + 5_000)).toBe(11087)
    expect(liveUptime(null, 0)).toBeNull()
  })
  it('formats and resolves backend versions cleanly', () => {
    expect(formatVersion('1.0.2')).toBe('v1.0.2')
    expect(formatVersion('v1.0.2')).toBe('v1.0.2')
    expect(formatVersion('V2.0.0')).toBe('v2.0.0')
    expect(formatVersion('  ')).toBeNull()
    expect(formatVersion(null)).toBeNull()
    expect(resolveBackendVersion(parseHealth(healthy), { version: '1.0.1' })).toBe('v1.0.2')
    expect(resolveBackendVersion(null, { version: '1.0.1' })).toBe('v1.0.1')
    expect(resolveBackendVersion(null, null)).toBeNull()
  })
})

describe('history', () => {
  it('keeps the newest samples up to the limit', () => {
    let h: HealthSample[] = []
    for (let i = 0; i < 5; i++) h = pushSample(h, sample(healthy, { at: i }), 3)
    expect(h.map((s) => s.at)).toEqual([2, 3, 4])
  })
  it('summarizes latency and success rate', () => {
    const h = [
      sample(healthy, { latencyMs: 100 }),
      sample(healthy, { latencyMs: 300 }),
      sample(null, { httpStatus: 0, latencyMs: null }),
    ]
    const s = summarize(h)
    expect(s).toMatchObject({ min: 100, avg: 200, max: 300 })
    // A fast Worker 429 (no health report) is not an API round trip.
    expect(summarize([...h, sample({ detail: [] }, { httpStatus: 429, latencyMs: 5 })])).toMatchObject({ min: 100, avg: 200 })
    expect(s.successRate).toBeCloseTo(2 / 3)
    expect(summarize([])).toEqual({ min: null, avg: null, max: null, successRate: null })
  })
  it('leaves rate-limited checks out of the healthy share', () => {
    const limited = sample({ detail: [] }, { httpStatus: 429 })
    expect(summarize([sample(healthy), limited]).successRate).toBe(1)
    expect(summarize([limited]).successRate).toBeNull()
  })
  it('scales bars to the slowest check and draws failures full height', () => {
    expect(barHeights([sample(healthy, { latencyMs: 50 }), sample(healthy, { latencyMs: 100 }), sample(null, { latencyMs: null })])).toEqual([0.5, 1, 1])
  })
})

describe('isCheckDue', () => {
  const base = { autoRefresh: true, checking: false, hidden: false, lastAt: 0, now: 30_000, intervalMs: 30_000 }
  it('is due once the interval has passed', () => {
    expect(isCheckDue(base)).toBe(true)
    expect(isCheckDue({ ...base, now: 29_999 })).toBe(false)
  })
  it('is due straight away when a long-hidden tab becomes visible', () => {
    expect(isCheckDue({ ...base, now: 600_000 })).toBe(true)
  })
  it('never fires while off, hidden, already checking or before the first check', () => {
    expect(isCheckDue({ ...base, autoRefresh: false })).toBe(false)
    expect(isCheckDue({ ...base, hidden: true })).toBe(false)
    expect(isCheckDue({ ...base, checking: true })).toBe(false)
    expect(isCheckDue({ ...base, lastAt: null })).toBe(false)
  })
})
