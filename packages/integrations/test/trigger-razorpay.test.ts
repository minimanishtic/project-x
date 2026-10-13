import { describe, expect, it, vi } from "vitest";

const create = vi.fn(async (key: string, opts: { scope: string }) => `ik:${opts.scope}:${key}`);
const trigger = vi.fn(async () => ({ id: "run_abc" }));
vi.mock("@trigger.dev/sdk", () => ({ configure: vi.fn(), wait: {}, idempotencyKeys: { create }, tasks: { trigger } }));

describe("triggerRazorpayEvent (D129)", () => {
  it("starts razorpay-event with a global-scope idempotency key razorpay:{event_id}", async () => {
    const { triggerRazorpayEvent } = await import("../src/trigger");
    const event = { id: "TnMzUcslTGalQt", type: "subscription.charged", subscriptionId: "sub_1", payment: null };
    expect(await triggerRazorpayEvent("tr_dev_x", event)).toBe("run_abc");
    expect(create).toHaveBeenCalledWith("razorpay:TnMzUcslTGalQt", { scope: "global" });
    expect(trigger).toHaveBeenCalledWith("razorpay-event", event, { idempotencyKey: "ik:global:razorpay:TnMzUcslTGalQt" });
  });

  it("refuses an event id that would break the key format", async () => {
    const { triggerRazorpayEvent } = await import("../src/trigger");
    await expect(triggerRazorpayEvent("tr_dev_x", { id: "a:b", type: "x", subscriptionId: null, payment: null })).rejects.toThrow(/must not contain/);
  });

  it("needs the Trigger.dev key", async () => {
    const { triggerRazorpayEvent } = await import("../src/trigger");
    await expect(triggerRazorpayEvent(undefined, { id: "e1", type: "x", subscriptionId: null, payment: null })).rejects.toThrow(/TRIGGER_SECRET_KEY/);
  });
});
