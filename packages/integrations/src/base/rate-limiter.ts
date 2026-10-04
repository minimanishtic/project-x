// In-process token bucket. Cross-worker limits are enforced by Trigger.dev queues (SPEC 12.4);
// this protects a single worker from bursting past a vendor's per-second limit.
export class TokenBucket {
  private tokens: number;
  private last: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerSecond: number,
    private readonly now: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {
    if (capacity <= 0 || refillPerSecond <= 0) throw new Error("TokenBucket needs positive capacity and rate");
    this.tokens = capacity;
    this.last = now();
  }

  private refill(): void {
    const t = this.now();
    this.tokens = Math.min(this.capacity, this.tokens + ((t - this.last) / 1000) * this.refillPerSecond);
    this.last = t;
  }

  tryTake(n = 1): boolean {
    this.refill();
    if (this.tokens >= n) {
      this.tokens -= n;
      return true;
    }
    return false;
  }

  async take(n = 1): Promise<void> {
    while (!this.tryTake(n)) {
      const deficit = n - this.tokens;
      await this.sleep(Math.ceil((deficit / this.refillPerSecond) * 1000));
    }
  }
}
