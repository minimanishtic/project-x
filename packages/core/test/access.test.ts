import { describe, expect, it } from "vitest";
import { grantsAccess } from "../src/access";

const now = new Date("2026-10-13T00:00:00Z");
const future = "2026-11-13T00:00:00Z";
const past = "2026-10-01T00:00:00Z";

describe("grantsAccess (D18, D126)", () => {
  it("grants access while active or trialing within the paid period", () => {
    expect(grantsAccess({ provider: "razorpay", status: "active", provider_status: "active", current_period_end: future }, now)).toBe(true);
    expect(grantsAccess({ provider: "stripe", status: "trialing", current_period_end: null }, now)).toBe(true);
    expect(grantsAccess({ provider: "manual", status: "active", provider_status: "manual", current_period_end: past }, now)).toBe(false);
  });

  it("keeps access while Razorpay retries a failed renewal (pending), and removes it at halted", () => {
    expect(grantsAccess({ provider: "razorpay", status: "past_due", provider_status: "pending", current_period_end: future }, now)).toBe(true);
    expect(grantsAccess({ provider: "razorpay", status: "unpaid", provider_status: "halted", current_period_end: future }, now)).toBe(false);
    expect(grantsAccess({ provider: "razorpay", status: "past_due", provider_status: "pending", current_period_end: past }, now)).toBe(false);
  });

  it("does not extend the pending rule to other providers or states", () => {
    expect(grantsAccess({ provider: "stripe", status: "past_due", provider_status: null, current_period_end: future }, now)).toBe(false);
    expect(grantsAccess({ provider: "razorpay", status: "canceled", provider_status: "cancelled", current_period_end: future }, now)).toBe(false);
    expect(grantsAccess(null, now)).toBe(false);
  });
});
