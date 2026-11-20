// Send-time re-checks shared by copy-to-send and the Gmail dispatcher (SPEC 15): the contact may have opted out,
// or another user may have contacted them in the last 30 days since the draft was written.
import type { Db } from "./index";
import { found, must } from "../db/must";

export type SendCheck = { ok: true; email: string } | { ok: false; reason: "suppressed" | "collision" | "no_email"; email: string | null };

export async function contactEmail(db: Db, contactId: string): Promise<string | null> {
  const data = found(await db.from("contacts").select("email").eq("id", contactId).single(), "contacts read");
  return data?.email?.toLowerCase() ?? null;
}

/**
 * A contact found on LinkedIn has no email (D211): the do-not-contact list and the collision rule are checked on the
 * profile key, and a contact that passes still returns "no_email", because it can only be written to by hand.
 */
export async function sendTimeCheck(db: Db, a: { userId: string; contactId: string; kind: string; now: Date }): Promise<SendCheck> {
  const c = found(await db.from("contacts").select("email, source, source_ref").eq("id", a.contactId).single(), "contacts read");
  const email = c?.email?.toLowerCase() ?? null;
  const profile = !email && c?.source === "linkedin" ? c.source_ref : null;
  if (!email && !profile) return { ok: false, reason: "no_email", email: null };
  const { data: sup } = email
    ? await db.from("suppression_list").select("id").eq("email", email).maybeSingle()
    : await db.from("suppression_list").select("id").eq("linkedin_url", profile!).maybeSingle();
  if (sup) return { ok: false, reason: "suppressed", email };
  // Follow-ups continue a conversation this user already started, so only first messages check collisions.
  if (a.kind === "initial") {
    const since = new Date(a.now.getTime() - 30 * 86_400_000).toISOString();
    const recent = must(await db.from("contact_touches").select("user_id").eq("contact_id", a.contactId).neq("user_id", a.userId).gte("touched_at", since).limit(1), "contact_touches read");
    if (recent?.length) return { ok: false, reason: "collision", email };
  }
  return email ? { ok: true, email } : { ok: false, reason: "no_email", email: null };
}

export async function globalSendPaused(db: Db): Promise<boolean> {
  const data = must(await db.from("app_settings").select("value_json").eq("key", "global_send_pause").maybeSingle(), "app_settings read");
  return data?.value_json === true;
}
