// Budget guards run before every live LLM call (BUILD_PLAN 1.4).
import { BudgetExceededError, budgetState } from "@app/core";
import type { CallContext } from "./base/call";
import type { BudgetCheck } from "./claude";

export interface SpendSource {
  /**
   * Live (non-fixture) LLM spend counted against DEV_MAX_LLM_USD (D180): for a campaign, since its latest start or
   * restart (campaigns.run_started_at); for calls outside a campaign (CV parse), the last 24 hours.
   */
  liveLlmSpendUsd(campaignId: string | null): Promise<number>;
  /** All live vendor spend for a campaign, and its budget. */
  campaignSpendUsd(campaignId: string): Promise<number>;
  campaignBudgetUsd(campaignId: string): Promise<number>;
}

export function createBudgetCheck(opts: { appEnv: string; devMaxLlmUsd: number; spend: SpendSource }): BudgetCheck {
  return {
    async beforeCall(ctx: CallContext) {
      if (opts.appEnv !== "production") {
        const spent = await opts.spend.liveLlmSpendUsd(ctx.campaignId);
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
