import { toNumber } from './carvet'
import type { FuelCode } from './types'

/** Fuel price inputs per grade, as typed (strings, so a cleared box stays empty). */
export type FuelPriceInputs = Record<FuelCode, string>

/** Display order for grade inputs. */
const FUEL_ORDER: FuelCode[] = ['X', 'Z', 'D', 'E', 'N']

/** Editable estimates in CAD per litre, not live pump prices. N is not in the dataset. */
export const DEFAULT_FUEL_PRICES: Record<FuelCode, number> = { X: 1.65, Z: 1.95, D: 2.0, E: 1.4, N: 1.65 }

export function defaultFuelPriceInputs(): FuelPriceInputs {
  const out = {} as FuelPriceInputs
  for (const code of FUEL_ORDER) out[code] = DEFAULT_FUEL_PRICES[code].toFixed(2)
  return out
}

/** Known fuel codes pass through; anything else is priced as Regular. */
export function normalizeFuel(code: string): FuelCode {
  return (FUEL_ORDER as string[]).includes(code) ? (code as FuelCode) : 'X'
}

/** Grades among the compared cars, in display order; Regular when there are none. */
export function gradesInCompare(fuels: string[]): FuelCode[] {
  const present = new Set(fuels.map(normalizeFuel))
  const grades = FUEL_ORDER.filter((code) => present.has(code))
  return grades.length ? grades : ['X']
}

export function priceForFuel(prices: FuelPriceInputs, fuel: string): number | null {
  return toNumber(prices[normalizeFuel(fuel)])
}

export function defaultPriceInput(fuel: string): string {
  return defaultFuelPriceInputs()[normalizeFuel(fuel)]
}

/** Predict's price box: the user's typed value (even empty) wins; otherwise the fuel's default. */
export function predictPriceInput(userPrice: string | null, fuel: string): string {
  return userPrice ?? defaultPriceInput(fuel)
}
