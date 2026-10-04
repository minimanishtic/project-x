// A7 Problem Finder (SPEC 9.2): 3 problem statements per the engine playbook, each tied to a past win. Mid tier.
import { z } from "zod";
import { Brief, ProblemCandidate } from "@app/schemas";
import { quoted, type AgentDef } from "./framework";
import type { ProfileSummary } from "./profile-summary";

export const A7Input = z.object({ brief: Brief, profile: z.custom<ProfileSummary>() });
export type A7Input = z.infer<typeof A7Input>;
export const A7Output = z.object({ problems: z.array(ProblemCandidate) });
export type A7Output = z.infer<typeof A7Output>;

export const A7ProblemFinder: AgentDef<A7Input, A7Output> = {
  id: "A7",
  name: "Problem Finder",
  promptVersion: "a7-v1",
  tier: "mid",
  input: A7Input,
  output: A7Output,
  budget: { maxOutputTokens: 3000, maxUserChars: 20_000 },
  system: (_i, engine) => `You find exactly 3 product problems this company visibly has, where the candidate has solved something similar.

Where to look (the brief's claims come from these sources): ${engine.problem_playbook.sources.join(", ")}.
A problem is credible only if: ${engine.problem_playbook.credible_if.join("; ")}.
${engine.problem_playbook.guidance.map((g) => `- ${g.text}`).join("\n")}
For each problem: a plain one-sentence statement, the ids of at least 2 brief claims from different sources that show it,
the id of the candidate's matching win, and one line on why the evidence is credible.
Use only claim ids and win ids given to you. Never state a problem the claims do not show.`,
  user: (i) => [`Candidate wins: ${JSON.stringify(i.profile.top_wins)}`, quoted("brief_claims", JSON.stringify(i.brief.claims))].join("\n\n"),
  check: (i, o) => checkProblems(i, o),
};

export function checkProblems(i: A7Input, o: A7Output): string[] {
  const errors: string[] = [];
  if (o.problems.length !== 3) errors.push(`return exactly 3 problems, got ${o.problems.length}`);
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
