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

export interface AdapterRuntime {
  mode: FixtureMode;
  fixtures: FixtureStore;
  ledger: LedgerWriter;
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

  await rt.limiter?.take();
  const live = await withRetry(() => call.live(), rt.retry);
  await rt.ledger.write({ ...call.ctx, vendor: call.vendor, units: live.units, costUsd: live.costUsd, isFixture: false });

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
