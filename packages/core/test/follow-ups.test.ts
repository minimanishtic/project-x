import { describe, expect, it } from "vitest";
import { addBusinessDays, nextFollowUp } from "../src/follow-ups";

const t = { follow_up_1_business_days: 5, follow_up_2_business_days: 10 };

describe("follow-up due dates (D168)", () => {
  it("skips weekends", () => {
    expect(addBusinessDays(new Date("2026-10-23T15:00:00Z"), 1).toISOString()).toBe("2026-10-26T15:00:00.000Z"); // Fri to Mon
  });

  it("follow-up 1 is due 5 business days after the first email is marked sent", () => {
    expect(nextFollowUp("initial", new Date("2026-10-23T15:00:00Z"), t)).toEqual({ kind: "follow_up_1", dueAt: new Date("2026-10-30T15:00:00Z") });
  });

  it("follow-up 2 is due the engine gap (10 - 5) after follow-up 1 is marked sent", () => {
    expect(nextFollowUp("follow_up_1", new Date("2026-11-02T09:00:00Z"), t)).toEqual({ kind: "follow_up_2", dueAt: new Date("2026-11-09T09:00:00Z") });
  });

  it("linkedin (D211): the message is ready as soon as the connection note is marked sent; the follow-up waits the engine gap", () => {
    const sent = new Date("2026-10-23T15:00:00Z");
    expect(nextFollowUp("initial", sent, t, "linkedin")).toEqual({ kind: "follow_up_1", dueAt: sent });
    expect(nextFollowUp("follow_up_1", new Date("2026-11-02T09:00:00Z"), t, "linkedin")).toEqual({ kind: "follow_up_2", dueAt: new Date("2026-11-09T09:00:00Z") });
  });

  it("nothing follows follow-up 2", () => {
    expect(nextFollowUp("follow_up_2", new Date(), t)).toBeNull();
  });
});
