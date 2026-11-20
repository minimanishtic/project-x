// Export and deletion (SPEC 7 retention, SPEC 8 "Session + re-auth", BUILD_PLAN 3.7).
import type { Db } from "@app/integrations/db";
import { must } from "@app/integrations/db";

export const REAUTH_MAX_AGE_SECONDS = 15 * 60;

/** SPEC 8: export and deletion need a recent sign-in. `iat` is the session's issued-at (seconds). */
export function isRecentAuth(iat: number | undefined, now = new Date()): boolean {
  return typeof iat === "number" && now.getTime() / 1000 - iat <= REAUTH_MAX_AGE_SECONDS;
}

const GATE5_ONWARD = ["await_g5", "sending", "tracking", "done"];

/** Everything the user owns, as one JSON document. Contact emails only for companies that reached Gate 5. */
export async function exportData(db: Db, userId: string): Promise<Record<string, unknown>> {
  const [profile, subs, campaigns, cvs, apps, events, edits] = await Promise.all([
    db.from("profiles").select("email, function, cv_json, preferences_json, target_markets, created_at").eq("user_id", userId).single(),
    db.from("subscriptions").select("status, current_period_end, cancel_at_period_end").eq("user_id", userId).maybeSingle(),
    db.from("campaigns").select("id, state, cycle_start, cycle_end, created_at").eq("user_id", userId),
    db.from("tailored_cvs").select("role_id, version, cv_json, status, created_at").eq("user_id", userId).eq("released_to_user", true),
    db.from("applications").select("role_id, status, status_changed_at").eq("user_id", userId),
    db.from("events").select("name, props_json, created_at").eq("user_id", userId),
    db.from("draft_edits").select("entity, entity_id, before_text, after_text, created_at").eq("user_id", userId),
  ]);
  const campaignIds = (campaigns.data ?? []).map((c) => c.id);
  const { data: ucs } = campaignIds.length
    ? await db.from("user_companies").select("id, campaign_id, status, fit_score, why_you, rejection_reason, companies!inner(name, domain)").in("campaign_id", campaignIds)
    : { data: [] };
  const ucIds = (ucs ?? []).map((u) => u.id);
  const statusOf = new Map((ucs ?? []).map((u) => [u.id, u.status]));
  const [assignments, outreach] = ucIds.length
    ? await Promise.all([
        db.from("assignments").select("user_company_id, version, body_json, status").in("user_company_id", ucIds).eq("released_to_user", true),
        db.from("outreach_messages").select("user_company_id, kind, subject, body, status, sent_at, reply_type, contacts!inner(name, title, email)").in("user_company_id", ucIds).eq("released_to_user", true),
      ])
    : [{ data: [] }, { data: [] }];
  return {
    exported_at: new Date().toISOString(),
    profile: profile.data,
    subscription: subs.data,
    campaigns: campaigns.data,
    companies: (ucs ?? []).map((u) => ({ ...u, company: u.companies, companies: undefined })),
    assignments: assignments.data,
    tailored_cvs: cvs.data,
    outreach: (outreach.data ?? []).map((m) => {
      const c = m.contacts as unknown as { name: string; title: string; email: string | null };
      return { ...m, contacts: undefined, contact: { name: c.name, title: c.title, email: GATE5_ONWARD.includes(statusOf.get(m.user_company_id) ?? "") ? c.email : null } };
    }),
    applications: apps.data,
    edits: edits.data,
    events: events.data,
  };
}

/** Step 1 (immediate): stop all work for the user. Step 2 runs in the daily deletion job. */
export async function requestDeletion(db: Db, userId: string, now = new Date()): Promise<void> {
  const { error } = await db.from("profiles").update({ deletion_requested_at: now.toISOString() }).eq("user_id", userId);
  if (error) throw new Error(`deletion request failed: ${error.message}`);
  const open = must(await db.from("campaigns").select("id").eq("user_id", userId).neq("state", "closed"), "campaigns read");
  for (const c of open ?? []) {
    must(await db.from("campaigns").update({ state: "closed" }).eq("id", c.id), "campaigns update");
    const ucs = must(await db.from("user_companies").select("id").eq("campaign_id", c.id), "user_companies read");
    const ids = (ucs ?? []).map((u) => u.id);
    if (ids.length) must(await db.from("outreach_messages").update({ status: "cancelled" }).in("user_company_id", ids).in("status", ["draft", "admin_review", "approved", "scheduled"]), "outreach_messages update");
  }
  must(await db.from("audit_log").insert({ actor_id: userId, subject_user_id: userId, action: "account.deletion_requested", entity: "profiles", entity_id: userId }), "audit_log insert");
}
