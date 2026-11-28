import statsJson from "../data/stats.json";
import type {
  ApiMeta,
  CsvRow,
  FieldError,
  Prediction,
  PredictionWarning,
  PredictOptions,
  SearchMatch,
  Stats,
  VehicleRecord,
  VehicleSpec,
  VehicleVariant,
} from "./types";

export const stats = statsJson as unknown as Stats;

export const CSV_URL = "https://sait-r2.mss.io/carvet/mockup/combined-output.csv";

export class ApiError extends Error {
  status: number;
  errors: FieldError[];
  formError: string | null;

  constructor(status: number, errors: FieldError[], formError: string | null) {
    super(formError ?? errors[0]?.message ?? `Request failed (${status})`);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.formError = formError;
  }
}

export async function loadCars(): Promise<VehicleRecord[]> {
  const mod = await import("../data/cars.json");
  return mod.default as VehicleRecord[];
}

const NUMERIC_COLUMNS = new Set([
  "Model year",
  "Engine size (L)",
  "Cylinders",
  "City (L/100 km)",
  "Highway (L/100 km)",
  "Combined (L/100 km)",
  "Combined (mpg)",
  "CO2 emissions (g/km)",
  "CO2 rating",
  "Smog rating",
]);

function coerceRow(raw: Record<string, unknown>): CsvRow {
  const out: Record<string, string | number | null> = {};
  for (const [key, value] of Object.entries(raw)) {
    const text = value === null || value === undefined ? "" : String(value).trim();
    if (NUMERIC_COLUMNS.has(key)) {
      const n = text === "" ? NaN : Number(text);
      out[key] = Number.isFinite(n) ? n : null;
    } else {
      out[key] = text;
    }
  }
  return out as unknown as CsvRow;
}

export async function loadCsv(url: string = CSV_URL): Promise<CsvRow[]> {
  // Loaded on demand so PapaParse stays out of the shared chunk every page preloads.
  const { default: Papa } = await import("papaparse");
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, unknown>>(url, {
      download: true,
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
      complete: (results) => {
        if (results.errors.length && !results.data.length) {
          reject(new Error(`Failed to parse CSV: ${results.errors[0]?.message ?? "unknown error"}`));
          return;
        }
        resolve(results.data.map(coerceRow));
      },
      // Network/CORS failures arrive as a ProgressEvent, not an Error.
      error: (err) => reject(err instanceof Error ? err : new Error(`Network error loading ${url}`)),
    });
  });
}

export function matchesSpec(r: VehicleRecord, spec: VehicleSpec): boolean {
  return (
    r.year === spec.year &&
    r.make === spec.make &&
    r.cls === spec.cls &&
    Math.round(r.engine * 10) === Math.round(spec.engine * 10) &&
    r.cyl === spec.cyl &&
    r.trans === spec.trans &&
    r.fuel === spec.fuel
  );
}

// --- Phase 1 UI preview stubs (replaced by app/lib/api.ts in Phase 2) ---

const PREVIEW_CO2_FACTORS: Record<string, number> = {
  D: 26.95,
  E: 16.01,
  N: 18.89,
  X: 23.02,
  Z: 23.03,
};

const PREVIEW_CATALOG: { match: SearchMatch; variants: VehicleVariant[] }[] = [
  {
    match: { make: "Toyota", model: "RAV4", score: 95.2, years: [2022, 2023, 2024] },
    variants: [
      {
        vehicleId: 27043,
        year: 2023,
        make: "Toyota",
        model: "RAV4",
        cls: "Sport utility vehicle: Small",
        engine: 2.5,
        cyl: 4,
        trans: "AS8",
        fuel: "X",
        official: { fuelL100km: 7.9, co2Gkm: 184 },
      },
      {
        vehicleId: 27044,
        year: 2023,
        make: "Toyota",
        model: "RAV4",
        cls: "Sport utility vehicle: Small",
        engine: 2.5,
        cyl: 4,
        trans: "AV",
        fuel: "X",
        official: { fuelL100km: 6.0, co2Gkm: 139 },
      },
      {
        vehicleId: 28101,
        year: 2024,
        make: "Toyota",
        model: "RAV4",
        cls: "Sport utility vehicle: Small",
        engine: 2.5,
        cyl: 4,
        trans: "AS8",
        fuel: "X",
        official: { fuelL100km: 8.5, co2Gkm: 199 },
      },
      {
        vehicleId: 26011,
        year: 2022,
        make: "Toyota",
        model: "RAV4",
        cls: "Sport utility vehicle: Small",
        engine: 2.5,
        cyl: 4,
        trans: "AS8",
        fuel: "X",
        official: { fuelL100km: 8.1, co2Gkm: 189 },
      },
    ],
  },
  {
    match: { make: "Ford", model: "F-150 4X4", score: 91.0, years: [2023] },
    variants: [
      {
        vehicleId: 27501,
        year: 2023,
        make: "Ford",
        model: "F-150 4X4",
        cls: "Pickup truck: Standard",
        engine: 3.5,
        cyl: 6,
        trans: "AS10",
        fuel: "X",
        official: { fuelL100km: 12.1, co2Gkm: 284 },
      },
    ],
  },
  {
    match: { make: "Honda", model: "Civic Sedan", score: 88.4, years: [2022] },
    variants: [
      {
        vehicleId: 26210,
        year: 2022,
        make: "Honda",
        model: "Civic Sedan",
        cls: "Mid-size",
        engine: 2.0,
        cyl: 4,
        trans: "AV",
        fuel: "X",
        official: { fuelL100km: 6.9, co2Gkm: 162 },
      },
    ],
  },
];

export async function fetchMeta(): Promise<ApiMeta> {
  const lowMakes = stats.rareMakes.map((r) => r.key).filter((k) => stats.domains.makes.includes(k));
  return {
    model_version: "v1",
    trained_at: "2026-11-28",
    fields: {
      model_year: { type: "int", min: 1995, max: 2026 },
      engine_size_l: { type: "float", min: stats.domains.engine.min, max: stats.domains.engine.max },
      cylinders: { type: "int", min: 2, max: 16 },
      make: { type: "category", values: stats.domains.makes, low_data: lowMakes },
      vehicle_class: { type: "category", values: stats.domains.classes, low_data: [] },
      transmission: { type: "category", values: stats.domains.transmissions, low_data: [] },
      fuel_type: {
        type: "category",
        values: ["D", "E", "N", "X", "Z"],
        low_data: ["N"],
        labels: {
          D: "Diesel",
          E: "E85",
          N: "Natural gas",
          X: "Regular gasoline",
          Z: "Premium gasoline",
        },
      },
    },
    notes: [
      {
        field: "fuel_type",
        value: "E",
        msg: "E85 predictions are less accurate (average error 0.57 vs 0.43 L/100 km for regular gasoline).",
      },
    ],
    accuracy: {
      typical_rmse: 0.631,
      new_vehicle_rmse: 0.888,
      within_1_0: 0.907,
      summary: "Typical error 0.63 L/100 km; about 0.89 for a vehicle unlike anything in the data.",
    },
    co2_factors: PREVIEW_CO2_FACTORS,
  };
}

export async function searchCars(
  q: string,
  _options?: { year?: number; make?: string; limit?: number },
): Promise<SearchMatch[]> {
  const trimmed = q.trim().toLowerCase();
  if (trimmed.length < 2) return [];
  const tokens = trimmed.split(/\s+/);
  return PREVIEW_CATALOG.filter(({ match }) => {
    const hay = `${match.make} ${match.model}`.toLowerCase();
    return tokens.every((tok) => hay.includes(tok) || (tok.startsWith("toyt") && hay.includes("toyota")));
  }).map((c) => c.match);
}

export async function fetchVehicleVariants(params: {
  make: string;
  model: string;
  year: number;
}): Promise<VehicleVariant[]> {
  const entry = PREVIEW_CATALOG.find(
    (c) => c.match.make === params.make && c.match.model === params.model,
  );
  if (!entry) return [];
  return entry.variants.filter((v) => v.year === params.year);
}

export async function predict(spec: VehicleSpec, options?: PredictOptions): Promise<Prediction> {
  const errors: FieldError[] = [];
  if (spec.year < 1995 || spec.year > 2026) {
    errors.push({
      field: "year",
      message: "Model year must be between 1995 and 2026.",
      type: "out_of_range",
    });
  }
  if (!stats.domains.makes.includes(spec.make)) {
    const hint = stats.domains.makes.find((m) => m.toLowerCase() === spec.make.trim().toLowerCase());
    errors.push({
      field: "make",
      message: hint ? `Unknown make '${spec.make}'. Did you mean '${hint}'?` : `Unknown make '${spec.make}'.`,
      hint,
      type: "unknown_category",
    });
  }
  if (spec.engine < stats.domains.engine.min || spec.engine > stats.domains.engine.max) {
    errors.push({
      field: "engine",
      message: `Engine size must be between ${stats.domains.engine.min} and ${stats.domains.engine.max} L.`,
      type: "out_of_range",
    });
  }
  if (errors.length) {
    throw new ApiError(422, errors, null);
  }

  const warnings: PredictionWarning[] = [];
  if (spec.fuel === "E") {
    warnings.push({
      field: "fuel_type",
      code: "note",
      msg: "E85 predictions are less accurate (average error 0.57 vs 0.43 L/100 km for regular gasoline).",
    });
  }
  if (spec.fuel === "N") {
    warnings.push({
      field: "fuel_type",
      code: "low_data",
      msg: "Few training vehicles use natural gas; this estimate is less certain.",
    });
  }

  const isRefCar =
    spec.year === 2026 &&
    spec.make === "Toyota" &&
    spec.cls === "Sport utility vehicle: Small" &&
    Math.round(spec.engine * 10) === 25 &&
    spec.cyl === 4 &&
    spec.trans === "AV" &&
    spec.fuel === "X";

  let fuelL100km: number;
  let co2Gkm: number;
  if (isRefCar) {
    fuelL100km = 5.83;
    co2Gkm = 134;
  } else {
    const base = 4.2 + spec.engine * 1.6 + spec.cyl * 0.25 + (spec.fuel === "E" ? 2.8 : 0);
    fuelL100km = Math.round(base * 100) / 100;
    const factor = PREVIEW_CO2_FACTORS[spec.fuel] ?? 23.02;
    co2Gkm = Math.round(fuelL100km * factor);
  }

  return {
    fuelL100km,
    co2Gkm,
    modelVersion: "v1",
    warnings,
    label: options?.label ?? `${spec.year} ${spec.make} · ${spec.cls}`,
    ...(options?.official ? { official: options.official } : {}),
  };
}
