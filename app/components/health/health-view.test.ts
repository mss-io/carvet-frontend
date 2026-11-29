import { describe, expect, it } from 'vitest'
import {
  barHeights,
  buildChecks,
  formatLatency,
  formatUptime,
  liveUptime,
  overallState,
  parseHealth,
  pushSample,
  summarize,
  type HealthSample,
} from './health-view'

const healthy = {
  status: 'ok',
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
  it('is down on network failure or an error body', () => {
    expect(overallState(sample(null, { httpStatus: 0, latencyMs: null }))).toBe('down')
    expect(overallState(sample({ detail: [] }, { httpStatus: 502 }))).toBe('down')
    expect(overallState(sample({ status: 'error', db: 'error' }, { httpStatus: 503 }))).toBe('down')
  })
})

describe('buildChecks', () => {
  it('reports all four components for a healthy payload', () => {
    const rows = buildChecks(sample(healthy))
    expect(rows.map((r) => [r.key, r.state, r.value])).toEqual([
      ['api', 'ok', 'ok'],
      ['db', 'ok', 'ok'],
      ['model', 'ok', 'Verified'],
      ['search', 'ok', '29,181 rows'],
    ])
  })
  it('marks everything unknown while pending and the API failed when unreachable', () => {
    expect(buildChecks(null).every((r) => r.state === 'unknown')).toBe(true)
    const rows = buildChecks(sample(null, { httpStatus: 0 }))
    expect(rows[0]).toMatchObject({ state: 'fail', value: 'No response' })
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
  it('advances uptime from the last report', () => {
    expect(liveUptime(sample(healthy), 1_000_000 + 5_000)).toBe(11087)
    expect(liveUptime(null, 0)).toBeNull()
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
    expect(s.successRate).toBeCloseTo(2 / 3)
    expect(summarize([])).toEqual({ min: null, avg: null, max: null, successRate: null })
  })
  it('scales bars to the slowest check and draws failures full height', () => {
    expect(barHeights([sample(healthy, { latencyMs: 50 }), sample(healthy, { latencyMs: 100 }), sample(null, { latencyMs: null })])).toEqual([0.5, 1, 1])
  })
})
