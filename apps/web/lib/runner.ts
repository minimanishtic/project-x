// Starts background work: Trigger.dev normally; the local worker process (`pnpm dev:worker`) when APP_ENV=local and
// no Trigger key. The web app never runs workflow code itself.
import "server-only";
import { serverEnv } from "@app/core/env";
import type { VerifiedWebhookEvent } from "@app/integrations/billing";
import { triggerCampaignRun, triggerCompanyPipeline, triggerCompleteToken, triggerDraftsReady, triggerParseCv, triggerRazorpayEvent, triggerRenderAssignment } from "@app/integrations/trigger";

function isLocal(): boolean {
  const env = serverEnv();
  return env.APP_ENV === "local" && !env.TRIGGER_SECRET_KEY;
}

async function worker(path: string, body: Record<string, string>): Promise<Record<string, unknown>> {
  const url = `http://127.0.0.1:${process.env.LOCAL_WORKER_PORT ?? 3901}${path}`;
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("The local worker is not running. Start it with `pnpm dev:worker`.");
  }
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(String(data.error ?? "Local worker error."));
  return data;
}

export const runner = {
  mode: () => (isLocal() ? "local" : "trigger"),
  /** idempotencyKey: only a resume passes one (audit P5); the default starts one run per campaign. */
  async startCampaign(campaignId: string, userId: string, idempotencyKey?: string): Promise<string> {
    if (isLocal()) return String((await worker("/campaign", { campaignId })).runId);
    return triggerCampaignRun(serverEnv().TRIGGER_SECRET_KEY, campaignId, userId, idempotencyKey);
  },
  /** Razorpay webhook processing (D129): a Trigger.dev run keyed by razorpay:{event_id}; the local worker when local. */
  async razorpayEvent(event: VerifiedWebhookEvent): Promise<string> {
    if (isLocal()) return String((await worker("/razorpay-event", { event: JSON.stringify(event) })).runId);
    return triggerRazorpayEvent(serverEnv().TRIGGER_SECRET_KEY, event);
  },
  async startPipeline(userCompanyId: string, userId: string, idempotencyKey: string): Promise<string> {
    if (isLocal()) return String((await worker("/pipeline", { userCompanyId })).runId);
    return triggerCompanyPipeline(serverEnv().TRIGGER_SECRET_KEY, userCompanyId, userId, idempotencyKey);
  },
  async parseCv(userId: string, path: string): Promise<void> {
    if (isLocal()) {
      await worker("/parse-cv", { userId, path });
      return;
    }
    await triggerParseCv(serverEnv().TRIGGER_SECRET_KEY, userId, path);
  },
  async renderAssignment(assignmentId: string): Promise<void> {
    if (isLocal()) {
      await worker("/render-assignment", { assignmentId });
      return;
    }
    await triggerRenderAssignment(serverEnv().TRIGGER_SECRET_KEY, assignmentId);
  },
  /** C5: the "ready" email after an admin releases held drafts. */
  async draftsReady(gateId: string): Promise<void> {
    if (isLocal()) {
      await worker("/drafts-ready", { gateId });
      return;
    }
    await triggerDraftsReady(serverEnv().TRIGGER_SECRET_KEY, gateId);
  },
  completeToken(): (tokenId: string, output: unknown) => Promise<void> {
    if (isLocal()) return async (tokenId, output) => void (await worker("/complete-token", { tokenId, output: JSON.stringify(output) }));
    return triggerCompleteToken(serverEnv().TRIGGER_SECRET_KEY);
  },
};
