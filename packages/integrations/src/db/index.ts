// Server-side Supabase client with the secret key (bypasses RLS). Server code only: never import from client components.
// Docs: https://supabase.com/docs/guides/api/api-keys (publishable vs secret keys).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NeedsKeyError } from "@app/core/env";
import type { Database } from "@app/schemas";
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
    liveLlmSpendUsd: () => liveSpendUsd(db, "anthropic"),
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
