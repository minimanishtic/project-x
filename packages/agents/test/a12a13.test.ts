import { describe, expect, it } from "vitest";
import { loadEngine } from "@app/engines";
import type { Claim } from "@app/schemas";
import { A12OutreachWriter, A13Critic, ASSIGNMENT_CRITIC_RULES, assignmentCritic, checkOutreach, criticFor, emailCritic, finaliseEmails, renderEmailForCritic, runWithCritic, ScriptedLlm, staleClaims, type A12Input, type A12Output, type A8Input } from "../src";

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

  it("checks subject length, numbers in the subject and plain text when the engine asks (PMM, D157)", () => {
    const pmm = loadEngine("pmm").config;
    expect(checkOutreach(input, good, pmm)).toEqual([]);
    expect(checkOutreach(input, good, engine.config)).toEqual([]); // product sets none of these
    const errs = checkOutreach(input, {
      ...good,
      subject: "Acme",
      body: good.body + " See https://acme.test/x or <b>this</b> or [page](https://x.test) \u{1F680}",
      follow_up_1: "Hi Ann, ![meme](https://img.test/m.gif)",
    }, pmm).join(" | ");
    expect(errs).toMatch(/subject is 1 words; use 2 to 6/);
    expect(errs).toMatch(/first email: no links/);
    expect(errs).toMatch(/first email: plain text only, no HTML/);
    expect(errs).toMatch(/first email: plain text only, no Markdown links or images/);
    expect(errs).toMatch(/first email: no emoji/);
    expect(errs).toMatch(/follow_up_1: plain text only, no Markdown links or images/);
    expect(checkOutreach(input, { ...good, subject: "Seven ideas for Acme in 2026 and beyond today" }, pmm).join(" | ")).toMatch(/subject is 9 words/);
    expect(checkOutreach(input, { ...good, subject: "3 ideas for Acme" }, pmm)).toContain("no numbers in the subject line");
    // D181: digits inside the company name are not numbers.
    expect(checkOutreach({ ...input, company_name: "6sense" }, { ...good, subject: "Idea for 6sense", body: good.body.replace(/Acme/g, "6sense") }, pmm)).not.toContain("no numbers in the subject line");
  });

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

  it("puts the brief link on its own line in the first email only (D158)", () => {
    const f = finaliseEmails(good, "Asha Rao", "http://localhost:3000/b/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    expect(f.initial.endsWith("\n\nhttp://localhost:3000/b/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\n\nAsha Rao")).toBe(true);
    for (const b of [f.follow_up_1, f.follow_up_2]) expect(b).not.toContain("/b/");
    expect(renderEmailForCritic(good, "Asha Rao", "http://localhost:3000/b/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")).toContain("/b/AAAA");
  });
  it("adds the signature in code to every email, and no opt-out line (D154)", () => {
    const f = finaliseEmails(good, "Asha Rao");
    for (const b of [f.initial, f.follow_up_1, f.follow_up_2]) {
      expect(b.endsWith("Asha Rao")).toBe(true);
      expect(b).not.toMatch(/no thanks|opt.?out|unsubscribe/i);
    }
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
    const critic = emailCritic(actx, input);
    // runWithCritic with the agent's own check disabled so the critic is what fails the first draft.
    const r = await runWithCritic({ ...A12OutreachWriter, check: undefined }, input, actx, critic);
    expect(r.critic.pass).toBe(true);
    expect(llm.requests.filter((q) => q.agent === "A13")).toHaveLength(1);
    expect(llm.requests[1]!.user).toContain("reviewer_feedback");
  });

  const evidence = { company: "Acme", problem: "Signup has 6 steps.", claims, matching_win: input.matching_win };

  it("uses the mid tier to critique assignments", async () => {
    const llm = new ScriptedLlm({ A13: [{ pass: false, score: 4, reasons: ["generic"] }] });
    const v = await criticFor({ llm, engine: engine.config, call }, "assignment", evidence, String)("draft");
    expect(v.pass).toBe(false);
    expect(llm.requests[0]!.tier).toBe("mid");
  });

  it("judges assignments with the assignment rubric, not email rules", () => {
    const sys = A13Critic.system({ kind: "assignment", draft: "d", evidence: { ...evidence, assignment_title: null, template_id: null, template_guidance: null } }, engine.config);
    for (const r of ASSIGNMENT_CRITIC_RULES) expect(sys).toContain(r);
    expect(sys).toMatch(/not an email: do not ask for a greeting, sign-off or a stated ask/);
    expect(sys).not.toMatch(/opt-out/);
    expect(sys).not.toMatch(/30 seconds/);
    const email = A13Critic.system({ kind: "email", draft: "d", evidence: { ...evidence, assignment_title: null, template_id: null, template_guidance: null } }, engine.config);
    expect(email).toMatch(/Every email references one specific signal/);
    expect(email).not.toMatch(/opt-out/);
  });

  it("always shows the critic the whole draft, even when the evidence is too large (D184)", async () => {
    const llm = new ScriptedLlm({ A13: [{ pass: true, score: 8, reasons: [] }] });
    const big = { ...evidence, claims: Array.from({ length: 400 }, (_, k) => ({ ...claims[0]!, id: `c${k}`, text: "x".repeat(200) })) };
    const draft = `START ${"y".repeat(9000)} END-OF-DRAFT`;
    const r = await criticFor({ llm, engine: engine.config, call }, "assignment", big, String)(draft);
    expect(r.pass).toBe(true);
    expect(llm.requests[0]!.user).toContain("END-OF-DRAFT");
  });

  it("passes the evidence (problem, cited claims with sources, matching win) to the critic", async () => {
    const llm = new ScriptedLlm({ A13: [{ pass: true, score: 8, reasons: [] }] });
    await criticFor({ llm, engine: engine.config, call }, "assignment", evidence, String)("draft");
    const user = llm.requests[0]!.user;
    expect(user).toContain("https://reviews.test/1");
    expect(user).toContain("Signup has 6 steps.");
    expect(user).toContain(input.matching_win);
  });

  it("fails loudly when called without cited evidence", () => {
    const llm = new ScriptedLlm({});
    expect(() => criticFor({ llm, engine: engine.config, call }, "assignment", { ...evidence, claims: [] }, String)).toThrow(/at least one cited claim/);
  });

  it("shows the email critic the email as sent, with the signature", async () => {
    const rendered = renderEmailForCritic(good, "Asha Rao");
    expect(rendered).toContain("Asha Rao");
    expect(rendered).toMatch(/^Subject: A shorter signup for Acme/);
    const llm = new ScriptedLlm({ A13: [{ pass: true, score: 8, reasons: [] }] });
    await emailCritic({ llm, engine: engine.config, call }, input)(good);
    expect(llm.requests[0]!.user).toContain("Asha Rao");
    expect(llm.requests[0]!.tier).toBe("small");
  });

  it("assignmentCritic builds evidence from the A8 input and reviews the rendered page", async () => {
    const a8in: A8Input = {
      company_name: "Acme", template_id: "t", template: "x",
      problem: { statement: "Signup has 6 steps.", evidence_claim_ids: ["c1"], matching_win_id: "w1", why_credible: "r" },
      brief: { company_domain: "acme.test", company_tier: "startup", verdict: "yes", verdict_summary: "s", claims, limited_sources: false, dropped_claims: 0, generated_at: "2026-10-05" } as never,
      matching_win: { id: "w1", text: input.matching_win },
    };
    const llm = new ScriptedLlm({ A13: [{ pass: true, score: 7, reasons: [] }] });
    const critic = assignmentCritic({ llm, engine: engine.config, call }, a8in);
    const draft = { slots: { title: "Shorter signup", problem_statement: "Signup has 6 steps.", why_it_matters: "Drop-off.", move_1: "a", move_2: "b", move_3: "c", matching_win: input.matching_win, opening_question: "q?" }, citation_claim_ids: ["c1"] };
    // Code checks pass (claim c1 is in the brief and cited, the win text matches), so the LLM review runs.
    const v = await critic(draft);
    expect(v.pass).toBe(true);
    expect(llm.requests).toHaveLength(1);
    expect(llm.requests[0]!.tier).toBe("mid");
    expect(llm.requests[0]!.user).toContain("https://reviews.test/1");
    expect(llm.requests[0]!.user).toContain("Signup has 6 steps.");
    // A draft citing an unknown claim fails in code, before any LLM call.
    const bad = await critic({ ...draft, citation_claim_ids: ["c9"] });
    expect(bad.pass).toBe(false);
    expect(llm.requests).toHaveLength(1);
  });

  it("uses an engine's own assignment rubric when it has one (D104), else the built-in rules", async () => {
    const { loadEngine } = await import("@app/engines");
    const pmm = loadEngine("pmm").config;
    const withRubric = A13Critic.system({ kind: "assignment", draft: "d", evidence: { ...evidence, assignment_title: null, template_id: null, template_guidance: null } }, pmm);
    expect(withRubric).toContain(pmm.assignment_critic_rules[0]!.text);
    expect(withRubric).not.toContain(ASSIGNMENT_CRITIC_RULES[0]!);
    const builtIn = A13Critic.system({ kind: "assignment", draft: "d", evidence: { ...evidence, assignment_title: null, template_id: null, template_guidance: null } }, engine.config);
    expect(builtIn).toContain(ASSIGNMENT_CRITIC_RULES[0]!);
  });
});

