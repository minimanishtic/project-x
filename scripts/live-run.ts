// Phase 1 exit check (task 1.17): one live run on a real CV. Live everywhere except contacts (fixtures).
//   DEV_MAX_LLM_USD=10 FIXTURE_MODE=record pnpm live-run --engine pmm --cv fixtures/cv/pmm-senior.pdf --prefs fixtures/cv/pmm-preferences.json
//     [--deep-dives 3] [--signals-top-n 40] [--max-searches 8] [--search-cache off|on]
// Needs ANTHROPIC_API_KEY (stops at DEV_MAX_LLM_USD) and APIFY_TOKEN (job listings fallback; ATS feeds are keyless).
// Output goes to evals/reports/live-<timestamp>/ (git-ignored): CV, shortlist, briefs, PDFs, costs, rating sheet.
import { readFileSync, mkdirSync } from "node:fs";
import { extname, join } from "node:path";
import { serverEnv } from "@app/core/env";
import { FixtureStore, MemoryLedger } from "@app/integrations/base";
import { AtsFeeds, ApifyJobs, CareersPage, type ApifySource } from "@app/integrations/jobs";
import { EngineFunction, LAUNCH_FUNCTION, Preferences } from "@app/schemas";
import { evalLlm } from "../evals/src/llm";
import { LIVE_DEFAULTS, MeteredLlm, runLive } from "../evals/src/live";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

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
  const cvPath = arg("cv");
  const prefsPath = arg("prefs");
  if (!cvPath || !prefsPath) throw new Error('usage: pnpm live-run [--engine pmm] --cv "<pdf|docx>" --prefs <preferences.json> [--deep-dives 3]');
  const preferences = Preferences.parse(JSON.parse(readFileSync(prefsPath, "utf8")));
  const engine = EngineFunction.parse(arg("engine") ?? LAUNCH_FUNCTION);

  const ledger = new MemoryLedger();
  const rt = { mode: env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger };
  const runs = new Map<ApifySource, number>();
  const counter = { increment: async (s: ApifySource) => runs.set(s, (runs.get(s) ?? 0) + 1).get(s)! };
  const now = new Date();
  const outDir = join(process.cwd(), "evals", "reports", `live-${now.toISOString().slice(0, 16).replace(/[:T]/g, "-")}`);
  mkdirSync(outDir, { recursive: true });

  const llm = new MeteredLlm(evalLlm(env, "live").llm);
  const r = await runLive({
    llm,
    cvBytes: new Uint8Array(readFileSync(cvPath)),
    cvIsDocx: extname(cvPath).toLowerCase() === ".docx",
    preferences,
    sources: { ats: new AtsFeeds(rt), careers: new CareersPage(rt), apify: new ApifyJobs(rt, env.APIFY_TOKEN, counter) },
    vendorLedger: ledger,
    outDir,
    now,
    deepDives: Number(arg("deep-dives") ?? 3),
    engine,
    settings: {
      signals_top_n: Number(arg("signals-top-n") ?? LIVE_DEFAULTS.signals_top_n),
      max_searches_per_company: Number(arg("max-searches") ?? LIVE_DEFAULTS.max_searches_per_company),
      search_cache: (arg("search-cache") ?? (LIVE_DEFAULTS.search_cache ? "on" : "off")) === "on",
      discovery_listings_per_query: Number(arg("listings-per-query") ?? LIVE_DEFAULTS.discovery_listings_per_query),
    },
    cachePath: join(process.cwd(), "evals", "reports", ".signal-cache.local.json"),
    log: (l) => console.log(`[live-run] ${l}`),
  });
  console.log(`live run done: Claude $${r.llmUsd.toFixed(4)}, Apify estimate $${r.vendorUsd.toFixed(4)}, ${r.errors.length} errors`);
  console.log(`output: ${r.outDir}`);
}
void main();
