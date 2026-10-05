// Live run on a real CV (Phase 1 exit check, task 1.17). Everything is live except contacts:
//   - CV parsing, company discovery (A3, web search), hiring signals (A4, web search), fit scoring (A5),
//     research (A6, web search), problems (A7), assignment (A8 + critic): Claude.
//   - Job listings: ATS feeds (Greenhouse, Lever, Ashby), the company careers page, then Apify (Indeed, Google Jobs,
//     Naukri). No LinkedIn.
//   - Contacts: fixed fixture people (Apollo is on the Free plan). Marked as fixtures in every output.
// Writes a folder of reviewable files plus a rating sheet. Agents stay pure; this file only orchestrates and writes.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  A1ProfileParser, A6ResearchAnalyst, A7ProblemFinder, A8AssignmentWriter, A11StakeholderMapper, A12OutreachWriter,
  buildAssignment, checkAssignment, checkOutreach, compileFilters, criticFor, finaliseBrief, finaliseEmails, pickTemplate,
  profileSummary, runAgent, runWithCritic, toCanonicalCv, withFacts, type A12Output, type A8Output, type AgentContext, type LlmClient,
} from "@app/agents";
import { CYCLE_CAPS, prefilterCompany } from "@app/core";
import { DOCX_MIME, PDF_MIME, extractCvText, renderAssignmentPdf } from "@app/docs";
import { loadEngine } from "@app/engines";
import type { MemoryLedger } from "@app/integrations/base";
import type { StructuredRequest, StructuredResult } from "@app/integrations/claude";
import type { Brief, CanonicalCv, CompanyCandidate, Preferences, ProblemCandidate } from "@app/schemas";
import type { z } from "zod";
import { findRoles, matchRoles, type RoleSources } from "../../trigger/src/stages/roles";
import { runShortlist, type ShortlistItem } from "../../trigger/src/stages/shortlist";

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
}

/** Wraps the Claude client and records tokens, searches and cost per step and agent. */
export class MeteredLlm implements LlmClient {
  readonly rows = new Map<string, StepCost>();
  constructor(private readonly inner: LlmClient) {}
  async structured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<StructuredResult<z.infer<S>>> {
    const r = await this.inner.structured(req);
    const key = `${req.ctx.step}|${req.agent}|${r.model}`;
    const row = this.rows.get(key) ?? { step: req.ctx.step, agent: req.agent, model: r.model, calls: 0, input_tokens: 0, output_tokens: 0, web_searches: 0, usd: 0 };
    row.calls++;
    row.input_tokens += (r.usage.input_tokens ?? 0) + (r.usage.cache_read_input_tokens ?? 0) + (r.usage.cache_creation_input_tokens ?? 0);
    row.output_tokens += r.usage.output_tokens ?? 0;
    row.web_searches += r.usage.server_tool_use?.web_search_requests ?? 0;
    row.usd += r.costUsd;
    this.rows.set(key, row);
    return r;
  }
  total(): number {
    return [...this.rows.values()].reduce((s, r) => s + r.usd, 0);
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
  const loaded = loadEngine("product");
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
  const sl = await runShortlist(actx("2-shortlist"), { cv, filters, excludeDomains: [], n: CYCLE_CAPS.approvedCompanies, now: i.now });
  const violations = sl.picked.filter((x) => prefilterCompany(x.company, filters).decision === "reject");
  checks.push(`hard filters respected: ${violations.length === 0 ? "yes" : `NO (${violations.map((v) => v.company.domain).join(", ")})`}`);
  checks.push(`every kept signal has a source URL and date: ${sl.picked.every((x) => x.signals.every((s) => s.source_url && s.observed_at)) ? "yes" : "NO"}`);
  checks.push(`companies picked: ${sl.picked.length} of ${CYCLE_CAPS.approvedCompanies}; candidates rejected by hard filters: ${sl.rejected.length}; signals dropped (no source or stale): ${sl.droppedSignals}`);
  out("02-shortlist.md", shortlistMarkdown(sl.picked, sl.rejected));
  out("02-shortlist.json", JSON.stringify({ picked: sl.picked, rejected: sl.rejected, droppedSignals: sl.droppedSignals }, null, 2));
  sl.picked.forEach((p, n) => addRate("shortlist_company", p.company.name, `#${n + 1}: is this a company you would want to approach? (fit ${p.fit.fit_score})`, "02-shortlist.md"));

  // 3 to 6. Deep dives on the top companies.
  const summary = profileSummary(cv, filters);
  for (const [n, pick] of sl.picked.slice(0, i.deepDives).entries()) {
    const c = pick.company;
    const dir = `companies/${n + 1}-${slug(c.name)}`;
    mkdirSync(join(i.outDir, dir), { recursive: true });
    try {
      log(`3/6 research ${c.name}`);
      const a6 = await runAgent(A6ResearchAnalyst, { company: c, as_of: i.now.toISOString().slice(0, 10), function: "product" }, actx(`3-research:${c.domain}`));
      const brief = finaliseBrief(a6.output, c.domain, i.now);
      checks.push(`${c.name}: brief claims all cited: ${brief.claims.every((x) => x.source_url.startsWith("http") && x.observed_at) ? "yes" : "NO"} (${brief.claims.length} kept, ${brief.dropped_claims} dropped)`);

      log(`4/6 problems ${c.name}`);
      const a7 = await runAgent(A7ProblemFinder, { brief, profile: summary }, actx(`4-problems:${c.domain}`));
      const chosen = a7.output.problems[0]!;
      out(`${dir}/brief-and-problems.md`, briefMarkdown(c, brief, a7.output.problems, cv));
      addRate("brief", c.name, "Research brief: accurate, current and useful?", `${dir}/brief-and-problems.md`);
      addRate("problem_statement", c.name, "Problem statement #1: real, specific, and one you could credibly solve?", `${dir}/brief-and-problems.md`);

      log(`5/6 assignment ${c.name}`);
      const win = cv.roles.flatMap((r) => r.bullets).find((b) => b.id === chosen.matching_win_id);
      const tpl = pickTemplate(engine, n);
      const a8in = { company_name: c.name, template_id: tpl.id, template: loaded.templates[tpl.id]!, problem: chosen, brief, matching_win: { id: win?.id ?? "none", text: win?.text ?? "" } };
      const step5 = actx(`5-assignment:${c.domain}`);
      const a8 = await runWithCritic(A8AssignmentWriter, a8in, step5, criticFor(step5, "assignment", c.domain, (d) => JSON.stringify((d as A8Output).slots), (d) => checkAssignment(a8in, d as A8Output)));
      const body = buildAssignment(a8in, a8.output);
      checks.push(`${c.name}: assignment within one page: ${body.word_count <= 450 ? "yes" : "NO"} (${body.word_count} words); cites only kept claims: ${body.citations.every((x) => brief.claims.some((k) => k.id === x.claim_id)) ? "yes" : "NO"}; critic passed first time: ${a8.criticPassedFirst ? "yes" : "no"}`);
      out(`${dir}/assignment.pdf`, await renderAssignmentPdf(body, { candidateName: cv.name, companyName: c.name }));
      out(`${dir}/assignment.md`, body.markdown);
      addRate("assignment", c.name, "Assignment PDF: would you be proud to send this?", `${dir}/assignment.pdf`);

      log(`6/6 roles and email ${c.name}`);
      const step6 = actx(`6-roles:${c.domain}`);
      const found = await findRoles(i.sources, { name: c.name, domain: c.domain, careers_url: c.careers_url, ats_provider: "unknown", ats_slug: null, markets: c.markets }, filters.target_lanes, step6.call);
      const matched = found.jobs.length ? await matchRoles(step6, { jobs: found.jobs, cv, filters, preferences: i.preferences, maxScored: 5, keep: 3 }) : { matched: [], rejected: [], runs: [] };
      out(`${dir}/roles.md`, rolesMarkdown(c, found.via, found.jobs.length, matched.matched, matched.rejected.length));
      if (matched.matched[0]) addRate("role_match", c.name, `Best role match "${matched.matched[0].job.title}": right role for you?`, `${dir}/roles.md`);

      // Contacts are fixtures (FIXTURE_CONTACTS); the email itself is written live.
      const step7 = actx(`7-email:${c.domain}`);
      const a11 = await runAgent(A11StakeholderMapper, { company: { name: c.name, size: c.size }, people: FIXTURE_CONTACTS }, step7);
      const top = FIXTURE_CONTACTS.find((p) => p.apollo_id === a11.output.ranked[0]?.apollo_id) ?? FIXTURE_CONTACTS[0]!;
      const angle = engine.outreach_angles[0]!;
      const a12in = {
        sender_name: cv.name, company_name: c.name, contact: { first_name: top.first_name, title: top.title },
        angle: { id: angle.id, description: angle.description, template: loaded.templates[angle.id]! },
        problem: chosen.statement, assignment_title: body.slots.title, claims: brief.claims.filter((x) => chosen.evidence_claim_ids.includes(x.id)), matching_win: body.slots.matching_win,
      };
      const a12 = await runWithCritic(A12OutreachWriter, a12in, step7, criticFor(step7, "email", c.domain, (d) => JSON.stringify(d), (d) => checkOutreach(a12in, d as A12Output, engine)));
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
  out("91-rating-sheet.csv", ["item_id,type,company,what_to_rate,file,score_1_to_10,notes", ...rate.map((r) => [r.item_id, r.type, r.company, r.what_to_rate, r.file, "", ""].map(csv).join(","))].join("\n") + "\n");
  out("00-README.md", readme(i, steps, vendorUsd, checks, errors, rate.length));
  return { outDir: i.outDir, llmUsd: i.llm.total(), vendorUsd, errors };
}

function cvMarkdown(cv: CanonicalCv): string {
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

function briefMarkdown(c: CompanyCandidate, brief: Brief, problems: ProblemCandidate[], cv: CanonicalCv): string {
  const wins = new Map(cv.roles.flatMap((r) => r.bullets).map((b) => [b.id, b.text]));
  return [
    `# ${c.name}: research brief and problem statements`, "", `Tier: ${brief.company_tier} | Verdict: ${brief.verdict} | ${brief.verdict_summary}`,
    brief.limited_sources ? "\n> Limited public sources for this company." : "", "", "## Claims (each with its source)", "",
    ...brief.claims.map((k) => `- **${k.id}** [${k.section}] ${k.text} ([${k.source_title ?? "source"}](${k.source_url}), observed ${k.observed_at.slice(0, 10)})`),
    "", `${brief.dropped_claims} claims dropped for missing or invalid sources.`, "", "## Problem statements", "",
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
    `# Live run ${i.now.toISOString()}`, "",
    "Live: CV parsing, company discovery, hiring signals, fit scoring, research (Claude with web search), problems, assignments, critic, job listings (ATS feeds, careers pages, Apify), role matching, email text.",
    "Fixtures: contacts only (Apollo Free plan).", "",
    `Spend: Claude $${llm.toFixed(4)} (${steps.reduce((s, r) => s + r.web_searches, 0)} web searches included), Apify estimate $${vendorUsd.toFixed(4)}, total $${(llm + vendorUsd).toFixed(4)}.`, "",
    "## Files", "",
    "- `01-cv-parsed.md`: what the CV parser read", "- `02-shortlist.md` / `.json`: 15 companies with fit breakdown and signal sources",
    "- `companies/<n>-<name>/brief-and-problems.md`, `assignment.pdf`, `assignment.md`, `roles.md`, `email.md`",
    "- `90-cost-per-step.csv`: tokens, searches and USD per step and agent", `- \`91-rating-sheet.csv\`: ${items} items to score 1 to 10`, "",
    "## Automated checks", "", ...checks.map((c) => `- ${c}`), "",
    errors.length ? `## Errors\n\n${errors.map((e) => `- ${e}`).join("\n")}\n` : "No pipeline errors.\n",
  ].join("\n");
}
