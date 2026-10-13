// Razorpay webhook processing (D129). Started by POST /api/webhooks/razorpay with idempotency key razorpay:{event_id}.
// Retries: Trigger.dev retries the whole run with backoff (docs, accessed 2026-10-14:
// https://trigger.dev/docs/tasks/overview); each Razorpay call inside has its own time limit.
import { task, wait } from "@trigger.dev/sdk";
import type { VerifiedWebhookEvent } from "@app/integrations/billing";
import { processRazorpayEvent } from "../billing-events";

export const razorpayEvent = task({
  id: "razorpay-event",
  maxDuration: 120,
  retry: { maxAttempts: 8, factor: 2, minTimeoutInMs: 2000, maxTimeoutInMs: 5 * 60_000, randomize: true },
  run: async (payload: VerifiedWebhookEvent) => ({ outcome: await processRazorpayEvent(payload, async (id, output) => { await wait.completeToken(id, output); }) }),
});
