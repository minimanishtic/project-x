// A18 LinkedIn Message Writer (D211): for a contact found on LinkedIn with no email. Two messages the user sends by
// hand: a message once the person accepts the invitation, and one follow-up. Mid tier. Lengths, plain text, banned
// phrases, cited claims and numbers are checked in code; the brief link is added by code. The note on the invitation
// is not written here: it is the engine's fixed wording filled in by code (D237, noteWording and core connectionNote),
// so it can make no claim about the company. Nothing is sent or automated on LinkedIn.
import { z } from "zod";
import { LINKEDIN_DEFAULT_NOTE, type NoteWording } from "@app/core";
import { Claim, type EngineConfig } from "@app/schemas";
import { inventedNumbers, plainTextProblems } from "./a12-outreach-writer";
import { quoted, type AgentDef } from "./framework";

export const A18Input = z.object({
  sender_name: z.string(),
  company_name: z.string(),
  contact: z.object({ first_name: z.string(), title: z.string() }),
  /** The engine's LinkedIn template (linkedin_outreach.template), or "" when the engine has none. */
  template: z.string(),
  problem: z.string(),
  assignment_title: z.string(),
  claims: z.array(Claim),
  matching_win: z.string(),
  /** D158: link to the brief, added by code on its own line after the message. */
  brief_url: z.string().url().nullable().optional(),
});
export type A18Input = z.infer<typeof A18Input>;

export const A18Output = z.object({
  message: z.string(),
  follow_up: z.string(),
  claim_ids_used: z.array(z.string()).min(1),
});
export type A18Output = z.infer<typeof A18Output>;

/**
 * Code limits when an engine has no linkedin_outreach block. 200 is the note limit on an invitation from a free
 * LinkedIn account (vendor help pages, 2026-11-20; LinkedIn's own page not verified). 400 is KB §Q12's "under 400
 * characters on LinkedIn".
 */
export const LINKEDIN_DEFAULT_LIMITS = { note: 200, message: 400, follow_up: 400 } as const;

export function linkedinLimits(engine: EngineConfig): { note: number; message: number; follow_up: number } {
  const l = engine.linkedin_outreach;
  return l ? { note: l.note_max_chars, message: l.message_max_chars, follow_up: l.follow_up_max_chars } : { ...LINKEDIN_DEFAULT_LIMITS };
}

/** The engine's wording for the note on an invitation (D237), or the code's own for an engine that has none. */
export function noteWording(engine: EngineConfig): NoteWording {
  const n = engine.linkedin_outreach?.note;
  return n ? { field: n.field, role_fallback: n.role_fallback, variants: n.variants, recruiter_variants: n.recruiter_variants } : LINKEDIN_DEFAULT_NOTE;
}

export const A18LinkedInWriter: AgentDef<A18Input, A18Output> = {
  id: "A18",
  name: "LinkedIn Message Writer",
  promptVersion: "a18-v3",
  tier: "mid",
  input: A18Input,
  output: A18Output,
  budget: { maxOutputTokens: 2000, maxUserChars: 60_000 },
  system: (_i, engine) => {
    const l = linkedinLimits(engine);
    const rules = engine.linkedin_outreach?.rules.map((r) => r.text) ?? [];
    return `You write two short LinkedIn messages from a job seeker to one person at a company. The job seeker sends each one by hand. The note on the invitation is not yours to write: it is fixed wording added separately, and it says nothing about the company.

1. message: sent only after the person accepts the invitation. At most ${l.message} characters. Mention the assignment. A link to it is added by code on its own line after your message: refer to it (for example "the brief below") and never write a URL yourself.
2. follow_up: one follow-up, sent days later only if there is no reply. At most ${l.follow_up} characters. It adds one new useful point or closes politely.

Follow the template you are given. Rules:${rules.length ? `\n- ${rules.join("\n- ")}` : ""}
- Plain text only: no links, no emoji, no formatting. Plain, direct sentences. No flattery, no hype words, no em dashes.
- Never claim a result the candidate did not state. Use only numbers from the candidate's win or the cited claims.
- Name the company in the message.
- Do not add a signature; LinkedIn shows who the sender is.
- claim_ids_used: the ids of the cited claims your messages rely on.${engine.critic_rules.banned_phrases.length ? `\n- Never use: ${engine.critic_rules.banned_phrases.join("; ")}` : ""}`;
  },
  user: (i) =>
    [
      `From: ${i.sender_name}. To: ${i.contact.first_name}, ${i.contact.title} at ${i.company_name}.`,
      `Template:\n${i.template}`,
      `Problem: ${i.problem}\nAssignment (linked below the message): "${i.assignment_title}"\nCandidate's matching win: ${i.matching_win}`,
      quoted("cited_claims", JSON.stringify(i.claims)),
    ].join("\n\n"),
  check: (i, o, engine) => checkLinkedIn(i, o, engine),
};

// Things a piece of work can be called when someone says they made one.
const WORK = "(?:brief|write-?up|document|doc|deck|slides?|one[- ]pager|page|pager|assignment|teardown|audit|memo|report|case study|proposal|analysis|breakdown|review|plan|piece|video|loom)";
/**
 * Ways a note says that a piece of work exists or is on offer (D236). These are constructions, not bare words: a
 * company's own vocabulary ("funnel analysis", "audit-ready", "document workflows") is left alone, and so is the
 * sender's experience ("I wrote the launch messaging for..."). Since D237 the note is fixed wording, so this is run
 * over the engine's wording in tests, not over a model's draft.
 */
const ANNOUNCES_WORK: RegExp[] = [
  new RegExp(`\\bI(?:'ve| have)?(?: just| also)? (?:wrote|written|put together|drafted|prepared|made|built|created|did|recorded|have|got)(?: up)? (?:a|an|some|this|my)(?: [a-z-]+){0,2} ${WORK}\\b`, "i"),
  /\bI(?:'ve| have)? (?:wrote|written) up\b/i,
  new RegExp(`\\b(?:my|a|the|this|short|quick) ${WORK} (?:on|about|for|of)\\b`, "i"),
  /\b(?:send|share|show|forward)(?:ing)? (?:it|this|that|them|you)\b/i,
  /\bshare (?:it |this )?with you\b/i,
  /\bfor you to (?:read|see|review|look at|open)\b/i,
  /\b(?:attached|attachment|pdf|download|link below|linked below|see the link|link here)\b/i,
];

/** The words in a connection note that announce a piece of work, or null when it does not (D236). */
export function noteAnnouncesWork(note: string): string | null {
  for (const pattern of ANNOUNCES_WORK) {
    const m = note.match(pattern);
    if (m) return m[0];
  }
  return null;
}

/** Deterministic rules for the three messages: run before the LLM critic. */
export function checkLinkedIn(i: A18Input, o: A18Output, engine: EngineConfig): string[] {
  const e: string[] = [];
  const l = linkedinLimits(engine);
  const parts = [
    ["message", o.message, l.message],
    ["follow-up", o.follow_up, l.follow_up],
  ] as const;
  for (const [label, text, max] of parts) {
    const n = [...text.trim()].length;
    if (n > max) e.push(`${label} is ${n} characters; max ${max}`);
    e.push(...plainTextProblems(label, text));
  }
  const all = parts.map((p) => p[1]).join("\n");
  if (/—/.test(all)) e.push("remove em dashes");
  for (const p of engine.critic_rules.banned_phrases) if (all.toLowerCase().includes(p.toLowerCase())) e.push(`banned phrase: "${p}"`);
  const known = new Set(i.claims.map((c) => c.id));
  const unknown = o.claim_ids_used.filter((id) => !known.has(id));
  if (unknown.length) e.push(`uses claims that are not cited: ${unknown.join(", ")}`);
  if (!o.message.toLowerCase().includes(i.company_name.toLowerCase().split(" ")[0]!)) e.push("message does not mention the company");
  const invented = inventedNumbers(all, i);
  if (invented.length) e.push(`numbers not in the win or the cited claims: ${invented.join(", ")}`);
  return e;
}

export interface FinalLinkedIn {
  message: string;
  follow_up: string;
}

/** Adds the brief link (D158) to the message only, in code so it cannot be dropped or rewritten. No signature. */
export function finaliseLinkedIn(o: A18Output, briefUrl?: string | null): FinalLinkedIn {
  const message = o.message.trim();
  return { message: briefUrl ? `${message}\n\n${briefUrl}` : message, follow_up: o.follow_up.trim() };
}
