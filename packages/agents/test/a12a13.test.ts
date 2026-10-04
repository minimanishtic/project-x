import { describe, expect, it } from "vitest";
import { loadEngine } from "@app/engines";
import type { Claim } from "@app/schemas";
import { A12OutreachWriter, OPT_OUT_LINE, checkOutreach, criticFor, finaliseEmails, runWithCritic, ScriptedLlm, staleClaims, type A12Input, type A12Output } from "../src";

const engine = loadEngine("product");
const claims: Claim[] = [{ id: "c1", section: "product_signals", text: "Reviews mention a 6-step signup.", source_url: "https://reviews.test/1", observed_at: "2026-09-01", source_title: null }];
const input: A12Input = {
  sender_name: "Asha Rao",
  company_name: "Acme",
  contact: { first_name: "Ann", title: "VP Product" },
  angle: { id: "lead_with_problem", description: engine.config.outreach_angles[0]!.description, template: engine.templates.lead_with_problem! },
  problem: "Signup has 6 steps.",
  assignment_title: "Shorter signup for Acme",
  claims,
  matching_win: "Cut time to first transaction from 9 days to 3 days.",
};
const good: A12Output = {
  subject: "A shorter signup for Acme",
  body: "Hi Ann, reviews of Acme mention a 6-step signup. I wrote one page on how I would cut it, attached. At my last company I cut time to first transaction from 9 days to 3 days. Open to a 20 minute call next week?",
  follow_up_1: "Hi Ann, one more idea: ask profile questions after the first payment, not before.",
  follow_up_2: "Hi Ann, I will leave it here. The page is yours to use either way.",
  claim_ids_used: ["c1"],
};
const call = { userId: "u", campaignId: "c", step: "a12" };

describe("A12 outreach checks", () => {
  it("passes a specific, short email", () => expect(checkOutreach(input, good, engine.config)).toEqual([]));

  it("catches long, generic, invented and uncited drafts", () => {
    const errs = checkOutreach(input, {
      ...good,
      body: "Hi there — I helped grow revenue 300% at scale. " + "word ".repeat(140),
      claim_ids_used: ["c9"],
    }, engine.config).join(" | ");
    expect(errs).toMatch(/max 140/);
    expect(errs).toMatch(/em dashes/);
    expect(errs).toMatch(/not cited: c9/);
    expect(errs).toMatch(/does not mention the company/);
    expect(errs).toMatch(/numbers not in the win or the cited claims: 300%/);
  });

  it("adds signature and opt-out line in code to every email", () => {
    const f = finaliseEmails(good, "Asha Rao");
    for (const b of [f.initial, f.follow_up_1, f.follow_up_2]) expect(b.endsWith(OPT_OUT_LINE)).toBe(true);
  });

  it("flags claims older than 30 days at send time", () => {
    expect(staleClaims(claims, ["c1"], new Date("2026-10-15T00:00:00Z"))).toEqual(["c1"]);
    expect(staleClaims(claims, ["c1"], new Date("2026-09-20T00:00:00Z"))).toEqual([]);
  });
});

describe("A13 critic gate", () => {
  it("rejects on code rules without an LLM call, then passes after the rewrite", async () => {
    const tooLong = { ...good, body: good.body + " word".repeat(200) };
    const llm = new ScriptedLlm({ A12: [tooLong, good], A13: [{ pass: true, score: 8, reasons: [] }] });
    const actx = { llm, engine: engine.config, call };
    const critic = criticFor(actx, "email", "context", (d) => JSON.stringify(d), (d) => checkOutreach(input, d as A12Output, engine.config));
    // runWithCritic with the agent's own check disabled so the critic is what fails the first draft.
    const r = await runWithCritic({ ...A12OutreachWriter, check: undefined }, input, actx, critic);
    expect(r.critic.pass).toBe(true);
    expect(llm.requests.filter((q) => q.agent === "A13")).toHaveLength(1);
    expect(llm.requests[1]!.user).toContain("reviewer_feedback");
  });

  it("uses the mid tier to critique assignments", async () => {
    const llm = new ScriptedLlm({ A13: [{ pass: false, score: 4, reasons: ["generic"] }] });
    const v = await criticFor({ llm, engine: engine.config, call }, "assignment", "ctx", String)("draft");
    expect(v.pass).toBe(false);
    expect(llm.requests[0]!.tier).toBe("mid");
  });
});
