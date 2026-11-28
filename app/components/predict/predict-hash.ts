import { hashParam } from '../../lib/carvet'

/** Parses the Predict page's location hash (`#km=…&price=…`). */
export function readPredictHash(hash: string): { km: string | null; price: string | null } {
  return {
    km: hashParam(hash, 'km'),
    price: hashParam(hash, 'price'),
  }
}
