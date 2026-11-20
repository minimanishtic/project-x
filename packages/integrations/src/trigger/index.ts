// Server-side Trigger.dev calls from the web app (complete a gate token, start a run).
// Docs (accessed 2026-10-04): https://trigger.dev/docs/wait-for-token
import { configure, wait } from "@trigger.dev/sdk";
import { idempotencyKey as idempotencyKeyFor } from "@app/core";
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
/**
 * `idempotencyKey`: the default starts one run per campaign. A resume passes its own key (audit P5): Trigger.dev returns
 * the earlier run for a key whose run completed or was cancelled, and clears the key only when that run failed
 * (https://trigger.dev/docs/idempotency).
 */
export async function triggerCampaignRun(secretKey: string | undefined, campaignId: string, userId: string, idempotencyKey = `campaign:${campaignId}`): Promise<string> {
  ensureConfigured(secretKey);
  const { tasks } = await import("@trigger.dev/sdk");
  const handle = await tasks.trigger("campaign", { campaignId }, { idempotencyKey, tags: [`user:${userId}`] });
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

/** One "ready" email per released gate (C5). Key drafts-ready:{gate_id}, global scope (see triggerRazorpayEvent). */
export async function triggerDraftsReady(secretKey: string | undefined, gateId: string): Promise<string> {
  ensureConfigured(secretKey);
  const { idempotencyKeys, tasks } = await import("@trigger.dev/sdk");
  const key = await idempotencyKeys.create(idempotencyKeyFor.draftsReady(gateId), { scope: "global" });
  const h = await tasks.trigger("drafts-ready", { gateId }, { idempotencyKey: key });
  return h.id;
}

export async function triggerRenderAssignment(secretKey: string | undefined, assignmentId: string): Promise<string> {
  ensureConfigured(secretKey);
  const { tasks } = await import("@trigger.dev/sdk");
  const h = await tasks.trigger("render-assignment", { assignmentId }, { idempotencyKey: `render:${assignmentId}` });
  return h.id;
}

/**
 * Starts Razorpay webhook processing (task id "razorpay-event", D129). The key razorpay:{event_id} is created with
 * global scope: from a backend, a raw string key defaults to "run" scope in SDK 4.3.1+, so the scope is explicit.
 * Trigger.dev returns the existing run for a repeated key and keeps keys 30 days by default, so a resend cannot start
 * a second run. Docs (accessed 2026-10-14): https://trigger.dev/docs/idempotency
 */
export async function triggerRazorpayEvent(secretKey: string | undefined, event: { id: string; type: string; subscriptionId: string | null; payment: unknown }): Promise<string> {
  ensureConfigured(secretKey);
  const { idempotencyKeys, tasks } = await import("@trigger.dev/sdk");
  const idempotencyKey = await idempotencyKeys.create(idempotencyKeyFor.razorpay(event.id), { scope: "global" });
  const h = await tasks.trigger("razorpay-event", event, { idempotencyKey });
  return h.id;
}
