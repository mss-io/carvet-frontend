import { describe, expect, it } from 'vitest'
import {
  DEFAULT_FUEL_PRICES,
  defaultFuelPriceInputs,
  defaultPriceInput,
  gradesInCompare,
  predictPriceInput,
  priceForFuel,
} from './fuel-prices'

describe('fuel prices', () => {
  it('defaults match the spec', () => {
    expect(DEFAULT_FUEL_PRICES).toEqual({ X: 1.65, Z: 1.95, D: 2.0, E: 1.4, N: 1.65 })
    expect(defaultFuelPriceInputs().D).toBe('2.00')
    expect(defaultFuelPriceInputs().E).toBe('1.40')
  })

  it('defaultFuelPriceInputs returns a fresh object', () => {
    const a = defaultFuelPriceInputs()
    a.X = '9.99'
    expect(defaultFuelPriceInputs().X).toBe('1.65')
  })

  it('gradesInCompare orders and dedupes', () => {
    expect(gradesInCompare(['D', 'X', 'Z', 'X'])).toEqual(['X', 'Z', 'D'])
    expect(gradesInCompare(['E', 'N'])).toEqual(['E', 'N'])
  })

  it('gradesInCompare falls back to Regular', () => {
    expect(gradesInCompare([])).toEqual(['X'])
    expect(gradesInCompare(['Q'])).toEqual(['X'])
  })

  it("priceForFuel uses the car's grade", () => {
    const defaults = defaultFuelPriceInputs()
    expect(priceForFuel(defaults, 'Z')).toBe(1.95)
    expect(priceForFuel(defaults, 'Q')).toBe(1.65)
    expect(priceForFuel({ ...defaults, Z: '' }, 'Z')).toBeNull()
    expect(priceForFuel({ ...defaults, Z: '-1' }, 'Z')).toBeNull()
    expect(priceForFuel({ ...defaults, Z: 'abc' }, 'Z')).toBeNull()
  })

  it('predictPriceInput follows the fuel until typed', () => {
    expect(predictPriceInput(null, 'Z')).toBe('1.95')
    expect(predictPriceInput(null, 'D')).toBe('2.00')
  })

  it('predictPriceInput keeps a typed price', () => {
    expect(predictPriceInput('1.80', 'D')).toBe('1.80')
    expect(predictPriceInput('', 'Z')).toBe('')
  })

  it('defaultPriceInput follows the grade', () => {
    expect(defaultPriceInput('D')).toBe('2.00')
    expect(defaultPriceInput('Q')).toBe('1.65')
  })
})
