// User edits of generated drafts (BUILD_PLAN 3.3). Every edit is stored as a diff (draft_edits) for the feedback loop.
import { OPT_OUT_LINE, wordDiff } from "@app/core";
import type { Db } from "@app/integrations/db";

type Result = { status: 200; body: { ok: true; id?: string } } | { status: 400 | 404 | 409; body: { error: string } };

async function recordEdit(db: Db, userId: string, entity: "assignment" | "outreach_message", entityId: string, before: string, after: string) {
  await db.from("draft_edits").insert({ user_id: userId, entity, entity_id: entityId, before_text: before, after_text: after, diff_json: wordDiff(before, after) as never });
}

/** Subject and body of an unsent email. The opt-out line is always kept (SPEC 15). */
export async function editMessage(db: Db, userId: string, messageId: string, input: { subject: string; body: string }): Promise<Result> {
  const { data: m } = await db.from("outreach_messages").select("id, subject, body, status, released_to_user, user_companies!inner(campaigns!inner(user_id))").eq("id", messageId).maybeSingle();
  const owner = (m?.user_companies as unknown as { campaigns: { user_id: string } } | undefined)?.campaigns.user_id;
  if (!m || owner !== userId || !m.released_to_user) return { status: 404, body: { error: "Email not found." } };
  if (!["draft", "approved"].includes(m.status)) return { status: 409, body: { error: "This email can no longer be edited." } };
  const subject = input.subject.trim();
  let body = input.body.trim();
  if (!subject || !body) return { status: 400, body: { error: "Subject and body cannot be empty." } };
  if (body.length > 5000 || subject.length > 200) return { status: 400, body: { error: "This is too long for a first email." } };
  if (!body.includes(OPT_OUT_LINE)) body = `${body}\n\n${OPT_OUT_LINE}`;
  await db.from("outreach_messages").update({ subject, body }).eq("id", messageId);
  await recordEdit(db, userId, "outreach_message", messageId, `${m.subject ?? ""}\n${m.body}`, `${subject}\n${body}`);
  return { status: 200, body: { ok: true } };
}

const SLOT_KEYS = ["title", "problem_statement", "why_it_matters", "move_1", "move_2", "move_3", "matching_win", "opening_question"] as const;
export type Slots = Record<(typeof SLOT_KEYS)[number], string>;

/** New assignment version from edited sections; the worker re-renders the PDF. Returns the new version id. */
export async function editAssignment(db: Db, userId: string, assignmentId: string, slots: Slots): Promise<Result> {
  const { data: a } = await db
    .from("assignments")
    .select("id, user_company_id, version, template_id, body_json, status, released_to_user, prompt_version, engine_version_id, user_companies!inner(campaigns!inner(user_id))")
    .eq("id", assignmentId)
    .maybeSingle();
  const owner = (a?.user_companies as unknown as { campaigns: { user_id: string } } | undefined)?.campaigns.user_id;
  if (!a || owner !== userId || !a.released_to_user) return { status: 404, body: { error: "Assignment not found." } };
  if (a.status === "superseded") return { status: 409, body: { error: "A newer version exists. Reload the page." } };
  for (const k of SLOT_KEYS) if (typeof slots[k] !== "string" || !slots[k].trim()) return { status: 400, body: { error: "Every section needs text." } };
  const words = SLOT_KEYS.map((k) => slots[k]).join(" ").split(/\s+/).filter(Boolean).length;
  if (words > 450) return { status: 400, body: { error: `Keep it to one page: ${words} words, max 450.` } };

  const body = a.body_json as { slots: Slots; markdown: string; citations: unknown[]; template_id: string; word_count: number };
  let markdown = body.markdown;
  for (const k of SLOT_KEYS) if (body.slots[k]) markdown = markdown.replace(body.slots[k], slots[k]);
  const next = { ...body, slots, markdown, word_count: words };
  await db.from("assignments").update({ status: "superseded" }).eq("id", assignmentId);
  const { data: created, error } = await db
    .from("assignments")
    .insert({
      user_company_id: a.user_company_id, version: a.version + 1, template_id: a.template_id, body_json: next as never, file_path: null,
      status: "ready", released_to_user: true, prompt_version: `${a.prompt_version}+user-edit`, engine_version_id: a.engine_version_id,
    })
    .select("id")
    .single();
  if (error || !created) {
    await db.from("assignments").update({ status: a.status }).eq("id", assignmentId);
    return { status: 409, body: { error: "Could not save. Try again." } };
  }
  await recordEdit(db, userId, "assignment", created.id, SLOT_KEYS.map((k) => body.slots[k]).join("\n"), SLOT_KEYS.map((k) => slots[k]).join("\n"));
  return { status: 200, body: { ok: true, id: created.id } };
}

/** "Defend it" checklist (BUILD_PLAN 3.6): built in code from the assignment's own sources and claims. */
export function defendItChecklist(body: { slots: Slots; citations: { claim_id: string; text: string; source_url: string; observed_at: string }[] }): string[] {
  return [
    ...body.citations.map((c) => `Explain this in your own words and know where it came from: "${c.text}" (${new URL(c.source_url).hostname}, ${c.observed_at})`),
    `Be ready to walk through the result you cite: ${body.slots.matching_win}`,
    `For move 1 ("${body.slots.move_1}"): what would you measure in the first two weeks?`,
    "If they say they already tried this, what would you ask next?",
    `Have a first answer ready to your own question: ${body.slots.opening_question}`,
  ];
}
