/**
 * Fixed-window, in-memory rate limiter. On Vercel each warm instance keeps its own
 * counters, so this slows abuse down but is not a hard global cap; the routes also
 * have on-chain limits (faucet balance cap, sponsor balance check).
 */
export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Records a hit. Returns 0 when allowed, otherwise the seconds to wait. */
  take(key: string): number {
    const t = this.now();
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= t) {
      this.hits.set(key, { count: 1, resetAt: t + this.windowMs });
      this.prune(t);
      return 0;
    }
    if (entry.count >= this.limit) return Math.ceil((entry.resetAt - t) / 1000);
    entry.count++;
    return 0;
  }

  private prune(t: number): void {
    if (this.hits.size < 10_000) return;
    for (const [k, v] of this.hits) if (v.resetAt <= t) this.hits.delete(k);
  }
}
