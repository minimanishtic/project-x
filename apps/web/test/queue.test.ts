import { describe, expect, it } from "vitest";
import { reviewQueue, waitedFor } from "../lib/queue";

const now = new Date("2026-10-24T12:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();

describe("review queue (D165)", () => {
  it("lists ready steps oldest first, skips held steps and Gate 1, and flags waits over 24 hours", () => {
    const gates = [
      { id: "a", kind: "g5", user_company_id: "u1", created_at: ago(3), ready_at: ago(3) },
      { id: "b", kind: "g3", user_company_id: "u2", created_at: ago(60), ready_at: ago(50) },
      { id: "c", kind: "g4", user_company_id: "u1", created_at: ago(90), ready_at: null },
      { id: "d", kind: "g1", user_company_id: null, created_at: ago(99), ready_at: ago(99) },
      { id: "e", kind: "g2", user_company_id: null, created_at: ago(26), ready_at: ago(26) },
    ];
    const q = reviewQueue(gates, new Map([["u1", "Acme"], ["u2", "Globex"]]), now);
    expect(q.map((i) => [i.id, i.label, i.company, i.waited, i.overdue])).toEqual([
      ["b", "Review a brief", "Globex", "2 days", true],
      ["e", "Review your shortlist", null, "1 day", true],
      ["a", "Approve messages", "Acme", "3 hours", false],
    ]);
    expect(q[0]!.href).toBe("/app/company/u2");
  });

  it("words short waits plainly", () => {
    expect(waitedFor(ago(0.2), now)).toBe("under an hour");
    expect(waitedFor(ago(1), now)).toBe("1 hour");
  });
});
