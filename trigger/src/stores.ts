// Supabase-backed gate store. Server-side only (secret key).
import type { Db } from "@app/integrations/db";
import type { GateDecision } from "@app/schemas";
import type { GateStore } from "./gate";
import { must } from "@app/integrations/db";

export function supabaseGateStore(db: Db): GateStore {
  const check = (error: { message: string } | null, what: string) => {
    if (error) throw new Error(`${what}: ${error.message}`);
  };
  return {
    async openGate(row) {
      const { error } = await db.from("gates").upsert(
        {
          campaign_id: row.campaignId,
          user_company_id: row.userCompanyId,
          kind: row.kind,
          token_id: row.tokenId,
          data_json: (row.data ?? null) as never,
          status: "waiting",
        },
        { onConflict: "token_id", ignoreDuplicates: true },
      );
      check(error, "open gate");
    },
    async markDecided(tokenId: string, decision: GateDecision) {
      // The web route sets decided_at when the user decides; here the workflow records when it resumed (SPEC 2 isolation SLO).
      const now = new Date().toISOString();
      const { error } = await db.from("gates").update({ status: "decided", decision_json: decision as never, resumed_at: now }).eq("token_id", tokenId);
      check(error, "mark gate decided");
      must(await db.from("gates").update({ decided_at: now }).eq("token_id", tokenId).is("decided_at", null), "gates update");
    },
    async markTimedOut(tokenId) {
      const { error } = await db.from("gates").update({ status: "timed_out" }).eq("token_id", tokenId).eq("status", "waiting");
      check(error, "mark gate timed out");
    },
    async pauseCampaign(campaignId, reason) {
      const { data, error } = await db.from("campaigns").select("state").eq("id", campaignId).single();
      check(error, "read campaign");
      const { error: e2 } = await db
        .from("campaigns")
        .update({ state: "paused", paused_reason: reason, resume_state: data!.state === "paused" ? null : data!.state })
        .eq("id", campaignId);
      check(e2, "pause campaign");
    },
  };
}
