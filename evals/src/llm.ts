// LLM construction for evals and the live run (evals may use the Claude adapter; see eslint.config.mjs).
import { DemoLlm, assertDemoAllowed, type LlmClient } from "@app/agents";
import type { ServerEnv } from "@app/core/env";
import { FixtureStore } from "@app/integrations/base";
import { createBudgetCheck } from "@app/integrations/budget";
import { ClaudeAdapter } from "@app/integrations/claude";

export function evalLlm(env: ServerEnv, mode: "demo" | "live"): { llm: LlmClient; spent: () => number } {
  if (mode === "demo") {
    assertDemoAllowed(env.APP_ENV);
    return { llm: new DemoLlm(), spent: () => 0 };
  }
  let spent = 0;
  const llm = new ClaudeAdapter(
    { mode: env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: { write: async (e) => void (spent += e.isFixture ? 0 : e.costUsd) } },
    env.ANTHROPIC_API_KEY, // NEEDS-KEY unless replaying fixtures
    createBudgetCheck({
      appEnv: env.APP_ENV,
      devMaxLlmUsd: env.DEV_MAX_LLM_USD,
      spend: { liveLlmSpendUsd: async () => spent, campaignSpendUsd: async () => 0, campaignBudgetUsd: async () => 1 },
    }),
  );
  return { llm, spent: () => spent };
}
