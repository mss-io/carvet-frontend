import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import Predict, { meta } from './predict'

// Strip React's text-node separators before asserting on text.
const out = renderToString(
  <MemoryRouter>
    <Predict />
  </MemoryRouter>,
).replace(/<!-- -->/g, '')

describe('Predict', () => {
  it('prerenders the car search picker, free-entry year and list-only make form, and idle Estimate prompt', () => {
    for (const text of [
      'Predict CO₂ and fuel use.',
      'Find a car',
      'role="combobox"',
      'id="fYear"',
      'inputMode="numeric"',
      'placeholder="Choose a make"',
      'id="fCyl"',
      'Reset',
      'Estimate, not an official NRCan rating.',
    ]) {
      expect(out).toContain(text)
    }
    expect(out).not.toContain('Try an example')
    expect(out).not.toContain('<datalist')
    expect(out).not.toContain('aria-pressed="true"')
    expect(out).not.toContain('outCity')
    expect(out).not.toContain('outHwy')
    expect(out).not.toContain('NaN')
  })

  it('prerenders the Regular fuel price for the default form fuel', () => {
    expect(out).toMatch(/id="calcPrice"[^>]*value="1\.65"/)
  })

  it('has the page title and description', () => {
    const m = meta({} as never)
    expect(m[0]).toEqual({ title: 'CarVet · Predict' })
    expect(m[1]).toMatchObject({ name: 'description' })
  })
})
