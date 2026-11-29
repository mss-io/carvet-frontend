import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Prediction } from '../../lib/types'
import { RunningCost } from './RunningCost'

const samplePrediction: Prediction = {
  fuelL100km: 7.5,
  co2Gkm: 175,
  modelVersion: 'v1',
  warnings: [],
  label: '2026 Toyota SUV',
}

const render = (overrides?: Partial<Parameters<typeof RunningCost>[0]>) =>
  renderToString(
    <RunningCost
      prediction={samplePrediction}
      km="20000"
      price="1.65"
      onKmChange={() => {}}
      onPriceChange={() => {}}
      {...overrides}
    />,
  ).replace(/<!-- -->/g, '')

describe('RunningCost', () => {
  it('renders formatted annual and 5-year totals with overflow guards when inputs are valid', () => {
    const out = render()
    expect(out).toContain('$2,475')
    expect(out).toContain('3.50')
    expect(out).toContain('$12,375')
    expect(out).not.toContain('role="alert"')
    expect(out).toContain('min-w-0')
    expect(out).toContain('break-words')
  })

  it('shows inline errors and placeholder outputs when km or fuel price is empty', () => {
    const out = render({ km: '', price: '   ' })
    expect(out).toContain('Enter yearly kilometres.')
    expect(out).toContain('Enter a fuel price.')
    expect(out).toContain('aria-invalid="true"')
    expect(out).toContain('role="alert"')
    expect(out).toContain('id="outAnnualCost"')
    expect(out).toContain('>—</p>')
  })

  it('shows inline errors for out-of-range and non-numeric inputs instead of overflowing', () => {
    const out = render({ km: '150000000000000000', price: 'abc' })
    expect(out).toContain('Enter a value up to 500,000 km.')
    expect(out).toContain('Enter a valid number.')
    expect(out).not.toContain('150000000000000000,')
    expect(out).toContain('>—</p>')
  })
})
