// Copy-to-send, reply capture and follow-up confirmation (SPEC 8, 13; BUILD_PLAN 2.3, 2.5). Owner-checked.
import type { Db } from "@app/integrations/db";

type Result = { status: 200; body: { ok: true } } | { status: 400 | 404 | 409; body: { error: string } };
const notFound: Result = { status: 404, body: { error: "Message not found." } };

async function ownedMessage(db: Db, userId: string, messageId: string) {
  const { data } = await db
    .from("outreach_messages")
    .select("id, kind, status, sent_at, reply_type, eligible_at, contact_id, user_company_id, user_companies!inner(company_id, campaigns!inner(user_id))")
    .eq("id", messageId)
    .maybeSingle();
  if (!data) return null;
  const uc = data.user_companies as unknown as { company_id: string; campaigns: { user_id: string } };
  return uc.campaigns.user_id === userId ? { ...data, companyId: uc.company_id } : null;
}

async function event(db: Db, userId: string, name: string, props: Record<string, unknown>) {
  await db.from("events").insert({ user_id: userId, name, props_json: props as never });
}

/** "Mark as sent" (copy-to-send). Records the touch used by collision control. */
export async function markSent(db: Db, userId: string, messageId: string, now = new Date()): Promise<Result> {
  const m = await ownedMessage(db, userId, messageId);
  if (!m) return notFound;
  if (m.status === "sent") return { status: 409, body: { error: "Already marked as sent." } };
  if (m.status !== "approved") return { status: 409, body: { error: "Approve this email first." } };
  const { data: paused } = await db.from("app_settings").select("value_json").eq("key", "global_send_pause").single();
  if (paused?.value_json === true) return { status: 409, body: { error: "Sending is paused right now. Try again later." } };
  // Re-check at send time (SPEC 15): the contact may have opted out, or another user may have written since drafting.
  if (m.kind === "initial") {
    const email = await contactEmail(db, m.contact_id);
    const { data: sup } = await db.from("suppression_list").select("id").eq("email", email).maybeSingle();
    if (sup) {
      await db.from("outreach_messages").update({ status: "skipped" }).eq("id", messageId);
      return { status: 409, body: { error: "This person asked not to be contacted. We skipped this email." } };
    }
    const since = new Date(now.getTime() - 30 * 86_400_000).toISOString();
    const { data: recent } = await db.from("contact_touches").select("user_id").eq("contact_id", m.contact_id).neq("user_id", userId).gte("touched_at", since).limit(1);
    if (recent?.length) {
      return { status: 409, body: { error: "Someone else contacted this person in the last 30 days. Skip this email; we will suggest another contact." } };
    }
  }
  await db.from("outreach_messages").update({ status: "sent", sent_at: now.toISOString() }).eq("id", messageId);
  await db.from("contact_touches").insert({ contact_id: m.contact_id, user_id: userId, company_id: m.companyId, touched_at: now.toISOString() });
  await event(db, userId, "outreach.marked_sent", { messageId, kind: m.kind });
  return { status: 200, body: { ok: true } };
}

export const REPLY_TYPES = ["interested", "not_now", "referral", "no"] as const;
export type ReplyType = (typeof REPLY_TYPES)[number];

/** "Got a reply" with type; cancels pending follow-ups to that contact (SPEC 13). */
export async function markReply(db: Db, userId: string, messageId: string, type: string, now = new Date()): Promise<Result> {
  if (!REPLY_TYPES.includes(type as ReplyType)) return { status: 400, body: { error: "Unknown reply type." } };
  const m = await ownedMessage(db, userId, messageId);
  if (!m) return notFound;
  if (m.status !== "sent") return { status: 409, body: { error: "Only sent emails can get a reply." } };
  await db.from("outreach_messages").update({ reply_type: type as ReplyType, reply_marked_at: now.toISOString() }).eq("id", messageId);
  await db
    .from("outreach_messages")
    .update({ status: "cancelled" })
    .eq("user_company_id", m.user_company_id)
    .eq("contact_id", m.contact_id)
    .neq("kind", "initial")
    .in("status", ["draft", "admin_review", "approved", "scheduled"]);
  if (type === "no") await db.from("suppression_list").upsert({ email: await contactEmail(db, m.contact_id), reason: "replied no" }, { onConflict: "email" });
  await event(db, userId, "outreach.reply_marked", { messageId, type });
  return { status: 200, body: { ok: true } };
}

async function contactEmail(db: Db, contactId: string): Promise<string> {
  const { data } = await db.from("contacts").select("email").eq("id", contactId).single();
  return (data?.email ?? `unknown-${contactId}`).toLowerCase();
}

/** "No reply yet": the follow-up may go out, only after the previous email was sent and its wait time passed. */
export async function confirmFollowUp(db: Db, userId: string, followUpId: string, now = new Date()): Promise<Result> {
  const m = await ownedMessage(db, userId, followUpId);
  if (!m) return notFound;
  if (m.kind === "initial") return { status: 400, body: { error: "This is not a follow-up." } };
  if (!["draft", "approved"].includes(m.status)) return { status: 409, body: { error: "This follow-up is no longer pending." } };
  const previousKind = m.kind === "follow_up_1" ? "initial" : "follow_up_1";
  const { data: prev } = await db.from("outreach_messages").select("status, reply_type").eq("user_company_id", m.user_company_id).eq("contact_id", m.contact_id).eq("kind", previousKind).single();
  if (!prev || prev.status !== "sent") return { status: 409, body: { error: "Send the previous email first." } };
  if (prev.reply_type) return { status: 409, body: { error: "This contact already replied." } };
  if (m.eligible_at && Date.parse(m.eligible_at) > now.getTime()) return { status: 409, body: { error: `Wait until ${m.eligible_at.slice(0, 10)} before following up.` } };
  await db.from("outreach_messages").update({ status: "approved", followup_confirmed_at: now.toISOString() }).eq("id", followUpId);
  await event(db, userId, "outreach.followup_confirmed", { messageId: followUpId });
  return { status: 200, body: { ok: true } };
}

/**
 * Reply rate with completeness (SPEC 1, 13). Completeness = share of sent first emails with a confirmed outcome:
 * a reply was marked, or the user confirmed "no reply yet" on that contact's follow-up.
 */
export function replyStats(messages: { kind: string; status: string; reply_type: string | null; contact_id: string; followup_confirmed_at: string | null }[]) {
  const initials = messages.filter((m) => m.kind === "initial" && m.status === "sent");
  const confirmedNoReply = new Set(messages.filter((m) => m.kind !== "initial" && m.followup_confirmed_at).map((m) => m.contact_id));
  const replied = initials.filter((m) => m.reply_type);
  const settled = initials.filter((m) => m.reply_type || confirmedNoReply.has(m.contact_id));
  return {
    sent: initials.length,
    replies: replied.length,
    replyRate: initials.length ? replied.length / initials.length : 0,
    completeness: initials.length ? settled.length / initials.length : 0,
  };
}
