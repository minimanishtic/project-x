// A12 Outreach Writer (SPEC 9.2): email + 2 follow-ups per contact. Mid tier. Signature added by code. No opt-out line (D154).
import { z } from "zod";
import { extractNumbers } from "@app/core";
import { Claim, type EngineConfig } from "@app/schemas";
import { quoted, type AgentDef } from "./framework";


export const A12Input = z.object({
  sender_name: z.string(),
  company_name: z.string(),
  contact: z.object({ first_name: z.string(), title: z.string() }),
  angle: z.object({ id: z.string(), description: z.string(), template: z.string() }),
  problem: z.string(),
  assignment_title: z.string(),
  claims: z.array(Claim),
  matching_win: z.string(),
  /** D158: link to the brief, added by code on its own line after the first email. */
  brief_url: z.string().url().nullable().optional(),
});
export type A12Input = z.infer<typeof A12Input>;

export const A12Output = z.object({
  subject: z.string().max(90),
  body: z.string(),
  follow_up_1: z.string(),
  follow_up_2: z.string(),
  claim_ids_used: z.array(z.string()).min(1),
});
export type A12Output = z.infer<typeof A12Output>;

export const A12OutreachWriter: AgentDef<A12Input, A12Output> = {
  id: "A12",
  name: "Outreach Writer",
  promptVersion: "a12-v3",
  tier: "mid",
  input: A12Input,
  output: A12Output,
  budget: { maxOutputTokens: 3000, maxUserChars: 60_000 },
  system: (_i, engine) => `You write a short first email from a job seeker to one person at a company, plus two follow-ups.

Follow the angle and template you are given. Rules:
- ${engine.critic_rules.rules.map((r) => r.text).join("\n- ")}
- First email at most ${engine.critic_rules.max_words_email} words; each follow-up at most ${engine.critic_rules.max_words_follow_up} words.
- Mention the assignment. A link to it is added by code on its own line after your first email: refer to it (for example "the brief below") and never write a URL yourself. Ask for one small thing, as the rules above say.
- Plain, direct sentences. No flattery, no hype words, no em dashes. Never claim a result the candidate did not state.
- Do not add a signature; it is added for you.
- Follow-up 1 adds one new useful point. Follow-up 2 is a brief, polite close.
- claim_ids_used: the ids of the cited claims your email relies on.${engine.critic_rules.banned_phrases.length ? `\n- Never use: ${engine.critic_rules.banned_phrases.join("; ")}` : ""}`,
  user: (i) =>
    [
      `From: ${i.sender_name}. To: ${i.contact.first_name}, ${i.contact.title} at ${i.company_name}.`,
      `Angle ${i.angle.id}: ${i.angle.description}\nTemplate:\n${i.angle.template}`,
      `Problem: ${i.problem}\nAssignment (linked below the first email): "${i.assignment_title}"\nCandidate's matching win: ${i.matching_win}`,
      quoted("cited_claims", JSON.stringify(i.claims)),
    ].join("\n\n"),
  check: (i, o, engine) => checkOutreach(i, o, engine),
};

export function words(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

/** Deterministic critic rules (SPEC 9.3 "generic output"): run before the LLM critic. */
export function checkOutreach(i: A12Input, o: A12Output, engine: EngineConfig): string[] {
  const e: string[] = [];
  const r = engine.critic_rules;
  if (words(o.body) > r.max_words_email) e.push(`first email is ${words(o.body)} words; max ${r.max_words_email}`);
  for (const [k, v] of [["follow_up_1", o.follow_up_1], ["follow_up_2", o.follow_up_2]] as const) {
    if (words(v) > r.max_words_follow_up) e.push(`${k} is ${words(v)} words; max ${r.max_words_follow_up}`);
  }
  const all = [o.subject, o.body, o.follow_up_1, o.follow_up_2].join("\n");
  if (/—/.test(all)) e.push("remove em dashes");
  for (const p of r.banned_phrases) if (all.toLowerCase().includes(p.toLowerCase())) e.push(`banned phrase: "${p}"`);
  if (r.subject_words) {
    const n = words(o.subject);
    if (n < r.subject_words.min || n > r.subject_words.max) e.push(`subject is ${n} words; use ${r.subject_words.min} to ${r.subject_words.max}`);
  }
  // Digits inside the company's own name (6sense, G2, 1Password) are not numbers (D181).
  if (r.subject_no_numbers && /\d/.test(o.subject.split(i.company_name).join(""))) e.push("no numbers in the subject line");
  if (r.plain_text) {
    for (const [k, v] of [["subject", o.subject], ["first email", o.body], ["follow_up_1", o.follow_up_1], ["follow_up_2", o.follow_up_2]] as const) {
      e.push(...plainTextProblems(k, v));
    }
  }
  const known = new Set(i.claims.map((c) => c.id));
  const unknown = o.claim_ids_used.filter((id) => !known.has(id));
  if (unknown.length) e.push(`uses claims that are not cited: ${unknown.join(", ")}`);
  if (!o.body.toLowerCase().includes(i.company_name.toLowerCase().split(" ")[0]!)) e.push("first email does not mention the company");
  const invented = inventedNumbers(all, i);
  if (invented.length) e.push(`numbers not in the win or the cited claims: ${invented.join(", ")}`);
  return e;
}

/** Numbers in a draft that are in neither the candidate's win nor the cited claims. Shared with the LinkedIn writer (A18). */
export function inventedNumbers(text: string, i: { matching_win: string; claims: Claim[] }): string[] {
  const allowedNumbers = new Set([...extractNumbers(i.matching_win), ...i.claims.flatMap((c) => extractNumbers(c.text))]);
  // Meeting lengths ("a 20 minute call") are an ask, not a claim; everything else must come from the win or claims.
  const claimsText = text.replace(/\b\d{1,2}[\s-]?(?:minutes?|mins?)\b/gi, "");
  return extractNumbers(claimsText).filter((n) => !allowedNumbers.has(n));
}

/** Plain-text problems in one drafted message (links, HTML, Markdown links or images, emoji), each prefixed with its label. */
export function plainTextProblems(label: string, text: string): string[] {
  const e: string[] = [];
  if (/https?:\/\/|www\./i.test(text)) e.push(`${label}: no links (the brief link is added by code)`);
  if (/<\/?[a-z][^>]*>/i.test(text)) e.push(`${label}: plain text only, no HTML`);
  if (/!?\[[^\]]*\]\([^)]*\)/.test(text)) e.push(`${label}: plain text only, no Markdown links or images`);
  if (/\p{Extended_Pictographic}/u.test(text)) e.push(`${label}: no emoji`);
  return e;
}

export interface FinalEmails {
  subject: string;
  initial: string;
  follow_up_1: string;
  follow_up_2: string;
}

/** Adds the brief link (first email only, D158) and the signature in code so neither can be dropped. */
export function finaliseEmails(o: A12Output, senderName: string, briefUrl?: string | null): FinalEmails {
  const sign = (body: string) => `${body.trim()}\n\n${senderName}`;
  const initial = briefUrl ? `${o.body.trim()}\n\n${briefUrl}` : o.body;
  return { subject: o.subject, initial: sign(initial), follow_up_1: sign(o.follow_up_1), follow_up_2: sign(o.follow_up_2) };
}

/** SPEC 4.2: a draft whose cited signal is older than 30 days at send time is flagged for refresh. */
export function staleClaims(claims: Claim[], usedIds: string[], now: Date, maxAgeDays = 30): string[] {
  return claims.filter((c) => usedIds.includes(c.id) && now.getTime() - Date.parse(c.observed_at) > maxAgeDays * 86_400_000).map((c) => c.id);
}
