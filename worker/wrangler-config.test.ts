import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Previews do not inherit production settings: they only get what the `previews` block declares.
// Without API_ORIGIN and both rate limiters the preview Worker crashes on every /api/* call (1101).
type Limiter = { name: string; namespace_id: string; simple: { limit: number; period: number } };
type Config = {
  vars: Record<string, string>;
  ratelimits: Limiter[];
  previews?: { vars?: Record<string, string>; ratelimits?: Limiter[] };
};

// wrangler.jsonc only uses full-line `//` comments (URLs inside strings also contain `//`).
const raw = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
const config: Config = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, ""));

describe("wrangler.jsonc previews block", () => {
  it("gives previews the production API origin", () => {
    expect(config.previews?.vars?.API_ORIGIN).toBe(config.vars.API_ORIGIN);
  });

  it("declares every production rate limiter with the same limits", () => {
    const byName = (list: Limiter[] = []) =>
      Object.fromEntries(list.map((l) => [l.name, l.simple]));
    expect(byName(config.previews?.ratelimits)).toEqual(byName(config.ratelimits));
  });

  it("uses separate limiter counters so preview traffic never spends production limits", () => {
    const prod = new Set(config.ratelimits.map((l) => l.namespace_id));
    const preview = config.previews?.ratelimits ?? [];
    expect(preview.length).toBeGreaterThan(0);
    for (const l of preview) expect(prod.has(l.namespace_id)).toBe(false);
  });
});
