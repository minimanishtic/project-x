// A8 Assignment Writer (SPEC 9.2): one-page proof of work from a template. Top tier, never falls back down (SPEC 11.5).
import { z } from "zod";
import { extractNumbers } from "@app/core";
import { AssignmentBody, AssignmentSlots, Brief, ProblemCandidate, type EngineConfig } from "@app/schemas";
import { quoted, type AgentDef } from "./framework";

export const ASSIGNMENT_MAX_WORDS = 450; // one page

export const A8Input = z.object({
  company_name: z.string(),
  template_id: z.string(),
  template: z.string(),
  problem: ProblemCandidate,
  brief: Brief,
  matching_win: z.object({ id: z.string(), text: z.string() }),
});
export type A8Input = z.infer<typeof A8Input>;
export const A8Output = z.object({ slots: AssignmentSlots, citation_claim_ids: z.array(z.string()).min(1) });
export type A8Output = z.infer<typeof A8Output>;

export const A8AssignmentWriter: AgentDef<A8Input, A8Output> = {
  id: "A8",
  name: "Assignment Writer",
  promptVersion: "a8-v1",
  tier: "top",
  effort: "high",
  input: A8Input,
  output: A8Output,
  budget: { maxOutputTokens: 6000, maxUserChars: 20_000 },
  system: () => `You write a one-page piece of work a candidate sends to a company: a specific problem they have and what the
candidate would do about it. Fill the template slots. Plain, direct sentences. No hype words. No em dashes.

Rules:
- problem_statement and why_it_matters use only facts from the cited claims.
- Three moves, most important first, each concrete enough to start next week.
- matching_win describes the candidate's past win using only facts in that win's text. Never change or add a number.
- opening_question is one genuine question for the reader about the problem.
- Whole page under ${ASSIGNMENT_MAX_WORDS} words. List the claim ids you relied on in citation_claim_ids.`,
  user: (i) =>
    [
      `Company: ${i.company_name}. Template (${i.template_id}):\n${i.template}`,
      `Problem: ${JSON.stringify(i.problem)}`,
      `Candidate win (${i.matching_win.id}): ${i.matching_win.text}`,
      quoted("brief_claims", JSON.stringify(i.brief.claims)),
    ].join("\n\n"),
  check: (i, o) => checkAssignment(i, o),
};

export function checkAssignment(i: A8Input, o: A8Output): string[] {
  const errors: string[] = [];
  const known = new Set(i.brief.claims.map((c) => c.id));
  const unknown = o.citation_claim_ids.filter((id) => !known.has(id));
  if (unknown.length) errors.push(`cites claims that are not in the brief: ${unknown.join(", ")}`);
  const winNumbers = new Set(extractNumbers(i.matching_win.text));
  const invented = extractNumbers(o.slots.matching_win).filter((n) => !winNumbers.has(n));
  if (invented.length) errors.push(`matching_win adds numbers not in the win: ${invented.join(", ")}`);
  const words = countWords(Object.values(o.slots).join(" "));
  if (words > ASSIGNMENT_MAX_WORDS) errors.push(`${words} words; keep it under ${ASSIGNMENT_MAX_WORDS}`);
  if (/—/.test(Object.values(o.slots).join(" "))) errors.push("remove em dashes");
  return errors;
}

export function buildAssignment(i: A8Input, o: A8Output): AssignmentBody {
  const cited = i.brief.claims.filter((c) => o.citation_claim_ids.includes(c.id));
  const citations = cited.map((c) => ({ claim_id: c.id, source_url: c.source_url, observed_at: c.observed_at, text: c.text }));
  const slots: Record<string, string> = {
    ...o.slots,
    citations: citations.map((c) => `[${c.claim_id}] ${c.source_url} (${c.observed_at})`).join("; "),
  };
  const markdown = i.template
    .replace(/<!--[\s\S]*?-->\n?/g, "")
    .replace(/\{\{(\w+)\}\}/g, (_m, k: string) => slots[k] ?? "")
    .trim();
  return AssignmentBody.parse({ template_id: i.template_id, slots: o.slots, citations, markdown, word_count: countWords(markdown) });
}

export function pickTemplate(engine: EngineConfig, index: number): EngineConfig["assignment_templates"][number] {
  return engine.assignment_templates[index % engine.assignment_templates.length]!;
}

function countWords(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}
