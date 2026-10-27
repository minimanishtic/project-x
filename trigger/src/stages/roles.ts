// Stage 4: roles at an approved company (SPEC 4.1, D14). ATS feed first, then careers page, then Apify.
import { A9RoleMatcher, profileSummary, runAgent, type AgentContext, type AgentResult } from "@app/agents";
import { BudgetExceededError } from "@app/core";
import { band, isBorderline, prefilterRole, titlePhrase, weightedScore } from "@app/core";
import { detectAts, type ApifyJobs, type AtsFeeds, type AtsProvider, type CareersPage, type JobPosting } from "@app/integrations/jobs";
import type { CallContext } from "@app/integrations/base";
import type { CanonicalCv, CompiledFilters, EngineConfig, FitBreakdown, Preferences } from "@app/schemas";

export interface RoleSources {
  ats: AtsFeeds;
  careers: CareersPage;
  apify: ApifyJobs;
}

export interface CompanyRef {
  name: string;
  domain: string;
  careers_url: string | null;
  ats_provider: AtsProvider | "other" | "unknown";
  ats_slug: string | null;
  markets: ("US" | "IN")[];
}

export interface FoundRoles {
  jobs: JobPosting[];
  via: "ats" | "careers_page" | "apify" | "none";
  detected: { provider: AtsProvider; slug: string } | null;
  /** Paid job-board searches attempted (Apify runs), for the cost count. */
  paidSearches: number;
}

/** Q16: the title phrases for the user's lanes from the engine; a lane without an entry matches its own name. */
export function laneWords(lanes: string[], words: Record<string, string[]>): string[] {
  return [...new Set(lanes.flatMap((l) => (words[l]?.length ? words[l]! : [l.replace(/_/g, " ")])))];
}

/** Title relevance before any LLM spend: one of the lane phrases in the title, as whole words (Q16). */
export function relevantTitle(title: string, words: string[]): boolean {
  return titlePhrase(title, words) !== null;
}

/** `words`: the lane title phrases (laneWords). The first one is the job-board query. */
export async function findRoles(src: RoleSources, company: CompanyRef, words: string[], ctx: CallContext): Promise<FoundRoles> {
  let detected: FoundRoles["detected"] =
    company.ats_slug && (company.ats_provider === "greenhouse" || company.ats_provider === "lever" || company.ats_provider === "ashby")
      ? { provider: company.ats_provider, slug: company.ats_slug }
      : null;
  let pageJobs: JobPosting[] = [];
  if (!detected && company.careers_url) {
    try {
      const page = await src.careers.read(company.careers_url, company.name, ctx);
      detected = detectAts(company.careers_url, page.html);
      pageJobs = page.jobs;
    } catch {
      /* careers page unreachable: fall through to Apify */
    }
  }
  if (detected) {
    const jobs = await src.ats.jobs(detected.provider, detected.slug, company.name, ctx);
    if (jobs.some((j) => relevantTitle(j.title, words))) return { jobs, via: "ats", detected, paidSearches: 0 };
    if (jobs.length) return { jobs, via: "ats", detected, paidSearches: 0 };
  }
  if (pageJobs.some((j) => relevantTitle(j.title, words))) return { jobs: pageJobs, via: "careers_page", detected, paidSearches: 0 };

  const fallback: JobPosting[] = [];
  let paidSearches = 0;
  const query = `"${company.name}" ${words[0] ?? ""}`.trim();
  for (const country of company.markets.length ? company.markets : (["US"] as const)) {
    const boards = country === "IN" ? (["apify_naukri", "apify_google_jobs"] as const) : (["apify_indeed", "apify_google_jobs"] as const);
    for (const b of boards) {
      paidSearches++;
      try {
        fallback.push(...(await src.apify.search(b, { query, country, maxItems: 20, company: company.name }, ctx)));
      } catch {
        /* one board failing does not stop the others */
      }
    }
  }
  // Aggregator results can belong to other companies; keep this company's postings only.
  const mine = fallback.filter((j) => j.company.toLowerCase().includes(company.name.toLowerCase().split(" ")[0]!));
  return { jobs: mine, via: mine.length ? "apify" : "none", detected, paidSearches };
}

/** D164: Gate 2 role label from the shortlist, before any brief is written. No AI calls. */
export interface RoleCheck {
  status: "open" | "none";
  /** Up to 3 open postings that matched the user's focus and passed the hard filters. */
  postings: { title: string; url: string }[];
  via: FoundRoles["via"];
  detected: FoundRoles["detected"];
  paidSearches: number;
}

export async function checkOpenRoles(src: RoleSources, company: CompanyRef, filters: CompiledFilters, engine: EngineConfig, ctx: CallContext): Promise<RoleCheck> {
  const words = laneWords(filters.target_lanes, engine.prefilter.lane_title_words);
  const found = await findRoles(src, company, words, ctx);
  const open = found.jobs.filter(
    (j) => relevantTitle(j.title, words) && prefilterRole({ title: j.title, company: j.company, location: j.location, description: j.description }, filters, engine).decision === "pass",
  );
  return { status: open.length ? "open" : "none", postings: open.slice(0, 3).map((j) => ({ title: j.title, url: j.url })), via: found.via, detected: found.detected, paidSearches: found.paidSearches };
}

export interface MatchedRole {
  job: JobPosting;
  fit: FitBreakdown;
  dealBreakers: string[];
  summary: string;
}

export async function matchRoles(
  actx: AgentContext,
  input: { jobs: JobPosting[]; cv: CanonicalCv; filters: CompiledFilters; preferences: Preferences; maxScored: number; keep: number },
): Promise<{ matched: MatchedRole[]; rejected: { job: JobPosting; rule: string }[]; runs: AgentResult<unknown>[] }> {
  const engine = actx.engine;
  const runs: AgentResult<unknown>[] = [];
  const rejected: { job: JobPosting; rule: string }[] = [];
  const passed = input.jobs.filter((j) => {
    const r = prefilterRole({ title: j.title, company: j.company, location: j.location, description: j.description }, input.filters, engine);
    if (r.decision === "reject") rejected.push({ job: j, rule: r.rule });
    return r.decision === "pass";
  });
  // Q54: only postings in the user's focus are scored; no fallback to other roles (it could offer Product Manager roles).
  const words = laneWords(input.filters.target_lanes, engine.prefilter.lane_title_words);
  const toScore = passed.filter((j) => relevantTitle(j.title, words)).slice(0, input.maxScored);

  const profile = profileSummary(input.cv, input.filters);
  const keywords = [...new Set(input.cv.roles.flatMap((r) => r.bullets.flatMap((b) => b.ats_keywords)).concat(input.cv.skills))];
  const preferences = {
    seniority_levels: input.filters.seniority_levels,
    allow_c_level: input.filters.allow_c_level,
    preferred_locations: input.preferences.locations.preferred,
    relocation_ok: input.preferences.locations.relocation_ok,
    excluded_onsite: input.preferences.locations.excluded_onsite,
    remote: input.preferences.remote,
  };
  const weights = Object.fromEntries(engine.role_rubric.criteria.map((c) => [c.id, c.weight]));
  const t = engine.role_rubric.thresholds;
  const matched: MatchedRole[] = [];
  for (const job of toScore) {
    const roleInput = { role: { title: job.title, company: job.company, location: job.location, remote: job.remote, description: job.description }, profile, preferences, cv_keywords: keywords };
    // D181: one role that cannot be scored is skipped and recorded; spending caps still stop the whole run.
    try {
      let r = await runAgent(A9RoleMatcher, roleInput, actx);
      runs.push(r);
      let score = weightedScore(r.output.scores.map((s) => ({ id: s.criterion_id, score: s.score })), weights);
      let escalated = false;
      if (isBorderline(score, t, engine.role_rubric.escalation_band)) {
        r = await runAgent({ ...A9RoleMatcher, tier: "mid" }, roleInput, actx);
        runs.push(r);
        score = weightedScore(r.output.scores.map((s) => ({ id: s.criterion_id, score: s.score })), weights);
        escalated = true;
      }
      matched.push({
        job,
        fit: {
          criteria: r.output.scores.map((s) => ({ id: s.criterion_id, score: s.score, weight: weights[s.criterion_id] ?? 0, judge: "llm" as const, reason: s.reason })),
          fit_score: score,
          escalated,
          band: band(score, t),
        },
        dealBreakers: r.output.deal_breakers,
        summary: r.output.summary,
      });
    } catch (e) {
      if (e instanceof BudgetExceededError) throw e;
      rejected.push({ job, rule: `scoring_failed: ${e instanceof Error ? e.message.slice(0, 200) : String(e)}` });
    }
  }
  matched.sort((a, b) => b.fit.fit_score - a.fit.fit_score);
  return { matched: matched.filter((m) => m.fit.band !== "below").slice(0, input.keep), rejected, runs };
}
