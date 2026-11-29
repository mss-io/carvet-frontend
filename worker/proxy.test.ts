import { describe, expect, it, vi } from "vitest";
import { handleRequest, type ProxyEnv, type RateLimiter } from "./proxy";

function makeEnv(overrides?: Partial<ProxyEnv>): ProxyEnv {
  const okLimiter: RateLimiter = { limit: vi.fn(async () => ({ success: true })) };
  return {
    ASSETS: { fetch: vi.fn(async () => new Response("static asset", { status: 200 })) },
    API_ORIGIN: "https://carvet-api.mss.io",
    SEARCH_LIMITER: { limit: vi.fn(async () => ({ success: true })) },
    PREDICT_LIMITER: okLimiter,
    ...overrides,
  };
}

function jsonResp(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("worker proxy allowlist & routing", () => {
  it("delegates non-/api/* paths to env.ASSETS.fetch", async () => {
    const env = makeEnv();
    const res = await handleRequest(new Request("https://carvet.mss.io/predict"), env);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("static asset");
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["GET", "/api/meta", "https://carvet-api.mss.io/meta"],
    ["GET", "/api/health", "https://carvet-api.mss.io/health"],
    ["GET", "/api/search?q=toyta+rav4&limit=5", "https://carvet-api.mss.io/search?q=toyta+rav4&limit=5"],
    [
      "GET",
      "/api/vehicles?make=Toyota&model=RAV4&year=2023",
      "https://carvet-api.mss.io/vehicles?make=Toyota&model=RAV4&year=2023",
    ],
    ["POST", "/api/predict", "https://carvet-api.mss.io/predict"],
  ])("forwards allowed %s %s to %s", async (method, path, expectedUrl) => {
    const env = makeEnv();
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ ok: true }));
    const req = new Request(`https://carvet.mss.io${path}`, {
      method,
      headers: method === "POST" ? { "Content-Type": "application/json" } : undefined,
      body: method === "POST" ? JSON.stringify({ model_year: 2026 }) : undefined,
    });
    const res = await handleRequest(req, env, fakeFetch);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(fakeFetch).toHaveBeenCalledWith(expectedUrl, expect.objectContaining({ method }));
  });

  it("rejects unknown /api/* paths and /api/internal/* with 404 without calling upstream", async () => {
    const env = makeEnv();
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ ok: true }));
    for (const path of ["/api/foo", "/api/internal/reload", "/api/internal/metrics", "/api/predict/extra"]) {
      const res = await handleRequest(new Request(`https://carvet.mss.io${path}`), env, fakeFetch);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({
        detail: [{ loc: [], msg: "Not found.", type: "not_found" }],
      });
    }
    expect(fakeFetch).not.toHaveBeenCalled();
  });

  it("rejects wrong method on known paths with 405 and Allow header", async () => {
    const env = makeEnv();
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ ok: true }));

    const r1 = await handleRequest(new Request("https://carvet.mss.io/api/meta", { method: "POST" }), env, fakeFetch);
    expect(r1.status).toBe(405);
    expect(r1.headers.get("Allow")).toBe("GET");
    expect(await r1.json()).toEqual({
      detail: [{ loc: [], msg: "Method not allowed.", type: "method_not_allowed" }],
    });

    const r2 = await handleRequest(new Request("https://carvet.mss.io/api/predict", { method: "GET" }), env, fakeFetch);
    expect(r2.status).toBe(405);
    expect(r2.headers.get("Allow")).toBe("POST");
    expect(fakeFetch).not.toHaveBeenCalled();
  });
});

describe("worker proxy 2 KB body limit on POST /api/predict", () => {
  it("allows a 2048-byte body", async () => {
    const env = makeEnv();
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ fuel_l_100km: 5.83 }));
    const body = "a".repeat(2048);
    const req = new Request("https://carvet.mss.io/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": "2048" },
      body,
    });
    const res = await handleRequest(req, env, fakeFetch);
    expect(res.status).toBe(200);
    expect(fakeFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects Content-Length > 2048 with 413 too_large before calling upstream", async () => {
    const env = makeEnv();
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ ok: true }));
    const req = new Request("https://carvet.mss.io/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": "2049" },
      body: "a".repeat(2049),
    });
    const res = await handleRequest(req, env, fakeFetch);
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({
      detail: [{ loc: [], msg: "Request body exceeds the 2 KB limit.", type: "too_large" }],
    });
    expect(fakeFetch).not.toHaveBeenCalled();
  });

  it("rejects body > 2048 bytes even without Content-Length or with a spoofed small Content-Length", async () => {
    const env = makeEnv();
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ ok: true }));
    const req = new Request("https://carvet.mss.io/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": "10" },
      body: "x".repeat(2049),
    });
    const res = await handleRequest(req, env, fakeFetch);
    expect(res.status).toBe(413);
    expect(await res.json()).toMatchObject({
      detail: [expect.objectContaining({ type: "too_large" })],
    });
    expect(fakeFetch).not.toHaveBeenCalled();
  });
});

describe("worker proxy rate limiting", () => {
  it("routes GET endpoints to SEARCH_LIMITER and POST /api/predict to PREDICT_LIMITER keyed by CF-Connecting-IP", async () => {
    const env = makeEnv();
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ ok: true }));

    await handleRequest(
      new Request("https://carvet.mss.io/api/search?q=rav4", { headers: { "CF-Connecting-IP": "1.2.3.4" } }),
      env,
      fakeFetch,
    );
    expect(env.SEARCH_LIMITER.limit).toHaveBeenCalledWith({ key: "1.2.3.4" });
    expect(env.PREDICT_LIMITER.limit).not.toHaveBeenCalled();

    await handleRequest(
      new Request("https://carvet.mss.io/api/predict", {
        method: "POST",
        headers: { "CF-Connecting-IP": "5.6.7.8", "Content-Type": "application/json" },
        body: "{}",
      }),
      env,
      fakeFetch,
    );
    expect(env.PREDICT_LIMITER.limit).toHaveBeenCalledWith({ key: "5.6.7.8" });
  });

  it("returns 429 with Retry-After: 60 and shared error shape when rate limited", async () => {
    const env = makeEnv({
      PREDICT_LIMITER: { limit: vi.fn(async () => ({ success: false })) },
    });
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ ok: true }));
    const req = new Request("https://carvet.mss.io/api/predict", {
      method: "POST",
      headers: { "CF-Connecting-IP": "9.9.9.9", "Content-Type": "application/json" },
      body: "{}",
    });
    const res = await handleRequest(req, env, fakeFetch);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(await res.json()).toEqual({
      detail: [{ loc: [], msg: "Too many requests. Try again in a minute.", type: "rate_limited" }],
    });
    expect(fakeFetch).not.toHaveBeenCalled();
  });
});

describe("worker proxy header hygiene & Cloudflare Access headers", () => {
  it("strips Cookie and client headers and sends Access headers only when both secrets are set", async () => {
    const envWithSecrets = makeEnv({
      ACCESS_CLIENT_ID: "id-123",
      ACCESS_CLIENT_SECRET: "secret-456",
    });
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ ok: true }));

    await handleRequest(
      new Request("https://carvet.mss.io/api/meta", {
        headers: {
          Accept: "application/json",
          Cookie: "session=secret",
          Authorization: "Bearer nope",
          Origin: "https://evil.example",
          Referer: "https://carvet.mss.io/predict",
          "X-Custom": "drop-me",
        },
      }),
      envWithSecrets,
      fakeFetch,
    );

    const forwarded = new Headers(fakeFetch.mock.calls[0]?.[1]?.headers);
    expect(forwarded.get("Accept")).toBe("application/json");
    expect(forwarded.get("CF-Access-Client-Id")).toBe("id-123");
    expect(forwarded.get("CF-Access-Client-Secret")).toBe("secret-456");
    expect(forwarded.get("Cookie")).toBeNull();
    expect(forwarded.get("Authorization")).toBeNull();
    expect(forwarded.get("Origin")).toBeNull();
    expect(forwarded.get("Referer")).toBeNull();
    expect(forwarded.get("X-Custom")).toBeNull();

    // Omit both when either secret is missing
    const fakeFetch2 = vi.fn<typeof fetch>(async () => jsonResp({ ok: true }));
    await handleRequest(
      new Request("https://carvet.mss.io/api/meta"),
      makeEnv({ ACCESS_CLIENT_ID: "only-id" }),
      fakeFetch2,
    );
    const forwarded2 = new Headers(fakeFetch2.mock.calls[0]?.[1]?.headers);
    expect(forwarded2.get("CF-Access-Client-Id")).toBeNull();
    expect(forwarded2.get("CF-Access-Client-Secret")).toBeNull();
  });
});

describe("worker proxy upstream failure & non-JSON handling", () => {
  it("returns 502 on network error or timeout without leaking details", async () => {
    const env = makeEnv();
    const fakeFetch = vi.fn<typeof fetch>(async () => {
      throw new DOMException("Timed out", "TimeoutError");
    });
    const res = await handleRequest(new Request("https://carvet.mss.io/api/meta"), env, fakeFetch);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      detail: [{ loc: [], msg: "The prediction service is not reachable right now.", type: "upstream_unavailable" }],
    });
  });

  it("returns 502 on non-JSON HTML (e.g. Cloudflare Access 403/login) or 302 redirect and never leaks HTML", async () => {
    const env = makeEnv();
    const htmlFetch = vi.fn<typeof fetch>(async () =>
      new Response("<html><body>Cloudflare Access Denied</body></html>", {
        status: 403,
        headers: { "Content-Type": "text/html" },
      }),
    );
    const res1 = await handleRequest(new Request("https://carvet.mss.io/api/meta"), env, htmlFetch);
    expect(res1.status).toBe(502);
    const text1 = await res1.text();
    expect(text1).not.toContain("Cloudflare Access");
    expect(JSON.parse(text1)).toMatchObject({
      detail: [expect.objectContaining({ type: "upstream_error" })],
    });

    const redirectFetch = vi.fn<typeof fetch>(async () =>
      new Response(null, { status: 302, headers: { Location: "https://team.cloudflareaccess.com/login" } }),
    );
    const res2 = await handleRequest(new Request("https://carvet.mss.io/api/meta"), env, redirectFetch);
    expect(res2.status).toBe(502);
  });

  it("returns 502 when upstream body reading throws mid-stream (e.g. timeout after headers)", async () => {
    const env = makeEnv();
    const midStreamErr = {
      status: 200,
      headers: new Headers({ "Content-Type": "application/json" }),
      text: async () => {
        throw new DOMException("Timed out reading body", "TimeoutError");
      },
    } as unknown as Response;
    const fakeFetch = vi.fn<typeof fetch>(async () => midStreamErr);
    const res = await handleRequest(new Request("https://carvet.mss.io/api/meta"), env, fakeFetch);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      detail: [{ loc: [], msg: "The prediction service is not reachable right now.", type: "upstream_unavailable" }],
    });
  });

  it("passes valid upstream JSON errors (such as 422) through unchanged", async () => {
    const env = makeEnv();
    const errBody = {
      detail: [{ loc: ["body", "model_year"], msg: "Out of range", type: "out_of_range" }],
    };
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp(errBody, 422));
    const req = new Request("https://carvet.mss.io/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model_year: 2027 }),
    });
    const res = await handleRequest(req, env, fakeFetch);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual(errBody);
  });
});

describe("/api/health content negotiation", () => {
  it("serves the dashboard page to browsers without calling upstream or the limiter", async () => {
    const env = makeEnv({
      ASSETS: { fetch: vi.fn(async () => new Response("<html>dashboard</html>", { status: 200, headers: { "Content-Type": "text/html" } })) },
    });
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ status: "ok" }));
    const res = await handleRequest(
      new Request("https://carvet.mss.io/api/health", { headers: { Accept: "text/html,application/xhtml+xml,*/*;q=0.8" } }),
      env,
      fakeFetch,
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<html>dashboard</html>");
    expect(res.headers.get("Vary")).toContain("Accept");
    expect(fakeFetch).not.toHaveBeenCalled();
    expect(env.SEARCH_LIMITER.limit).not.toHaveBeenCalled();
  });

  it.each([undefined, "*/*", "application/json"])("proxies JSON when Accept is %s", async (accept) => {
    const env = makeEnv();
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ status: "ok" }));
    const res = await handleRequest(
      new Request("https://carvet.mss.io/api/health", { headers: accept ? { Accept: accept } : undefined }),
      env,
      fakeFetch,
    );
    expect(await res.json()).toEqual({ status: "ok" });
    expect(res.headers.get("Vary")).toBe("Accept");
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("does not serve HTML for other API paths or methods", async () => {
    const env = makeEnv();
    const fakeFetch = vi.fn<typeof fetch>(async () => jsonResp({ ok: true }));
    await handleRequest(new Request("https://carvet.mss.io/api/meta", { headers: { Accept: "text/html" } }), env, fakeFetch);
    const post = await handleRequest(
      new Request("https://carvet.mss.io/api/health", { method: "POST", headers: { Accept: "text/html" } }),
      env,
      fakeFetch,
    );
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
    expect(post.status).toBe(405);
  });
});
