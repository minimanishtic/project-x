// Between the user's approval at the last review step and the background run applying it there is a gap of some
// seconds (11 on staging, 2026-11-23). The messages page must say so and update by itself, not look unchanged.
import { describe, expect, it } from "vitest";
import { approvalState } from "../lib/approval-state";

const now = new Date("2026-11-23T07:28:20Z");
const decided = (secondsAgo: number) => ({ status: "decided", decided_at: new Date(now.getTime() - secondsAgo * 1000).toISOString() });

describe("approvalState", () => {
  it("is 'applying' while the company still waits at the review step and the gate was just decided", () => {
    expect(approvalState("await_g5", decided(3), now)).toBe("applying");
  });

  it("is 'slow' when the run has not picked the decision up after two minutes", () => {
    expect(approvalState("await_g5", decided(121), now)).toBe("slow");
  });

  it("is 'none' before the decision, once the run has moved the company on, and when there is no gate", () => {
    expect(approvalState("await_g5", { status: "waiting", decided_at: null }, now)).toBe("none");
    expect(approvalState("tracking", decided(3), now)).toBe("none");
    expect(approvalState("await_g5", null, now)).toBe("none");
  });
});
