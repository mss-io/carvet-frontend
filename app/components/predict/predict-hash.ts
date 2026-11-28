import { hashParam } from '../../lib/carvet'
import type { FormValues } from './picker-state'

export interface PredictHashState {
  km: string | null
  price: string | null
  specPatch: Partial<FormValues>
}

/** Parses the Predict page's location hash (`#km=…&price=…&year=…&make=…`). */
export function readPredictHash(hash: string): PredictHashState {
  const specPatch: Partial<FormValues> = {}
  const year = hashParam(hash, 'year')
  const make = hashParam(hash, 'make')
  const cls = hashParam(hash, 'cls')
  const engine = hashParam(hash, 'engine')
  const cyl = hashParam(hash, 'cyl')
  const trans = hashParam(hash, 'trans')
  const fuel = hashParam(hash, 'fuel')

  if (year) specPatch.year = year
  if (make) specPatch.make = make
  if (cls) specPatch.cls = cls
  if (engine) specPatch.engine = engine
  if (cyl && Number.isInteger(Number(cyl))) specPatch.cyl = Number(cyl)
  if (trans) specPatch.trans = trans
  if (fuel) specPatch.fuel = fuel

  return {
    km: hashParam(hash, 'km'),
    price: hashParam(hash, 'price'),
    specPatch,
  }
}
