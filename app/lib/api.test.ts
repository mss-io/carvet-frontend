import { describe, expect, it, vi } from "vitest";
import type { VehicleSpec } from "./types";
import {
  API_TO_SPEC_FIELD,
  ApiError,
  fetchMeta,
  fetchVehicleVariants,
  parseApiError,
  predictApi,
  searchCars,
  specToApiBody,
} from "./api";

const refSpec: VehicleSpec = {
  year: 2026,
  make: "Toyota",
  cls: "Sport utility vehicle: Small",
  engine: 2.5,
  cyl: 4,
  trans: "AV",
  fuel: "X",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("specToApiBody & API_TO_SPEC_FIELD", () => {
  it("maps all 7 VehicleSpec fields to snake_case with numeric types preserved", () => {
    expect(specToApiBody(refSpec)).toEqual({
      model_year: 2026,
      make: "Toyota",
      vehicle_class: "Sport utility vehicle: Small",
      engine_size_l: 2.5,
      cylinders: 4,
      transmission: "AV",
      fuel_type: "X",
    });
  });

  it("includes vehicle_id only when provided", () => {
    expect(specToApiBody(refSpec)).not.toHaveProperty("vehicle_id");
    expect(specToApiBody(refSpec, 27043)).toMatchObject({ vehicle_id: 27043 });
  });

  it("maps all 7 API field names back to VehicleSpec keys", () => {
    expect(API_TO_SPEC_FIELD).toEqual({
      model_year: "year",
      make: "make",
      vehicle_class: "cls",
      engine_size_l: "engine",
      cylinders: "cyl",
      transmission: "trans",
      fuel_type: "fuel",
    });
  });
});

describe("parseApiError", () => {
  it("maps 422 field errors and hints (string or numeric)", () => {
    const parsed = parseApiError(422, {
      detail: [
        {
          loc: ["body", "model_year"],
          msg: "Model year must be between 1995 and 2026.",
          type: "out_of_range",
          ctx: { min: 1995, max: 2026, value: 2027, hint: 2026 },
        },
        {
          loc: ["body", "make"],
          msg: "Unknown make 'toyota'. Did you mean 'Toyota'?",
          type: "unknown_category",
          ctx: { hint: "Toyota" },
        },
      ],
    });
    expect(parsed.formError).toBeNull();
    expect(parsed.errors).toEqual([
      {
        field: "year",
        message: "Model year must be between 1995 and 2026.",
        hint: "2026",
        type: "out_of_range",
      },
      {
        field: "make",
        message: "Unknown make 'toyota'. Did you mean 'Toyota'?",
        hint: "Toyota",
        type: "unknown_category",
      },
    ]);
  });

  it("keeps loc-less 4xx errors as form-level messages", () => {
    const parsed = parseApiError(413, {
      detail: [{ loc: [], msg: "Request body exceeds the 2 KB limit.", type: "too_large" }],
    });
    expect(parsed.formError).toBe("Request body exceeds the 2 KB limit.");
    expect(parsed.errors).toEqual([
      { field: undefined, message: "Request body exceeds the 2 KB limit.", hint: undefined, type: "too_large" },
    ]);
  });

  it("returns the exact 429 rate-limit message", () => {
    const parsed = parseApiError(429, {
      detail: [{ loc: [], msg: "Too many requests. Try again in a minute.", type: "rate_limited" }],
    });
    expect(parsed.formError).toBe("Too many requests, try again in a minute.");
  });

  it("returns the unreachable message on 5xx or non-JSON bodies", () => {
    expect(parseApiError(502, null).formError).toBe("The prediction service is not reachable right now.");
    expect(parseApiError(500, { detail: [{ loc: [], msg: "boom", type: "err" }] }).formError).toBe(
      "The prediction service is not reachable right now.",
    );
    expect(parseApiError(400, "not json").formError).toBe("The prediction service is not reachable right now.");
  });
});

describe("API calls with fake fetch", () => {
  it("predictApi posts snake_case JSON and maps response + client options", async () => {
    const fakeFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        fuel_l_100km: 5.83,
        co2_g_km: 134,
        model_version: "v1",
        warnings: [{ field: "fuel_type", code: "note", msg: "E85 note" }],
      }),
    );

    const res = await predictApi(
      refSpec,
      { vehicleId: 27043, label: "2023 Toyota RAV4", official: { fuelL100km: 7.9, co2Gkm: 184 } },
      fakeFetch,
    );

    expect(fakeFetch).toHaveBeenCalledWith(
      "/api/predict",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
      }),
    );
    const sentBody = JSON.parse(String(fakeFetch.mock.calls[0]?.[1]?.body));
    expect(sentBody).toMatchObject({ model_year: 2026, vehicle_id: 27043 });
    expect(res).toEqual({
      fuelL100km: 5.83,
      co2Gkm: 134,
      modelVersion: "v1",
      warnings: [{ field: "fuel_type", code: "note", msg: "E85 note" }],
      label: "2023 Toyota RAV4",
      official: { fuelL100km: 7.9, co2Gkm: 184 },
    });
  });

  it("predictApi defaults label when options.label is omitted", async () => {
    const fakeFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse({ fuel_l_100km: 5.83, co2_g_km: 134, model_version: "v1", warnings: [] }),
    );
    const res = await predictApi(refSpec, undefined, fakeFetch);
    expect(res.label).toBe("2026 Toyota · Sport utility vehicle: Small");
    expect(res.official).toBeUndefined();
  });

  it("predictApi throws ApiError on 422, 429, and network rejection", async () => {
    const fetch422 = vi.fn<typeof fetch>(async () =>
      jsonResponse(
        {
          detail: [
            { loc: ["body", "make"], msg: "Unknown make 'toyota'. Did you mean 'Toyota'?", type: "unknown_category", ctx: { hint: "Toyota" } },
          ],
        },
        422,
      ),
    );
    await expect(predictApi({ ...refSpec, make: "toyota" }, undefined, fetch422)).rejects.toMatchObject({
      name: "ApiError",
      status: 422,
      errors: [expect.objectContaining({ field: "make", hint: "Toyota" })],
    });

    const fetch429 = vi.fn<typeof fetch>(async () => jsonResponse({}, 429));
    await expect(predictApi(refSpec, undefined, fetch429)).rejects.toMatchObject({
      status: 429,
      formError: "Too many requests, try again in a minute.",
    });

    const fetchNetErr = vi.fn<typeof fetch>(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(predictApi(refSpec, undefined, fetchNetErr)).rejects.toMatchObject({
      name: "ApiError",
      status: 0,
      formError: "The prediction service is not reachable right now.",
    });
    expect(ApiError).toBeDefined();
  });

  it("fetchMeta loads /api/meta", async () => {
    const payload = { model_version: "v1", trained_at: "2026-11-28" };
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResponse(payload));
    await expect(fetchMeta(fakeFetch)).resolves.toEqual(payload);
    expect(fakeFetch).toHaveBeenCalledWith("/api/meta", { headers: { Accept: "application/json" } });
  });

  it("searchCars builds query params and unwraps results", async () => {
    const fakeFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        query: "toyta rav4",
        results: [{ make: "Toyota", model: "RAV4", score: 95.2, years: [2023] }],
      }),
    );
    const res = await searchCars("toyta rav4", { year: 2023, make: "Toyota", limit: 5 }, fakeFetch);
    expect(fakeFetch.mock.calls[0]?.[0]).toBe("/api/search?q=toyta+rav4&year=2023&make=Toyota&limit=5");
    expect(res).toEqual([{ make: "Toyota", model: "RAV4", score: 95.2, years: [2023] }]);
  });

  it("fetchVehicleVariants unwraps results and maps snake_case to VehicleVariant", async () => {
    const fakeFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        results: [
          {
            vehicle_id: 27043,
            model_year: 2023,
            make: "Toyota",
            model: "RAV4",
            vehicle_class: "Sport utility vehicle: Small",
            engine_size_l: 2.5,
            cylinders: 4,
            transmission: "AS8",
            fuel_type: "X",
            official: { fuel_l_100km: 7.9, co2_g_km: 184 },
          },
        ],
      }),
    );
    const res = await fetchVehicleVariants({ make: "Toyota", model: "RAV4", year: 2023 }, fakeFetch);
    expect(fakeFetch.mock.calls[0]?.[0]).toBe("/api/vehicles?make=Toyota&model=RAV4&year=2023");
    expect(res).toEqual([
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
    ]);
  });
});

describe("fetchHealth", () => {
  it("returns status, body and latency for any HTTP status", async () => {
    const { fetchHealth } = await import("./api");
    const ticks = [100, 142];
    const fake = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ status: "degraded" }), { status: 503, headers: { "Content-Type": "application/json" } }),
    );
    const res = await fetchHealth(fake, () => ticks.shift()!);
    expect(res).toEqual({ httpStatus: 503, body: { status: "degraded" }, latencyMs: 42 });
    expect(fake).toHaveBeenCalledWith("/api/health", expect.objectContaining({ headers: { Accept: "application/json" } }));
  });

  it("does not throw on network failure or a non-JSON body", async () => {
    const { fetchHealth } = await import("./api");
    expect(await fetchHealth(async () => { throw new TypeError("offline"); })).toEqual({ httpStatus: 0, body: null, latencyMs: null });
    const html = await fetchHealth(async () => new Response("<html>", { status: 502 }), () => 0);
    expect(html).toEqual({ httpStatus: 502, body: null, latencyMs: 0 });
  });

  it("still checks health on engines without AbortSignal.timeout", async () => {
    const { fetchHealth } = await import("./api");
    const original = AbortSignal.timeout;
    // @ts-expect-error simulate an older engine
    AbortSignal.timeout = undefined;
    try {
      const ok = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ status: "ok" }), { status: 200 }));
      expect(await fetchHealth(ok, () => 0)).toEqual({ httpStatus: 200, body: { status: "ok" }, latencyMs: 0 });
      expect(ok.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    } finally {
      AbortSignal.timeout = original;
    }
  });

  it("gives up on a backend that never answers", async () => {
    const { fetchHealth } = await import("./api");
    const hang: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    expect(await fetchHealth(hang, () => 0, 20)).toEqual({ httpStatus: 0, body: null, latencyMs: null });
  });
});
