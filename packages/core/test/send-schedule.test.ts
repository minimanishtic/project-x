import { describe, expect, it } from "vitest";
import { canSendNow, inBusinessHours, jitterMinutes, recipientTimezone } from "../src/send-schedule";

// 2026-10-05 is a Monday. 14:00 UTC = 10:00 New York (EDT) = 19:30 Kolkata.
const mon14utc = new Date("2026-10-05T14:00:00Z");
const base = { now: mon14utc, globalPause: false, mailboxStatus: "connected", cap: 10, sentLast24h: 0, lastSentAt: null, messageId: "m1", recipientTz: "America/New_York" };

describe("send schedule (4.2)", () => {
  it("uses the company HQ timezone, then the user's, then UTC", () => {
    expect(recipientTimezone("US", "Asia/Kolkata")).toBe("America/New_York");
    expect(recipientTimezone("in", null)).toBe("Asia/Kolkata");
    expect(recipientTimezone(null, "Europe/London")).toBe("Europe/London");
    expect(recipientTimezone(null, "Not/AZone")).toBe("UTC");
  });

  it("sends only on weekdays between 09:00 and 17:00 recipient time", () => {
    expect(inBusinessHours(mon14utc, "America/New_York")).toBe(true);
    expect(inBusinessHours(mon14utc, "Asia/Kolkata")).toBe(false);
    expect(inBusinessHours(new Date("2026-10-04T14:00:00Z"), "America/New_York")).toBe(false); // Sunday
    expect(inBusinessHours(new Date("2026-10-05T13:00:00Z"), "America/New_York")).toBe(true); // 09:00 exactly
    expect(inBusinessHours(new Date("2026-10-05T21:00:00Z"), "America/New_York")).toBe(false); // 17:00
  });

  it("applies pause, mailbox status, daily cap and spacing in that order", () => {
    expect(canSendNow(base)).toEqual({ send: true });
    expect(canSendNow({ ...base, globalPause: true })).toEqual({ send: false, reason: "paused" });
    expect(canSendNow({ ...base, mailboxStatus: "revoked" })).toEqual({ send: false, reason: "mailbox_not_connected" });
    expect(canSendNow({ ...base, sentLast24h: 10 })).toEqual({ send: false, reason: "daily_cap" });
    expect(canSendNow({ ...base, lastSentAt: new Date(mon14utc.getTime() - 19 * 60_000) })).toEqual({ send: false, reason: "spacing" });
    expect(canSendNow({ ...base, lastSentAt: new Date(mon14utc.getTime() - 41 * 60_000) })).toEqual({ send: true });
    expect(canSendNow({ ...base, recipientTz: "Asia/Kolkata" })).toEqual({ send: false, reason: "outside_hours" });
  });

  it("keeps the same jitter for the same message", () => {
    expect(jitterMinutes("abc")).toBe(jitterMinutes("abc"));
    expect(jitterMinutes("abc")).toBeGreaterThanOrEqual(0);
    expect(jitterMinutes("abc")).toBeLessThanOrEqual(20);
  });
});
