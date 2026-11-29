import { describe, expect, it } from 'vitest'
import { createLatestGuard } from '../../lib/latest-guard'
import type { VehicleVariant } from '../../lib/types'
import {
  buildCompareHref,
  DEFAULT_FORM_VALUES,
  formMatchesVariant,
  nextActiveIndex,
  sortYearsDescending,
  validateNumericInputs,
  variantToFormValues,
} from './picker-state'

const rav4Variant: VehicleVariant = {
  vehicleId: 27043,
  year: 2023,
  make: 'Toyota',
  model: 'RAV4',
  cls: 'Sport utility vehicle: Small',
  engine: 2.5,
  cyl: 4,
  trans: 'AS8',
  fuel: 'X',
  official: { fuelL100km: 7.9, co2Gkm: 184 },
}

describe('DEFAULT_FORM_VALUES', () => {
  it('starts on the reference 2026 Toyota SUV vehicle', () => {
    expect(DEFAULT_FORM_VALUES).toEqual({
      year: '2026',
      make: 'Toyota',
      cls: 'Sport utility vehicle: Small',
      engine: '2.5',
      cyl: 4,
      trans: 'AV',
      fuel: 'X',
    })
  })
})

describe('formMatchesVariant', () => {
  it('matches an unedited picked variant and tolerates 0.1 L formatting differences', () => {
    const values = variantToFormValues(rav4Variant)
    expect(formMatchesVariant(values, rav4Variant)).toBe(true)
    expect(formMatchesVariant({ ...values, engine: '2.50' }, rav4Variant)).toBe(true)
  })

  it('returns false when variant is null or any of the 7 fields is edited', () => {
    const values = variantToFormValues(rav4Variant)
    expect(formMatchesVariant(values, null)).toBe(false)
    expect(formMatchesVariant({ ...values, year: '2024' }, rav4Variant)).toBe(false)
    expect(formMatchesVariant({ ...values, make: 'Honda' }, rav4Variant)).toBe(false)
    expect(formMatchesVariant({ ...values, cls: 'Compact' }, rav4Variant)).toBe(false)
    expect(formMatchesVariant({ ...values, engine: '2.6' }, rav4Variant)).toBe(false)
    expect(formMatchesVariant({ ...values, cyl: 6 }, rav4Variant)).toBe(false)
    expect(formMatchesVariant({ ...values, trans: 'AV' }, rav4Variant)).toBe(false)
    expect(formMatchesVariant({ ...values, fuel: 'Z' }, rav4Variant)).toBe(false)
  })
})

describe('validateNumericInputs', () => {
  it('accepts out-of-range integer year 2027 so backend validation returns the range error', () => {
    const { spec, errors } = validateNumericInputs({ ...DEFAULT_FORM_VALUES, year: '2027' })
    expect(errors).toEqual({})
    expect(spec).toMatchObject({ year: 2027, engine: 2.5, cyl: 4 })
  })

  it('rejects blank, non-numeric, or fractional years and invalid engine sizes locally', () => {
    for (const badYear of ['', '   ', 'abc', '2026.5']) {
      const res = validateNumericInputs({ ...DEFAULT_FORM_VALUES, year: badYear })
      expect(res.spec).toBeNull()
      expect(res.errors.year?.field).toBe('year')
    }
    for (const badEngine of ['', '   ', 'xyz']) {
      const res = validateNumericInputs({ ...DEFAULT_FORM_VALUES, engine: badEngine })
      expect(res.spec).toBeNull()
      expect(res.errors.engine?.field).toBe('engine')
    }
  })
})

describe('nextActiveIndex', () => {
  it('wraps forward and backward across options and returns -1 for empty lists', () => {
    expect(nextActiveIndex(-1, 1, 0)).toBe(-1)
    expect(nextActiveIndex(-1, 1, 3)).toBe(0)
    expect(nextActiveIndex(2, 1, 3)).toBe(0)
    expect(nextActiveIndex(0, -1, 3)).toBe(2)
    expect(nextActiveIndex(-1, -1, 3)).toBe(2)
  })
})

describe('sortYearsDescending', () => {
  it('sorts newest first without mutating the original array', () => {
    const input = [1997, 2023, 2010]
    expect(sortYearsDescending(input)).toEqual([2023, 2010, 1997])
    expect(input).toEqual([1997, 2023, 2010])
  })
})

describe('stale picker response guard', () => {
  it('drops an older search response after a newer query begins', () => {
    const guard = createLatestGuard()
    const first = guard.next()
    const second = guard.next()
    expect(guard.isLatest(first)).toBe(false)
    expect(guard.isLatest(second)).toBe(true)
  })
})

describe('buildCompareHref', () => {
  it('uses the prediction snapshot values and official/predicted flag rather than later edited form values', () => {
    const href = buildCompareHref(
      { ...DEFAULT_FORM_VALUES, year: '2023', make: 'Toyota', engine: '2.5' },
      {
        fuelL100km: 7.45,
        co2Gkm: 172,
        modelVersion: 'v1',
        warnings: [],
        label: '2023 Toyota RAV4',
        official: { fuelL100km: 7.9, co2Gkm: 184 },
      },
      'RAV4',
    )
    const encoded = href.replace('/compare#add=', '')
    const params = new URLSearchParams(decodeURIComponent(encoded))
    expect(params.get('year')).toBe('2023')
    expect(params.get('model')).toBe('RAV4')
    expect(params.get('co2')).toBe('184')
    expect(params.get('comb')).toBe('7.9')
    expect(params.get('predicted')).toBe('0')
  })
})
