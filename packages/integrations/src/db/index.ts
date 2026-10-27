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

/** Sum of live (non-fixture) spend for a vendor in an environment window, for DEV_MAX_LLM_USD. */
export async function liveSpendUsd(db: Db, vendor: string, campaignId?: string): Promise<number> {
  let q = db.from("usage_ledger").select("cost_usd").eq("vendor", vendor).eq("is_fixture", false);
  if (campaignId) q = q.eq("campaign_id", campaignId);
  const { data, error } = await q;
  if (error) throw new Error(`usage_ledger read failed: ${error.message}`);
  return (data ?? []).reduce((s, r) => s + Number(r.cost_usd), 0);
}

/** Ledger-backed spend source for the budget guards. */
export function dbSpendSource(db: Db) {
  return {
    async liveLlmSpendUsd(campaignId: string | null) {
      let since: string;
      if (campaignId) {
        const { data, error } = await db.from("campaigns").select("run_started_at").eq("id", campaignId).single();
        if (error) throw new Error(`campaign read failed: ${error.message}`);
        since = data.run_started_at;
      } else since = new Date(Date.now() - 24 * 3_600_000).toISOString();
      let q = db.from("usage_ledger").select("cost_usd").eq("vendor", "anthropic").eq("is_fixture", false).gte("created_at", since);
      q = campaignId ? q.eq("campaign_id", campaignId) : q.is("campaign_id", null);
      const { data, error } = await q;
      if (error) throw new Error(`usage_ledger read failed: ${error.message}`);
      return (data ?? []).reduce((s, r) => s + Number(r.cost_usd), 0);
    },
    async campaignSpendUsd(campaignId: string) {
      const { data, error } = await db.from("usage_ledger").select("cost_usd").eq("campaign_id", campaignId).eq("is_fixture", false);
      if (error) throw new Error(`usage_ledger read failed: ${error.message}`);
      return (data ?? []).reduce((s, r) => s + Number(r.cost_usd), 0);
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
