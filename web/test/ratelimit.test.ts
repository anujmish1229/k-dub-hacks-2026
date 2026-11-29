import { describe, expect, it } from "vitest";
import { RateLimiter } from "../server/ratelimit";

describe("RateLimiter", () => {
  it("limits each client per window and resets after it", () => {
    const r = new RateLimiter(2, 1000, 100, 10_000);
    expect([r.allow("a", 0), r.allow("a", 1), r.allow("a", 2)]).toEqual([true, true, false]);
    expect(r.allow("a", 1000)).toBe(true);
  });

  it("enforces the global cap across clients", () => {
    const r = new RateLimiter(10, 1000, 3, 10_000);
    expect(["a", "b", "c", "d"].map((c) => r.allow(c, 0))).toEqual([true, true, true, false]);
    expect(r.allow("e", 10_000)).toBe(true);
  });

  it("keeps a bounded number of clients in memory", () => {
    const r = new RateLimiter(1, 1000, 1e9, 10_000, 10);
    for (let i = 0; i < 1000; i++) r.allow(`c${i}`, 0);
    // @ts-expect-error reading private state in a test
    expect(r.perClient.size).toBeLessThanOrEqual(10);
  });
});
