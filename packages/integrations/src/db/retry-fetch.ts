// Retries Supabase REST calls that never reached the database: PostgREST PGRST000 to PGRST003 (no connection, or
// timed out waiting for a pool connection). The request did not run, so a retry is safe even for writes.
// Docs (accessed 2026-10-05): https://docs.postgrest.org/en/stable/references/errors.html,
// custom fetch: https://supabase.com/docs/reference/javascript/initializing (global.fetch).
// Found by the Phase 5 load test: 100 users with 40 concurrent model calls exhausted the local pool (PGRST003).

const NO_CONNECTION = new Set(["PGRST000", "PGRST001", "PGRST002", "PGRST003"]);

export interface RetryFetchOptions {
  attempts?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (info: { attempt: number; code: string }) => void;
}

export function pgrstRetryFetch(inner: typeof fetch = fetch, opts: RetryFetchOptions = {}): typeof fetch {
  const attempts = opts.attempts ?? 5;
  const base = opts.baseDelayMs ?? 250;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  return async (input, init) => {
    // A stream body can be read only once; send it as is.
    const replayable = !(init?.body instanceof ReadableStream);
    for (let attempt = 1; ; attempt++) {
      const res = await inner(input, init);
      if (!replayable || attempt >= attempts || (res.status !== 503 && res.status !== 504)) return res;
      const code = await res
        .clone()
        .json()
        .then((b: { code?: string }) => b?.code ?? "", () => "");
      if (!NO_CONNECTION.has(code)) return res;
      opts.onRetry?.({ attempt, code });
      await sleep(Math.min(4000, base * 2 ** (attempt - 1)) * (0.5 + Math.random() / 2));
    }
  };
}
