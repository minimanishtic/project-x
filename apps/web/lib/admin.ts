// Admin console service (BUILD_PLAN 1.15). Server-side only; every action is audited with the admin as actor.
import type { Db } from "@app/integrations/db";
import type { CompleteToken } from "@app/integrations/trigger";
import { decideGate } from "./gates";

async function audit(db: Db, actorId: string, subjectUserId: string, action: string, entity: string, entityId: string, before: unknown, after: unknown) {
  await db.from("audit_log").insert({ actor_id: actorId, subject_user_id: subjectUserId, action, entity, entity_id: entityId, before_json: before as never, after_json: after as never });
}

export async function campaignOwner(db: Db, campaignId: string): Promise<string> {
  const { data, error } = await db.from("campaigns").select("user_id").eq("id", campaignId).single();
  if (error || !data) throw new Error("campaign not found");
  return data.user_id;
}

/** Decide a gate on the user's behalf (concierge, Phase 1 headless runs). */
export async function adminDecideGate(deps: { db: Db; completeToken: CompleteToken }, adminId: string, gateId: string, decision: unknown) {
  const { data: g } = await deps.db.from("gates").select("campaign_id").eq("id", gateId).single();
  if (!g) return { status: 404 as const, body: { error: "Gate not found." } };
  const owner = await campaignOwner(deps.db, g.campaign_id);
  return decideGate(deps, owner, gateId, decision, adminId);
}

/** Override a draft email (SPEC 4.3 admin override queue). Keeps before/after in the audit log. */
export async function adminEditMessage(db: Db, adminId: string, messageId: string, patch: { subject?: string; body?: string }) {
  const { data: before } = await db
    .from("outreach_messages")
    .select("id, subject, body, status, user_company_id, user_companies!inner(campaigns!inner(user_id))")
    .eq("id", messageId)
    .single();
  if (!before) throw new Error("message not found");
  if (["sent", "scheduled"].includes(before.status)) throw new Error("Sent or scheduled messages cannot be edited.");
  const owner = (before.user_companies as unknown as { campaigns: { user_id: string } }).campaigns.user_id;
  const { error } = await db.from("outreach_messages").update(patch).eq("id", messageId);
  if (error) throw new Error(error.message);
  await audit(db, adminId, owner, "outreach.admin_edit", "outreach_messages", messageId, { subject: before.subject, body: before.body }, patch);
}

/**
 * Release concierge-held drafts for one company to the user (SPEC 4.3). Marks the company's waiting gate ready (C5), so
 * reminders start now; the caller starts the "drafts-ready" email for each returned gate id.
 */
export async function adminRelease(db: Db, adminId: string, userCompanyId: string): Promise<{ assignments: number; messages: number; cvs: number; readyGateIds: string[] }> {
  const { data: uc } = await db.from("user_companies").select("company_id, campaigns!inner(user_id)").eq("id", userCompanyId).single();
  if (!uc) throw new Error("company not found");
  const owner = (uc.campaigns as unknown as { user_id: string }).user_id;
  const a = await db.from("assignments").update({ released_to_user: true, status: "ready" }).eq("user_company_id", userCompanyId).eq("status", "admin_review").select("id");
  const m = await db.from("outreach_messages").update({ released_to_user: true, status: "draft" }).eq("user_company_id", userCompanyId).eq("status", "admin_review").select("id");
  const { data: roles } = await db.from("roles").select("id").eq("company_id", uc.company_id);
  const roleIds = (roles ?? []).map((r) => r.id);
  const c = roleIds.length
    ? await db.from("tailored_cvs").update({ released_to_user: true, status: "ready" }).eq("user_id", owner).in("role_id", roleIds).eq("status", "admin_review").select("id")
    : { data: [] };
  const counts = { assignments: a.data?.length ?? 0, messages: m.data?.length ?? 0, cvs: c.data?.length ?? 0 };
  const g = await db.from("gates").update({ ready_at: new Date().toISOString() }).eq("user_company_id", userCompanyId).eq("status", "waiting").is("ready_at", null).select("id");
  if (g.error) throw new Error(`gate ready_at: ${g.error.message}`);
  await audit(db, adminId, owner, "drafts.released", "user_companies", userCompanyId, null, counts);
  return { ...counts, readyGateIds: (g.data ?? []).map((r) => r.id) };
}

/** Live spend per vendor for a campaign (usage_ledger; fixtures excluded). */
export async function campaignCost(db: Db, campaignId: string): Promise<{ total: number; byVendor: Record<string, number>; fixtureCalls: number }> {
  const { data, error } = await db.from("usage_ledger").select("vendor, cost_usd, is_fixture").eq("campaign_id", campaignId);
  if (error) throw new Error(error.message);
  const byVendor: Record<string, number> = {};
  let fixtureCalls = 0;
  for (const r of data ?? []) {
    if (r.is_fixture) {
      fixtureCalls++;
      continue;
    }
    byVendor[r.vendor] = (byVendor[r.vendor] ?? 0) + Number(r.cost_usd);
  }
  return { total: Object.values(byVendor).reduce((a, b) => a + b, 0), byVendor, fixtureCalls };
}

/** Global "pause all sends" switch (BUILD_PLAN 4.6). The dispatcher and copy-to-send both read it. Audited. */
export async function setSendPause(db: Db, adminId: string, paused: boolean): Promise<void> {
  const { error } = await db.from("app_settings").update({ value_json: paused as never, updated_at: new Date().toISOString() }).eq("key", "global_send_pause");
  if (error) throw new Error(`send pause: ${error.message}`);
  await db.from("audit_log").insert({ actor_id: adminId, action: paused ? "sends.paused" : "sends.resumed", entity: "app_settings" });
}
