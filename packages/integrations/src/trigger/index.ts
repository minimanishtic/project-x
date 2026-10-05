// Server-side Trigger.dev calls from the web app (complete a gate token, start a run).
// Docs (accessed 2026-10-04): https://trigger.dev/docs/wait-for-token
import { configure, wait } from "@trigger.dev/sdk";
import { NeedsKeyError } from "@app/core/env";

let configured = false;
function ensureConfigured(secretKey: string | undefined): void {
  if (!secretKey) throw new NeedsKeyError("TRIGGER_SECRET_KEY");
  if (!configured) {
    configure({ accessToken: secretKey });
    configured = true;
  }
}

export type CompleteToken = (tokenId: string, output: unknown) => Promise<void>;

export function triggerCompleteToken(secretKey: string | undefined): CompleteToken {
  return async (tokenId, output) => {
    ensureConfigured(secretKey);
    await wait.completeToken(tokenId, output);
  };
}

/** Starts the campaign workflow (task id "campaign"), idempotent per campaign. */
export async function triggerCampaignRun(secretKey: string | undefined, campaignId: string, userId: string): Promise<string> {
  ensureConfigured(secretKey);
  const { tasks } = await import("@trigger.dev/sdk");
  const handle = await tasks.trigger("campaign", { campaignId }, { idempotencyKey: `campaign:${campaignId}`, tags: [`user:${userId}`] });
  return handle.id;
}

/** Re-runs one company pipeline (admin retry), keeping the per-user concurrency key. */
export async function triggerCompanyPipeline(secretKey: string | undefined, userCompanyId: string, userId: string, idempotencyKey: string): Promise<string> {
  ensureConfigured(secretKey);
  const { tasks } = await import("@trigger.dev/sdk");
  const h = await tasks.trigger("company-pipeline", { userCompanyId }, { concurrencyKey: userId, idempotencyKey });
  return h.id;
}

export async function triggerParseCv(secretKey: string | undefined, userId: string, path: string): Promise<string> {
  ensureConfigured(secretKey);
  const { tasks } = await import("@trigger.dev/sdk");
  const h = await tasks.trigger("parse-cv", { userId, path }, { idempotencyKey: `parse-cv:${userId}:${path}` });
  return h.id;
}

export async function triggerRenderAssignment(secretKey: string | undefined, assignmentId: string): Promise<string> {
  ensureConfigured(secretKey);
  const { tasks } = await import("@trigger.dev/sdk");
  const h = await tasks.trigger("render-assignment", { assignmentId }, { idempotencyKey: `render:${assignmentId}` });
  return h.id;
}
