import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ModelCard } from './ModelCard'
import { accuracyTiles, formatTrainedAt, inputRows } from './model-view'
import { sampleMeta } from './sample-meta'


describe('inputRows', () => {
  it('lists all seven inputs in form order with ranges and counts', () => {
    const rows = inputRows(sampleMeta)
    expect(rows.map((r) => [r.label, r.kind, r.accepted])).toEqual([
      ['Model year', 'Numeric', '1995 to 2026'],
      ['Make', 'Categorical', '2 values'],
      ['Vehicle class', 'Categorical', '2 values'],
      ['Engine size', 'Numeric', '0.8 to 8.4 L'],
      ['Cylinders', 'Numeric', '3 to 12'],
      ['Transmission', 'Categorical', '2 values'],
      ['Fuel type', 'Categorical', '5 values'],
    ])
  })
  it('carries low-data values and fuel labels', () => {
    const rows = inputRows(sampleMeta)
    expect(rows.find((r) => r.key === 'make')?.lowData).toEqual(['Bugatti'])
    expect(rows.find((r) => r.key === 'fuel_type')?.labelled[0]).toEqual({ code: 'D', label: 'Diesel' })
  })
})

describe('formatting', () => {
  it('formats the training date without time zone drift', () => {
    expect(formatTrainedAt('2026-11-28')).toBe('November 28, 2026')
    expect(formatTrainedAt('2026-11-28T20:00:00')).toBe('November 28, 2026')
    expect(formatTrainedAt('2026-11-28T23:30:00-08:00')).toBe('November 28, 2026')
    expect(formatTrainedAt('')).toBeNull()
    expect(formatTrainedAt(undefined)).toBeNull()
    expect(formatTrainedAt('soon')).toBe('soon')
  })
  it('builds accuracy tiles', () => {
    expect(accuracyTiles(sampleMeta).map((t) => t.value)).toEqual(['0.63 L/100 km', '0.89 L/100 km', '90.7%'])
  })
})

describe('ModelCard', () => {
  const html = (el: React.ReactElement) => renderToString(el).replace(/<!-- -->/g, '')
  it('shows loading and unavailable states', () => {
    expect(html(<ModelCard meta={null} unavailable={false} />)).toContain('Loading model details…')
    expect(html(<ModelCard meta={null} unavailable />)).toContain('Model details are unavailable right now.')
  })
  it('hides the training date chip when the date is missing', () => {
    const out = html(<ModelCard meta={{ ...sampleMeta, trained_at: '' }} unavailable={false} />)
    expect(out).not.toContain('Trained')
  })
  it('renders version, training date, accuracy, inputs and notes', () => {
    const out = html(<ModelCard meta={sampleMeta} unavailable={false} />)
    for (const text of ['v1', 'Trained November 28, 2026', '90.7%', 'Accepted inputs', '0.8 to 8.4 L', 'Natural gas', 'Low data:', 'E85 predictions are less accurate.']) {
      expect(out).toContain(text)
    }
  })
})
