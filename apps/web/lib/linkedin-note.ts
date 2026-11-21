// D237: the note on a LinkedIn invitation is the user's choice. They tell us whether their LinkedIn account is free
// or Premium (a free account can add a note to only a few invitations a month), and tick, for each invitation,
// whether it goes with its note. The default for an invitation they have not ticked is in core (noteIncluded).
import type { LinkedInPlan } from "@app/core";
import { must, type Db } from "@app/integrations/db";

type Result = { status: 200; body: { ok: true } } | { status: 400 | 404 | 409; body: { error: string } };

const isPlan = (v: unknown): v is LinkedInPlan => v === "free" || v === "premium";

/** The LinkedIn account the user says they have; null until they have said. */
export async function linkedInPlanFor(db: Db, userId: string): Promise<LinkedInPlan | null> {
  const p = must(await db.from("profiles").select("linkedin_plan").eq("user_id", userId).maybeSingle(), "profiles read");
  return isPlan(p?.linkedin_plan) ? p.linkedin_plan : null;
}

export async function setLinkedInPlan(db: Db, userId: string, plan: unknown): Promise<Result> {
  if (!isPlan(plan)) return { status: 400, body: { error: "Choose Free or Premium." } };
  must(await db.from("profiles").update({ linkedin_plan: plan }).eq("user_id", userId), "profiles update");
  return { status: 200, body: { ok: true } };
}

/** The user's tick for one invitation: with its note, or without. Only before the invitation is marked sent. */
export async function setNoteChoice(db: Db, userId: string, messageId: string, include: unknown): Promise<Result> {
  if (typeof include !== "boolean") return { status: 400, body: { error: "Say whether to send the note." } };
  const m = must(await db.from("outreach_messages").select("id, kind, channel, status, released_to_user, user_companies!inner(campaigns!inner(user_id))").eq("id", messageId).maybeSingle(), "outreach_messages read");
  const owner = (m?.user_companies as unknown as { campaigns: { user_id: string } } | undefined)?.campaigns.user_id;
  if (!m || owner !== userId || !m.released_to_user) return { status: 404, body: { error: "Message not found." } };
  if (m.channel !== "linkedin" || m.kind !== "initial") return { status: 400, body: { error: "Only the note on a LinkedIn invitation can be switched on or off." } };
  if (!["draft", "approved"].includes(m.status)) return { status: 409, body: { error: "This invitation is already marked as sent." } };
  must(await db.from("outreach_messages").update({ with_note: include }).eq("id", messageId), "outreach_messages update");
  return { status: 200, body: { ok: true } };
}
