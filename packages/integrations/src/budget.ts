// Budget guards run before every live LLM call (BUILD_PLAN 1.4).
import { BudgetExceededError, budgetState } from "@app/core";
import type { CallContext } from "./base/call";
import type { BudgetCheck } from "./claude";

export interface SpendSource {
  /** Total live (non-fixture) LLM spend in this environment. */
  liveLlmSpendUsd(): Promise<number>;
  /** All live vendor spend for a campaign, and its budget. */
  campaignSpendUsd(campaignId: string): Promise<number>;
  campaignBudgetUsd(campaignId: string): Promise<number>;
}

export function createBudgetCheck(opts: { appEnv: string; devMaxLlmUsd: number; spend: SpendSource }): BudgetCheck {
  return {
    async beforeCall(ctx: CallContext) {
      if (opts.appEnv !== "production") {
        const spent = await opts.spend.liveLlmSpendUsd();
        if (spent >= opts.devMaxLlmUsd) throw new BudgetExceededError("dev", "stop", spent, opts.devMaxLlmUsd);
      }
      if (ctx.campaignId) {
        const [spent, budget] = await Promise.all([
          opts.spend.campaignSpendUsd(ctx.campaignId),
          opts.spend.campaignBudgetUsd(ctx.campaignId),
        ]);
        const state = budgetState(spent, budget);
        if (state !== "ok") throw new BudgetExceededError("campaign", state, spent, budget, ctx.campaignId);
      }
    },
  };
}
