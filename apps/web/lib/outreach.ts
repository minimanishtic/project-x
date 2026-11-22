// Copy-to-send, reply capture and follow-up confirmation (SPEC 8, 13; BUILD_PLAN 2.3, 2.5). Owner-checked.
import { contactEmail as lookupEmail, globalSendPaused, scheduleNextFollowUp, sendTimeCheck, type Db } from "@app/integrations/db";
import { found, must, soft } from "@app/integrations/db";

type Result = { status: 200; body: { ok: true } } | { status: 400 | 404 | 409; body: { error: string } };
const notFound: Result = { status: 404, body: { error: "Message not found." } };

async function ownedMessage(db: Db, userId: string, messageId: string) {
  const data = must(await db
    .from("outreach_messages")
    .select("id, kind, channel, status, sent_at, reply_type, eligible_at, contact_id, user_company_id, user_companies!inner(company_id, campaigns!inner(user_id))")
    .eq("id", messageId)
    .maybeSingle(), "outreach_messages read");
  if (!data) return null;
  const uc = data.user_companies as unknown as { company_id: string; campaigns: { user_id: string } };
  return uc.campaigns.user_id === userId ? { ...data, companyId: uc.company_id } : null;
}

async function event(db: Db, userId: string, name: string, props: Record<string, unknown>) {
  soft(await db.from("events").insert({ user_id: userId, name, props_json: props as never }), "events insert");
}

/** "Mark as sent" (copy-to-send). Records the touch used by collision control. */
export async function markSent(db: Db, userId: string, messageId: string, now = new Date()): Promise<Result> {
  const m = await ownedMessage(db, userId, messageId);
  if (!m) return notFound;
  if (m.status === "sent") return { status: 409, body: { error: "Already marked as sent." } };
  if (m.status === "sending") return { status: 409, body: { error: "This email is being sent from your Gmail right now." } };
  if (m.status !== "approved" && m.status !== "send_unknown") return { status: 409, body: { error: "Approve this email first." } };
  if (await globalSendPaused(db)) return { status: 409, body: { error: "Sending is paused right now. Try again later." } };
  // An email whose Gmail send outcome was unknown is confirmed by the user, so it skips the re-checks.
  if (m.status === "approved") {
    const check = await sendTimeCheck(db, { userId, contactId: m.contact_id, kind: m.kind, now });
    if (!check.ok && check.reason === "suppressed") {
      must(await db.from("outreach_messages").update({ status: "skipped" }).eq("id", messageId), "outreach_messages update");
      return { status: 409, body: { error: "This person asked not to be contacted. We skipped this email." } };
    }
    if (!check.ok && check.reason === "collision") {
      return { status: 409, body: { error: "Someone else contacted this person in the last 30 days. Skip this email; we will suggest another contact." } };
    }
  }
  // Conditional update: the Gmail dispatcher claims rows the same way, so only one of them can win.
  const won = must(await db.from("outreach_messages").update({ status: "sent", sent_at: now.toISOString(), send_via: "manual" }).eq("id", messageId).in("status", ["approved", "send_unknown"]).select("id"), "outreach_messages update");
  if (!won?.length) return { status: 409, body: { error: "This email changed while you were looking. Refresh the page." } };
  must(await db.from("contact_touches").insert({ contact_id: m.contact_id, user_id: userId, company_id: m.companyId, touched_at: now.toISOString() }), "contact_touches insert");
  await scheduleNextFollowUp(db, m, now); // D168: the next follow-up is due from this "I sent it"
  await event(db, userId, "outreach.marked_sent", { messageId, kind: m.kind });
  return { status: 200, body: { ok: true } };
}

export const REPLY_TYPES = ["interested", "not_now", "referral", "no"] as const;
export type ReplyType = (typeof REPLY_TYPES)[number];

/**
 * "Got a reply" with type; cancels pending follow-ups to that contact (SPEC 13).
 *
 * LinkedIn (Q71, D238): the message for when they accept (follow_up_1) is the only one that carries the brief, so a
 * reply that comes before it went out does not cancel it; only the later follow-up is cancelled. A "no" cancels both.
 */
export async function markReply(db: Db, userId: string, messageId: string, type: string, now = new Date()): Promise<Result> {
  if (!REPLY_TYPES.includes(type as ReplyType)) return { status: 400, body: { error: "Unknown reply type." } };
  const m = await ownedMessage(db, userId, messageId);
  if (!m) return notFound;
  const linkedin = m.channel === "linkedin";
  if (m.status !== "sent") return { status: 409, body: { error: linkedin ? "Only an invitation you have sent can get a reply." : "Only sent emails can get a reply." } };
  must(await db.from("outreach_messages").update({ reply_type: type as ReplyType, reply_marked_at: now.toISOString() }).eq("id", messageId), "outreach_messages update");
  const keepBrief = linkedin && m.kind === "initial" && type !== "no";
  must(await db
    .from("outreach_messages")
    .update({ status: "cancelled" })
    .eq("user_company_id", m.user_company_id)
    .eq("contact_id", m.contact_id)
    .in("kind", keepBrief ? ["follow_up_2"] : ["follow_up_1", "follow_up_2"])
    .in("status", ["draft", "admin_review", "approved", "scheduled"]), "outreach_messages update");
  if (type === "no") await doNotContact(db, m.contact_id, "replied no");
  await event(db, userId, "outreach.reply_marked", { messageId, type });
  return { status: 200, body: { ok: true } };
}

async function contactEmail(db: Db, contactId: string): Promise<string> {
  return (await lookupEmail(db, contactId)) ?? `unknown-${contactId}`;
}

/** Adds a contact to the do-not-contact list: by profile for a person found on LinkedIn (D211), by email otherwise. */
async function doNotContact(db: Db, contactId: string, reason: string): Promise<void> {
  const c = must(await db.from("contacts").select("email, source, source_ref").eq("id", contactId).maybeSingle(), "contacts read");
  if (!c?.email && c?.source === "linkedin" && c.source_ref) {
    must(await db.from("suppression_list").upsert({ linkedin_url: c.source_ref, reason }, { onConflict: "linkedin_url" }), "suppression_list upsert");
    return;
  }
  must(await db.from("suppression_list").upsert({ email: await contactEmail(db, contactId), reason }, { onConflict: "email" }), "suppression_list upsert");
}

/** "No reply yet": the follow-up may go out, only after the previous email was sent and its wait time passed. */
export async function confirmFollowUp(db: Db, userId: string, followUpId: string, now = new Date()): Promise<Result> {
  const m = await ownedMessage(db, userId, followUpId);
  if (!m) return notFound;
  if (m.kind === "initial") return { status: 400, body: { error: "This is not a follow-up." } };
  if (!["draft", "approved"].includes(m.status)) return { status: 409, body: { error: "This follow-up is no longer pending." } };
  const previousKind = m.kind === "follow_up_1" ? "initial" : "follow_up_1";
  const prev = found(await db.from("outreach_messages").select("status, reply_type").eq("user_company_id", m.user_company_id).eq("contact_id", m.contact_id).eq("kind", previousKind).single(), "outreach_messages read");
  // LinkedIn (Q71, D238): follow_up_1 is the message with the brief, for when they accept. It is not a "no reply yet"
  // follow-up, so a reply that came first does not block it (a "no" has already cancelled it).
  const briefMessage = m.channel === "linkedin" && m.kind === "follow_up_1";
  if (!prev || prev.status !== "sent") return { status: 409, body: { error: briefMessage ? "Send the invitation first." : m.channel === "linkedin" ? "Send the message before it first." : "Send the previous email first." } };
  if (prev.reply_type && !briefMessage) return { status: 409, body: { error: "This contact already replied." } };
  if (m.eligible_at && Date.parse(m.eligible_at) > now.getTime()) return { status: 409, body: { error: `Wait until ${m.eligible_at.slice(0, 10)} before following up.` } };
  must(await db.from("outreach_messages").update({ status: "approved", followup_confirmed_at: now.toISOString() }).eq("id", followUpId), "outreach_messages update");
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

/** "It bounced": the address is bad, so it goes on the suppression list and follow-ups stop (BUILD_PLAN 4.6). */
export async function markBounce(db: Db, userId: string, messageId: string, now = new Date()): Promise<Result> {
  const m = await ownedMessage(db, userId, messageId);
  if (!m) return notFound;
  if (m.status !== "sent" || m.channel === "linkedin") return { status: 409, body: { error: "Only sent emails can bounce." } };
  must(await db.from("outreach_messages").update({ status: "bounced", bounced_at: now.toISOString() }).eq("id", messageId), "outreach_messages update");
  must(await db.from("outreach_messages").update({ status: "cancelled" }).eq("user_company_id", m.user_company_id).eq("contact_id", m.contact_id).neq("kind", "initial").in("status", ["draft", "admin_review", "approved", "scheduled"]), "outreach_messages update");
  must(await db.from("suppression_list").upsert({ email: await contactEmail(db, m.contact_id), reason: "bounced" }, { onConflict: "email" }), "suppression_list upsert");
  must(await db.from("contacts").update({ email_status: "unavailable" }).eq("id", m.contact_id), "contacts update");
  await event(db, userId, "outreach.bounced", { messageId });
  return { status: 200, body: { ok: true } };
}
