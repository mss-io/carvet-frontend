import { describe, expect, it } from 'vitest'
import { createLatestGuard } from '../../lib/latest-guard'
import type { VehicleVariant } from '../../lib/types'
import {
  canonicalMake,
  preferListMake,
  buildCompareHref,
  DEFAULT_FORM_VALUES,
  findClosestMake,
  formMatchesVariant,
  nextActiveIndex,
  shouldAcceptYearEdit,
  sortYearsDescending,
  specToFormValues,
  validateVehicleForm,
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

  it('treats a make that differs only in case as unedited', () => {
    const values = variantToFormValues(rav4Variant)
    expect(formMatchesVariant({ ...values, make: rav4Variant.make.toUpperCase() }, rav4Variant)).toBe(true)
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

describe('findClosestMake', () => {
  const makes = ['BMW', 'Kia', 'Ram', 'Toyota', 'Honda', 'Ford', 'Hyundai', 'Mazda']

  it('finds typo and prefix matches while avoiding false hints on short unrelated inputs', () => {
    expect(findClosestMake('Toyta', makes)).toBe('Toyota')
    expect(findClosestMake('hond', makes)).toBe('Honda')
    expect(findClosestMake('bm', makes)).toBe('BMW')
    expect(findClosestMake('a', makes)).toBeUndefined()
    expect(findClosestMake('car', makes)).toBeUndefined()
    expect(findClosestMake('asdfasdgf', makes)).toBeUndefined()
    expect(findClosestMake('', makes)).toBeUndefined()
  })
})

describe('validateVehicleForm', () => {
  const opts = {
    yearRange: { min: 1995, max: 2026 },
    engineRange: { min: 0.8, max: 8.4 },
    makes: [
      { value: 'Toyota', label: 'Toyota', lowData: false },
      { value: 'Honda', label: 'Honda', lowData: false },
    ],
  }

  it('accepts valid inclusive boundaries, trims whitespace, and normalizes make casing', () => {
    const low = validateVehicleForm({ ...DEFAULT_FORM_VALUES, year: ' 1995 ', engine: ' 0.8 ', make: ' toyota ' }, opts)
    expect(low.errors).toEqual({})
    expect(low.spec).toMatchObject({ year: 1995, engine: 0.8, make: 'Toyota' })

    const high = validateVehicleForm({ ...DEFAULT_FORM_VALUES, year: '2026', engine: '8.4', make: 'Honda' }, opts)
    expect(high.errors).toEqual({})
    expect(high.spec).toMatchObject({ year: 2026, engine: 8.4, make: 'Honda' })
  })

  it('rejects out-of-range, blank, fractional, negative, or non-numeric years', () => {
    for (const badYear of ['', '   ', 'abc', '$2020', '2e3', '2026.5', '-2020', '1994', '2027', '202222']) {
      const res = validateVehicleForm({ ...DEFAULT_FORM_VALUES, year: badYear }, opts)
      expect(res.spec).toBeNull()
      expect(res.errors.year?.field).toBe('year')
    }
  })

  it('rejects out-of-range, blank, negative, or non-numeric engine sizes', () => {
    for (const badEngine of ['', '   ', 'xyz', '$50k', '1e2', '-2', '0', '0.7', '8.5']) {
      const res = validateVehicleForm({ ...DEFAULT_FORM_VALUES, engine: badEngine }, opts)
      expect(res.spec).toBeNull()
      expect(res.errors.engine?.field).toBe('engine')
    }
  })

  it('rejects empty or unknown make and attaches a hint for close typos', () => {
    const empty = validateVehicleForm({ ...DEFAULT_FORM_VALUES, make: '   ' }, opts)
    expect(empty.spec).toBeNull()
    expect(empty.errors.make?.field).toBe('make')
    expect(empty.errors.make?.hint).toBeUndefined()
    expect(empty.errors.make?.message).toBe('Choose a make from the list.')

    const typo = validateVehicleForm({ ...DEFAULT_FORM_VALUES, make: 'Toyta' }, opts)
    expect(typo.spec).toBeNull()
    expect(typo.errors.make?.field).toBe('make')
    expect(typo.errors.make?.hint).toBe('Toyota')

    const junk = validateVehicleForm({ ...DEFAULT_FORM_VALUES, make: 'asdfasdgf' }, opts)
    expect(junk.spec).toBeNull()
    expect(junk.errors.make?.field).toBe('make')
    expect(junk.errors.make?.hint).toBeUndefined()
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

  it('formats normalized spec values cleanly via specToFormValues and preserves submitted engine precision', () => {
    const normalized = specToFormValues({
      year: 2024,
      make: 'Toyota',
      cls: 'Compact',
      engine: 2.54,
      cyl: 4,
      trans: 'AV',
      fuel: 'X',
    })
    expect(normalized).toEqual({
      year: '2024',
      make: 'Toyota',
      cls: 'Compact',
      engine: '2.54',
      cyl: 4,
      trans: 'AV',
      fuel: 'X',
    })
    expect(variantToFormValues({ ...rav4Variant, engine: 2 }).engine).toBe('2.0')
  })
})

describe('shouldAcceptYearEdit', () => {
  it('blocks typing past 4 digits while allowing invalid pastes through for validation', () => {
    expect(shouldAcceptYearEdit('202', '2026', false)).toBe(true)
    expect(shouldAcceptYearEdit('2026', '20260', false)).toBe(false)
    expect(shouldAcceptYearEdit('2026', '20260', true)).toBe(true)
    expect(shouldAcceptYearEdit('2026', '2026.5', true)).toBe(true)
    expect(shouldAcceptYearEdit('20260', '2026', false)).toBe(true)
    expect(shouldAcceptYearEdit('', 'abc', false)).toBe(true)
  })
})

describe('canonicalMake', () => {
  it('returns the list value for a case- and space-insensitive match, else empty', () => {
    expect(canonicalMake('toyota', ['Toyota'])).toBe('Toyota')
    expect(canonicalMake('  BMW ', ['BMW'])).toBe('BMW')
    expect(canonicalMake('Toyta', ['Toyota'])).toBe('')
    expect(canonicalMake('', ['Toyota'])).toBe('')
  })
})

describe('preferListMake', () => {
  it('uses the list spelling when one matches, and keeps the input unchanged otherwise', () => {
    expect(preferListMake('toyota', ['Toyota'])).toBe('Toyota')
    expect(preferListMake('Toyta', ['Toyota'])).toBe('Toyta')
    expect(preferListMake('Genesis', ['Toyota'])).toBe('Genesis')
    expect(preferListMake('', ['Toyota'])).toBe('')
  })
})
