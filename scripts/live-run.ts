// Phase 1 exit check helper (task 1.17): one live headless run on a real CV, recording fixtures.
//   FIXTURE_MODE=record pnpm live-run --cv ~/path/to/cv.pdf --prefs ./my-preferences.json [--companies 3]
// Needs ANTHROPIC_API_KEY (spend capped by DEV_MAX_LLM_USD). Apollo and Apify are not called here; the full
// pipeline with real job boards and contacts runs through the workflow (admin console) once those keys exist.
// The CV and preferences stay on your machine; nothing is committed (reports and fixtures are git-ignored by name).
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { A1ProfileParser, runAgent, toCanonicalCv } from "@app/agents";
import { serverEnv } from "@app/core/env";
import { DOCX_MIME, PDF_MIME, extractCvText } from "@app/docs";
import { loadEngine } from "@app/engines";
import { Preferences } from "@app/schemas";
import { evalLlm } from "../evals/src/llm";
import { renderReport, runEval } from "../evals/src/run";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const env = serverEnv();
  if (!env.ANTHROPIC_API_KEY) {
    console.log("NEEDS-KEY: ANTHROPIC_API_KEY. Add it to .env.local and set DEV_MAX_LLM_USD to your budget.");
    process.exitCode = 2;
    return;
  }
  const cvPath = arg("cv");
  const prefsPath = arg("prefs");
  if (!cvPath || !prefsPath) throw new Error("usage: pnpm live-run --cv <pdf|docx> --prefs <preferences.json>");
  const { llm, spent: spentFn } = evalLlm(env, "live");
  const engine = loadEngine("product").config;
  const bytes = new Uint8Array(readFileSync(cvPath));
  const text = await extractCvText(bytes, extname(cvPath).toLowerCase() === ".docx" ? DOCX_MIME : PDF_MIME);
  const a1 = await runAgent(A1ProfileParser, { cvText: text.text }, { llm, engine, call: { userId: null, campaignId: null, step: "live:a1" } });
  const cv = toCanonicalCv(a1.output);
  const preferences = Preferences.parse(JSON.parse(readFileSync(prefsPath, "utf8")));
  const now = new Date();
  const result = await runEval({
    fn: "product", llm, mode: `live (${env.FIXTURE_MODE})`, now, companiesPerProfile: Number(arg("companies") ?? 3),
    profiles: [{ id: "live", cv, preferences, expected: { markets: preferences.target_markets, excluded_industries: preferences.industries_out, stages: preferences.company_stages, min_companies: 10 } }],
  });
  const { markdown, csv, summary } = renderReport(result, now);
  const dir = join(process.cwd(), "evals", "reports");
  mkdirSync(dir, { recursive: true });
  const base = join(dir, `${now.toISOString().slice(0, 16).replace(/[:T]/g, "-")}-live.local`);
  writeFileSync(`${base}.md`, markdown);
  writeFileSync(`${base}-scores.csv`, csv);
  writeFileSync(`${base}-summary.json`, JSON.stringify({ ...summary, a1Cost: a1.costUsd, totalLlmUsd: spentFn() }, null, 2));
  console.log(`live run: ${result.checks.filter((c) => c.pass).length}/${result.checks.length} checks, LLM spend $${spentFn().toFixed(4)}, report ${base}.md`);
}
void main();
