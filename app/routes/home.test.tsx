import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { GLOSSARY, VEHICLE_CLASS_LEGEND } from '../lib/glossary'
import { transmissionLegend } from '../lib/vehicle-labels'
import Home, { meta } from './home'

// Strip React's text-node separators before asserting on text.
const out = renderToString(
  <MemoryRouter>
    <Home />
  </MemoryRouter>,
).replace(/<!-- -->/g, '')

describe('Home', () => {
  it('explains transmission codes and vehicle classes', () => {
    expect(out).toContain('30 NRCan codes')
    expect(out).toContain(transmissionLegend())
    expect(out).toContain('17 NRCan classes')
    expect(out).toContain(VEHICLE_CLASS_LEGEND)
  })

  it('adds distinct help tooltips to the example record', () => {
    expect(out).toContain(GLOSSARY.combined)
    expect(out).toContain(GLOSSARY.co2)
    const ids = [...out.matchAll(/aria-describedby="([^"]+)"/g)].map((m) => m[1])
    expect(ids.length).toBeGreaterThanOrEqual(2)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('renders an H1 headline, accuracy figure, and dynamic stats', () => {
    for (const text of [
      '<h1',
      'Estimate CO₂ and fuel cost for any car, even untested ones.',
      '0.63 L/100 km',
      '29,215',
      '2024 Toyota RAV4 AWD',
      'Sport utility vehicle: Small · 2.5 L · 4 cyl · AS8 · fuel X',
      '199',
      '8.5',
      '$2,805',
      '0.8–8.4 L',
      '56 makes',
      '17 NRCan classes',
      '30 NRCan codes',
    ]) {
      expect(out).toContain(text)
    }
  })

  it('renders the CO2 band chip for the example record', () => {
    expect(out).toMatch(/class="chip chip-[a-z]+"/)
  })

  it('links to predict, explore and compare', () => {
    for (const href of ['/predict', '/explore', '/compare']) {
      expect(out).toContain(`href="${href}"`)
    }
  })

  it('keeps the title and adds the em-dash-free description', () => {
    const m = meta({} as never)
    expect(m).toContainEqual({ title: 'CarVet · Home' })
    expect(m).toContainEqual({
      name: 'description',
      content:
        'CarVet: predicting combined fuel consumption and CO₂ emissions from vehicle specifications, by Team Moneyball.',
    })
  })
})
