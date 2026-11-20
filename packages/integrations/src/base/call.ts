import { NeedsKeyError } from "@app/core/env";
import { classifyError } from "./errors";
import type { FixtureStore} from "./fixtures";
import { requestHash, type FixtureMode } from "./fixtures";
import type { LedgerWriter } from "./ledger";
import type { TokenBucket } from "./rate-limiter";
import { withRetry, type RetryOptions } from "./retry";

export interface CallContext {
  userId: string | null;
  campaignId: string | null;
  step: string;
}

export interface LiveResult<T> {
  result: T;
  units: number;
  costUsd: number;
}

/**
 * Saved live results (D179): a retried or restarted run reuses a paid call instead of paying again.
 * Keys are vendor, operation and the request hash; only calls that opt in with cacheTtlHours use it.
 */
export interface ResultCache {
  get(key: string): Promise<{ result: unknown } | null>;
  set(key: string, entry: { result: unknown; units: number; costUsd: number; vendor: string; userId: string | null; ttlHours: number }): Promise<void>;
}

export interface AdapterRuntime {
  mode: FixtureMode;
  fixtures: FixtureStore;
  ledger: LedgerWriter;
  cache?: ResultCache;
  retry?: RetryOptions;
  limiter?: TokenBucket;
}

export interface VendorCall<T> {
  vendor: string;
  operation: string;
  /** Everything that determines the response. Hashed for the fixture key; must not contain secrets. */
  request: unknown;
  ctx: CallContext;
  /** Name of the env var the live call needs. Checked before any live call. */
  requiredKey?: { name: string; value: string | undefined };
  live: () => Promise<LiveResult<T>>;
  /** Reuse a saved live result for this long (live mode only). Only for calls with no side effects. */
  cacheTtlHours?: number;
  /** Save only results that pass this check (for example, not an empty answer caused by a daily cap). */
  cacheIf?: (result: T) => boolean;
  /** Marks a result that came from the cache (for example so its cost is reported as 0). */
  markCached?: (result: T) => T;
  /**
   * True when `live` must not be run a second time by the shared retry: it starts something that costs money or
   * creates a record (a paid actor run, a subscription), and a repeat would start or create another (audit I1).
   * Such a call retries only its own safe steps inside `live`, or fails once and lets the caller decide.
   */
  noRetry?: boolean;
}

/**
 * The one path every vendor call takes (CLAUDE.md): fixture mode, rate limit, retries with backoff,
 * cost logging. Adapters supply only the request and the live function.
 */
export async function callVendor<T>(rt: AdapterRuntime, call: VendorCall<T>): Promise<T> {
  const hash = requestHash({ operation: call.operation, request: call.request });

  if (rt.mode === "replay") {
    const rec = await rt.fixtures.read<T>(call.vendor, call.operation, hash);
    await rt.ledger.write({ ...call.ctx, vendor: call.vendor, units: rec.units, costUsd: rec.costUsd, isFixture: true });
    return rec.result;
  }

  if (call.requiredKey && !call.requiredKey.value) throw new NeedsKeyError(call.requiredKey.name);

  const cacheKey = rt.cache && call.cacheTtlHours ? `${call.vendor}:${call.operation}:${hash}` : null;
  if (cacheKey) {
    const hit = await rt.cache!.get(cacheKey).catch(() => null); // a cache outage must not stop the run
    if (hit) {
      await rt.ledger.write({ ...call.ctx, step: `${call.ctx.step}:cached`, vendor: call.vendor, units: 0, costUsd: 0, isFixture: false });
      const result = hit.result as T;
      return call.markCached ? call.markCached(result) : result;
    }
  }

  await rt.limiter?.take();
  const live = call.noRetry ? await call.live() : await withRetry(() => call.live(), rt.retry);
  await rt.ledger.write({ ...call.ctx, vendor: call.vendor, units: live.units, costUsd: live.costUsd, isFixture: false });
  if (cacheKey && (call.cacheIf?.(live.result) ?? true)) {
    await rt.cache!
      .set(cacheKey, { result: live.result, units: live.units, costUsd: live.costUsd, vendor: call.vendor, userId: call.ctx.userId, ttlHours: call.cacheTtlHours! })
      .catch(() => undefined);
  }

  if (rt.mode === "record") {
    await rt.fixtures.write({
      vendor: call.vendor,
      operation: call.operation,
      requestHash: hash,
      recordedAt: new Date().toISOString(),
      result: live.result,
      units: live.units,
      costUsd: live.costUsd,
    });
  }
  return live.result;
}

export { classifyError };
