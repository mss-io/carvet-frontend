import { describe, expect, it } from 'vitest'
import { stats } from '../../lib/data'
import type { ApiMeta, VehicleVariant } from '../../lib/types'
import { buildFormOptions, formatVariantLabel } from './meta-options'

const sampleMeta: ApiMeta = {
  model_version: 'v1',
  trained_at: '2026-11-28',
  fields: {
    model_year: { type: 'int', min: 1995, max: 2026 },
    engine_size_l: { type: 'float', min: 0.8, max: 8.4 },
    cylinders: { type: 'int', min: 3, max: 12 },
    make: { type: 'category', values: ['Bugatti', 'Toyota'], low_data: ['Bugatti'] },
    vehicle_class: { type: 'category', values: ['Compact', 'Sport utility vehicle: Small'], low_data: [] },
    transmission: { type: 'category', values: ['AV', 'M5'], low_data: ['M5'] },
    fuel_type: {
      type: 'category',
      values: ['D', 'E', 'N', 'X', 'Z'],
      low_data: ['N'],
      labels: {
        D: 'Diesel',
        E: 'E85',
        N: 'Natural gas',
        X: 'Regular gasoline',
        Z: 'Premium gasoline',
      },
    },
  },
  notes: [{ field: 'fuel_type', value: 'E', msg: 'E85 predictions are less accurate.' }],
  accuracy: {
    typical_rmse: 0.631,
    new_vehicle_rmse: 0.888,
    within_1_0: 0.907,
    summary: 'Typical error 0.63 L/100 km; about 0.89 for a vehicle unlike anything in the data.',
  },
  co2_factors: { D: 26.95, E: 16.01, N: 18.89, X: 23.02, Z: 23.03 },
}

describe('buildFormOptions', () => {
  it('falls back to stats.domains when meta is null', () => {
    const opts = buildFormOptions(null, stats)
    expect(opts.yearRange).toEqual({ min: 1995, max: 2026 })
    expect(opts.engineRange).toEqual({ min: 0.8, max: 8.4 })
    expect(opts.cylinders).toEqual([2, 3, 4, 5, 6, 8, 10, 12, 16])
    expect(opts.accuracySummary).toBeNull()
    expect(opts.fuels.find((f) => f.value === 'X')).toEqual({
      value: 'X',
      label: 'Regular gasoline (X)',
      lowData: false,
    })
  })

  it('uses meta fields, marks low_data options with (few examples), and filters cylinders', () => {
    const opts = buildFormOptions(sampleMeta, stats)
    expect(opts.cylinders).toEqual([3, 4, 5, 6, 8, 10, 12])
    expect(opts.makes).toEqual([
      { value: 'Bugatti', label: 'Bugatti (few examples)', lowData: true },
      { value: 'Toyota', label: 'Toyota', lowData: false },
    ])
    expect(opts.lowDataMakes.has('Bugatti')).toBe(true)
    expect(opts.lowDataMakes.has('Toyota')).toBe(false)
    expect(opts.transmissions.find((t) => t.value === 'M5')).toEqual({
      value: 'M5',
      label: 'Manual 5-spd (M5) (few examples)',
      lowData: true,
    })
    expect(opts.fuels.find((f) => f.value === 'N')).toEqual({
      value: 'N',
      label: 'Natural gas (N) (few examples)',
      lowData: true,
    })
    expect(opts.fuels.find((f) => f.value === 'X')).toEqual({
      value: 'X',
      label: 'Regular gasoline (X)',
      lowData: false,
    })
    expect(opts.accuracySummary).toBe(sampleMeta.accuracy.summary)
  })
})

describe('formatVariantLabel', () => {
  const variant: VehicleVariant = {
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

  it('includes engine, cylinders, readable transmission and fuel label', () => {
    expect(formatVariantLabel(variant, { X: 'Regular gasoline' }, false)).toBe(
      '2.5 L · 4 cyl · Auto (select shift) 8-spd (AS8) · Regular gasoline (X)',
    )
  })

  it('includes vehicle class when includeClass is true', () => {
    expect(formatVariantLabel(variant, { X: 'Regular gasoline' }, true)).toBe(
      'Sport utility vehicle: Small · 2.5 L · 4 cyl · Auto (select shift) 8-spd (AS8) · Regular gasoline (X)',
    )
  })
})
