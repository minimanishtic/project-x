// Apify runner for research actors (D189, D192 to D194). Runs one actor, waits, reads its dataset and the run's real cost.
// API (docs, accessed 2026-10-28):
//   POST https://api.apify.com/v2/acts/{actorId}/runs?waitForFinish=60&timeout=&maxItems=&maxTotalChargeUsd=
//     https://docs.apify.com/api/v2/act-runs-post  (waitForFinish max 60 s; maxTotalChargeUsd caps the run's total charge)
//   GET  https://api.apify.com/v2/actor-runs/{runId}?waitForFinish=60   (poll until a terminal status)
//   GET  https://api.apify.com/v2/datasets/{datasetId}/items?clean=true&limit=
// The run object's usageTotalUsd is "what you actually pay", including pay-per-event charges (same docs page).
import { NeedsKeyError } from "@app/core/env";
import { callVendor, type AdapterRuntime, type CallContext } from "../base/call";
import { classifyHttpStatus, VendorError } from "../base/errors";
import { withRetry } from "../base/retry";

export type Fetch = typeof fetch;

export interface ActorRunOptions {
  /** Upper bound on items read back from the dataset. */
  maxItems: number;
  /** Per-run charge cap passed to Apify. */
  maxChargeUsd?: number;
  /** Run timeout in seconds. */
  timeoutSecs?: number;
}

export interface ActorRunResult {
  items: Record<string, unknown>[];
  costUsd: number;
  runId: string | null;
  status: string;
}

const TERMINAL = new Set(["SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"]);

/** Tracks spend across a research run so collectors stop before a cap instead of after it. */
export class SpendGuard {
  private spent = 0;
  constructor(public readonly capUsd: number) {}
  get spentUsd(): number {
    return this.spent;
  }
  canSpend(): boolean {
    return this.spent < this.capUsd;
  }
  add(usd: number): void {
    this.spent += usd;
  }
}

/** Limits concurrent Apify runs (the account caps total memory across runs). */
class Gate {
  private active = 0;
  private queue: (() => void)[] = [];
  constructor(private readonly max: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) await new Promise<void>((r) => this.queue.push(r));
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }
}

export class ApifyActorRunner {
  private readonly gate: Gate;
  /** Ids of live runs started by this runner, for settling their final cost at the end (settledCostUsd). */
  readonly runIds: string[] = [];
  /**
   * Set when Apify refuses to start runs for the whole account (V8, 2026-10-30: "platform-feature-disabled: Monthly
   * usage hard limit exceeded"). Every later run fails at once, and research stops instead of quietly falling back.
   */
  blocked: string | null = null;
  constructor(
    private readonly rt: AdapterRuntime,
    private readonly token: string | undefined, // NEEDS-KEY: APIFY_TOKEN
    private readonly guard: SpendGuard,
    private readonly fetchImpl: Fetch = fetch,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
    maxConcurrent = 4,
  ) {
    this.gate = new Gate(maxConcurrent);
  }

  async run(actor: string, input: Record<string, unknown>, opts: ActorRunOptions, ctx: CallContext): Promise<ActorRunResult> {
    if (this.blocked) throw new VendorError(`apify account blocked: ${this.blocked}`, "apify", "terminal", 403);
    if (!this.guard.canSpend()) return { items: [], costUsd: 0, runId: null, status: "SKIPPED_BUDGET" };
    const res = await callVendor(this.rt, {
      vendor: "apify",
      operation: actor.replace("/", "~"),
      request: { actor, input, maxItems: opts.maxItems },
      ctx,
      requiredKey: { name: "APIFY_TOKEN", value: this.token },
      // D179: a rerun within a day reuses paid results; empty or failed runs are not saved.
      cacheTtlHours: 24,
      cacheIf: (r) => r.items.length > 0,
      markCached: (r) => ({ ...r, costUsd: 0 }),
      // Audit I1: the start request is sent once. Polling and reading results retry on their own inside live().
      noRetry: true,
      live: async () => {
        const r = await this.gate.run(() => this.live(actor, input, opts));
        return { result: r, units: r.items.length, costUsd: r.costUsd };
      },
    });
    this.guard.add(res.costUsd);
    return res;
  }

  private async live(actor: string, input: Record<string, unknown>, opts: ActorRunOptions): Promise<ActorRunResult> {
    if (!this.token) throw new NeedsKeyError("APIFY_TOKEN");
    const id = actor.replace("/", "~");
    const q = new URLSearchParams({ waitForFinish: "60", timeout: String(opts.timeoutSecs ?? 240), maxItems: String(opts.maxItems) });
    // Apify refuses a per-run charge cap below $0.50 (observed 2026-10-28 through the Apify MCP server).
    q.set("maxTotalChargeUsd", String(Math.max(0.5, opts.maxChargeUsd ?? 0.5)));
    // Sent once and never repeated (audit I1): each start is a paid run. If this request fails, whether a run began
    // is unknown, so the failure is reported and the next layer of the need takes over.
    let run = await this.json(`https://api.apify.com/v2/acts/${id}/runs?${q}`, { method: "POST", body: JSON.stringify(input) });
    // Recorded at once, so the run's cost is still read at the end (settledCostUsd) if polling fails below.
    if (typeof run.id === "string") this.runIds.push(run.id);
    const deadline = Date.now() + ((opts.timeoutSecs ?? 240) + 60) * 1000;
    while (!TERMINAL.has(String(run.status)) && Date.now() < deadline) {
      await this.sleep(1000);
      // Reading a run's state is safe to repeat: a 429, 5xx or timeout here retries the read, not the run.
      run = await withRetry(() => this.json(`https://api.apify.com/v2/actor-runs/${String(run.id)}?waitForFinish=60`, { method: "GET" }), this.rt.retry);
    }
    // Per-event charges post a moment after the run ends (2026-10-28 sandbox: 69 runs read $0.13 at finish, $1.30 once
    // settled). Read the run again after a short wait and take the largest of the totals it reports.
    if (TERMINAL.has(String(run.status))) {
      await this.sleep(2500);
      run = await this.json(`https://api.apify.com/v2/actor-runs/${String(run.id)}`, { method: "GET" }).catch(() => run);
    }
    const costUsd = runCostUsd(run);
    const datasetId = typeof run.defaultDatasetId === "string" ? run.defaultDatasetId : null;
    let items: Record<string, unknown>[] = [];
    if (datasetId) {
      const res = await this.fetchImpl(`https://api.apify.com/v2/datasets/${datasetId}/items?clean=true&limit=${opts.maxItems}`, {
        headers: { authorization: `Bearer ${this.token}` },
        signal: AbortSignal.timeout(60_000),
      });
      if (res.ok) {
        const data = (await res.json()) as unknown;
        if (Array.isArray(data)) items = data as Record<string, unknown>[];
      }
    }
    // Actors report input problems as error items; they are not evidence.
    items = items.filter((it) => !("error" in it && Object.keys(it).length <= 3) && !("#error" in it && it["#error"]));
    if (run.status !== "SUCCEEDED" && items.length === 0) {
      throw new VendorError(`apify ${actor} ${String(run.status)}`, "apify", "terminal");
    }
    return { items, costUsd, runId: typeof run.id === "string" ? run.id : null, status: String(run.status) };
  }

  /**
   * Final billed cost of every run this runner started, read again from Apify once charges have posted. The in-run
   * figure can be low (Databricks sandbox, 2026-10-28: $0.73 seen during the run, $1.31 settled).
   */
  async settledCostUsd(): Promise<{ usd: number; runs: number; unread: number }> {
    let usd = 0;
    let unread = 0;
    for (const id of this.runIds) {
      try {
        usd += runCostUsd(await this.json(`https://api.apify.com/v2/actor-runs/${id}`, { method: "GET" }));
      } catch {
        unread++;
      }
    }
    return { usd, runs: this.runIds.length, unread };
  }

  private async json(url: string, init: { method: string; body?: string }): Promise<Record<string, unknown>> {
    const res = await this.fetchImpl(url, {
      ...init,
      headers: { "content-type": "application/json", authorization: `Bearer ${this.token}` },
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) {
      // Account-wide refusals (usage limit, disabled feature, bad token) stop every run, not just this one.
      const err = ((await res.json().catch(() => ({}))) as { error?: { type?: string; message?: string } }).error;
      if (res.status === 401 || (res.status === 403 && (err?.type === "platform-feature-disabled" || /limit/i.test(err?.message ?? "")))) {
        this.blocked = `${err?.type ?? `HTTP ${res.status}`}: ${err?.message ?? ""}`.trim();
        throw new VendorError(`apify account blocked: ${this.blocked}`, "apify", "terminal", res.status);
      }
      throw new VendorError(`apify HTTP ${res.status}`, "apify", classifyHttpStatus(res.status), res.status);
    }
    const body = (await res.json()) as { data?: Record<string, unknown> };
    return body.data ?? {};
  }

  /** This runner's research spend cap (SpendGuard), USD. */
  get capUsd(): number {
    return this.guard.capUsd;
  }

  /**
   * Room left under the account's monthly usage limit, in USD, or null when it cannot be read. Checked before a
   * research run so a full account stops the run before any Claude spend.
   * Docs: https://docs.apify.com/api/v2/users-me-limits-get  GET /v2/users/me/limits
   */
  async accountHeadroomUsd(): Promise<number | null> {
    if (!this.token) throw new NeedsKeyError("APIFY_TOKEN");
    const d = (await this.json("https://api.apify.com/v2/users/me/limits", { method: "GET" })) as { limits?: { maxMonthlyUsageUsd?: number }; current?: { monthlyUsageUsd?: number } };
    const max = d.limits?.maxMonthlyUsageUsd;
    const used = d.current?.monthlyUsageUsd;
    return typeof max === "number" && typeof used === "number" ? max - used : null;
  }
}

/** Largest of: usageTotalUsd, the sum of eventUsage totals, and charged event counts times their prices. */
export function runCostUsd(run: Record<string, unknown>): number {
  const usage = typeof run.usageTotalUsd === "number" ? run.usageTotalUsd : 0;
  const events = (run.eventUsage ?? {}) as Record<string, { eventTotalUsd?: number }>;
  const fromEvents = Object.values(events).reduce((s, e) => s + (typeof e?.eventTotalUsd === "number" ? e.eventTotalUsd : 0), 0);
  const counts = (run.chargedEventCounts ?? {}) as Record<string, number>;
  const prices = ((run.pricingInfo as { pricingPerEvent?: { actorChargeEvents?: Record<string, { eventPriceUsd?: number }> } } | undefined)?.pricingPerEvent?.actorChargeEvents ?? {});
  const fromCounts = Object.entries(counts).reduce((s, [k, n]) => s + (typeof n === "number" ? n : 0) * (prices[k]?.eventPriceUsd ?? 0), 0);
  return Math.max(usage, fromEvents, fromCounts);
}
