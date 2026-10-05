// A7 Problem Finder (SPEC 9.2): 3 problem statements per the engine playbook, each tied to a past win. Mid tier.
import { z } from "zod";
import { Brief, ProblemCandidate } from "@app/schemas";
import { quoted, type AgentDef } from "./framework";
import type { ProfileSummary } from "./profile-summary";

export const A7Input = z.object({ brief: Brief, profile: z.custom<ProfileSummary>() });
export type A7Input = z.infer<typeof A7Input>;
/**
 * 1 to 3 problems. With thin public evidence the agent returns none and says so (insufficient_public_evidence) instead
 * of inventing one; the pipeline then skips the assignment for that company and offers a replacement.
 */
export const A7Output = z.object({
  problems: z.array(ProblemCandidate).max(3),
  insufficient_public_evidence: z.boolean(),
  missing_evidence: z.string().max(300).nullable(),
});
export type A7Output = z.infer<typeof A7Output>;

export const A7ProblemFinder: AgentDef<A7Input, A7Output> = {
  id: "A7",
  name: "Problem Finder",
  promptVersion: "a7-v2",
  tier: "mid",
  input: A7Input,
  output: A7Output,
  budget: { maxOutputTokens: 3000, maxUserChars: 20_000 },
  system: (_i, engine) => `You find 1 to 3 problems this company visibly has, where the candidate has solved something similar. Fewer, well-evidenced problems beat three weak ones.

Where to look (the brief's claims come from these sources): ${engine.problem_playbook.sources.join(", ")}.
A problem is credible only if: ${engine.problem_playbook.credible_if.join("; ")}.
${engine.problem_playbook.guidance.map((g) => `- ${g.text}`).join("\n")}
For each problem: a plain one-sentence statement, the ids of at least 2 brief claims from different sources that show it,
the id of the candidate's matching win, and one line on why the evidence is credible.
Use only claim ids and win ids given to you. Never state a problem the claims do not show.
If the claims do not credibly show any problem, return no problems, set insufficient_public_evidence to true, and say in
missing_evidence what public evidence would be needed. Otherwise set insufficient_public_evidence to false and missing_evidence to null.`,
  user: (i) => [`Candidate wins: ${JSON.stringify(i.profile.top_wins)}`, quoted("brief_claims", JSON.stringify(i.brief.claims))].join("\n\n"),
  check: (i, o) => checkProblems(i, o),
};

export function checkProblems(i: A7Input, o: A7Output): string[] {
  const errors: string[] = [];
  if (o.insufficient_public_evidence) {
    if (o.problems.length) errors.push("insufficient_public_evidence must come with no problems");
    if (!o.missing_evidence?.trim()) errors.push("say what evidence is missing");
    return errors;
  }
  if (o.problems.length < 1 || o.problems.length > 3) errors.push(`return 1 to 3 problems, or set insufficient_public_evidence; got ${o.problems.length}`);
  const claims = new Map(i.brief.claims.map((c) => [c.id, c]));
  const wins = new Set(i.profile.top_wins.map((w) => w.id));
  o.problems.forEach((p, n) => {
    const unknown = p.evidence_claim_ids.filter((id) => !claims.has(id));
    if (unknown.length) errors.push(`problem ${n + 1} cites unknown claims ${unknown.join(", ")}`);
    const urls = new Set(p.evidence_claim_ids.map((id) => claims.get(id)?.source_url).filter(Boolean));
    if (urls.size < 2) errors.push(`problem ${n + 1} needs at least 2 claims from different sources`);
    if (!wins.has(p.matching_win_id)) errors.push(`problem ${n + 1} matching_win_id ${p.matching_win_id} is not one of the candidate's wins`);
  });
  return errors;
}
