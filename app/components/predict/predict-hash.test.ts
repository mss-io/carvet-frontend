import { describe, expect, it } from 'vitest'
import { readPredictHash } from './predict-hash'

describe('readPredictHash', () => {
  it('returns null km and price for an empty hash', () => {
    expect(readPredictHash('')).toEqual({ km: null, price: null })
  })

  it('reads km and price from the hash', () => {
    expect(readPredictHash('#km=15000&price=1.80')).toEqual({
      km: '15000',
      price: '1.80',
    })
  })

  it('ignores unknown parameters', () => {
    expect(readPredictHash('#preset=f150&km=12000')).toEqual({
      km: '12000',
      price: null,
    })
  })
})
