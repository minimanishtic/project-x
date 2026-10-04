import { describe, expect, it, vi } from "vitest";
import { ScriptedLlm } from "@app/agents";
import { loadEngine } from "@app/engines";
import { mapStakeholders } from "../src/stages/stakeholders";

const engine = loadEngine("product").config;
const call = { userId: "u", campaignId: "c", step: "stakeholders" };
const now = new Date("2026-10-04T00:00:00Z");
const people = [
  { apollo_id: "p1", first_name: "Ann", title: "VP Product" },
  { apollo_id: "p2", first_name: "Bo", title: "Head of Product" },
  { apollo_id: "p3", first_name: "Cy", title: "Group Product Manager" },
  { apollo_id: "p4", first_name: "Di", title: "Product Recruiter" },
];
const llm = () =>
  new ScriptedLlm({
    A11: [{ ranked: [
      { apollo_id: "p1", map_title: "VP Product", reason: "r" },
      { apollo_id: "p2", map_title: "Head of Product", reason: "r" },
      { apollo_id: "p3", map_title: "Group Product Manager", reason: "r" },
      { apollo_id: "p4", map_title: "Product Recruiter", reason: "r" },
    ] }],
  });
const enrichAll = vi.fn(async (ids: string[]) =>
  ids.map((id) => ({ apollo_id: id, name: id.toUpperCase(), title: "t", email: `${id}@acme.test`, email_status: id === "p3" ? ("unverified" as const) : ("verified" as const) })),
);
const fresh = { lastTouchedAt: null, usersThisWeek: 0 };
const company = { name: "Acme", domain: "acme.test", size: "201-500" };

describe("stakeholder stage", () => {
  it("picks up to 3 verified contacts in stakeholder-map order", async () => {
    const r = await mapStakeholders({ llm: llm(), engine, call }, { apollo: { searchPeople: vi.fn(async () => people), enrich: enrichAll }, touches: async () => fresh, suppressed: async () => false }, { company, cycleContactsRemaining: 45, now });
    expect(r.contacts.map((c) => c.apollo_id)).toEqual(["p1", "p2", "p4"]);
    expect(r.blocked).toEqual([{ apollo_id: "p3", reason: "no verified email" }]);
  });

  it("skips recently contacted people before spending credits and moves to the next title", async () => {
    const enrich = vi.fn(enrichAll);
    const touches = async (id: string) => (id === "p1" ? { lastTouchedAt: "2026-09-20T00:00:00Z", usersThisWeek: 0 } : id === "p2" ? { lastTouchedAt: null, usersThisWeek: 2 } : fresh);
    const r = await mapStakeholders({ llm: llm(), engine, call }, { apollo: { searchPeople: vi.fn(async () => people), enrich }, touches, suppressed: async () => false }, { company, cycleContactsRemaining: 45, now });
    expect(enrich.mock.calls.flat(2)).not.toContain("p1");
    expect(r.blocked.map((b) => b.reason)).toEqual(expect.arrayContaining(["contacted by a user in the last 30 days", "function head already contacted by 2 users this week"]));
    expect(r.contacts.map((c) => c.apollo_id)).toEqual(["p4"]);
  });

  it("marks the company no_contact_available when nobody is reachable", async () => {
    const r = await mapStakeholders({ llm: llm(), engine, call }, { apollo: { searchPeople: vi.fn(async () => []), enrich: enrichAll }, touches: async () => fresh, suppressed: async () => false }, { company, cycleContactsRemaining: 45, now });
    expect(r.noContactAvailable).toBe(true);
  });

  it("honours the suppression list and the cycle cap", async () => {
    const r = await mapStakeholders({ llm: llm(), engine, call }, { apollo: { searchPeople: vi.fn(async () => people), enrich: enrichAll }, touches: async () => fresh, suppressed: async (e) => e === "p1@acme.test" }, { company, cycleContactsRemaining: 1, now });
    expect(r.contacts.map((c) => c.apollo_id)).toEqual(["p2"]);
    expect(r.blocked).toEqual(expect.arrayContaining([{ apollo_id: "p1", reason: "on the suppression list" }]));
  });
});
