import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import Health, { meta } from '../../routes/health'
import { HealthDashboard, type HealthDashboardProps } from './HealthDashboard'
import { parseHealth, type HealthSample } from './health-view'

const strip = (s: string) => s.replace(/<!-- -->/g, '')

const body = { status: 'ok', version: '1.0.2', model_version: 'v1', model_sha256_ok: true, search_rows: 29181, db: 'ok', uptime_s: 11082 }
const ok: HealthSample = { at: 1_000, latencyMs: 87, httpStatus: 200, payload: parseHealth(body), raw: body }

function render(overrides: Partial<HealthDashboardProps> = {}) {
  return strip(
    renderToString(
      <HealthDashboard
        history={[ok]}
        checking={false}
        now={6_000}
        nextAt={31_000}
        autoRefresh
        appVersion="2.0.3"
        meta={null}
        metaUnavailable={false}
        onCheckNow={() => {}}
        onToggleAutoRefresh={() => {}}
        {...overrides}
      />,
    ),
  )
}

describe('Health route', () => {
  it('prerenders a checking state without fetching', () => {
    const html = strip(renderToString(<MemoryRouter><Health /></MemoryRouter>))
    expect(html).toContain('System health')
    expect(html).toContain('Loading model details…')
    expect(html).toContain('Checking status…')
    expect(html).toContain('Waiting for the first check')
    expect(html).not.toContain('<main')
  })
  it('keeps the title', () => {
    expect(meta({} as never)[0]).toEqual({ title: 'CarVet · Health' })
  })
})

describe('HealthDashboard', () => {
  it('shows an operational summary with KPIs', () => {
    const html = render()
    expect(html).toContain('All systems operational')
    expect(html).toContain('4 of 4 healthy')
    expect(html).toContain('3h 4m 47s')
    expect(html).toContain('87 ms')
    expect(html).toContain('29,181')
    expect(html).toContain('SHA-256 checksum verified')
    expect(html).toContain('next in 25s')
    expect(html).toContain('ok · v1.0.2')
    expect(html).toContain('CarVet frontend v2.0.3 · Backend v1.0.2')
  })
  it('falls back to meta version when health payload omits it', () => {
    const { version: _v, ...withoutVersion } = body
    const html = render({
      history: [{ ...ok, payload: parseHealth(withoutVersion), raw: withoutVersion }],
      meta: { version: '1.0.9' } as never,
    })
    expect(html).toContain('CarVet frontend v2.0.3 · Backend v1.0.9')
  })
  it('shows the outage state when the API is unreachable', () => {
    const html = render({ history: [{ at: 1_000, latencyMs: null, httpStatus: 0, payload: null, raw: null }] })
    expect(html).toContain('API unreachable')
    expect(html).toContain('No response')
  })
  it('shows degraded when the model checksum fails', () => {
    const bad = { ...body, model_sha256_ok: false }
    const html = render({ history: [{ ...ok, payload: parseHealth(bad), raw: bad }] })
    expect(html).toContain('Degraded service')
    expect(html).toContain('Mismatch')
  })
  it('keeps the per-second countdown out of the live region', () => {
    const html = render()
    const live = /<div aria-live="polite"[^>]*>(.*?)<\/div>/.exec(html)?.[1] ?? ''
    expect(live).toContain('All systems operational')
    expect(live).not.toContain('next in')
    expect((html.match(/aria-live=/g) ?? []).length).toBe(1)
  })
  it('shows a rate-limit state instead of an outage on 429', () => {
    const raw = { detail: [{ loc: [], msg: 'Too many requests.', type: 'rate_limited' }] }
    const html = render({ history: [{ at: 1_000, latencyMs: 20, httpStatus: 429, payload: parseHealth(raw), raw }] })
    expect(html).toContain('Rate limited, retrying')
    expect(html).not.toContain('API unreachable')
  })
})
