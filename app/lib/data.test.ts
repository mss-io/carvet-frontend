/* oxlint-disable typescript/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, fetchMeta, fetchVehicleVariants, loadCars, loadCsv, matchesSpec, predict, searchCars, stats } from "./data";

vi.mock("papaparse", () => ({ default: { parse: vi.fn() } }));

const parse = vi.mocked((await import("papaparse")).default.parse) as unknown as ReturnType<typeof vi.fn>;
const rav4 = stats.presets.predict.find((p) => p.id === "rav4")!.record;
const refSpec = {
  year: 2026,
  make: "Toyota",
  cls: "Sport utility vehicle: Small",
  engine: 2.5,
  cyl: 4,
  trans: "AV",
  fuel: "X" as const,
};

beforeEach(() => {
  parse.mockReset();
});

describe("predict / matchesSpec (Phase 1 preview stubs)", () => {
  it("returns the new Prediction shape for the reference car", async () => {
    await expect(predict(refSpec)).resolves.toEqual({
      fuelL100km: 5.83,
      co2Gkm: 134,
      modelVersion: "v1",
      warnings: [],
      label: "2026 Toyota · Sport utility vehicle: Small",
    });
  });

  it("attaches client label and official rating when passed via options", async () => {
    const res = await predict(refSpec, {
      vehicleId: 27043,
      label: "2023 Toyota RAV4",
      official: { fuelL100km: 7.9, co2Gkm: 184 },
    });
    expect(res.label).toBe("2023 Toyota RAV4");
    expect(res.official).toEqual({ fuelL100km: 7.9, co2Gkm: 184 });
  });

  it("throws ApiError with field error and hint on invalid year or make", async () => {
    await expect(predict({ ...refSpec, year: 2027, make: "toyota" })).rejects.toMatchObject({
      name: "ApiError",
      status: 422,
      errors: [
        expect.objectContaining({ field: "year", type: "out_of_range" }),
        expect.objectContaining({ field: "make", hint: "Toyota", type: "unknown_category" }),
      ],
    });
  });

  it("returns E85 accuracy warning", async () => {
    const res = await predict({ ...refSpec, fuel: "E" });
    expect(res.warnings[0]).toMatchObject({ field: "fuel_type", code: "note" });
  });

  it("supports preview meta, searchCars, and fetchVehicleVariants", async () => {
    const meta = await fetchMeta();
    expect(meta.fields.fuel_type.labels.X).toBe("Regular gasoline");
    const matches = await searchCars("toyta rav4");
    expect(matches[0]?.model).toBe("RAV4");
    const variants = await fetchVehicleVariants({ make: "Toyota", model: "RAV4", year: 2023 });
    expect(variants.length).toBeGreaterThan(0);
    expect(variants[0]?.official.fuelL100km).toBe(7.9);
  });

  it("compares engine at 0.1 L in matchesSpec", () => {
    const rav4Spec = { year: rav4.year, make: rav4.make, cls: rav4.cls, engine: rav4.engine, cyl: rav4.cyl, trans: rav4.trans, fuel: rav4.fuel };
    expect(matchesSpec(rav4, { ...rav4Spec, engine: 2.50000001 })).toBe(true);
    expect(ApiError).toBeDefined();
  });
});

describe("loadCsv", () => {
  it("rejects when the download fails", async () => {
    parse.mockImplementation((_url: string, cfg: any) => cfg.error(new Error("Failed to fetch")));
    await expect(loadCsv()).rejects.toThrow(/Failed to fetch/);
  });
  it("maps non-Error failures to a readable message", async () => {
    parse.mockImplementation((_url: string, cfg: any) => cfg.error({ type: "error" }));
    await expect(loadCsv()).rejects.toThrow(/Network error loading/);
  });
  it("coerces and trims rows", async () => {
    parse.mockImplementation((_url: string, cfg: any) =>
      cfg.complete({
        data: [{ "Model year": "2024", Make: " Toyota ", "CO2 emissions (g/km)": "", "Combined (L/100 km)": "-1.5" }],
        errors: [],
      }),
    );
    const rows = await loadCsv();
    expect(rows).toHaveLength(1);
    expect(rows[0]["Model year"]).toBe(2024);
    expect(rows[0].Make).toBe("Toyota");
    expect(rows[0]["CO2 emissions (g/km)"]).toBeNull();
    expect(rows[0]["Combined (L/100 km)"]).toBe(-1.5);
  });
  it("rejects on parse errors with no data", async () => {
    parse.mockImplementation((_url: string, cfg: any) => cfg.complete({ data: [], errors: [{ message: "bad" }] }));
    await expect(loadCsv()).rejects.toThrow();
  });
});

describe("loadCars", () => {
  it("loads the car list", async () => {
    const cars = await loadCars();
    expect(cars[0]).toMatchObject({ year: expect.any(Number), make: expect.any(String), co2: expect.any(Number) });
  });
});
