import { describe, expect, it } from "vitest";
import { effortStats } from "../lib/scoreboard";

describe("effort scoreboard (D166)", () => {
  it("counts research, approved briefs, sent emails and replies", () => {
    const companies = ["proposed", "rejected", "researching", "await_g3", "await_g4", "await_g5", "tracking", "failed"].map((status) => ({ status }));
    const messages = [
      { kind: "initial", status: "sent", reply_type: "interested" },
      { kind: "initial", status: "sent", reply_type: null },
      { kind: "follow_up_1", status: "sent", reply_type: null },
      { kind: "initial", status: "draft", reply_type: null },
    ];
    expect(effortStats(companies, messages)).toEqual({ researched: 4, briefsApproved: 3, sent: 3, replies: 1 });
  });
});
