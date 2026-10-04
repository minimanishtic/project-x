// pnpm evals --function product [--mode demo|live] [--limit N]
// demo: offline demo model (APP_ENV=local). live: Claude via the adapter (FIXTURE_MODE applies; needs ANTHROPIC_API_KEY
// unless replaying recorded fixtures). Reports go to evals/reports/.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DemoLlm, assertDemoAllowed } from "@app/agents";
import { serverEnv } from "@app/core/env";
import { ConsoleLedger, FixtureStore } from "@app/integrations/base";
import { ClaudeAdapter } from "@app/integrations/claude";
import { createBudgetCheck } from "@app/integrations/budget";
import type { EngineFunction } from "@app/schemas";
import { renderReport, runEval } from "./run";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? fallback) : fallback;
}

async function main() {
  const fn = arg("function", "product") as EngineFunction;
  const mode = arg("mode", "demo");
  const limit = Number(arg("limit", "10"));
  const env = serverEnv();
  let spent = 0;
  const llm =
    mode === "demo"
      ? (assertDemoAllowed(env.APP_ENV), new DemoLlm())
      : new ClaudeAdapter(
          { mode: env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: { write: async (e) => void (spent += e.isFixture ? 0 : e.costUsd) } },
          env.ANTHROPIC_API_KEY,
          createBudgetCheck({ appEnv: env.APP_ENV, devMaxLlmUsd: env.DEV_MAX_LLM_USD, spend: { liveLlmSpendUsd: async () => spent, campaignSpendUsd: async () => 0, campaignBudgetUsd: async () => 1 } }),
        );
  void ConsoleLedger;
  const now = new Date();
  const result = await runEval({ fn, llm, mode, now, limit });
  const { markdown, csv, summary } = renderReport(result, now);
  const dir = join(process.cwd(), "evals", "reports");
  mkdirSync(dir, { recursive: true });
  const stamp = now.toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const base = join(dir, `${stamp}-${fn}-${mode}`);
  writeFileSync(`${base}.md`, markdown);
  writeFileSync(`${base}-scores.csv`, csv);
  writeFileSync(`${base}-summary.json`, JSON.stringify(summary, null, 2));
  const failed = result.checks.filter((c) => !c.pass).length;
  console.log(`eval ${fn} (${mode}): ${result.checks.length - failed}/${result.checks.length} checks passed, ${result.items.length} items to rate, ${result.errors.length} pipeline errors`);
  console.log(`report: ${base}.md`);
  if (failed) process.exitCode = 1;
}
void main();
