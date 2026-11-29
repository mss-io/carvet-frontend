export const KM_MIN = 0
export const KM_MAX = 500_000
export const PRICE_MIN = 0
export const PRICE_MAX = 20

export interface RunningCostValidationResult {
  km: number | null
  price: number | null
  errors: {
    km?: string
    price?: string
  }
}

const SIGNED_DECIMAL_PATTERN = /^-?(?:\d+(?:\.\d+)?|\.\d+)$/

function parseBounded(
  raw: string,
  min: number,
  max: number,
  emptyMsg: string,
  maxMsg: string,
): { value: number | null; error?: string } {
  const trimmed = raw.trim()
  if (trimmed === '') {
    return { value: null, error: emptyMsg }
  }
  if (!SIGNED_DECIMAL_PATTERN.test(trimmed)) {
    return { value: null, error: 'Enter a valid number.' }
  }
  const n = Number(trimmed)
  if (!Number.isFinite(n)) {
    return { value: null, error: 'Enter a valid number.' }
  }
  if (n < min || (min >= 0 && trimmed.startsWith('-'))) {
    return { value: null, error: `Must be ${min} or greater.` }
  }
  if (n > max) {
    return { value: null, error: maxMsg }
  }
  return { value: n }
}

export function validateRunningCostInputs(kmRaw: string, priceRaw: string): RunningCostValidationResult {
  const kmRes = parseBounded(
    kmRaw,
    KM_MIN,
    KM_MAX,
    'Enter yearly kilometres.',
    `Enter a value up to ${KM_MAX.toLocaleString('en-CA')} km.`,
  )
  const priceRes = parseBounded(
    priceRaw,
    PRICE_MIN,
    PRICE_MAX,
    'Enter a fuel price.',
    `Enter a value up to $${PRICE_MAX.toLocaleString('en-CA')}/L.`,
  )

  const errors: RunningCostValidationResult['errors'] = {}
  if (kmRes.error) errors.km = kmRes.error
  if (priceRes.error) errors.price = priceRes.error

  return {
    km: kmRes.value,
    price: priceRes.value,
    errors,
  }
}
