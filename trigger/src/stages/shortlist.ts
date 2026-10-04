// Stage 1: company selection (SPEC 4.1 stage 1, BUILD_PLAN 1.7). Orchestration only; agents stay pure.
import {
  A3CompanyScout,
  A4SignalAnalyst,
  A5FitScorer,
  profileSummary,
  runAgent,
  verifySignals,
  type AgentContext,
  type AgentResult,
} from "@app/agents";
import { band, domainOverlap, isBorderline, prefilterCompany, shortlist, signalStrength, weightedScore } from "@app/core";
import type { CanonicalCv, CompanyCandidate, CompiledFilters, FitBreakdown, VerifiedSignal } from "@app/schemas";

export interface ShortlistItem {
  company: CompanyCandidate;
  signals: VerifiedSignal[];
  fit: FitBreakdown;
  whyYou: string;
}

export interface ShortlistResult {
  picked: ShortlistItem[];
  rejected: { company: CompanyCandidate; rule: string; detail: string }[];
  droppedSignals: number;
  shadowMode: boolean;
  runs: AgentResult<unknown>[];
}

export async function runShortlist(
  actx: AgentContext,
  input: { cv: CanonicalCv; filters: CompiledFilters; excludeDomains: string[]; n: number; now: Date; concurrency?: number },
): Promise<ShortlistResult> {
  const runs: AgentResult<unknown>[] = [];
  const profile = profileSummary(input.cv, input.filters);
  const engine = actx.engine;

  const scout = await runAgent(A3CompanyScout, { filters: input.filters, profile, exclude_domains: input.excludeDomains, target_count: 40 }, actx);
  runs.push(scout);

  const seen = new Set(input.excludeDomains.map((d) => d.toLowerCase()));
  const candidates = scout.output.companies.filter((c) => {
    const d = c.domain.toLowerCase();
    if (seen.has(d)) return false;
    seen.add(d);
    return true;
  });

  const rejected: ShortlistResult["rejected"] = [];
  const passed = candidates.filter((c) => {
    const r = prefilterCompany(c, input.filters);
    if (r.decision === "reject") rejected.push({ company: c, rule: r.rule, detail: r.detail });
    return r.decision === "pass";
  });

  let droppedSignals = 0;
  const scored = await mapLimit(passed, input.concurrency ?? 5, async (company) => {
    const a4 = await runAgent(A4SignalAnalyst, { company, as_of: input.now.toISOString().slice(0, 10) }, actx);
    runs.push(a4);
    const { kept, dropped } = verifySignals(a4.output.signals, engine, input.now);
    droppedSignals += dropped.length;

    const codeScores = [
      { id: "hiring_signal_strength", score: signalStrength(kept, engine, input.now), reason: `${kept.length} sourced signals` },
      { id: "domain_overlap", score: domainOverlap(company.industry, input.cv.industries, input.filters.target_lanes.concat(input.cv.industries)), reason: `industry ${company.industry}` },
    ];
    const t = engine.selection_rubric.thresholds;
    let a5 = await runAgent(A5FitScorer, { company, signals: kept, profile }, actx);
    runs.push(a5);
    let fit = combine(a5.output.scores, codeScores, input.filters.criteria_weights, engine, t, false);
    if (isBorderline(fit.fit_score, t, engine.selection_rubric.escalation_band)) {
      a5 = await runAgent({ ...A5FitScorer, tier: "mid" }, { company, signals: kept, profile }, actx);
      runs.push(a5);
      fit = combine(a5.output.scores, codeScores, input.filters.criteria_weights, engine, t, true);
    }
    return { item: { company, signals: kept, fit, whyYou: a5.output.why_you }, fit };
  });

  const { picked, shadowMode } = shortlist(scored, engine, input.n);
  return { picked: picked.map((p) => p.item), rejected, droppedSignals, shadowMode, runs };
}

function combine(
  llmScores: { criterion_id: string; score: number; reason: string }[],
  codeScores: { id: string; score: number; reason: string }[],
  weights: Record<string, number>,
  engine: AgentContext["engine"],
  t: { approve: number; review: number },
  escalated: boolean,
): FitBreakdown {
  const criteria = engine.selection_rubric.criteria.map((c) => {
    const s =
      c.judge === "llm"
        ? llmScores.find((x) => x.criterion_id === c.id)
        : (() => {
            const x = codeScores.find((y) => y.id === c.id);
            return x ? { criterion_id: x.id, score: x.score, reason: x.reason } : undefined;
          })();
    return { id: c.id, score: s?.score ?? 0, weight: weights[c.id] ?? c.weight, judge: c.judge, reason: s?.reason ?? "not scored" };
  });
  const fit_score = weightedScore(criteria.map((c) => ({ id: c.id, score: c.score })), Object.fromEntries(criteria.map((c) => [c.id, c.weight])));
  return { criteria, fit_score, escalated, band: band(fit_score, t) };
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  });
  await Promise.all(workers);
  return out;
}
