import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { CompareResults } from '../components/compare/CompareResults'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import { stats } from '../lib/data'
import { defaultFuelPriceInputs } from '../lib/fuel-prices'
import Compare, { meta as compareMeta } from './compare'
import Explore, { meta as exploreMeta } from './explore'
import Home, { meta as homeMeta } from './home'
import Predict, { meta as predictMeta } from './predict'
import { meta as healthMeta } from './health'
import { HealthDashboard } from '../components/health/HealthDashboard'
import { parseHealth } from '../components/health/health-view'
import { sampleMeta } from '../components/health/sample-meta'

const healthBody = { status: 'ok', model_version: 'v1', model_sha256_ok: true, search_rows: 29181, db: 'ok', uptime_s: 11082 }
const healthProps = {
  history: [{ at: 0, latencyMs: 120, httpStatus: 200, payload: parseHealth(healthBody), raw: healthBody }],
  checking: false,
  now: 0,
  nextAt: 30_000,
  autoRefresh: true,
  appVersion: '2.0.1',
  meta: null,
  metaUnavailable: false,
  onCheckNow: () => {},
  onToggleAutoRefresh: () => {},
}

function proseEmDashes(html: string): string[] {
  const segments = html.split(/<[^>]*>/)
  for (const [tag] of html.matchAll(/<[^>]*>/g)) {
    for (const [, value] of tag.matchAll(/\s(?:title|aria-label|alt|placeholder|content)="([^"]*)"/g)) {
      segments.push(value)
    }
  }
  return segments.map((segment) => segment.trim()).filter((segment) => segment.includes('—') && segment !== '—')
}

describe('proseEmDashes', () => {
  it('allows a standalone missing-value placeholder', () => {
    expect(proseEmDashes('<span>—</span>')).toEqual([])
  })

  it('finds em-dashes in text nodes', () => {
    expect(proseEmDashes('<p>a — b</p>')).toEqual(['a — b'])
  })

  it('finds em-dashes in user-facing attributes', () => {
    expect(proseEmDashes('<span title="x — y">1</span>')).toEqual(['x — y'])
  })
})

describe('no em-dashes in UI prose', () => {
  it.each([
    ['Home', () => <MemoryRouter><Home /></MemoryRouter>],
    ['Explore', () => <MemoryRouter><Explore /></MemoryRouter>],
    ['Predict', () => <MemoryRouter><Predict /></MemoryRouter>],
    ['Compare', () => <MemoryRouter><Compare /></MemoryRouter>],
    ['SiteHeader', () => <MemoryRouter initialEntries={['/compare']}><SiteHeader /></MemoryRouter>],
    ['SiteFooter', () => <MemoryRouter><SiteFooter /></MemoryRouter>],
    ['Health', () => <HealthDashboard {...healthProps} />],
    ['Health with model', () => <HealthDashboard {...healthProps} meta={sampleMeta} />],
    [
      'Health after a network failure',
      () => (
        <HealthDashboard
          {...healthProps}
          history={[{ at: 0, latencyMs: null, httpStatus: 0, payload: null, raw: null }]}
          meta={{ ...sampleMeta, trained_at: '' }}
        />
      ),
    ],
  ] as const)('%s renders without prose em-dashes', (_name, render) => {
    const html = renderToString(render()).replace(/<!-- -->/g, '')
    expect(proseEmDashes(html)).toEqual([])
  })

  it('renders Compare results without prose em-dashes when annual distance is missing', () => {
    const selected = stats.presets.predict.slice(0, 2).map(({ record }) => record)
    const html = renderToString(
      <CompareResults selected={selected} km={null} prices={defaultFuelPriceInputs()} />,
    ).replace(/<!-- -->/g, '')
    expect(proseEmDashes(html)).toEqual([])
  })

  it.each([
    ['Home', homeMeta],
    ['Explore', exploreMeta],
    ['Predict', predictMeta],
    ['Compare', compareMeta],
    ['Health', healthMeta],
  ] as const)('%s has a description without em-dashes', (_name, meta) => {
    const description = meta({} as never).find((entry) => entry.name === 'description')
    expect(description?.content).toMatch(/^[^—]+$/)
  })
})
