// Test fixture shaped like a real /api/meta response.
import type { ApiMeta } from '../../lib/types'

export const sampleMeta: ApiMeta = {
  version: '1.0.2',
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
