import type {
  ApiMeta,
  FieldError,
  FuelCode,
  Prediction,
  PredictionWarning,
  PredictOptions,
  SearchMatch,
  VehicleSpec,
  VehicleVariant,
} from "./types";

export const RATE_LIMIT_MESSAGE = "Too many requests, try again in a minute.";
export const UNREACHABLE_MESSAGE = "The prediction service is not reachable right now.";

export const API_TO_SPEC_FIELD: Record<string, keyof VehicleSpec> = {
  model_year: "year",
  make: "make",
  vehicle_class: "cls",
  engine_size_l: "engine",
  cylinders: "cyl",
  transmission: "trans",
  fuel_type: "fuel",
};

export class ApiError extends Error {
  status: number;
  errors: FieldError[];
  formError: string | null;

  constructor(status: number, errors: FieldError[], formError: string | null) {
    super(formError ?? errors[0]?.message ?? UNREACHABLE_MESSAGE);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.formError = formError;
  }
}

export function specToApiBody(spec: VehicleSpec, vehicleId?: number): Record<string, string | number> {
  const body: Record<string, string | number> = {
    model_year: spec.year,
    make: spec.make,
    vehicle_class: spec.cls,
    engine_size_l: spec.engine,
    cylinders: spec.cyl,
    transmission: spec.trans,
    fuel_type: spec.fuel,
  };
  if (vehicleId !== undefined) {
    body.vehicle_id = vehicleId;
  }
  return body;
}

interface RawDetailItem {
  loc?: unknown;
  msg?: unknown;
  type?: unknown;
  ctx?: unknown;
}

export function parseApiError(status: number, body: unknown): { errors: FieldError[]; formError: string | null } {
  if (status === 429) {
    return { errors: [], formError: RATE_LIMIT_MESSAGE };
  }
  if (status >= 500 || status === 0) {
    return { errors: [], formError: UNREACHABLE_MESSAGE };
  }

  const detail =
    body && typeof body === "object" && "detail" in body && Array.isArray((body as { detail: unknown }).detail)
      ? ((body as { detail: RawDetailItem[] }).detail)
      : null;

  if (!detail || detail.length === 0) {
    return { errors: [], formError: UNREACHABLE_MESSAGE };
  }

  const errors: FieldError[] = [];
  const locless: string[] = [];

  for (const item of detail) {
    const message = typeof item?.msg === "string" && item.msg ? item.msg : UNREACHABLE_MESSAGE;
    const type = typeof item?.type === "string" ? item.type : undefined;
    const rawHint =
      item?.ctx && typeof item.ctx === "object" && "hint" in item.ctx
        ? (item.ctx as { hint?: unknown }).hint
        : undefined;
    const hint = typeof rawHint === "string" || typeof rawHint === "number" ? String(rawHint) : undefined;

    let field: keyof VehicleSpec | undefined;
    if (Array.isArray(item?.loc) && item.loc[0] === "body" && typeof item.loc[1] === "string") {
      field = API_TO_SPEC_FIELD[item.loc[1]];
    }

    errors.push({ field, message, hint, type });
    if (!field) locless.push(message);
  }

  return {
    errors,
    formError: locless.length ? locless.join(" ") : null,
  };
}

async function requestJson<T>(url: string, init: RequestInit, fetchImpl: typeof fetch): Promise<T> {
  let response: Response;
  try {
    response = await fetchImpl(url, init);
  } catch {
    throw new ApiError(0, [], UNREACHABLE_MESSAGE);
  }

  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const { errors, formError } = parseApiError(response.status, parsed);
    throw new ApiError(response.status, errors, formError);
  }

  if (parsed === null || typeof parsed !== "object") {
    throw new ApiError(502, [], UNREACHABLE_MESSAGE);
  }

  return parsed as T;
}

export function fetchMeta(fetchImpl: typeof fetch = globalThis.fetch): Promise<ApiMeta> {
  return requestJson<ApiMeta>("/api/meta", { headers: { Accept: "application/json" } }, fetchImpl);
}

interface RawPredictResponse {
  fuel_l_100km: number;
  co2_g_km: number;
  model_version: string;
  warnings: PredictionWarning[];
}

export async function predictApi(
  spec: VehicleSpec,
  options?: PredictOptions,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<Prediction> {
  const data = await requestJson<RawPredictResponse>(
    "/api/predict",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(specToApiBody(spec, options?.vehicleId)),
    },
    fetchImpl,
  );

  return {
    fuelL100km: data.fuel_l_100km,
    co2Gkm: data.co2_g_km,
    modelVersion: data.model_version,
    warnings: Array.isArray(data.warnings) ? data.warnings : [],
    label: options?.label ?? `${spec.year} ${spec.make} · ${spec.cls}`,
    ...(options?.official ? { official: options.official } : {}),
  };
}

interface RawSearchResponse {
  query: string;
  results: SearchMatch[];
}

export async function searchCars(
  q: string,
  options?: { year?: number; make?: string; limit?: number },
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<SearchMatch[]> {
  const params = new URLSearchParams({ q: q.trim() });
  if (options?.year !== undefined) params.set("year", String(options.year));
  if (options?.make !== undefined) params.set("make", options.make);
  if (options?.limit !== undefined) params.set("limit", String(options.limit));

  const data = await requestJson<RawSearchResponse>(
    `/api/search?${params.toString()}`,
    { headers: { Accept: "application/json" } },
    fetchImpl,
  );
  return Array.isArray(data.results) ? data.results : [];
}

interface RawVehicleItem {
  vehicle_id: number;
  model_year: number;
  make: string;
  model: string;
  vehicle_class: string;
  engine_size_l: number;
  cylinders: number;
  transmission: string;
  fuel_type: string;
  official: { fuel_l_100km: number; co2_g_km: number };
}

interface RawVehiclesResponse {
  results: RawVehicleItem[];
}

export async function fetchVehicleVariants(
  params: { make: string; model: string; year: number },
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<VehicleVariant[]> {
  const qs = new URLSearchParams({
    make: params.make,
    model: params.model,
    year: String(params.year),
  });
  const data = await requestJson<RawVehiclesResponse>(
    `/api/vehicles?${qs.toString()}`,
    { headers: { Accept: "application/json" } },
    fetchImpl,
  );
  const rows = Array.isArray(data.results) ? data.results : [];
  return rows.map((v) => ({
    vehicleId: v.vehicle_id,
    year: v.model_year,
    make: v.make,
    model: v.model,
    cls: v.vehicle_class,
    engine: v.engine_size_l,
    cyl: v.cylinders,
    trans: v.transmission,
    fuel: v.fuel_type as FuelCode,
    official: {
      fuelL100km: v.official.fuel_l_100km,
      co2Gkm: v.official.co2_g_km,
    },
  }));
}

export interface HealthResponse {
  /** HTTP status, or 0 when the request never completed. */
  httpStatus: number;
  /** Parsed JSON body, or null when absent or not JSON. */
  body: unknown;
  /** Round-trip time in ms, or null when the request never completed. */
  latencyMs: number | null;
}

export const HEALTH_TIMEOUT_MS = 10_000;

/** `AbortSignal.timeout` is missing on older engines (for example Safari 15); fall back to a controller. */
export function timeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(new DOMException("The operation timed out.", "TimeoutError")), ms);
  return controller.signal;
}

/**
 * Unlike the other calls, health never throws: a failing API is data for the status page.
 * The timeout covers the body too, so a backend that never answers ends as "no response".
 */
export async function fetchHealth(
  fetchImpl: typeof fetch = globalThis.fetch,
  now: () => number = () => performance.now(),
  timeoutMs: number = HEALTH_TIMEOUT_MS,
): Promise<HealthResponse> {
  const signal = timeoutSignal(timeoutMs);
  const start = now();
  let response: Response;
  try {
    response = await fetchImpl("/api/health", {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal,
    });
  } catch {
    return { httpStatus: 0, body: null, latencyMs: null };
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch (err) {
    if (err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError")) {
      return { httpStatus: 0, body: null, latencyMs: null };
    }
    body = null;
  }
  return { httpStatus: response.status, body, latencyMs: now() - start };
}
