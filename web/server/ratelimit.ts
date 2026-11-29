// Best-effort in-memory rate limiting for the AI route. Each warm Lambda instance (or the dev server) keeps its own
// counters, so this slows down abuse from one client; the hard ceiling on cost is the Lambda's reserved concurrency
// plus the provider's spending cap (see web/README.md).

type Window = { start: number; count: number };

export class RateLimiter {
  private perClient = new Map<string, Window>();
  private global: Window = { start: 0, count: 0 };

  constructor(
    private readonly perClientMax: number,
    private readonly perClientWindowMs: number,
    private readonly globalMax: number,
    private readonly globalWindowMs: number,
    private readonly maxTracked = 5_000,
  ) {}

  /** Returns true when the request may proceed, and counts it. */
  allow(clientId: string, now = Date.now()): boolean {
    if (now - this.global.start >= this.globalWindowMs) this.global = { start: now, count: 0 };
    if (this.global.count >= this.globalMax) return false;

    let w = this.perClient.get(clientId);
    if (!w || now - w.start >= this.perClientWindowMs) {
      if (!w && this.perClient.size >= this.maxTracked) this.prune(now);
      w = { start: now, count: 0 };
      this.perClient.set(clientId, w);
    }
    if (w.count >= this.perClientMax) return false;

    w.count++;
    this.global.count++;
    return true;
  }

  private prune(now: number) {
    for (const [k, w] of this.perClient) if (now - w.start >= this.perClientWindowMs) this.perClient.delete(k);
    // still full (many clients inside one window): drop the oldest entries rather than grow without bound
    if (this.perClient.size >= this.maxTracked) {
      const drop = this.perClient.size - this.maxTracked + 1;
      let i = 0;
      for (const k of this.perClient.keys()) {
        if (i++ >= drop) break;
        this.perClient.delete(k);
      }
    }
  }
}

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);

/** 10 requests a minute per client and 300 an hour per instance by default; override with AI_RATE_* env vars. */
export const defaultLimiter = new RateLimiter(
  num(process.env.AI_RATE_PER_MINUTE, 10),
  60_000,
  num(process.env.AI_RATE_PER_HOUR_GLOBAL, 300),
  3_600_000,
);
