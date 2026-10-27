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
import { BudgetExceededError } from "@app/core";
import { band, domainOverlap, isBorderline, prefilterCompany, shortlist, signalStrength, weightedScore } from "@app/core";
import type { A4Output } from "@app/agents";
import type { HiringLead } from "./discovery";
import type { CanonicalCv, CompanyCandidate, CompiledFilters, FitBreakdown, VerifiedSignal } from "@app/schemas";

export interface ShortlistItem {
  company: CompanyCandidate;
  signals: VerifiedSignal[];
  fit: FitBreakdown;
  whyYou: string;
}

/** Per-candidate audit trail (live runs and tests): free-data rank, signals, rank after signals. */
export interface CandidateLog {
  company: CompanyCandidate;
  /** Set when this company's signal search or fit score failed; the company is skipped, the shortlist goes on (D181). */
  error?: string;
  /** Position in the scout's list (1-based). */
  scoutOrder: number;
  prefilter: { decision: "pass" | "reject"; rule?: string; detail?: string };
  /** Rank among passing candidates using free data only (domain overlap, then scout order). Null when rejected. */
  freeRank: number | null;
  freeScore: number | null;
  /** False when outside signalsTopN (no signal search, no fit score). */
  signalsChecked: boolean;
  /** Step name used for this company's signal search, to join with per-step cost and search logs. */
  signalStep: string | null;
  fromCache: boolean;
  signalsKept: VerifiedSignal[];
  signalsDropped: { signal: unknown; why: string }[];
  fit: FitBreakdown | null;
  /** Rank by fit after signals, among scored candidates. */
  rankAfterSignals: number | null;
  picked: boolean;
}

/** Cache of A4 output per company domain (search_cache). Off unless one is passed in. */
export interface SignalCache {
  get(domain: string): Promise<A4Output | null>;
  set(domain: string, output: A4Output): Promise<void>;
}

/** Thrown when discovery ran no web search: a shortlist from model memory is not allowed (Test 1 finding). */
export class DiscoveryNoSearchError extends Error {
  constructor() {
    super("Company discovery (A3) ran 0 web searches; refusing to build a shortlist from model memory.");
    this.name = "DiscoveryNoSearchError";
  }
}

export interface ShortlistOptions {
  /** Companies seen hiring on live job boards, verified by A3 (stages/discovery.ts). */
  hiringLeads?: HiringLead[];
  /** Fail loudly when A3 ran 0 web searches. On for live runs; off for the offline demo model and tests. */
  requireDiscoverySearch?: boolean;
  /** Run signal search only for the top N candidates by free-data rank. Default: all. */
  signalsTopN?: number;
  /** Web searches per company for signals. Default: the A4 agent budget (8). */
  maxSearchesPerCompany?: number;
  signalCache?: SignalCache;
}

export interface ShortlistResult {
  candidates: CandidateLog[];
  picked: ShortlistItem[];
  rejected: { company: CompanyCandidate; rule: string; detail: string }[];
  droppedSignals: number;
  shadowMode: boolean;
  runs: AgentResult<unknown>[];
}

export async function runShortlist(
  actx: AgentContext,
  input: { cv: CanonicalCv; filters: CompiledFilters; excludeDomains: string[]; n: number; now: Date; concurrency?: number },
  opts: ShortlistOptions = {},
): Promise<ShortlistResult> {
  const runs: AgentResult<unknown>[] = [];
  const profile = profileSummary(input.cv, input.filters);
  const engine = actx.engine;

  const scout = await runAgent(A3CompanyScout, { filters: input.filters, profile, exclude_domains: input.excludeDomains, target_count: 40, hiring_leads: opts.hiringLeads ?? [] }, actx);
  runs.push(scout);
  if (opts.requireDiscoverySearch && scout.webSearches === 0) throw new DiscoveryNoSearchError();

  const seen = new Set(input.excludeDomains.map((d) => d.toLowerCase()));
  const candidates = scout.output.companies.filter((c) => {
    const d = c.domain.toLowerCase();
    if (seen.has(d)) return false;
    seen.add(d);
    return true;
  });

  const rejected: ShortlistResult["rejected"] = [];
  const logs = new Map<string, CandidateLog>();
  candidates.forEach((c, i) => {
    const r = prefilterCompany(c, input.filters);
    if (r.decision === "reject") rejected.push({ company: c, rule: r.rule, detail: r.detail });
    logs.set(c.domain, {
      company: c, scoutOrder: i + 1, prefilter: r.decision === "reject" ? { decision: "reject", rule: r.rule, detail: r.detail } : { decision: "pass" },
      freeRank: null, freeScore: null, signalsChecked: false, signalStep: null, fromCache: false, signalsKept: [], signalsDropped: [], fit: null, rankAfterSignals: null, picked: false,
    });
  });
  const lanes = input.filters.target_lanes.concat(input.cv.industries);
  // Free-data rank: no paid calls. Domain overlap (code criterion), then the scout's own order.
  const passed = candidates
    .filter((c) => logs.get(c.domain)!.prefilter.decision === "pass")
    .map((c) => ({ c, free: domainOverlap(c.industry, input.cv.industries, lanes), order: logs.get(c.domain)!.scoutOrder }))
    .sort((a, b) => b.free - a.free || a.order - b.order);
  passed.forEach((p, i) => Object.assign(logs.get(p.c.domain)!, { freeRank: i + 1, freeScore: p.free }));
  const toCheck = passed.slice(0, opts.signalsTopN ?? passed.length).map((p) => p.c);
  const a4def = opts.maxSearchesPerCompany === undefined ? A4SignalAnalyst : { ...A4SignalAnalyst, budget: { ...A4SignalAnalyst.budget, maxSearches: opts.maxSearchesPerCompany } };

  let droppedSignals = 0;
  const scoredOrNull = await mapLimit(toCheck, input.concurrency ?? 5, async (company) => {
    const log = logs.get(company.domain)!;
    try {
      // One step per company so searches, tokens and cost can be traced per candidate.
      const step = `${actx.call.step}:signals:${company.domain}`;
      Object.assign(log, { signalsChecked: true, signalStep: step });
      let a4out = await opts.signalCache?.get(company.domain);
      if (a4out) {
        log.fromCache = true;
      } else {
        const a4 = await runAgent(a4def, { company, as_of: input.now.toISOString().slice(0, 10) }, { ...actx, call: { ...actx.call, step } });
        runs.push(a4);
        a4out = a4.output;
        await opts.signalCache?.set(company.domain, a4out);
      }
      const { kept, dropped } = verifySignals(a4out.signals, engine, input.now);
      droppedSignals += dropped.length;
      Object.assign(log, { signalsKept: kept, signalsDropped: dropped });

      const codeScores = [
        { id: "hiring_signal_strength", score: signalStrength(kept, engine, input.now), reason: `${kept.length} sourced signals` },
        { id: "domain_overlap", score: domainOverlap(company.industry, input.cv.industries, lanes), reason: `industry ${company.industry}` },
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
      log.fit = fit;
      return { item: { company, signals: kept, fit, whyYou: a5.output.why_you }, fit };
    } catch (e) {
      // D181: one company's failure is recorded and skipped; spending caps still stop the whole run.
      if (e instanceof BudgetExceededError) throw e;
      log.error = e instanceof Error ? e.message.slice(0, 500) : String(e);
      return null;
    }
  });
  const scored = scoredOrNull.filter((x): x is NonNullable<typeof x> => x !== null);
  [...scored].sort((a, b) => b.fit.fit_score - a.fit.fit_score).forEach((x, i) => (logs.get(x.item.company.domain)!.rankAfterSignals = i + 1));

  const { picked, shadowMode } = shortlist(scored, engine, input.n);
  for (const p of picked) logs.get(p.item.company.domain)!.picked = true;
  return { candidates: [...logs.values()], picked: picked.map((p) => p.item), rejected, droppedSignals, shadowMode, runs };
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
