// User edits of generated drafts (BUILD_PLAN 3.3). Every edit is stored as a diff (draft_edits) for the feedback loop.
import { OPT_OUT_LINE, wordDiff } from "@app/core";
import type { Db } from "@app/integrations/db";
import { ASSIGNMENT_LAYOUTS, AssignmentBody, assignmentLimits, countWords, sectionWords, type AssignmentLayout } from "@app/schemas";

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

/** Section text keyed by section id; the keys depend on the assignment's layout (D113). */
export type Slots = Record<string, string>;

/**
 * New assignment version from edited sections (and, for a brief, its note); the worker re-renders the PDF. Returns the new version id.
 * With adminId (concierge review, C5): only a held draft can be edited, the new version stays held, and the edit goes to the
 * audit log instead of the user's edit history. userId is then the owner, read by the caller.
 */
export async function editAssignment(db: Db, userId: string, assignmentId: string, slots: Slots, note?: string, headings?: Slots, opts: { adminId?: string } = {}): Promise<Result> {
  const { data: a } = await db
    .from("assignments")
    .select("id, user_company_id, version, template_id, body_json, status, released_to_user, prompt_version, engine_version_id, user_companies!inner(campaigns!inner(user_id))")
    .eq("id", assignmentId)
    .maybeSingle();
  const owner = (a?.user_companies as unknown as { campaigns: { user_id: string } } | undefined)?.campaigns.user_id;
  const admin = opts.adminId;
  if (!a || owner !== userId || (!admin && !a.released_to_user)) return { status: 404, body: { error: "Assignment not found." } };
  if (a.status === "superseded") return { status: 409, body: { error: "A newer version exists. Reload the page." } };
  if (admin && (a.released_to_user || a.status !== "admin_review")) return { status: 409, body: { error: "Only drafts held for review can be edited here." } };
  const body = AssignmentBody.parse(a.body_json);
  const keys = ASSIGNMENT_LAYOUTS[body.layout].sections.map((s) => s.key);
  for (const k of keys) if (typeof slots[k] !== "string" || !slots[k].trim()) return { status: 400, body: { error: "Every section needs text." } };
  const clean = Object.fromEntries(keys.map((k) => [k, slots[k]!]));
  const words = sectionWords(body.layout, clean);
  const lim = assignmentLimits(body);
  if (words > lim.max_words) {
    const error = body.layout === "one_page" ? `Keep it to one page: ${words} words, max ${lim.max_words}.` : `Keep the brief to ${lim.max_words} words or fewer: it has ${words}.`;
    return { status: 400, body: { error } };
  }
  const nextNote = body.layout === "kb_brief" ? (note ?? body.note ?? "").trim() : undefined;
  if (nextNote !== undefined && lim.note_max_words && countWords(nextNote) > lim.note_max_words) {
    return { status: 400, body: { error: `Keep the note to ${lim.note_max_words} words or fewer.` } };
  }

  // D120: briefs carry a visible heading per section; each must stay non-empty.
  let nextHeadings: Slots | undefined;
  if (body.headings) {
    nextHeadings = { ...body.headings };
    for (const [k, v] of Object.entries(headings ?? {})) if (k in nextHeadings) nextHeadings[k] = v.trim();
    if (Object.values(nextHeadings).some((h) => !h)) return { status: 400, body: { error: "Every section needs a heading." } };
  }

  let markdown = body.markdown;
  for (const k of keys) if (body.slots[k]) markdown = markdown.replace(body.slots[k], clean[k]!);
  for (const [k, h] of Object.entries(nextHeadings ?? {})) {
    const old = body.headings?.[k];
    if (old && old !== h) markdown = markdown.replace(`## ${old}\n`, `## ${h}\n`);
  }
  const next = { ...body, slots: clean, markdown, word_count: words, ...(nextNote !== undefined ? { note: nextNote } : {}), ...(nextHeadings ? { headings: nextHeadings } : {}) };
  await db.from("assignments").update({ status: "superseded" }).eq("id", assignmentId);
  const { data: created, error } = await db
    .from("assignments")
    .insert({
      user_company_id: a.user_company_id, version: a.version + 1, template_id: a.template_id, body_json: next as never, file_path: null,
      status: admin ? "admin_review" : "ready", released_to_user: !admin, prompt_version: `${a.prompt_version}+${admin ? "admin" : "user"}-edit`, engine_version_id: a.engine_version_id,
    })
    .select("id")
    .single();
  if (error || !created) {
    await db.from("assignments").update({ status: a.status }).eq("id", assignmentId);
    return { status: 409, body: { error: "Could not save. Try again." } };
  }
  const text = (s: Slots, n?: string, h?: Slots) => [...keys.map((k) => (h?.[k] ? `${h[k]}\n` : "") + (s[k] ?? "")), ...(n !== undefined ? [n] : [])].join("\n");
  const before = text(body.slots, body.note, body.headings), after = text(clean, nextNote, nextHeadings);
  if (admin) {
    await db.from("audit_log").insert({ actor_id: admin, subject_user_id: userId, action: "assignment.admin_edit", entity: "assignments", entity_id: created.id, before_json: { id: assignmentId, text: before } as never, after_json: { text: after } as never });
  } else {
    await recordEdit(db, userId, "assignment", created.id, before, after);
  }
  return { status: 200, body: { ok: true, id: created.id } };
}

/** "Defend it" checklist (BUILD_PLAN 3.6): built in code from the assignment's own sources and claims. */
export function defendItChecklist(body: { layout?: AssignmentLayout; slots: Slots; citations: { claim_id: string; text: string; source_url: string; observed_at: string }[] }): string[] {
  const k = ASSIGNMENT_LAYOUTS[body.layout ?? "one_page"];
  const first = body.layout === "kb_brief" ? `For your sample asset: what would you measure in the first two weeks?` : `For move 1 ("${body.slots[k.firstMoveKey] ?? ""}"): what would you measure in the first two weeks?`;
  return [
    ...body.citations.map((c) => `Explain this in your own words and know where it came from: "${c.text}" (${new URL(c.source_url).hostname}, ${c.observed_at})`),
    `Be ready to walk through the result you cite: ${body.slots[k.winKey] ?? ""}`,
    first,
    "If they say they already tried this, what would you ask next?",
    `Have a first answer ready to your own question: ${body.slots[k.questionKey] ?? ""}`,
  ];
}
