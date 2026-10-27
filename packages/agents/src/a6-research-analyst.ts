// A6 Research Analyst (SPEC 9.2): cited brief. Mid tier, web search (max 8 per company, SPEC 13).
import { z } from "zod";
import { Brief, BriefSectionId, CompanyCandidate, CompanyTier, RawClaim, Verdict, type Claim } from "@app/schemas";
import type { AgentDef } from "./framework";

export const A6Input = z.object({ company: CompanyCandidate, as_of: z.string(), function: z.string() });
export type A6Input = z.infer<typeof A6Input>;

export const A6Output = z.object({
  company_tier: CompanyTier,
  verdict: Verdict,
  verdict_summary: z.string(),
  sections: z.array(z.object({ section: BriefSectionId, claims: z.array(RawClaim) })),
});
export type A6Output = z.infer<typeof A6Output>;

export const MIN_CLAIMS_FOR_FULL_BRIEF = 6;
export const BRIEF_TTL_DAYS = 14; // SPEC 4.2, BUILD_PLAN 1.8

export const A6ResearchAnalyst: AgentDef<A6Input, A6Output> = {
  id: "A6",
  name: "Research Analyst",
  promptVersion: "a6-v1",
  tier: "mid",
  input: A6Input,
  output: A6Output,
  // D183: 20 searches; the research playbook asks for about 10 source types and dynamic filtering spends several per batch.
  budget: { maxOutputTokens: 16_000, maxUserChars: 4000, maxSearches: 20 },
  system: (i, engine) => `You research one company for a ${i.function} job seeker and return a short brief made only of sourced claims.

Rules:
- ${engine.research_rules.map((r) => r.text).join("\n- ")}
- Each claim: one fact, the exact URL you read it on, and the date of the event or publication (YYYY-MM-DD).
- A claim without a URL and a date will be deleted. Do not pad. Five sourced claims beat twenty vague ones.
- Sections: overview, product, customers_market, recent_moves, product_signals (complaints, reviews, onboarding friction,
  pricing changes, changelog themes), hiring, risks.
- company_tier, first match wins: ${engine.company_tiers.map((t) => `${t.id} (${t.description})`).join("; ")}.
- verdict: worth_it, maybe, not_worth_it or unverified. When in doubt, unverified. verdict_summary: 2 to 4 plain sentences.`,
  user: (i) => `Company: ${i.company.name} (${i.company.domain}). Known: ${i.company.description}. Today: ${i.as_of}.`,
};

/** Drops claims without a usable URL and date, assigns stable claim ids, flags thin briefs. */
export function finaliseBrief(raw: A6Output, domain: string, now: Date): Brief {
  const claims: Claim[] = [];
  let dropped = 0;
  for (const s of raw.sections) {
    for (const c of s.claims) {
      const ok =
        c.source_url && /^https?:\/\/\S+\.\S+/.test(c.source_url) && c.observed_at && !Number.isNaN(Date.parse(c.observed_at)) &&
        Date.parse(c.observed_at) <= now.getTime() + 86_400_000;
      if (!ok) {
        dropped++;
        continue;
      }
      claims.push({
        id: `c${claims.length + 1}`,
        section: s.section,
        text: c.text,
        source_url: c.source_url!,
        observed_at: new Date(c.observed_at!).toISOString().slice(0, 10),
        source_title: c.source_title,
      });
    }
  }
  const limited = claims.length < MIN_CLAIMS_FOR_FULL_BRIEF;
  return Brief.parse({
    company_domain: domain,
    company_tier: raw.company_tier,
    verdict: claims.length === 0 ? "unverified" : raw.verdict,
    verdict_summary: raw.verdict_summary,
    claims,
    limited_sources: limited,
    dropped_claims: dropped,
    generated_at: now.toISOString(),
  });
}

export function isBriefFresh(refreshedAt: string | null, now: Date, ttlDays = BRIEF_TTL_DAYS): boolean {
  if (!refreshedAt) return false;
  return now.getTime() - Date.parse(refreshedAt) < ttlDays * 86_400_000;
}
