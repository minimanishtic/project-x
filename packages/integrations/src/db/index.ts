// Server-side Supabase client with the secret key (bypasses RLS). Server code only: never import from client components.
// Docs: https://supabase.com/docs/guides/api/api-keys (publishable vs secret keys).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NeedsKeyError } from "@app/core/env";
import type { Database, Json } from "@app/schemas";
import type { ResultCache } from "../base/call";
import type { LedgerEntry, LedgerWriter } from "../base/ledger";
import { pgrstRetryFetch } from "./retry-fetch";

export { pgrstRetryFetch } from "./retry-fetch";

export type Db = SupabaseClient<Database>;

export function createServiceClient(env: { NEXT_PUBLIC_SUPABASE_URL: string; SUPABASE_SECRET_KEY?: string }): Db {
  if (!env.SUPABASE_SECRET_KEY) throw new NeedsKeyError("SUPABASE_SECRET_KEY");
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: pgrstRetryFetch() },
  });
}

/** Writes one usage_ledger row per vendor call (CLAUDE.md: cost logging on every vendor call). */
export class DbLedger implements LedgerWriter {
  constructor(private readonly db: Db) {}
  async write(e: LedgerEntry): Promise<void> {
    const { error } = await this.db.from("usage_ledger").insert({
      user_id: e.userId,
      campaign_id: e.campaignId,
      step: e.step,
      vendor: e.vendor,
      units: e.units,
      cost_usd: e.costUsd,
      is_fixture: e.isFixture,
    });
    if (error) throw new Error(`usage_ledger insert failed: ${error.message}`);
  }
}

/** result_cache table (D179): saved live results by vendor, operation and request hash. */
export class DbResultCache implements ResultCache {
  constructor(private readonly db: Db, private readonly now: () => Date = () => new Date()) {}
  async get(key: string): Promise<{ result: unknown } | null> {
    const { data, error } = await this.db.from("result_cache").select("result_json, expires_at").eq("key", key).maybeSingle();
    if (error || !data || new Date(data.expires_at) <= this.now()) return null;
    return { result: data.result_json };
  }
  async set(key: string, e: Parameters<ResultCache["set"]>[1]): Promise<void> {
    const expires = new Date(this.now().getTime() + e.ttlHours * 3_600_000).toISOString();
    const { error } = await this.db
      .from("result_cache")
      .upsert({ key, user_id: e.userId, vendor: e.vendor, result_json: (e.result ?? {}) as NonNullable<Json>, units: e.units, cost_usd: e.costUsd, expires_at: expires });
    if (error) throw new Error(`result_cache upsert failed: ${error.message}`);
  }
}

// Audit I2 and W8: every spend figure is summed in SQL (supabase/migrations/20261121000000_ledger_spend_fns.sql).
// Adding up fetched rows in code stops at 1,000 rows, the most one request returns.
// https://supabase.com/docs/reference/javascript/rpc
async function ledgerSpend(db: Db, args: { p_campaign?: string; p_vendor?: string; p_since?: string; p_no_campaign?: boolean }): Promise<number> {
  const { data, error } = await db.rpc("ledger_spend", args);
  if (error) throw new Error(`usage_ledger sum failed: ${error.message}`);
  return Number(data ?? 0);
}

/** Sum of live (non-fixture) spend for a vendor, for one campaign or for all. */
export async function liveSpendUsd(db: Db, vendor: string, campaignId?: string): Promise<number> {
  return ledgerSpend(db, { p_vendor: vendor, ...(campaignId ? { p_campaign: campaignId } : {}) });
}

/** Live spend per vendor for a campaign and its number of fixture calls (admin cost page). */
export async function campaignCostByVendor(db: Db, campaignId: string): Promise<{ total: number; byVendor: Record<string, number>; fixtureCalls: number }> {
  const { data, error } = await db.rpc("campaign_cost_by_vendor", { p_campaign: campaignId });
  if (error) throw new Error(`usage_ledger sum failed: ${error.message}`);
  const byVendor: Record<string, number> = {};
  let fixtureCalls = 0;
  for (const r of data ?? []) {
    fixtureCalls += Number(r.fixture_calls);
    if (Number(r.live_usd) > 0) byVendor[r.vendor] = Number(r.live_usd);
  }
  return { total: Object.values(byVendor).reduce((a, b) => a + b, 0), byVendor, fixtureCalls };
}

/** Live spend per user since a time (admin metrics page). One row per user, so it is complete up to 1,000 users with spend. */
export async function userSpendSince(db: Db, sinceIso: string): Promise<Map<string, number>> {
  const { data, error } = await db.rpc("user_spend_since", { p_since: sinceIso });
  if (error) throw new Error(`usage_ledger sum failed: ${error.message}`);
  return new Map((data ?? []).map((r) => [r.user_id, Number(r.live_usd)]));
}

/** Ledger-backed spend source for the budget guards. */
export function dbSpendSource(db: Db) {
  return {
    async liveLlmSpendUsd(campaignId: string | null) {
      if (!campaignId) return ledgerSpend(db, { p_vendor: "anthropic", p_no_campaign: true, p_since: new Date(Date.now() - 24 * 3_600_000).toISOString() });
      const { data, error } = await db.from("campaigns").select("run_started_at").eq("id", campaignId).single();
      if (error) throw new Error(`campaign read failed: ${error.message}`);
      return ledgerSpend(db, { p_vendor: "anthropic", p_campaign: campaignId, p_since: data.run_started_at });
    },
    async campaignSpendUsd(campaignId: string) {
      return ledgerSpend(db, { p_campaign: campaignId });
    },
    async campaignBudgetUsd(campaignId: string) {
      const { data, error } = await db.from("campaigns").select("budget_usd").eq("id", campaignId).single();
      if (error) throw new Error(`campaign read failed: ${error.message}`);
      return Number(data.budget_usd);
    },
  };
}
export * from "./outreach-checks";
export * from "./follow-ups";
export * from "./must";
