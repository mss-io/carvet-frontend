import { describe, expect, it } from 'vitest'
import { KM_MAX, PRICE_MAX, validateRunningCostInputs } from './running-cost-validation'

describe('validateRunningCostInputs', () => {
  it('accepts valid defaults, zero values, leading-dot decimals, whitespace-padded values, and inclusive upper bounds', () => {
    expect(validateRunningCostInputs('20000', '1.65')).toEqual({ km: 20000, price: 1.65, errors: {} })
    expect(validateRunningCostInputs('20000', '.95')).toEqual({ km: 20000, price: 0.95, errors: {} })
    expect(validateRunningCostInputs('0', '0')).toEqual({ km: 0, price: 0, errors: {} })
    expect(validateRunningCostInputs(' 500000 ', ' 20 ')).toEqual({ km: KM_MAX, price: PRICE_MAX, errors: {} })
  })

  it('reports empty km and fuel price with clear inline errors', () => {
    const res = validateRunningCostInputs('', '   ')
    expect(res.km).toBeNull()
    expect(res.price).toBeNull()
    expect(res.errors.km).toBe('Enter yearly kilometres.')
    expect(res.errors.price).toBe('Enter a fuel price.')
  })

  it('rejects non-numeric text, currency symbols, commas, and scientific notation', () => {
    for (const bad of ['abc', '$50k', '1e5', '12,000', '--5']) {
      const res = validateRunningCostInputs(bad, bad)
      expect(res.km).toBeNull()
      expect(res.price).toBeNull()
      expect(res.errors.km).toBe('Enter a valid number.')
      expect(res.errors.price).toBe('Enter a valid number.')
    }
  })

  it('rejects negative numbers, negative zero, and values above the upper bounds', () => {
    const neg = validateRunningCostInputs('-500', '-1.5')
    expect(neg.km).toBeNull()
    expect(neg.price).toBeNull()
    expect(neg.errors.km).toBe('Must be 0 or greater.')
    expect(neg.errors.price).toBe('Must be 0 or greater.')

    const negZero = validateRunningCostInputs('-0', '-0.0')
    expect(negZero.km).toBeNull()
    expect(negZero.price).toBeNull()
    expect(negZero.errors.km).toBe('Must be 0 or greater.')
    expect(negZero.errors.price).toBe('Must be 0 or greater.')

    const over = validateRunningCostInputs('500001', '20.01')
    expect(over.km).toBeNull()
    expect(over.price).toBeNull()
    expect(over.errors.km).toBe('Enter a value up to 500,000 km.')
    expect(over.errors.price).toBe('Enter a value up to $20/L.')
  })

  it('validates each field independently so one invalid field does not hide the other valid value', () => {
    const res = validateRunningCostInputs('20000', '')
    expect(res.km).toBe(20000)
    expect(res.price).toBeNull()
    expect(res.errors.km).toBeUndefined()
    expect(res.errors.price).toBe('Enter a fuel price.')
  })
})
