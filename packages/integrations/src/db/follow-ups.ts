// Sets the next follow-up's due date when an email is marked sent (D168). Shared by copy-to-send and the Gmail sender.
import { nextFollowUp, type FollowUpTiming } from "@app/core";
import type { Db } from "./index";
import { must } from "../db/must";

/** PMM engine values (engines/pmm outreach_timing). Used only when a campaign has no pinned engine version (old or test rows). */
const FALLBACK: FollowUpTiming = { follow_up_1_business_days: 5, follow_up_2_business_days: 10 };

async function timingFor(db: Db, userCompanyId: string): Promise<FollowUpTiming> {
  const data = must(await db.from("user_companies").select("campaigns!inner(engine_versions(config_json))").eq("id", userCompanyId).maybeSingle(), "user_companies read");
  const cfg = (data?.campaigns as unknown as { engine_versions: { config_json: { outreach_timing?: FollowUpTiming } } | null } | undefined)?.engine_versions?.config_json;
  return cfg?.outreach_timing ?? FALLBACK;
}

export async function scheduleNextFollowUp(db: Db, m: { user_company_id: string; contact_id: string; kind: string }, sentAt: Date): Promise<string | null> {
  const t = await timingFor(db, m.user_company_id);
  const sent = must(await db.from("outreach_messages").select("channel").eq("user_company_id", m.user_company_id).eq("contact_id", m.contact_id).eq("kind", m.kind).maybeSingle(), "outreach_messages read");
  const next = nextFollowUp(m.kind, sentAt, t, sent?.channel === "linkedin" ? "linkedin" : "email");
  if (!next) return null;
  const dueAt = next.dueAt.toISOString();
  const { error } = await db
    .from("outreach_messages")
    .update({ eligible_at: dueAt })
    .eq("user_company_id", m.user_company_id)
    .eq("contact_id", m.contact_id)
    .eq("kind", next.kind)
    .in("status", ["draft", "admin_review", "approved"]);
  if (error) throw new Error(`schedule follow-up: ${error.message}`);
  return dueAt;
}
