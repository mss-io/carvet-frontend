export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface ProxyEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  API_ORIGIN: string;
  SEARCH_LIMITER: RateLimiter;
  PREDICT_LIMITER: RateLimiter;
  ACCESS_CLIENT_ID?: string;
  ACCESS_CLIENT_SECRET?: string;
}

const MAX_PREDICT_BODY_BYTES = 2048;
const UPSTREAM_TIMEOUT_MS = 10_000;

interface RouteRule {
  method: "GET" | "POST";
  limiter: "SEARCH_LIMITER" | "PREDICT_LIMITER";
}

const ALLOWLIST: Record<string, RouteRule> = {
  "/api/meta": { method: "GET", limiter: "SEARCH_LIMITER" },
  "/api/health": { method: "GET", limiter: "SEARCH_LIMITER" },
  "/api/search": { method: "GET", limiter: "SEARCH_LIMITER" },
  "/api/vehicles": { method: "GET", limiter: "SEARCH_LIMITER" },
  "/api/predict": { method: "POST", limiter: "PREDICT_LIMITER" },
};

function errorResponse(status: number, msg: string, type: string, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify({ detail: [{ loc: [], msg, type }] }), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...extraHeaders,
    },
  });
}

async function readBodyWithLimit(request: Request, maxBytes: number): Promise<Uint8Array | null> {
  const contentLength = request.headers.get("Content-Length");
  if (contentLength !== null) {
    const parsed = Number(contentLength);
    if (Number.isFinite(parsed) && parsed > maxBytes) {
      return null;
    }
  }

  if (!request.body) {
    return new Uint8Array(0);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

export function wantsHealthPage(request: Request, url: URL): boolean {
  if (url.pathname !== "/api/health") return false;
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  return (request.headers.get("Accept") || "").toLowerCase().includes("text/html");
}

export async function handleRequest(
  request: Request,
  env: ProxyEnv,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<Response> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) {
    return env.ASSETS.fetch(request);
  }

  // A browser opening /api/health gets the prerendered status dashboard; the page itself
  // (and scripts, curl, monitors) fetch JSON from the same URL. Never hits upstream.
  if (wantsHealthPage(request, url)) {
    const page = await env.ASSETS.fetch(request);
    const res = new Response(page.body, page);
    res.headers.append("Vary", "Accept");
    return res;
  }

  const rule = ALLOWLIST[url.pathname];
  if (!rule) {
    return errorResponse(404, "Not found.", "not_found");
  }

  if (request.method !== rule.method) {
    return errorResponse(405, "Method not allowed.", "method_not_allowed", { Allow: rule.method });
  }

  const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
  const limiter = env[rule.limiter];
  const { success } = await limiter.limit({ key: clientIp });
  if (!success) {
    return errorResponse(429, "Too many requests. Try again in a minute.", "rate_limited", {
      "Retry-After": "60",
    });
  }

  let body: Uint8Array | undefined;
  if (rule.method === "POST") {
    const bytes = await readBodyWithLimit(request, MAX_PREDICT_BODY_BYTES);
    if (bytes === null) {
      return errorResponse(413, "Request body exceeds the 2 KB limit.", "too_large");
    }
    body = bytes;
  }

  const origin = env.API_ORIGIN.replace(/\/+$/, "");
  const upstreamPath = url.pathname.replace(/^\/api/, "");
  const upstreamUrl = `${origin}${upstreamPath}${url.search}`;

  const headers = new Headers();
  const accept = request.headers.get("Accept");
  headers.set("Accept", accept || "application/json");
  if (rule.method === "POST") {
    const contentType = request.headers.get("Content-Type");
    if (contentType) headers.set("Content-Type", contentType);
  }
  if (env.ACCESS_CLIENT_ID && env.ACCESS_CLIENT_SECRET) {
    headers.set("CF-Access-Client-Id", env.ACCESS_CLIENT_ID);
    headers.set("CF-Access-Client-Secret", env.ACCESS_CLIENT_SECRET);
  }

  let upstream: Response;
  try {
    upstream = await fetchImpl(upstreamUrl, {
      method: rule.method,
      headers,
      body: body as BodyInit | undefined,
      redirect: "manual",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return errorResponse(502, "The prediction service is not reachable right now.", "upstream_unavailable");
  }

  if (upstream.status >= 300 && upstream.status < 400) {
    return errorResponse(502, "The prediction service returned an unexpected response.", "upstream_error");
  }

  const upstreamType = upstream.headers.get("Content-Type") || "";
  if (!upstreamType.toLowerCase().includes("application/json")) {
    return errorResponse(502, "The prediction service returned an unexpected response.", "upstream_error");
  }

  let rawText: string;
  try {
    rawText = await upstream.text();
  } catch {
    return errorResponse(502, "The prediction service is not reachable right now.", "upstream_unavailable");
  }
  try {
    JSON.parse(rawText);
  } catch {
    return errorResponse(502, "The prediction service returned an unexpected response.", "upstream_error");
  }

  const responseHeaders: Record<string, string> = { "Content-Type": "application/json" };
  if (url.pathname === "/api/health") responseHeaders.Vary = "Accept";
  return new Response(rawText, { status: upstream.status, headers: responseHeaders });
}
