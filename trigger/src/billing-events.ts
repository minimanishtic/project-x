// Razorpay webhook processing outside the request (D129): used by the Trigger.dev task `razorpay-event` and the
// local worker. Razorpay calls get a time limit and no inline retry loop; the task's own retries handle failures
// (handleRazorpayEvent marks an event processed only after its work is done, so a retried run processes it; audit I5).
// reconcileRazorpay is the daily check that brings our rows in line with Razorpay when an event never arrived.
import { serverEnv } from "@app/core/env";
import { FixtureStore } from "@app/integrations/base";
import type { VerifiedWebhookEvent } from "@app/integrations/billing";
import { handleRazorpayEvent, reconcileRazorpaySubscriptions, type RazorpayOutcome, type ReconcileResult } from "@app/integrations/billing/events";
import { DbLedger, createServiceClient } from "@app/integrations/db";
import { RAZORPAY_TIMEOUT_MS, RazorpayAdapter } from "@app/integrations/razorpay";

function billingDeps() {
  const env = serverEnv();
  const db = createServiceClient(env);
  const provider = new RazorpayAdapter(
    // Payments are never replayed from fixtures. maxAttempts 1: no inline retry loop inside a run (D129).
    { mode: env.FIXTURE_MODE === "replay" ? "off" : env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(db), retry: { maxAttempts: 1 } },
    { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET, planId: env.RAZORPAY_PLAN_ID, appEnv: env.APP_ENV, timeoutMs: RAZORPAY_TIMEOUT_MS },
  );
  return { env, db, provider };
}

export async function processRazorpayEvent(
  event: VerifiedWebhookEvent,
  completeToken: (tokenId: string, output: unknown) => Promise<void>,
): Promise<RazorpayOutcome> {
  const { db, provider } = billingDeps();
  return handleRazorpayEvent({ db, provider, completeToken }, event);
}

/**
 * Daily check of every open Razorpay subscription against Razorpay (audit I5). Alerts when a row had drifted (an event
 * was lost) or a subscription could not be read. Skipped when Razorpay keys are not set.
 */
export async function reconcileRazorpay(completeToken: (tokenId: string, output: unknown) => Promise<void>): Promise<ReconcileResult | { skipped: string }> {
  const { env, db, provider } = billingDeps();
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) return { skipped: "Razorpay keys are not set" };
  const result = await reconcileRazorpaySubscriptions({ db, provider, completeToken });
  if (result.changed.length || result.failed.length) {
    const { createOpsAlerter } = await import("@app/integrations/ops");
    await createOpsAlerter({ webhookUrl: env.N8N_ALERT_WEBHOOK_URL, appEnv: env.APP_ENV }).send({
      level: "warning",
      kind: "billing_reconcile",
      title: `Billing check: ${result.changed.length} subscription(s) corrected from Razorpay, ${result.failed.length} could not be read`,
      details: { checked: result.checked, changed: result.changed.map((c) => ({ subscription: c.subscriptionId, from: c.from, to: c.to })), failed: result.failed.map((f) => ({ subscription: f.subscriptionId, error: f.error })) },
    });
  }
  return result;
}
