// Razorpay webhook processing (D129). Started by POST /api/webhooks/razorpay with idempotency key razorpay:{event_id}.
// Retries: Trigger.dev retries the whole run with backoff (docs, accessed 2026-10-14:
// https://trigger.dev/docs/tasks/overview); each Razorpay call inside has its own time limit.
import { schedules, task, wait } from "@trigger.dev/sdk";
import type { VerifiedWebhookEvent } from "@app/integrations/billing";
import { processRazorpayEvent, reconcileRazorpay } from "../billing-events";

export const razorpayEvent = task({
  id: "razorpay-event",
  maxDuration: 120,
  retry: { maxAttempts: 8, factor: 2, minTimeoutInMs: 2000, maxTimeoutInMs: 5 * 60_000, randomize: true },
  run: async (payload: VerifiedWebhookEvent) => ({ outcome: await processRazorpayEvent(payload, async (id, output) => { await wait.completeToken(id, output); }) }),
});

// Audit I5: once a day every open Razorpay subscription is read again and our row brought in line, so a payment event
// that never arrived cannot leave a paying user without access or a cancelled one with it. 02:40 UTC, a quiet hour.
// Same schedules.task form as the other scheduled tasks here (docs: https://trigger.dev/docs/tasks/scheduled).
export const billingReconcile = schedules.task({
  id: "billing-reconcile",
  cron: "40 2 * * *",
  maxDuration: 600,
  run: async () => reconcileRazorpay(async (id, output) => { await wait.completeToken(id, output); }),
});
