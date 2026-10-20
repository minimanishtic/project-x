import { describe, expect, it } from "vitest";
import { heldCompanyIds, isHeld, shownStatus } from "../lib/hold";

describe("concierge hold status (C5)", () => {
  const gates = [
    { kind: "g2", user_company_id: null, ready_at: null },
    { kind: "g3", user_company_id: "uc-held", ready_at: null },
    { kind: "g5", user_company_id: "uc-ready", ready_at: "2026-10-20T10:00:00Z" },
  ];

  it("treats only a company gate without ready_at as held", () => {
    expect(gates.map(isHeld)).toEqual([false, true, false]);
    expect([...heldCompanyIds(gates)]).toEqual(["uc-held"]);
  });

  it("shows 'held' instead of a Needs you status while drafts are with our team", () => {
    const held = heldCompanyIds(gates);
    expect(shownStatus("await_g3", held, "uc-held")).toBe("held");
    expect(shownStatus("await_g5", held, "uc-ready")).toBe("await_g5");
    expect(shownStatus("researching", held, "uc-held")).toBe("researching");
  });
});
