import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { GLOSSARY } from '../../lib/glossary'
import type { Prediction } from '../../lib/types'
import { IDLE_MESSAGE, ResultsPanel } from './ResultsPanel'

const predicted: Prediction = {
  fuelL100km: 5.83,
  co2Gkm: 134,
  modelVersion: 'v1',
  warnings: [],
  label: '2026 Toyota · Sport utility vehicle: Small',
}

const withOfficial: Prediction = {
  fuelL100km: 7.45,
  co2Gkm: 172,
  modelVersion: 'v1',
  warnings: [{ field: 'fuel_type', code: 'note', msg: 'E85 predictions are less accurate.' }],
  label: '2023 Toyota RAV4',
  official: { fuelL100km: 7.9, co2Gkm: 184 },
}

const renderPanel = (node: React.ReactNode) =>
  renderToString(<MemoryRouter>{node}</MemoryRouter>).replace(/<!-- -->/g, '')

describe('ResultsPanel', () => {
  it('shows combined fuel, CO2, and accuracy summary for a model estimate', () => {
    const out = renderPanel(
      <ResultsPanel
        state={{ kind: 'result', prediction: predicted }}
        previous={null}
        accuracySummary="Typical error 0.63 L/100 km."
        typicalRmse={0.631}
        compareHref="/compare#add=test"
      />,
    )
    for (const text of ['Estimate</h2>', '5.83', '134', 'Typical error 0.63 L/100 km.', 'Compare this']) {
      expect(out).toContain(text)
    }
    expect(out).not.toContain('City')
    expect(out).not.toContain('Highway')
  })

  it('leads with official rating and shows official vs predicted comparison + warnings when linked', () => {
    const out = renderPanel(
      <ResultsPanel
        state={{ kind: 'result', prediction: withOfficial }}
        previous={null}
        accuracySummary="Typical error 0.63 L/100 km."
        typicalRmse={0.631}
        compareHref="/compare#add=test"
      />,
    )
    for (const text of [
      'Official rating</h2>',
      'NRCan official',
      'Official rating vs predicted',
      '184',
      '7.9',
      'E85 predictions are less accurate.',
    ]) {
      expect(out).toContain(text)
    }

    const comparisonStart = out.indexOf('Official rating vs predicted')
    const topSection = out.slice(0, comparisonStart)
    const comparisonSection = out.slice(comparisonStart)
    expect(topSection.indexOf('CO₂ emissions')).toBeGreaterThan(-1)
    expect(topSection.indexOf('Combined fuel')).toBeGreaterThan(topSection.indexOf('CO₂ emissions'))
    expect(comparisonSection.indexOf('CO₂ emissions')).toBeGreaterThan(-1)
    expect(comparisonSection.indexOf('Combined fuel')).toBeGreaterThan(comparisonSection.indexOf('CO₂ emissions'))
  })

  it('adds Combined fuel and CO₂ help tooltips to the estimate and the official comparison', () => {
    const out = renderPanel(
      <ResultsPanel
        state={{ kind: 'result', prediction: withOfficial }}
        previous={null}
        accuracySummary="Typical error 0.63 L/100 km."
        typicalRmse={0.631}
        compareHref="/compare#add=test"
      />,
    )
    expect(out.match(/role="tooltip"/g)).toHaveLength(4)
    expect(out.split(GLOSSARY.combined)).toHaveLength(3)
    expect(out.split(GLOSSARY.co2)).toHaveLength(3)
  })

  it('shows the idle prompt when idle', () => {
    const out = renderPanel(
      <ResultsPanel
        state={{ kind: 'idle' }}
        previous={null}
        accuracySummary="Typical error 0.63 L/100 km."
        typicalRmse={0.631}
        compareHref={null}
      />,
    )
    expect(out).toContain(IDLE_MESSAGE)
    expect(out).not.toContain('Typical error 0.63 L/100 km.')
  })

  it('shows error message when errored and dims previous prediction when pending', () => {
    const errOut = renderPanel(
      <ResultsPanel
        state={{ kind: 'error', message: 'Too many requests, try again in a minute.' }}
        previous={predicted}
        accuracySummary={null}
        typicalRmse={0.631}
        compareHref={null}
      />,
    )
    expect(errOut).toContain('Too many requests, try again in a minute.')

    const pendingOut = renderPanel(
      <ResultsPanel
        state={{ kind: 'pending' }}
        previous={predicted}
        accuracySummary={null}
        typicalRmse={0.631}
        compareHref={null}
      />,
    )
    expect(pendingOut).toContain('opacity-60')
  })
})
