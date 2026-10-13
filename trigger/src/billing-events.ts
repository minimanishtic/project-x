// Razorpay webhook processing outside the request (D129): used by the Trigger.dev task `razorpay-event` and the
// local worker. Razorpay calls get a time limit and no inline retry loop; the task's own retries handle failures
// (handleRazorpayEvent removes its dedupe marker on failure, so a retried run processes the event).
import { serverEnv } from "@app/core/env";
import { FixtureStore } from "@app/integrations/base";
import type { VerifiedWebhookEvent } from "@app/integrations/billing";
import { handleRazorpayEvent, type RazorpayOutcome } from "@app/integrations/billing/events";
import { DbLedger, createServiceClient } from "@app/integrations/db";
import { RAZORPAY_TIMEOUT_MS, RazorpayAdapter } from "@app/integrations/razorpay";

export async function processRazorpayEvent(
  event: VerifiedWebhookEvent,
  completeToken: (tokenId: string, output: unknown) => Promise<void>,
): Promise<RazorpayOutcome> {
  const env = serverEnv();
  const db = createServiceClient(env);
  const provider = new RazorpayAdapter(
    // Payments are never replayed from fixtures. maxAttempts 1: no inline retry loop inside a run (D129).
    { mode: env.FIXTURE_MODE === "replay" ? "off" : env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(db), retry: { maxAttempts: 1 } },
    { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET, planId: env.RAZORPAY_PLAN_ID, appEnv: env.APP_ENV, timeoutMs: RAZORPAY_TIMEOUT_MS },
  );
  return handleRazorpayEvent({ db, provider, completeToken }, event);
}
