// Send-time re-checks shared by copy-to-send and the Gmail dispatcher (SPEC 15): the contact may have opted out,
// or another user may have contacted them in the last 30 days since the draft was written.
import type { Db } from "./index";

export type SendCheck = { ok: true; email: string } | { ok: false; reason: "suppressed" | "collision" | "no_email"; email: string | null };

export async function contactEmail(db: Db, contactId: string): Promise<string | null> {
  const { data } = await db.from("contacts").select("email").eq("id", contactId).single();
  return data?.email?.toLowerCase() ?? null;
}

export async function sendTimeCheck(db: Db, a: { userId: string; contactId: string; kind: string; now: Date }): Promise<SendCheck> {
  const email = await contactEmail(db, a.contactId);
  if (!email) return { ok: false, reason: "no_email", email: null };
  const { data: sup } = await db.from("suppression_list").select("id").eq("email", email).maybeSingle();
  if (sup) return { ok: false, reason: "suppressed", email };
  // Follow-ups continue a conversation this user already started, so only first emails check collisions.
  if (a.kind === "initial") {
    const since = new Date(a.now.getTime() - 30 * 86_400_000).toISOString();
    const { data: recent } = await db.from("contact_touches").select("user_id").eq("contact_id", a.contactId).neq("user_id", a.userId).gte("touched_at", since).limit(1);
    if (recent?.length) return { ok: false, reason: "collision", email };
  }
  return { ok: true, email };
}

export async function globalSendPaused(db: Db): Promise<boolean> {
  const { data } = await db.from("app_settings").select("value_json").eq("key", "global_send_pause").maybeSingle();
  return data?.value_json === true;
}
