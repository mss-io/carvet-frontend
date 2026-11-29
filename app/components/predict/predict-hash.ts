import type { FormValues } from './picker-state'

export interface PredictHashState {
  km: string | null
  price: string | null
  specPatch: Partial<FormValues>
}

/** Parses the Predict page's location hash (`#km=…&price=…&year=…&make=…`) with URLSearchParams so `+` decodes as space. */
export function readPredictHash(hash: string): PredictHashState {
  const params = new URLSearchParams(String(hash || '').replace(/^#/, ''))
  const specPatch: Partial<FormValues> = {}
  const year = params.get('year')
  const make = params.get('make')
  const cls = params.get('cls')
  const engine = params.get('engine')
  const cyl = params.get('cyl')
  const trans = params.get('trans')
  const fuel = params.get('fuel')

  if (year) specPatch.year = year
  if (make) specPatch.make = make
  if (cls) specPatch.cls = cls
  if (engine) specPatch.engine = engine
  if (cyl && Number.isInteger(Number(cyl))) specPatch.cyl = Number(cyl)
  if (trans) specPatch.trans = trans
  if (fuel) specPatch.fuel = fuel

  return {
    km: params.get('km'),
    price: params.get('price'),
    specPatch,
  }
}
