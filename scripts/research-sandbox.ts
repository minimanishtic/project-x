// Sandbox run of the research engine on one company, engine output only (no outreach, no app, no database).
//   DEV_MAX_LLM_USD=5 FIXTURE_MODE=record pnpm research:sandbox --name Databricks --domain databricks.com \
//     --cv fixtures/cv/pmm-senior.pdf --prefs fixtures/cv/pmm-preferences.json [--apify-max 3] [--collect-only]
// Paid: Claude (stops at DEV_MAX_LLM_USD) and Apify (stops starting runs at --apify-max, measured from each run's
// usageTotalUsd). Output: evals/reports/sandbox-<timestamp>/ (git-ignored). People found at the company are written to
// the report only (local, private; D190).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import {
  A1ProfileParser, assignmentCritic, assignmentWriterFor, compileFilters, pickTemplate, profileSummary, renderItems, runAgent, runWithCritic,
  toCanonicalCv, withFacts, type AgentContext,
} from "@app/agents";
import { serverEnv } from "@app/core/env";
import { DOCX_MIME, PDF_MIME, extractCvText, renderAssignmentPdf } from "@app/docs";
import { loadEngine } from "@app/engines";
import { FixtureStore, MemoryLedger } from "@app/integrations/base";
import { AtsFeeds, ApifyJobs, CareersPage, type ApifySource } from "@app/integrations/jobs";
import { ApifyActorRunner, FreeSources, SpendGuard } from "@app/integrations/research";
import { LAUNCH_FUNCTION, Preferences } from "@app/schemas";
import { evalLlm } from "../evals/src/llm";
import { MeteredLlm } from "../evals/src/live";
import { collectBuyersSay, collectCompanySays, collectInvestsAndSells, collectPeople, discoverTarget, type CollectorOutput, type ResearchDeps } from "../trigger/src/research/collectors";
import { runResearchEngine, urlFinder, type EngineRunResult } from "../trigger/src/research/engine-run";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const flag = (n: string) => process.argv.includes(`--${n}`);

function collectionMarkdown(cols: CollectorOutput[]): string {
  const lines = ["# Collection: what each tool returned", "", "Status: ok = usable items; empty = nothing returned; thin = returned but filtered out; failed = error; skipped = not run.", ""];
  for (const col of cols) {
    lines.push(`## ${col.collector}`, "");
    for (const n of col.needs) {
      lines.push(`### ${n.need}: ${n.items.length} kept (minimum ${n.minimum})`, "", "| Layer | Tool | Status | Returned | Usable | Cost USD | Error |", "|---|---|---|---|---|---|---|");
      for (const a of n.attempts) lines.push(`| ${a.layer} | ${a.tool} | ${a.status} | ${a.returned} | ${a.usable} | ${a.cost_usd.toFixed(4)} | ${(a.error ?? "").replace(/\|/g, "/")} |`);
      if (n.absence) lines.push("", `Absence recorded: ${n.absence}`);
      lines.push("");
    }
  }
  return lines.join("\n");
}

function engineMarkdown(name: string, r: EngineRunResult): string {
  const byCollector = (c: string) => r.claims.filter((x) => x.collector === c).length;
  const out = [
    `# ${name}: research engine output`,
    "",
    `Identifiers found: ${JSON.stringify(r.discovery.target)}`,
    "",
    `Claims kept: ${r.claims.length} (company_says ${byCollector("company_says")}, invests_and_sells ${byCollector("invests_and_sells")}, buyers_say ${byCollector("buyers_say")}, people ${byCollector("people")}, confirm ${byCollector("confirm")}); dropped (no date or bad item): ${r.droppedClaims}`,
    `Dates: ${r.claims.filter((c) => c.date_source === "source").length} from the source, ${r.claims.filter((c) => c.date_source === "text").length} from the item text, ${r.claims.filter((c) => c.date_source === "fetched").length} fetch date (current pages, jobs, ads)`,
    "",
    "## Searched with nothing found",
    "",
    ...(r.absences.length ? r.absences.map((a) => `- ${a}`) : ["- none"]),
    "",
    "## Symptoms (A15)",
    "",
    ...r.symptoms.flatMap((s, i) => [
      `${i + 1}. **${s.statement}** (${s.evidence_level}; source types: ${s.source_types.join(", ")})`,
      `   - Claims: ${s.claim_ids.join(", ")}`,
      `   - Innocent alternative: ${s.innocent_alternative}`,
      `   - Confirm searches: ${s.confirm_queries.join(" | ")}`,
    ]),
    "",
    `## Targeted confirmation: ${r.confirm.queries.length} searches, ${r.confirm.items.length} pages read, ${r.confirm.claims.length} claims added`,
    "",
    ...r.confirm.queries.map((q) => `- ${q}`),
    "",
    "## Problems picked (A16)",
    "",
    ...(r.problems.insufficient_public_evidence
      ? [`Insufficient public evidence: ${r.problems.missing_evidence}`]
      : r.problems.problems.flatMap((p, i) => [`${i + 1}. **${p.statement}**`, `   - Evidence: ${p.evidence_claim_ids.join(", ")}; matching win: ${p.matching_win_id}`, `   - Why credible: ${p.why_credible}`])),
    "",
    "## All claims",
    "",
    "| Id | Collector | Kind | Date | Claim | Source |",
    "|---|---|---|---|---|---|",
    ...r.claims.map((c) => `| ${c.id} | ${c.collector} | ${c.kind} | ${c.observed_at} (${c.date_source}) | ${c.text.replace(/\|/g, "/").replace(/\n/g, " ")} | ${c.source_url} |`),
  ];
  return out.join("\n");
}

async function main() {
  const env = serverEnv();
  const missing = [!env.ANTHROPIC_API_KEY && "ANTHROPIC_API_KEY", !env.APIFY_TOKEN && "APIFY_TOKEN"].filter(Boolean);
  if (missing.length) {
    console.log(`NEEDS-KEY: ${missing.join(", ")}. Add to .env.local.`);
    process.exitCode = 2;
    return;
  }
  if (env.FIXTURE_MODE === "replay") {
    console.log("FIXTURE_MODE=replay would read recordings instead of calling live services. Run with FIXTURE_MODE=record.");
    process.exitCode = 2;
    return;
  }
  const name = arg("name");
  const domain = arg("domain");
  const cvPath = arg("cv");
  const prefsPath = arg("prefs");
  if (!name || !domain || !cvPath || !prefsPath) throw new Error("usage: pnpm research:sandbox --name <Company> --domain <domain> --cv <pdf|docx> --prefs <preferences.json> [--apify-max 3] [--collect-only]");
  if (!env.SEC_USER_AGENT) console.log("note: SEC_USER_AGENT not set; the filings need will record a failed attempt (NEEDS-KEY).");

  const now = new Date();
  const asOf = now.toISOString().slice(0, 10);
  const outDir = join(process.cwd(), "evals", "reports", `sandbox-${now.toISOString().slice(0, 16).replace(/[:T]/g, "-")}`);
  mkdirSync(outDir, { recursive: true });
  const out = (f: string, c: string | Uint8Array) => writeFileSync(join(outDir, f), c);
  const log = (l: string) => console.log(`[sandbox] ${l}`);

  const ledger = new MemoryLedger();
  const rt = { mode: env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger };
  const guard = new SpendGuard(Number(arg("apify-max") ?? 3));
  const runs = new Map<ApifySource, number>();
  const counter = { increment: async (s: ApifySource) => runs.set(s, (runs.get(s) ?? 0) + 1).get(s)! };
  const llm = new MeteredLlm(evalLlm(env, "live").llm);
  const loaded = loadEngine(LAUNCH_FUNCTION);
  const engine = loaded.config;
  const actx = (step: string): AgentContext => ({ llm, engine, call: { userId: null, campaignId: null, step } });
  const deps: ResearchDeps = {
    env: { apify: new ApifyActorRunner(rt, env.APIFY_TOKEN, guard), free: new FreeSources(rt, env.SEC_USER_AGENT), ctx: { userId: null, campaignId: null, step: "research:tools" }, today: asOf },
    jobs: { ats: new AtsFeeds(rt), careers: new CareersPage(rt), apify: new ApifyJobs(rt, env.APIFY_TOKEN, counter) },
    findUrls: urlFinder(actx, { name, domain }, asOf),
  };

  const costs = () => {
    const apifyJobsUsd = ledger.entries.filter((e) => e.vendor === "apify" && !e.isFixture).reduce((s, e) => s + e.costUsd, 0) - guard.spentUsd;
    return `Claude $${llm.total().toFixed(4)}; Apify research $${guard.spentUsd.toFixed(4)} (measured from runs); Apify job boards $${Math.max(0, apifyJobsUsd).toFixed(4)} (estimate)`;
  };

  try {
    if (flag("collect-only")) {
      log("collect only: identifiers and the 4 collectors, no Claude reading");
      const disc = await discoverTarget(deps, name, domain);
      const cols = await Promise.all([collectCompanySays(deps, disc.target, disc.links, disc.linkedinPage), collectInvestsAndSells({ ...deps, findUrls: undefined }, disc.target), collectBuyersSay(deps, disc.target), collectPeople(deps, disc.target)]);
      out("01-collection.md", collectionMarkdown(cols));
      out("01-collection.json", JSON.stringify({ target: disc.target, collectors: cols }, null, 1));
      out("01-items.md", cols.map((c) => `# ${c.collector}\n\n${renderItems(c.needs.flatMap((n) => n.items), 0)}`).join("\n\n"));
      return;
    }

    log("parse CV (A1)");
    const text = await extractCvText(new Uint8Array(readFileSync(cvPath)), extname(cvPath).toLowerCase() === ".docx" ? DOCX_MIME : PDF_MIME);
    const a1 = await runAgent(A1ProfileParser, { cvText: text.text }, actx("1-parse-cv"));
    const cv = withFacts(toCanonicalCv(a1.output));
    const preferences = Preferences.parse(JSON.parse(readFileSync(prefsPath, "utf8")));
    const filters = compileFilters({ preferences, rejections: [] }, null, engine);
    const profile = profileSummary(cv, filters);

    const r = await runResearchEngine(deps, actx, { name, domain, profile, now, log });
    out("01-collection.md", collectionMarkdown(r.collectors));
    out("01-collection.json", JSON.stringify({ target: r.discovery.target, collectors: r.collectors }, null, 1));
    out("02-engine-output.md", engineMarkdown(name, r));
    out("02-claims.json", JSON.stringify(r.claims, null, 1));
    out("03-people.md", [`# People found at ${name} (private; D190)`, "", r.peopleNote, "", ...r.people.map((p) => `- ${p.name}, ${p.title ?? "?"}: ${p.profile_url}`)].join("\n"));

    if (!r.problems.insufficient_public_evidence && r.problems.problems[0]) {
      log("brief draft (A8 writer + critic)");
      const chosen = r.problems.problems[0];
      const win = cv.roles.flatMap((x) => x.bullets).find((b) => b.id === chosen.matching_win_id);
      const tpl = pickTemplate(engine, 0, { seniority: cv.seniority, lanes: preferences.target_lanes });
      const a8in = { company_name: name, template_id: tpl.id, template: loaded.templates[tpl.id]!, problem: chosen, brief: r.brief, matching_win: { id: win?.id ?? "none", text: win?.text ?? "" } };
      const step = actx("5-assignment");
      const writer = assignmentWriterFor(engine);
      const a8 = await runWithCritic(writer.def, a8in, step, assignmentCritic(step, a8in));
      const body = writer.build(a8in, a8.output);
      out("04-brief.md", body.note ? `${body.markdown}\n\n---\n\n**Note sent with the brief**\n\n${body.note}\n` : body.markdown);
      out("04-brief.pdf", await renderAssignmentPdf(body, { candidateName: cv.name, companyName: name }));
      log(`brief: ${body.word_count} words, critic passed first time: ${a8.criticPassedFirst ? "yes" : "no"}`);
    }
  } finally {
    const rows = [...llm.rows.values()].map((x) => `${x.step},${x.agent},${x.model},${x.calls},${x.input_tokens},${x.output_tokens},${x.web_searches},${x.usd.toFixed(4)}`);
    out("90-cost.csv", ["step,agent,model,calls,input_tokens,output_tokens,web_searches,usd", ...rows, `apify-research,,,,,,,${guard.spentUsd.toFixed(4)}`].join("\n"));
    log(costs());
    log(`output: ${outDir}`);
  }
}
void main();
