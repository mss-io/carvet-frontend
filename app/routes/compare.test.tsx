import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { CarCards } from '../components/compare/CarCards'
import { CompareResults } from '../components/compare/CompareResults'
import { stats } from '../lib/data'
import { GLOSSARY } from '../lib/glossary'
import Compare, { meta } from './compare'

// Strip React's text-node separators before asserting on text.
const out = renderToString(
  <MemoryRouter>
    <Compare />
  </MemoryRouter>,
).replace(/<!-- -->/g, '')

describe('Compare', () => {
  it('prerenders chrome, disabled picker and the empty state', () => {
    for (const text of [
      'Compare cars side by side',
      'Loading cars…',
      'No cars yet. Use the selector above to add your first car.',
      'value="20000"',
      'value="1.65"',
    ]) {
      expect(out).toContain(text)
    }
    expect(out).not.toContain('id="resultSection"')
    expect(out).not.toContain('NaN')
  })

  it('has the page title and description', () => {
    const m = meta({} as never)
    expect(m[0]).toEqual({ title: 'CarVet · Compare' })
    expect(m[1]).toEqual({
      name: 'description',
      content:
        'CarVet: predicting combined fuel consumption and CO₂ emissions from vehicle specifications, by Team Moneyball.',
    })
  })

  it('adds help tooltips to car cards and the CO₂ chart', () => {
    const selected = stats.presets.predict.slice(0, 2).map(({ record }) => record)
    const cards = renderToString(
      <MemoryRouter>
        <CarCards selected={selected} km={20000} price={1.65} readyForQuickStart onRemove={() => {}} onQuickStart={() => {}} />
      </MemoryRouter>,
    ).replace(/<!-- -->/g, '')
    expect(cards.split(GLOSSARY.co2)).toHaveLength(3)
    expect(cards.split(GLOSSARY.combined)).toHaveLength(3)
    const results = renderToString(<CompareResults selected={selected} km={20000} price={1.65} />).replace(/<!-- -->/g, '')
    expect(results).toContain(GLOSSARY.co2)
  })
})
