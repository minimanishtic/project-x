import { describe, expect, it } from "vitest";
import { heldCompanyIds, isHeld, shownStatus } from "../lib/hold";
import { COMPANY_STATUS, MESSAGE_STATUS, assignmentPlaceholder } from "../lib/status-labels";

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

// Audit W7: deliberate stops were shown as "Failed: our team is on it", and a paused cycle left its companies on "Running".
describe("honest company statuses (audit W7)", () => {
  const none = new Set<string>();

  it("shows a deliberate stop with its reason, never as a failure", () => {
    expect(shownStatus("stopped", none, "uc", { stopReason: "brief_not_approved" })).toBe("stopped:brief_not_approved");
    expect(shownStatus("stopped", none, "uc", { stopReason: "needs_review" })).toBe("stopped:needs_review");
    expect(shownStatus("stopped", none, "uc", { stopReason: "data_source_refused" })).toBe("stopped:data_source_refused");
    expect(shownStatus("stopped", none, "uc", { stopReason: null })).toBe("stopped");
    expect(shownStatus("failed", none, "uc", { stopReason: null })).toBe("failed");
  });

  it("shows work that is not running because the cycle is paused as paused, and leaves finished or waiting companies alone", () => {
    for (const s of ["researching", "enriching", "drafting"]) expect(shownStatus(s, none, "uc", { campaignPaused: true })).toBe("paused");
    for (const s of ["await_g3", "tracking", "done", "rejected", "stopped", "failed"]) expect(shownStatus(s, none, "uc", { campaignPaused: true })).toBe(s);
    expect(shownStatus("researching", none, "uc", { campaignPaused: false })).toBe("researching");
  });

  it("has a plain label for every status the pipeline can set, with no promise of an email for a stopped company", () => {
    for (const s of ["stopped", "stopped:brief_not_approved", "stopped:needs_review", "stopped:data_source_refused", "paused", "failed", "researching", "await_g3", "insufficient_evidence", "no_contact_available"]) {
      expect(COMPANY_STATUS[s]?.label, s).toBeTruthy();
    }
    expect(COMPANY_STATUS["stopped:brief_not_approved"]!.label).toBe("Stopped: no brief was approved");
    expect(COMPANY_STATUS["stopped:needs_review"]!.label).toBe("Stopped: with our team for a check");
    expect(COMPANY_STATUS.failed!.label).toBe("Failed: our team has been alerted");
    for (const s of ["stopped", "stopped:brief_not_approved", "stopped:needs_review", "stopped:data_source_refused", "failed", "insufficient_evidence"]) {
      expect(assignmentPlaceholder(s), s).not.toMatch(/email/i);
    }
    expect(assignmentPlaceholder("researching")).toBe("Running: researching and writing.");
    expect(assignmentPlaceholder("held")).toMatch(/email when it is ready/);
  });

  // D241: a status is shown in one of five states, each with its own colour: needs you, running, done, failed, idle.
  it("puts every status in one of the five states a user sees", () => {
    for (const [key, s] of Object.entries(COMPANY_STATUS)) expect(["needs", "running", "done", "failed", "idle"], key).toContain(s.tone);
    const tone = (k: string) => COMPANY_STATUS[k]!.tone;
    expect(["proposed", "await_g3", "await_g4", "await_g5"].map(tone)).toEqual(["needs", "needs", "needs", "needs"]);
    expect(["researching", "enriching", "drafting", "sending", "held"].map(tone)).toEqual(["running", "running", "running", "running", "running"]);
    expect(["tracking", "done"].map(tone)).toEqual(["done", "done"]);
    expect(tone("failed")).toBe("failed");
    // A deliberate stop, a search on hold and a skipped company are not failures (audit W7).
    expect(["stopped", "stopped:needs_review", "paused", "rejected", "no_contact_available", "queued"].map(tone)).toEqual(["idle", "idle", "idle", "idle", "idle", "idle"]);
  });

  // The messages page used to print the database's own word ("| draft"). Every status a message can have gets a label.
  it("names every status a message can have, in the user's words", () => {
    const all = ["draft", "admin_review", "approved", "scheduled", "sending", "send_unknown", "sent", "skipped", "cancelled", "bounced"];
    for (const s of all) {
      expect(MESSAGE_STATUS[s]?.label, s).toBeTruthy();
      expect(["needs", "running", "done", "failed", "idle"], s).toContain(MESSAGE_STATUS[s]!.tone);
    }
    expect(MESSAGE_STATUS.approved).toEqual({ label: "Ready to send", tone: "needs" });
    expect(MESSAGE_STATUS.sent).toEqual({ label: "Sent", tone: "done" });
    expect(MESSAGE_STATUS.send_unknown!.tone).toBe("needs");
    expect(MESSAGE_STATUS.bounced!.tone).toBe("failed");
    expect(MESSAGE_STATUS.skipped!.tone).toBe("idle");
  });
});
