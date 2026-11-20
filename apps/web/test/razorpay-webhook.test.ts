// The Razorpay webhook request (D129): verify, start the run, reply. No database or Razorpay call in the request.
import { describe, expect, it, vi } from "vitest";
import type { VerifiedWebhookEvent } from "@app/integrations/billing";
import { acceptRazorpayWebhook } from "../lib/billing";

const event: VerifiedWebhookEvent = { id: "TnMzUcslTGalQt", type: "subscription.activated", subscriptionId: "sub_1", payment: null };
const headers = new Headers({ "x-razorpay-signature": "s", "x-razorpay-event-id": event.id });

describe("acceptRazorpayWebhook (D129)", () => {
  it("starts the processing run for a verified event and replies 200 with the run id", async () => {
    const start = vi.fn(async () => "run_123");
    const r = await acceptRazorpayWebhook("{}", headers, { verify: () => event, start });
    expect(r).toMatchObject({ status: 200, body: { received: true, run: "run_123" } });
    expect(start).toHaveBeenCalledWith(event);
  });

  it("rejects a bad signature with 400 and starts nothing", async () => {
    const start = vi.fn(async () => "run_x");
    const r = await acceptRazorpayWebhook("{}", headers, { verify: () => { throw new Error("Webhook signature does not match."); }, start });
    expect(r).toEqual({ status: 400, body: { error: "Invalid signature." } });
    expect(start).not.toHaveBeenCalled();
  });

  it("replies 500 when the run cannot be started, so Razorpay resends", async () => {
    const reported: unknown[] = [];
    const r = await acceptRazorpayWebhook("{}", headers, { verify: () => event, start: async () => { throw new Error("trigger down"); }, report: (e) => reported.push(e) });
    expect(r.status).toBe(500);
    expect(r.body).toEqual({ error: "Could not start processing; Razorpay will retry." });
    // Audit O8: a payment event we could not start processing is reported, not only answered with a 500.
    expect((reported[0] as Error).message).toBe("trigger down");
    // A bad signature is the sender's problem and is not reported as our error.
    const bad = await acceptRazorpayWebhook("{}", headers, { verify: () => { throw new Error("bad signature"); }, start: async () => "run", report: (e) => reported.push(e) });
    expect(bad.status).toBe(400);
    expect(reported).toHaveLength(1);
  });
});
