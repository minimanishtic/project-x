// Live run on a real CV (Phase 1 exit check, task 1.17). Everything is live except contacts:
//   - CV parsing, company discovery (A3, web search), hiring signals (A4, web search), fit scoring (A5),
//     research (A6, web search), problems (A7), assignment (A8 + critic): Claude.
//   - Job listings: ATS feeds (Greenhouse, Lever, Ashby), the company careers page, then Apify (Indeed, Google Jobs,
//     Naukri). No LinkedIn.
//   - Contacts: fixed fixture people (Apollo is on the Free plan). Marked as fixtures in every output.
// Writes a folder of reviewable files plus a rating sheet. Agents stay pure; this file only orchestrates and writes.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  A1ProfileParser, A6ResearchAnalyst, dropBreakdown, A7ProblemFinder, A11StakeholderMapper, A12OutreachWriter,
  assignmentWriterFor, stakeholdersFor, compileFilters, assignmentCritic, emailCritic, finaliseBrief, finaliseEmails, pickTemplate,
  profileSummary, runAgent, runWithCritic, toCanonicalCv, withFacts, type AgentContext, type LlmClient,
} from "@app/agents";
import { CYCLE_CAPS, prefilterCompany } from "@app/core";
import { DOCX_MIME, PDF_MIME, extractCvText, renderAssignmentPdf } from "@app/docs";
import { loadEngine } from "@app/engines";
import type { MemoryLedger } from "@app/integrations/base";
import type { SearchTrace, StructuredRequest, StructuredResult } from "@app/integrations/claude";
import { ASSIGNMENT_LAYOUTS, assignmentLimits, LAUNCH_FUNCTION, type Brief, type CanonicalCv, type CompanyCandidate, type EngineFunction, type Preferences, type ProblemCandidate } from "@app/schemas";
import type { z } from "zod";
import { findRoles, laneWords, matchRoles, type RoleSources } from "../../trigger/src/stages/roles";
import { collectHiringLeads, type HiringLead, type LeadQuery } from "../../trigger/src/stages/discovery";
import { runShortlist, type CandidateLog, type ShortlistItem, type SignalCache } from "../../trigger/src/stages/shortlist";

/** Run settings (TEST PLAN in docs/PROGRESS.md). Test 1 baseline = full width, Claude web search, cache off. */
export interface LiveSettings {
  /** Signal search only for the top N candidates by free-data rank (the scout returns about 40). */
  signals_top_n: number;
  /** Web searches per company for signals. */
  max_searches_per_company: number;
  /** Reuse signal results per company from earlier runs (evals/reports/.signal-cache.local.json, 14 days). */
  search_cache: boolean;
  /** Job postings per board query when collecting discovery leads (Apify). */
  discovery_listings_per_query: number;
}
export const LIVE_DEFAULTS: LiveSettings = { signals_top_n: 40, max_searches_per_company: 8, search_cache: false, discovery_listings_per_query: 30 };

/** File-backed signal cache for search_cache=on (git-ignored). Entries older than 14 days are ignored. */
export function fileSignalCache(path: string, now: Date): SignalCache {
  const read = (): Record<string, { at: string; output: unknown }> => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {});
  return {
    async get(domain) {
      const e = read()[domain];
      return e && now.getTime() - Date.parse(e.at) < 14 * 86_400_000 ? (e.output as never) : null;
    },
    async set(domain, output) {
      const all = read();
      all[domain] = { at: now.toISOString(), output };
      writeFileSync(path, JSON.stringify(all, null, 1));
    },
  };
}

/** Fixture contacts: the only stubbed input (Apollo Free plan). */
export const FIXTURE_CONTACTS = [
  { apollo_id: "fixture-1", first_name: "Jordan", title: "VP Product" },
  { apollo_id: "fixture-2", first_name: "Sam", title: "Head of Product" },
];

export interface StepCost {
  step: string;
  agent: string;
  model: string;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  web_searches: number;
  usd: number;
  /** Input tokens read from the prompt cache (included in input_tokens), D203. */
  cache_read_tokens?: number;
}

/** Wraps the Claude client and records tokens, searches and cost per step and agent. */
export class MeteredLlm implements LlmClient {
  readonly rows = new Map<string, StepCost>();
  /** Web searches per step, in order (query and result URLs). */
  readonly searches = new Map<string, SearchTrace[]>();
  constructor(private readonly inner: LlmClient) {}
  async structured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<StructuredResult<z.infer<S>>> {
    const r = await this.inner.structured(req);
    const key = `${req.ctx.step}|${req.agent}|${r.model}`;
    const row = this.rows.get(key) ?? { step: req.ctx.step, agent: req.agent, model: r.model, calls: 0, input_tokens: 0, output_tokens: 0, web_searches: 0, usd: 0 };
    row.calls++;
    row.input_tokens += (r.usage.input_tokens ?? 0) + (r.usage.cache_read_input_tokens ?? 0) + (r.usage.cache_creation_input_tokens ?? 0);
    row.output_tokens += r.usage.output_tokens ?? 0;
    row.cache_read_tokens = (row.cache_read_tokens ?? 0) + (r.usage.cache_read_input_tokens ?? 0);
    row.web_searches += r.usage.server_tool_use?.web_search_requests ?? 0;
    row.usd += r.costUsd;
    this.rows.set(key, row);
    if (r.searches?.length) this.searches.set(req.ctx.step, [...(this.searches.get(req.ctx.step) ?? []), ...r.searches]);
    return r;
  }
  total(): number {
    return [...this.rows.values()].reduce((s, r) => s + r.usd, 0);
  }
  /** Tokens, searches and cost for one step across agents. */
  step(step: string): { input_tokens: number; output_tokens: number; web_searches: number; usd: number } {
    const rows = [...this.rows.values()].filter((r) => r.step === step);
    return {
      input_tokens: rows.reduce((s, r) => s + r.input_tokens, 0),
      output_tokens: rows.reduce((s, r) => s + r.output_tokens, 0),
      web_searches: rows.reduce((s, r) => s + r.web_searches, 0),
      usd: rows.reduce((s, r) => s + r.usd, 0),
    };
  }
}

export interface LiveRunInput {
  llm: MeteredLlm;
  cvBytes: Uint8Array;
  cvIsDocx: boolean;
  preferences: Preferences;
  sources: RoleSources;
  vendorLedger: MemoryLedger;
  outDir: string;
  now: Date;
  deepDives: number;
  settings: LiveSettings;
  /** Engine to run (C9). Default: the launch function, PMM (D143). */
  engine?: EngineFunction;
  /** Where the search cache lives when settings.search_cache is on. */
  cachePath?: string;
  log?: (line: string) => void;
}

interface RateRow {
  item_id: string;
  type: string;
  company: string;
  what_to_rate: string;
  file: string;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export async function runLive(i: LiveRunInput): Promise<{ outDir: string; llmUsd: number; vendorUsd: number; errors: string[] }> {
  const log = i.log ?? (() => {});
  const fn = i.engine ?? LAUNCH_FUNCTION;
  const loaded = loadEngine(fn);
  const engine = loaded.config;
  const out = (name: string, content: string | Uint8Array) => writeFileSync(join(i.outDir, name), content);
  mkdirSync(join(i.outDir, "companies"), { recursive: true });
  const actx = (step: string): AgentContext => ({ llm: i.llm, engine, call: { userId: null, campaignId: null, step } });
  const rate: RateRow[] = [];
  const addRate = (type: string, company: string, what: string, file: string) =>
    rate.push({ item_id: `R${String(rate.length + 1).padStart(2, "0")}`, type, company, what_to_rate: what, file });
  const errors: string[] = [];
  const checks: string[] = [];

  // 1. Parse the CV (A1).
  log("1/6 parsing CV");
  const text = await extractCvText(i.cvBytes, i.cvIsDocx ? DOCX_MIME : PDF_MIME);
  const a1 = await runAgent(A1ProfileParser, { cvText: text.text }, actx("1-parse-cv"));
  const cv: CanonicalCv = withFacts(toCanonicalCv(a1.output));
  out("01-cv-parsed.md", cvMarkdown(cv));
  addRate("cv_parse", "-", "Did we read your CV correctly (employers, titles, dates, wins)?", "01-cv-parsed.md");

  // 2. Shortlist: discovery (A3, web), signals (A4, web), fit (A5), all live.
  log("2/6 shortlist: discovery, signals, fit");
  const filters = compileFilters({ preferences: i.preferences, rejections: [] }, null, engine);
  out("00-settings.json", JSON.stringify({ ...i.settings, search: "Claude web search", replay_of_recordings: false }, null, 2));
  log("2/6 discovery leads from live job listings");
  const disc = await collectHiringLeads(i.sources.apify, { lanes: filters.target_lanes, markets: filters.markets, maxPerQuery: i.settings.discovery_listings_per_query, excludeTitles: i.preferences.role_families_out }, actx("2-discovery-listings").call);
  out("02a-hiring-leads.md", leadsMarkdown(disc.leads, disc.queries));
  checks.push(`discovery leads from job boards: ${disc.leads.length} companies from ${disc.queries.length} queries (${disc.queries.filter((q) => q.error).length} failed)`);
  log("2/6 shortlist: discovery (web search), signals, fit");
  const sl = await runShortlist(actx("2-shortlist"), { cv, filters, excludeDomains: [], n: CYCLE_CAPS.approvedCompanies, now: i.now }, {
    hiringLeads: disc.leads,
    requireDiscoverySearch: true,
    signalsTopN: i.settings.signals_top_n,
    maxSearchesPerCompany: i.settings.max_searches_per_company,
    signalCache: i.settings.search_cache && i.cachePath ? fileSignalCache(i.cachePath, i.now) : undefined,
  });
  const a3 = sl.runs.find((r) => r.agent === "A3");
  checks.push(`discovery web searches: ${a3?.webSearches ?? 0}`);
  const violations = sl.picked.filter((x) => prefilterCompany(x.company, filters).decision === "reject");
  checks.push(`hard filters respected: ${violations.length === 0 ? "yes" : `NO (${violations.map((v) => v.company.domain).join(", ")})`}`);
  checks.push(`every kept signal has a source URL and date: ${sl.picked.every((x) => x.signals.every((s) => s.source_url && s.observed_at)) ? "yes" : "NO"}`);
  checks.push(`companies picked: ${sl.picked.length} of ${CYCLE_CAPS.approvedCompanies}; candidates rejected by hard filters: ${sl.rejected.length}; signals dropped (no source or stale): ${sl.droppedSignals}`);
  out("02-shortlist.md", shortlistMarkdown(sl.picked, sl.rejected));
  out("02-shortlist.json", JSON.stringify({ picked: sl.picked, rejected: sl.rejected, droppedSignals: sl.droppedSignals }, null, 2));
  const cand = candidateLog(sl.candidates, i.llm);
  checks.push(`signal drops by reason: ${Object.entries(cand.dropSummary.byReason).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}`);
  out("03-candidates.md", cand.markdown);
  out("03-candidates.csv", cand.csv);
  sl.picked.forEach((p, n) => addRate("shortlist_company", p.company.name, `#${n + 1}: is this a company you would want to approach? (fit ${p.fit.fit_score})`, "02-shortlist.md"));

  // 3 to 6. Deep dives on the top companies.
  const summary = profileSummary(cv, filters);
  for (const [n, pick] of sl.picked.slice(0, i.deepDives).entries()) {
    const c = pick.company;
    const dir = `companies/${n + 1}-${slug(c.name)}`;
    mkdirSync(join(i.outDir, dir), { recursive: true });
    try {
      log(`3/6 research ${c.name}`);
      const a6 = await runAgent(A6ResearchAnalyst, { company: c, as_of: i.now.toISOString().slice(0, 10), function: fn }, actx(`3-research:${c.domain}`));
      const brief = finaliseBrief(a6.output, c.domain, i.now);
      checks.push(`${c.name}: brief claims all cited: ${brief.claims.every((x) => x.source_url.startsWith("http") && x.observed_at) ? "yes" : "NO"} (${brief.claims.length} kept, ${brief.dropped_claims} dropped)`);

      log(`4/6 problems ${c.name}`);
      const a7 = await runAgent(A7ProblemFinder, { brief, profile: summary }, actx(`4-problems:${c.domain}`));
      out(`${dir}/brief-and-problems.md`, briefMarkdown(c, brief, a7.output.problems, cv, a7.output.missing_evidence));
      addRate("brief", c.name, "Research brief: accurate, current and useful?", `${dir}/brief-and-problems.md`);
      if (a7.output.insufficient_public_evidence) {
        // No invented problem: no assignment for this company (the workflow offers a replacement).
        checks.push(`${c.name}: insufficient public evidence for a credible problem (${a7.output.missing_evidence})`);
        addRate("insufficient_evidence", c.name, "We found no credible problem from public evidence. Agree?", `${dir}/brief-and-problems.md`);
        continue;
      }
      const chosen = a7.output.problems[0]!;
      addRate("problem_statement", c.name, "Problem statement #1: real, specific, and one you could credibly solve?", `${dir}/brief-and-problems.md`);

      log(`5/6 assignment ${c.name}`);
      const win = cv.roles.flatMap((r) => r.bullets).find((b) => b.id === chosen.matching_win_id);
      const tpl = pickTemplate(engine, n, { seniority: cv.seniority, lanes: i.preferences.target_lanes });
      const a8in = { company_name: c.name, template_id: tpl.id, template: loaded.templates[tpl.id]!, problem: chosen, brief, matching_win: { id: win?.id ?? "none", text: win?.text ?? "" } };
      const step5 = actx(`5-assignment:${c.domain}`);
      const writer = assignmentWriterFor(engine);
      const a8 = await runWithCritic(writer.def, a8in, step5, assignmentCritic(step5, a8in));
      const body = writer.build(a8in, a8.output);
      const lim = assignmentLimits(body);
      const keys = ASSIGNMENT_LAYOUTS[body.layout];
      checks.push(`${c.name}: assignment within word limits: ${body.word_count <= lim.max_words && body.word_count >= (lim.min_words ?? 0) ? "yes" : "NO"} (${body.word_count} words); cites only kept claims: ${body.citations.every((x) => brief.claims.some((k) => k.id === x.claim_id)) ? "yes" : "NO"}; critic passed first time: ${a8.criticPassedFirst ? "yes" : "no"}`);
      out(`${dir}/assignment.pdf`, await renderAssignmentPdf(body, { candidateName: cv.name, companyName: c.name }));
      out(`${dir}/assignment.md`, body.note ? `${body.markdown}\n\n---\n\n**Note sent with the brief**\n\n${body.note}\n` : body.markdown);
      addRate("assignment", c.name, "Assignment PDF: would you be proud to send this?", `${dir}/assignment.pdf`);

      log(`6/6 roles and email ${c.name}`);
      const step6 = actx(`6-roles:${c.domain}`);
      const found = await findRoles(i.sources, { name: c.name, domain: c.domain, careers_url: c.careers_url, ats_provider: "unknown", ats_slug: null, markets: c.markets }, laneWords(filters.target_lanes, engine.prefilter.lane_title_words), step6.call);
      const matched = found.jobs.length ? await matchRoles(step6, { jobs: found.jobs, cv, filters, preferences: i.preferences, maxScored: 5, keep: 3 }) : { matched: [], rejected: [], runs: [] };
      out(`${dir}/roles.md`, rolesMarkdown(c, found.via, found.jobs.length, matched.matched, matched.rejected.length));
      if (matched.matched[0]) addRate("role_match", c.name, `Best role match "${matched.matched[0].job.title}": right role for you?`, `${dir}/roles.md`);

      // Contacts are fixtures (FIXTURE_CONTACTS); the email itself is written live.
      const step7 = actx(`7-email:${c.domain}`);
      const targets = stakeholdersFor(engine, { stage: c.stage, lanes: i.preferences.target_lanes });
      const a11 = await runAgent(A11StakeholderMapper, { company: { name: c.name, size: c.size }, people: FIXTURE_CONTACTS, targets }, step7);
      const top = FIXTURE_CONTACTS.find((p) => p.apollo_id === a11.output.ranked[0]?.apollo_id) ?? FIXTURE_CONTACTS[0]!;
      const angle = engine.outreach_angles[0]!;
      const a12in = {
        sender_name: cv.name, company_name: c.name, contact: { first_name: top.first_name, title: top.title },
        angle: { id: angle.id, description: angle.description, template: loaded.templates[angle.id]! },
        problem: chosen.statement, assignment_title: body.slots[keys.titleKey] ?? "", claims: brief.claims.filter((x) => chosen.evidence_claim_ids.includes(x.id)), matching_win: body.slots[keys.winKey] ?? "",
      };
      const a12 = await runWithCritic(A12OutreachWriter, a12in, step7, emailCritic(step7, a12in));
      const mail = finaliseEmails(a12.output, cv.name);
      out(`${dir}/email.md`, `# Email to ${top.first_name}, ${top.title} at ${c.name}\n\n> Contact is a FIXTURE (Apollo Free plan); the email text is live.\n\n**Subject:** ${mail.subject}\n\n${mail.initial}\n\n---\n\n**Follow-up 1** (same subject, same thread)\n\n${mail.follow_up_1}\n\n---\n\n**Follow-up 2**\n\n${mail.follow_up_2}\n`);
      addRate("email", c.name, "First email: would you send it as is?", `${dir}/email.md`);
    } catch (e) {
      const msg = `${c.name}: ${e instanceof Error ? e.message : String(e)}`;
      errors.push(msg);
      log(`error: ${msg}`);
      out(`${dir}/ERROR.txt`, msg);
    }
  }

  // Costs per step, and the rating sheet.
  const steps = [...i.llm.rows.values()].sort((a, b) => a.step.localeCompare(b.step) || a.agent.localeCompare(b.agent));
  const vendor = i.vendorLedger.entries.filter((e) => e.vendor !== "anthropic");
  const vendorUsd = vendor.reduce((s, e) => s + (e.isFixture ? 0 : e.costUsd), 0);
  const costRows = [
    ["step", "agent", "model", "calls", "input_tokens", "output_tokens", "web_searches", "usd"].join(","),
    ...steps.map((r) => [r.step, r.agent, r.model, r.calls, r.input_tokens, r.output_tokens, r.web_searches, r.usd.toFixed(4)].map(csv).join(",")),
    ...vendor.map((e) => [e.step, e.vendor, "-", 1, "", "", "", (e.isFixture ? 0 : e.costUsd).toFixed(4)].map(csv).join(",")),
    ["TOTAL", "", "", "", "", "", steps.reduce((s, r) => s + r.web_searches, 0), (i.llm.total() + vendorUsd).toFixed(4)].map(csv).join(","),
  ];
  out("90-cost-per-step.csv", costRows.join("\n") + "\n");
  const phases = new Map<string, { calls: number; input_tokens: number; output_tokens: number; web_searches: number; usd: number }>();
  for (const r of steps) {
    const ph = r.step.split(":")[0]!;
    const p = phases.get(ph) ?? { calls: 0, input_tokens: 0, output_tokens: 0, web_searches: 0, usd: 0 };
    p.calls += r.calls; p.input_tokens += r.input_tokens; p.output_tokens += r.output_tokens; p.web_searches += r.web_searches; p.usd += r.usd;
    phases.set(ph, p);
  }
  for (const e of vendor) {
    const ph = `${e.step.split(":")[0]} (${e.vendor})`;
    const p = phases.get(ph) ?? { calls: 0, input_tokens: 0, output_tokens: 0, web_searches: 0, usd: 0 };
    p.calls++; p.usd += e.isFixture ? 0 : e.costUsd;
    phases.set(ph, p);
  }
  out("90-cost-per-phase.csv", ["phase,calls,input_tokens,output_tokens,web_searches,usd", ...[...phases.entries()].sort().map(([k, p]) => [k, p.calls, p.input_tokens, p.output_tokens, p.web_searches, p.usd.toFixed(4)].map(csv).join(","))].join("\n") + "\n");
  out("91-rating-sheet.csv", ["item_id,type,company,what_to_rate,file,score_1_to_10,notes", ...rate.map((r) => [r.item_id, r.type, r.company, r.what_to_rate, r.file, "", ""].map(csv).join(","))].join("\n") + "\n");
  out("00-README.md", readme(i, steps, vendorUsd, checks, errors, rate.length));
  return { outDir: i.outDir, llmUsd: i.llm.total(), vendorUsd, errors };
}

export function cvMarkdown(cv: CanonicalCv): string {
  return [
    `# Parsed CV: ${cv.name}`, "", `${cv.headline ?? ""}`, "", `Seniority: ${cv.seniority} | Years: ${cv.years_experience ?? "?"} | Industries: ${cv.industries.join(", ")}`, "",
    ...cv.roles.flatMap((r) => [`## ${r.title}, ${r.employer} (${r.start} to ${r.end})`, ...r.bullets.map((b) => `- [${b.id}] ${b.text} _(${b.category})_`), ""]),
    `Skills: ${cv.skills.join(", ")}`,
  ].join("\n");
}

function shortlistMarkdown(picked: ShortlistItem[], rejected: { company: CompanyCandidate; rule: string; detail: string }[]): string {
  const lines = ["# Shortlist (live)", "", "Fit = weighted rubric score (0 to 100). LLM criteria are judged by Claude; code criteria are computed. Every signal links its source.", ""];
  picked.forEach((p, n) => {
    const c = p.company;
    lines.push(`## ${n + 1}. ${c.name} (${c.domain})`, "", `${c.industry} | stage: ${c.stage ?? "unknown"} | HQ: ${c.hq_country ?? "unknown"} | markets: ${c.markets.join(", ")} | size: ${c.size ?? "unknown"}`, "");
    lines.push(`**Fit ${p.fit.fit_score}** (${p.fit.band}${p.fit.escalated ? ", re-scored by the mid model" : ""})`, "", `Why you: ${p.whyYou}`, "", "| Criterion | Score | Weight | Judge | Reason |", "|---|---|---|---|---|");
    for (const k of p.fit.criteria) lines.push(`| ${k.id} | ${k.score} | ${k.weight} | ${k.judge} | ${k.reason.replace(/\|/g, "/").replace(/\n/g, " ")} |`);
    lines.push("", "Signals:");
    if (!p.signals.length) lines.push("- none kept");
    for (const s of p.signals) lines.push(`- ${s.polarity === "negative" ? "(negative) " : ""}${s.type}: ${s.summary} ([source](${s.source_url}), ${s.observed_at.slice(0, 10)})`);
    lines.push("");
  });
  if (rejected.length) {
    lines.push("## Rejected by your hard filters", "");
    for (const r of rejected) lines.push(`- ${r.company.name} (${r.company.domain}): ${r.rule}, ${r.detail}`);
  }
  return lines.join("\n") + "\n";
}

function briefMarkdown(c: CompanyCandidate, brief: Brief, problems: ProblemCandidate[], cv: CanonicalCv, missing: string | null = null): string {
  const wins = new Map(cv.roles.flatMap((r) => r.bullets).map((b) => [b.id, b.text]));
  return [
    `# ${c.name}: research brief and problem statements`, "", `Tier: ${brief.company_tier} | Verdict: ${brief.verdict} | ${brief.verdict_summary}`,
    brief.limited_sources ? "\n> Limited public sources for this company." : "", "", "## Claims (each with its source)", "",
    ...brief.claims.map((k) => `- **${k.id}** [${k.section}] ${k.text} ([${k.source_title ?? "source"}](${k.source_url}), observed ${k.observed_at.slice(0, 10)})`),
    "", `${brief.dropped_claims} claims dropped for missing or invalid sources.`, "", "## Problem statements", "",
    ...(problems.length ? [] : [`**Insufficient public evidence.** No problem statement written. Missing: ${missing ?? "not stated"}`, ""]),
    ...problems.flatMap((p, n) => [`### ${n + 1}. ${p.statement}${n === 0 ? " (used for the assignment)" : ""}`, "", `Evidence: ${p.evidence_claim_ids.join(", ")}`, "", `Your matching win: ${wins.get(p.matching_win_id) ?? p.matching_win_id}`, "", `Why credible: ${p.why_credible}`, ""]),
  ].join("\n");
}

function rolesMarkdown(c: CompanyCandidate, via: string, total: number, matched: { job: { title: string; url: string; location: string | null; source: string }; fit: { fit_score: number; band: string }; dealBreakers: string[]; summary: string }[], rejected: number): string {
  return [
    `# Open roles at ${c.name}`, "", `Found via: **${via}** (${total} postings; ${rejected} removed by your role filters)`, "",
    ...(matched.length ? matched.map((m) => `- **${m.job.title}** (${m.job.location ?? "location n/a"}, ${m.job.source}): fit ${m.fit.fit_score} (${m.fit.band}). ${m.summary}${m.dealBreakers.length ? ` Deal breakers: ${m.dealBreakers.join("; ")}` : ""} [posting](${m.job.url})`) : ["No matching product roles found right now. The outreach still works without an open role."]),
  ].join("\n") + "\n";
}

function readme(i: LiveRunInput, steps: StepCost[], vendorUsd: number, checks: string[], errors: string[], items: number): string {
  const llm = i.llm.total();
  return [
    `# Live run ${i.now.toISOString()}`, "", `Engine: ${i.engine ?? LAUNCH_FUNCTION}.`, "",
    "Live: CV parsing, discovery leads from job boards (Apify), company discovery (web search, required), hiring signals, fit scoring, research (Claude with web search), problems, assignments, critic, job listings (ATS feeds, careers pages, Apify), role matching, email text.",
    "Fixtures: contacts only (Apollo Free plan).", "",
    `Settings: signals_top_n ${i.settings.signals_top_n}, max_searches_per_company ${i.settings.max_searches_per_company}, search_cache ${i.settings.search_cache ? "on" : "off"}, Claude web search, no replay of recordings.`, "",
    `Spend: Claude $${llm.toFixed(4)} (${steps.reduce((s, r) => s + r.web_searches, 0)} web searches included), Apify estimate $${vendorUsd.toFixed(4)}, total $${(llm + vendorUsd).toFixed(4)}.`, "",
    "## Files", "",
    "- `01-cv-parsed.md`: what the CV parser read", "- `02a-hiring-leads.md`: job-board queries and the companies seen hiring (discovery input)", "- `02-shortlist.md` / `.json`: 15 companies with fit breakdown and signal sources",
    "- `companies/<n>-<name>/brief-and-problems.md`, `assignment.pdf`, `assignment.md`, `roles.md`, `email.md`",
    "- `03-candidates.md` / `.csv`: every candidate with free-data rank, signals (and the search that found each), rank after signals",
    "- `90-cost-per-step.csv`: tokens, searches and USD per step and agent (signal steps are per company); `90-cost-per-phase.csv`: totals per phase", `- \`91-rating-sheet.csv\`: ${items} items to score 1 to 10`, "",
    "## Automated checks", "", ...checks.map((c) => `- ${c}`), "",
    errors.length ? `## Errors\n\n${errors.map((e) => `- ${e}`).join("\n")}\n` : "No pipeline errors.\n",
  ].join("\n");
}

const normUrl = (u: string) => u.trim().replace(/#.*$/, "").replace(/\/+$/, "").replace(/^https?:\/\/(www\.)?/i, "").toLowerCase();

/** Which search returned this URL (first match), or why none did. */
export function foundBy(url: string, searches: SearchTrace[]): string {
  const n = normUrl(url);
  const hit = searches.findIndex((s) => s.urls.some((u) => normUrl(u) === n));
  return hit >= 0 ? `search ${hit + 1}: "${searches[hit]!.query}"` : "not in this call's search results";
}

export function candidateLog(cands: CandidateLog[], llm: MeteredLlm): { markdown: string; csv: string; dropSummary: { kept: number; dropped: number; byReason: Record<string, number>; unknownTypes: Record<string, number> } } {
  const ordered = [...cands].sort((a, b) => a.scoutOrder - b.scoutOrder);
  const md = ["# Candidates (every company the scout proposed)", "", "Free rank uses free data only (domain overlap with your CV, then the scout's order). Rank after signals is by fit score.", "", "| # | Company | Prefilter | Free rank | Signals checked | Searches | Signals kept | Dropped | Fit | Rank after signals | Picked | Signal cost |", "|---|---|---|---|---|---|---|---|---|---|---|---|"];
  const rows = ["scout_order,company,domain,prefilter,free_score,free_rank,signals_checked,from_cache,web_searches,input_tokens,output_tokens,signal_usd,signals_kept,signals_dropped,drop_reasons,fit_score,rank_after_signals,picked,queries"];
  const fmt = (r: Record<string, number>) => Object.entries(r).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`).join("; ");
  const details: string[] = ["", "## Signals per candidate", ""];
  for (const c of ordered) {
    const searches = c.signalStep ? (llm.searches.get(c.signalStep) ?? []) : [];
    const cost = c.signalStep ? llm.step(c.signalStep) : { input_tokens: 0, output_tokens: 0, web_searches: 0, usd: 0 };
    const pre = c.prefilter.decision === "pass" ? "pass" : `reject (${c.prefilter.rule})`;
    md.push(`| ${c.scoutOrder} | ${c.company.name} | ${pre} | ${c.freeRank ?? "-"} | ${c.signalsChecked ? (c.fromCache ? "cache" : "yes") : "no"} | ${cost.web_searches} | ${c.signalsKept.length} | ${c.signalsDropped.length} | ${c.fit?.fit_score ?? "-"} | ${c.rankAfterSignals ?? "-"} | ${c.picked ? "yes" : ""} | $${cost.usd.toFixed(4)} |`);
    rows.push([c.scoutOrder, c.company.name, c.company.domain, pre, c.freeScore ?? "", c.freeRank ?? "", c.signalsChecked, c.fromCache, cost.web_searches, cost.input_tokens, cost.output_tokens, cost.usd.toFixed(4), c.signalsKept.length, c.signalsDropped.length, fmt(dropBreakdown(c.signalsDropped).byReason), c.fit?.fit_score ?? "", c.rankAfterSignals ?? "", c.picked, searches.map((x) => x.query).join(" | ")].map(csv).join(","));
    if (!c.signalsChecked) continue;
    details.push(`### ${c.company.name} (${c.company.domain})`, "", `Searches: ${searches.length ? searches.map((x, n) => `${n + 1}. "${x.query}" (${x.urls.length} results)`).join("; ") : "none recorded"}`, "");
    for (const k of c.signalsKept) details.push(`- kept: ${k.type}, ${k.summary} ([source](${k.source_url}), ${k.observed_at.slice(0, 10)}), found by ${foundBy(k.source_url, searches)}`);
    for (const d of c.signalsDropped) {
      const sig = d.signal as { type?: string; summary?: string; source_url?: string | null };
      details.push(`- dropped (${d.why}): ${sig.type ?? "?"}, ${sig.summary ?? ""}${sig.source_url ? `, found by ${foundBy(sig.source_url, searches)}` : ""}`);
    }
    details.push("");
  }
  const all = dropBreakdown(cands.flatMap((c) => c.signalsDropped));
  const kept = cands.reduce((n, c) => n + c.signalsKept.length, 0);
  const dropped = cands.reduce((n, c) => n + c.signalsDropped.length, 0);
  const breakdown = [
    "## Signals: kept and dropped", "", `Kept ${kept}, dropped ${dropped}.`, "", "| Drop reason | Count |", "|---|---|",
    ...Object.entries(all.byReason).sort((a, b) => b[1] - a[1]).map(([k, n]) => `| ${k} | ${n} |`),
    ...(Object.keys(all.unknownTypes).length ? ["", `Unknown signal types the model used (not in the engine): ${fmt(all.unknownTypes)}`] : []), "",
  ];
  return { markdown: [...md, "", ...breakdown, ...details].join("\n") + "\n", csv: rows.join("\n") + "\n", dropSummary: { kept, dropped, ...all } };
}

function leadsMarkdown(leads: HiringLead[], queries: LeadQuery[]): string {
  return [
    "# Discovery leads from live job listings", "", "| Board | Market | Query | Postings | Error |", "|---|---|---|---|---|",
    ...queries.map((q) => `| ${q.source} | ${q.country} | ${q.query} | ${q.results} | ${q.error ?? ""} |`),
    "", `## ${leads.length} companies seen hiring`, "",
    ...leads.map((l) => `- **${l.company}** (${l.postings} postings; ${l.sources.join(", ")}): ${l.titles.join("; ")}${l.location ? `, ${l.location}` : ""} ([posting](${l.url}))`),
  ].join("\n") + "\n";
}
