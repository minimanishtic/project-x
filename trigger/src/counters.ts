// Per-cycle counters and the counts behind the cycle caps (SPEC 16, D17). Audit P4 (2026-11-20): the counters were
// read, changed in code and written back while three company pipelines run at once, and the contacts counter went up
// on every rerun of the contacts step. Increments now happen in one SQL statement, and the two counts that gate work
// (contacts, tailored CVs) are counted from the rows that exist, so running a step again cannot use up an allowance.
import type { Db } from "@app/integrations/db";

/** Adds to one counter in a single SQL UPDATE and returns the new value. https://supabase.com/docs/reference/javascript/rpc */
export async function bumpCounter(db: Db, campaignId: string, key: string, by = 1): Promise<number> {
  const { data, error } = await db.rpc("bump_campaign_counter", { p_campaign: campaignId, p_key: key, p_by: by });
  if (error) throw new Error(`bump counter ${key}: ${error.message}`);
  return Number(data);
}

/** Records a value that was counted from rows, for the admin page. */
export async function setCounter(db: Db, campaignId: string, key: string, value: number): Promise<void> {
  const { error } = await db.rpc("set_campaign_counter", { p_campaign: campaignId, p_key: key, p_value: value });
  if (error) throw new Error(`set counter ${key}: ${error.message}`);
}

/**
 * People in this cycle who already have messages at the campaign's other companies. One "initial" message exists per
 * person, so counting those counts people. The company being worked on is left out: its people are picked again on a rerun.
 */
export async function contactsUsedElsewhere(db: Db, campaignId: string, userCompanyId: string): Promise<number> {
  const { count, error } = await db
    .from("outreach_messages")
    .select("id, user_companies!inner(campaign_id)", { count: "exact", head: true })
    .eq("kind", "initial")
    .eq("user_companies.campaign_id", campaignId)
    .neq("user_company_id", userCompanyId);
  if (error) throw new Error(`count contacts: ${error.message}`);
  return count ?? 0;
}

/** Tailored CVs saved for the user since this cycle began, leaving out the role being tailored now (a rerun replaces it). */
export async function tailoredCvsUsed(db: Db, userId: string, campaignId: string, exceptRoleId: string): Promise<number> {
  const c = await db.from("campaigns").select("created_at").eq("id", campaignId).single();
  if (c.error) throw new Error(`count tailored CVs: ${c.error.message}`);
  const { count, error } = await db.from("tailored_cvs").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", c.data.created_at).neq("role_id", exceptRoleId);
  if (error) throw new Error(`count tailored CVs: ${error.message}`);
  return count ?? 0;
}
