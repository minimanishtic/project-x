// Starts background work: Trigger.dev normally; the local in-process runner when APP_ENV=local and no Trigger key.
import "server-only";
import { serverEnv } from "@app/core/env";
import { triggerCampaignRun, triggerCompanyPipeline, triggerCompleteToken, triggerParseCv } from "@app/integrations/trigger";

function isLocal(): boolean {
  const env = serverEnv();
  return env.APP_ENV === "local" && !env.TRIGGER_SECRET_KEY;
}

async function local() {
  const m = await import("@app/trigger/local");
  return m.localRunner;
}

export const runner = {
  mode: () => (isLocal() ? "local" : "trigger"),
  async startCampaign(campaignId: string, userId: string): Promise<string> {
    if (isLocal()) return (await local()).startCampaign(campaignId);
    return triggerCampaignRun(serverEnv().TRIGGER_SECRET_KEY, campaignId, userId);
  },
  async startPipeline(userCompanyId: string, userId: string, idempotencyKey: string): Promise<string> {
    if (isLocal()) return (await local()).startPipeline(userCompanyId);
    return triggerCompanyPipeline(serverEnv().TRIGGER_SECRET_KEY, userCompanyId, userId, idempotencyKey);
  },
  async parseCv(userId: string, path: string): Promise<void> {
    if (isLocal()) return (await local()).parseCv(userId, path);
    await triggerParseCv(serverEnv().TRIGGER_SECRET_KEY, userId, path);
  },
  completeToken(): (tokenId: string, output: unknown) => Promise<void> {
    if (isLocal()) return async (id, out) => (await local()).completeToken(id, out);
    return triggerCompleteToken(serverEnv().TRIGGER_SECRET_KEY);
  },
};
