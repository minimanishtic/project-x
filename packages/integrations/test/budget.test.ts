import { describe, expect, it } from "vitest";
import { BudgetExceededError, budgetState } from "@app/core";
import { createBudgetCheck } from "../src/budget";

const spend = (llm: number, campaign: number, budget = 30) => ({
  liveLlmSpendUsd: async () => llm,
  campaignSpendUsd: async () => campaign,
  campaignBudgetUsd: async () => budget,
});
const ctx = { userId: "u", campaignId: "c1", step: "s" };

describe("budgetState", () => {
  it("pauses at 100% and stops at 150%", () => {
    expect(budgetState(29.99, 30)).toBe("ok");
    expect(budgetState(30, 30)).toBe("pause");
    expect(budgetState(44.99, 30)).toBe("pause");
    expect(budgetState(45, 30)).toBe("stop");
  });
});

describe("createBudgetCheck", () => {
  it("stops all dev/staging LLM calls at DEV_MAX_LLM_USD", async () => {
    const check = createBudgetCheck({ appEnv: "staging", devMaxLlmUsd: 5, spend: spend(5, 0) });
    await expect(check.beforeCall(ctx)).rejects.toMatchObject({ scope: "dev", state: "stop" });
  });

  it("ignores the dev cap in production", async () => {
    const check = createBudgetCheck({ appEnv: "production", devMaxLlmUsd: 5, spend: spend(500, 1) });
    await expect(check.beforeCall(ctx)).resolves.toBeUndefined();
  });

  it("pauses a campaign at its budget and stops at 150%", async () => {
    const pause = createBudgetCheck({ appEnv: "local", devMaxLlmUsd: 100, spend: spend(0, 30) });
    await expect(pause.beforeCall(ctx)).rejects.toMatchObject({ scope: "campaign", state: "pause", campaignId: "c1" });
    const stop = createBudgetCheck({ appEnv: "local", devMaxLlmUsd: 100, spend: spend(0, 46) });
    await expect(stop.beforeCall(ctx)).rejects.toBeInstanceOf(BudgetExceededError);
  });

  it("allows calls without a campaign (evals) under the dev cap", async () => {
    const check = createBudgetCheck({ appEnv: "local", devMaxLlmUsd: 5, spend: spend(1, 999) });
    await expect(check.beforeCall({ ...ctx, campaignId: null })).resolves.toBeUndefined();
  });
});
