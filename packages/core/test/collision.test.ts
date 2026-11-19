import { describe, expect, it } from "vitest";
import { pickContacts, type ContactCandidate, type TouchInfo } from "../src/collision";

const now = new Date("2026-11-20T12:00:00Z");
const fresh: TouchInfo = { lastTouchedAt: null, usersThisWeek: 0 };
const opts = { min: 1, max: 2, now, functionHeadPriorityMax: 2 };
const person = (id: string, priority: number, over: Partial<ContactCandidate> = {}): ContactCandidate => ({ id, title: "Head of Product Marketing", priority, email: null, emailVerified: false, ...over });

describe("pickContacts", () => {
  it("email (default): a person without a verified email is not picked", () => {
    const r = pickContacts([person("a", 1), person("b", 2, { email: "b@acme.test", emailVerified: true })], () => fresh, () => false, opts);
    expect(r.picked.map((c) => c.id)).toEqual(["b"]);
    expect(r.blocked).toEqual([{ candidate: person("a", 1), reason: "no verified email" }]);
  });

  it("linkedin: a person needs no email", () => {
    const r = pickContacts([person("li:dana", 1), person("li:omar", 2)], () => fresh, () => false, { ...opts, channel: "linkedin" });
    expect(r.picked.map((c) => c.id)).toEqual(["li:dana", "li:omar"]);
    expect(r.noContactAvailable).toBe(false);
  });

  it("linkedin: the do-not-contact list is checked with the person's id (the profile link)", () => {
    const asked: string[] = [];
    const r = pickContacts([person("li:dana", 1), person("li:omar", 2)], () => fresh, (key) => { asked.push(key); return key === "li:dana"; }, { ...opts, channel: "linkedin" });
    expect(asked).toEqual(["li:dana", "li:omar"]);
    expect(r.picked.map((c) => c.id)).toEqual(["li:omar"]);
    expect(r.blocked[0]).toMatchObject({ reason: "on the suppression list" });
  });

  it("linkedin: someone another user contacted in the last 30 days is skipped", () => {
    const recent: TouchInfo = { lastTouchedAt: "2026-11-10T12:00:00Z", usersThisWeek: 0 };
    const r = pickContacts([person("li:dana", 1), person("li:omar", 2)], (id) => (id === "li:dana" ? recent : fresh), () => false, { ...opts, channel: "linkedin" });
    expect(r.picked.map((c) => c.id)).toEqual(["li:omar"]);
    expect(r.blocked[0]).toMatchObject({ reason: "contacted by a user in the last 30 days" });
  });
});
