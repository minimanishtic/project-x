import { classifyError, VendorError } from "./errors";

export interface RetryOptions {
  maxAttempts?: number; // SPEC 8: max 5 attempts
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  onRetry?: (info: { attempt: number; delayMs: number; error: unknown }) => void;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Exponential backoff with full jitter. Only retryable errors are retried. */
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 5;
  const base = opts.baseDelayMs ?? 500;
  const cap = opts.maxDelayMs ?? 30_000;
  const sleep = opts.sleep ?? defaultSleep;
  const random = opts.random ?? Math.random;

  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (classifyError(error) !== "retryable" || attempt >= maxAttempts) throw error;
      const backoff = Math.min(cap, base * 2 ** (attempt - 1));
      const retryAfter = error instanceof VendorError ? error.retryAfterMs : undefined;
      const delayMs = Math.max(retryAfter ?? 0, Math.floor(random() * backoff));
      opts.onRetry?.({ attempt, delayMs, error });
      await sleep(delayMs);
    }
  }
}
