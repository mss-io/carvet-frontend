import { describe, expect, it } from 'vitest'
import { readPredictHash } from './predict-hash'

describe('readPredictHash', () => {
  it('returns null km, price and empty specPatch for an empty hash', () => {
    expect(readPredictHash('')).toEqual({ km: null, price: null, specPatch: {} })
  })

  it('reads km, price and vehicle spec overrides from the hash', () => {
    expect(readPredictHash('#km=15000&price=1.80&year=2024&make=Honda&cyl=4&fuel=X')).toEqual({
      km: '15000',
      price: '1.80',
      specPatch: { year: '2024', make: 'Honda', cyl: 4, fuel: 'X' },
    })
  })

  it('decodes +-encoded spaces from URLSearchParams links (Explore/Compare -> Predict)', () => {
    expect(readPredictHash('#cls=Sport+utility+vehicle%3A+Small&make=Land+Rover&fuel=X')).toEqual({
      km: null,
      price: null,
      specPatch: {
        cls: 'Sport utility vehicle: Small',
        make: 'Land Rover',
        fuel: 'X',
      },
    })
  })

  it('ignores unknown parameters', () => {
    expect(readPredictHash('#preset=f150&km=12000')).toEqual({
      km: '12000',
      price: null,
      specPatch: {},
    })
  })
})
