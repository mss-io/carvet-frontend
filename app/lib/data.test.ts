/* oxlint-disable typescript/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadCars, loadCsv, matchesSpec, predict, stats } from "./data";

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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("predict / matchesSpec", () => {
  it("delegates predict() to POST /api/predict and returns the mapped Prediction", async () => {
    const fakeFetch = vi.fn<typeof fetch>(async () =>
      new Response(
        JSON.stringify({ fuel_l_100km: 5.83, co2_g_km: 134, model_version: "v1", warnings: [] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fakeFetch);

    await expect(predict(refSpec)).resolves.toEqual({
      fuelL100km: 5.83,
      co2Gkm: 134,
      modelVersion: "v1",
      warnings: [],
      label: "2026 Toyota · Sport utility vehicle: Small",
    });
    expect(fakeFetch).toHaveBeenCalledWith("/api/predict", expect.objectContaining({ method: "POST" }));
  });

  it("compares engine at 0.1 L in matchesSpec", () => {
    const rav4Spec = { year: rav4.year, make: rav4.make, cls: rav4.cls, engine: rav4.engine, cyl: rav4.cyl, trans: rav4.trans, fuel: rav4.fuel };
    expect(matchesSpec(rav4, { ...rav4Spec, engine: 2.50000001 })).toBe(true);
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
