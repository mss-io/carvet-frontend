import { describe, expect, it } from 'vitest'
import type { VehicleRecord } from '../../lib/types'
import { buildCompareCatalog, searchCompareCatalog } from './compare-search'

const sampleCars: VehicleRecord[] = [
  {
    year: 2023,
    make: 'Toyota',
    model: 'RAV4 AWD',
    cls: 'Sport utility vehicle: Small',
    engine: 2.5,
    cyl: 4,
    trans: 'AS8',
    fuel: 'X',
    city: 9.5,
    hwy: 7.2,
    comb: 8.5,
    co2: 199,
  },
  {
    year: 2024,
    make: 'Toyota',
    model: 'RAV4 AWD',
    cls: 'Sport utility vehicle: Small',
    engine: 2.5,
    cyl: 4,
    trans: 'AV',
    fuel: 'X',
    city: 6.0,
    hwy: 6.0,
    comb: 6.0,
    co2: 139,
  },
  {
    year: 2023,
    make: 'Ford',
    model: 'F-150 4X4',
    cls: 'Pickup truck: Standard',
    engine: 3.5,
    cyl: 6,
    trans: 'AS10',
    fuel: 'X',
    city: 13.6,
    hwy: 10.3,
    comb: 12.1,
    co2: 284,
  },
]

describe('compare-search', () => {
  it('groups records by make and model with years sorted descending', () => {
    const catalog = buildCompareCatalog(sampleCars)
    expect(catalog).toHaveLength(2)
    const rav4 = catalog.find((g) => g.model === 'RAV4 AWD')!
    expect(rav4.years).toEqual([2024, 2023])
    expect(rav4.byYear.get(2024)).toHaveLength(1)
    expect(rav4.byYear.get(2023)).toHaveLength(1)
  })

  it('requires at least 2 trimmed characters and matches multi-token queries case-insensitively', () => {
    const catalog = buildCompareCatalog(sampleCars)
    expect(searchCompareCatalog(catalog, 'r')).toEqual([])
    expect(searchCompareCatalog(catalog, 'toyota rav4').map((g) => g.model)).toEqual(['RAV4 AWD'])
    expect(searchCompareCatalog(catalog, 'f-150').map((g) => g.make)).toEqual(['Ford'])
    expect(searchCompareCatalog(catalog, 'zzzz')).toEqual([])
  })
})
