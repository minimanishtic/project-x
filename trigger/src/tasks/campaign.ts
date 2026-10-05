// Trigger.dev tasks for the campaign workflow (SPEC 12.1). Docs: https://trigger.dev/docs/tasks/overview
import { task } from "@trigger.dev/sdk";
import { buildDeps } from "../deps";
import { COMPANY_PIPELINE_PER_USER, claudeRealtime } from "../limits";
import { recordRunFailure, runCampaign, runCompanyPipeline } from "../workflow";

export const companyPipeline = task({
  id: "company-pipeline",
  // 3 concurrent pipelines per user (concurrencyKey = user_id), sharing the global Claude limit.
  concurrency: [COMPANY_PIPELINE_PER_USER, claudeRealtime],
  maxDuration: 3600,
  run: async (payload: { userCompanyId: string }) => {
    const deps = buildDeps(startPipeline);
    return { status: await runCompanyPipeline(deps, payload.userCompanyId) };
  },
  // Runs once all retries are used up (https://trigger.dev/docs/tasks/overview, onFailure).
  onFailure: async ({ payload, error }) => {
    const deps = buildDeps(startPipeline);
    await recordRunFailure(deps.db, deps.ops, { userCompanyId: payload.userCompanyId, error });
  },
});

async function startPipeline(userCompanyId: string, userId: string): Promise<void> {
  await companyPipeline.trigger(
    { userCompanyId },
    { concurrencyKey: userId, idempotencyKey: `pipeline:${userCompanyId}`, tags: [`user:${userId}`, `uc:${userCompanyId}`] },
  );
}

export const campaign = task({
  id: "campaign",
  concurrency: [claudeRealtime],
  maxDuration: 3600,
  run: async (payload: { campaignId: string }) => runCampaign(buildDeps(startPipeline), payload.campaignId),
  onFailure: async ({ payload, error }) => {
    const deps = buildDeps(startPipeline);
    await recordRunFailure(deps.db, deps.ops, { campaignId: payload.campaignId, error });
  },
});
