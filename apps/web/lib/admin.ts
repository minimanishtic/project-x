// Admin console service (BUILD_PLAN 1.15). Server-side only; every action is audited with the admin as actor.
import { campaignCostByVendor, type Db } from "@app/integrations/db";
import type { CompleteToken } from "@app/integrations/trigger";
import { decideGate } from "./gates";
import { found, must } from "@app/integrations/db";

async function audit(db: Db, actorId: string, subjectUserId: string, action: string, entity: string, entityId: string, before: unknown, after: unknown) {
  must(await db.from("audit_log").insert({ actor_id: actorId, subject_user_id: subjectUserId, action, entity, entity_id: entityId, before_json: before as never, after_json: after as never }), "audit_log insert");
}

export async function campaignOwner(db: Db, campaignId: string): Promise<string> {
  const { data, error } = await db.from("campaigns").select("user_id").eq("id", campaignId).single();
  if (error || !data) throw new Error("campaign not found");
  return data.user_id;
}

/** Decide a gate on the user's behalf (concierge, Phase 1 headless runs). */
export async function adminDecideGate(deps: { db: Db; completeToken: CompleteToken }, adminId: string, gateId: string, decision: unknown) {
  const g = found(await deps.db.from("gates").select("campaign_id").eq("id", gateId).single(), "gates read");
  if (!g) return { status: 404 as const, body: { error: "Gate not found." } };
  const owner = await campaignOwner(deps.db, g.campaign_id);
  return decideGate(deps, owner, gateId, decision, adminId);
}

/** Override a draft email (SPEC 4.3 admin override queue). Keeps before/after in the audit log. */
export async function adminEditMessage(db: Db, adminId: string, messageId: string, patch: { subject?: string; body?: string }) {
  const before = found(await db
    .from("outreach_messages")
    .select("id, subject, body, status, user_company_id, user_companies!inner(campaigns!inner(user_id))")
    .eq("id", messageId)
    .single(), "outreach_messages read");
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
  const uc = found(await db.from("user_companies").select("company_id, campaigns!inner(user_id)").eq("id", userCompanyId).single(), "user_companies read");
  if (!uc) throw new Error("company not found");
  const owner = (uc.campaigns as unknown as { user_id: string }).user_id;
  const a = await db.from("assignments").update({ released_to_user: true, status: "ready" }).eq("user_company_id", userCompanyId).eq("status", "admin_review").select("id");
  const m = await db.from("outreach_messages").update({ released_to_user: true, status: "draft" }).eq("user_company_id", userCompanyId).eq("status", "admin_review").select("id");
  const roles = must(await db.from("roles").select("id").eq("company_id", uc.company_id), "roles read");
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

/** Live spend per vendor for a campaign (usage_ledger; fixtures excluded). Summed in SQL (audit W8). */
export async function campaignCost(db: Db, campaignId: string): Promise<{ total: number; byVendor: Record<string, number>; fixtureCalls: number }> {
  return campaignCostByVendor(db, campaignId);
}

/** Global "pause all sends" switch (BUILD_PLAN 4.6). The dispatcher and copy-to-send both read it. Audited. */
export async function setSendPause(db: Db, adminId: string, paused: boolean): Promise<void> {
  const { error } = await db.from("app_settings").update({ value_json: paused as never, updated_at: new Date().toISOString() }).eq("key", "global_send_pause");
  if (error) throw new Error(`send pause: ${error.message}`);
  must(await db.from("audit_log").insert({ actor_id: adminId, action: paused ? "sends.paused" : "sends.resumed", entity: "app_settings" }), "audit_log insert");
}

/**
 * Way out of a cycle that cannot go on (audit P5): an admin closes a failed or paused campaign, and the user can then
 * start a new cycle. The work already done stays in the database. A cycle that is running normally is not closed here.
 */
export async function adminCloseCampaign(db: Db, adminId: string, campaignId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const c = must(await db.from("campaigns").select("user_id, state, paused_reason").eq("id", campaignId).maybeSingle(), "campaigns read");
  if (!c) return { ok: false, message: "Cycle not found." };
  if (c.state === "closed") return { ok: false, message: "This cycle is already closed." };
  if (c.state !== "failed" && c.state !== "paused") return { ok: false, message: "Only a failed or paused cycle can be closed here." };
  const { data: done, error } = await db.from("campaigns").update({ state: "closed", cycle_end: new Date().toISOString() }).eq("id", campaignId).eq("state", c.state).select("id");
  if (error) throw new Error(`close campaign: ${error.message}`);
  if (!done?.length) return { ok: false, message: "The cycle changed while closing. Reload and try again." };
  await audit(db, adminId, c.user_id, "campaign.closed_by_admin", "campaigns", campaignId, { state: c.state, paused_reason: c.paused_reason }, { state: "closed" });
  return { ok: true };
}
