import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { CarCards } from '../components/compare/CarCards'
import { CarPicker } from '../components/compare/CarPicker'
import { CompareResults } from '../components/compare/CompareResults'
import { fmt, vehicleName } from '../lib/carvet'
import { stats } from '../lib/data'
import { defaultFuelPriceInputs, type FuelPriceInputs } from '../lib/fuel-prices'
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
      'id="cmpPrice-X"',
      'Regular gasoline price (CAD / litre)',
      'Fuel prices are editable estimates, not live pump prices.',
    ]) {
      expect(out).toContain(text)
    }
    expect(out).not.toContain('id="cmpPrice-Z"')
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
        <CarCards
          selected={selected}
          km={20000}
          prices={defaultFuelPriceInputs()}
          readyForQuickStart
          onRemove={() => {}}
          onQuickStart={() => {}}
        />
      </MemoryRouter>,
    ).replace(/<!-- -->/g, '')
    expect(cards.split(GLOSSARY.co2)).toHaveLength(3)
    expect(cards.split(GLOSSARY.combined)).toHaveLength(3)
    const results = renderToString(
      <CompareResults selected={selected} km={20000} prices={defaultFuelPriceInputs()} />,
    ).replace(/<!-- -->/g, '')
    expect(results).toContain(GLOSSARY.co2)
  })

  const base = stats.presets.predict[0].record
  const regular = { ...base, make: 'Alpha', model: 'One', fuel: 'X' as const, comb: 10, co2: 250 }
  const premium = { ...base, make: 'Beta', model: 'Two', fuel: 'Z' as const, comb: 10, co2: 150 }
  const strip = (html: string) => html.replace(/<!-- -->/g, '')
  const renderCards = (prices: FuelPriceInputs) =>
    strip(
      renderToString(
        <MemoryRouter>
          <CarCards
            selected={[regular, premium]}
            km={20000}
            prices={prices}
            readyForQuickStart
            onRemove={() => {}}
            onQuickStart={() => {}}
          />
        </MemoryRouter>,
      ),
    )

  it("uses each car's own fuel price", () => {
    const prices = { ...defaultFuelPriceInputs(), X: '1.00', Z: '2.00' }
    const cards = renderCards(prices)
    expect(cards).toContain(`$${fmt(2000)}`)
    expect(cards).toContain(`$${fmt(4000)}`)
    const results = strip(renderToString(<CompareResults selected={[regular, premium]} km={20000} prices={prices} />))
    expect(results).toContain(
      'title="Yearly fuel-cost gap between the cheapest and most expensive car, using each car&#x27;s fuel price"',
    )
  })

  it('a blank grade price only blanks that grade', () => {
    const prices = { ...defaultFuelPriceInputs(), X: '1.00', Z: '' }
    const cards = renderCards(prices)
    expect(cards).toContain(`$${fmt(2000)}`)
    expect(cards).toContain('—')
    const results = strip(renderToString(<CompareResults selected={[regular, premium]} km={20000} prices={prices} />))
    expect(results).not.toContain('NaN')
    expect(results).toContain(`${vehicleName(premium)} is greenest`)
  })

  it('makes no cheapest or savings claim while any car has no cost', () => {
    const prices = { ...defaultFuelPriceInputs(), X: '1.00', Z: '' }
    const results = strip(renderToString(<CompareResults selected={[regular, premium]} km={20000} prices={prices} />))
    expect(results).not.toContain('cheapest')
    expect(results).not.toContain('Save $')
    expect(results).not.toContain('over 5 years')
  })

  it('picker shows one input per grade with the given values', () => {
    const html = strip(
      renderToString(
        <CarPicker
          status="ready"
          catalog={[]}
          selectedGroup={null}
          selectedYear=""
          variants={[]}
          selectedVariantIndex=""
          addDisabled
          addNote={null}
          km="20000"
          grades={['X', 'D']}
          prices={{ ...defaultFuelPriceInputs(), D: '2.49' }}
          onSelectGroup={() => {}}
          onSelectYear={() => {}}
          onSelectVariant={() => {}}
          onClear={() => {}}
          onAdd={() => {}}
          onKm={() => {}}
          onPrice={() => {}}
        />,
      ),
    )
    expect(html).toContain('id="cmpPrice-X"')
    expect(html).toContain('id="cmpPrice-D"')
    expect(html).toContain('value="2.49"')
    expect(html).toContain('Diesel price (CAD / litre)')
    expect(html).not.toContain('cmpPrice-Z')
  })
})
