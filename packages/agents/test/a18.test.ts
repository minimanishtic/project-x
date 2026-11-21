import { describe, expect, it } from "vitest";
import { loadEngine } from "@app/engines";
import type { Claim } from "@app/schemas";
import { A13Critic, A18LinkedInWriter, checkLinkedIn, finaliseLinkedIn, linkedinCritic, linkedinLimits, renderLinkedInForCritic, runWithCritic, ScriptedLlm, type A18Input, type A18Output } from "../src";

const pmm = loadEngine("pmm");
const claims: Claim[] = [{ id: "c1", section: "product_signals", text: "Reviews mention a 6-step signup.", source_url: "https://reviews.test/1", observed_at: "2026-09-01", source_title: null }];
const input: A18Input = {
  sender_name: "Asha Rao",
  company_name: "Acme",
  contact: { first_name: "Dana", title: "Head of Product Marketing" },
  template: pmm.templates.linkedin_note_then_message ?? "",
  problem: "Signup has 6 steps.",
  assignment_title: "Shorter signup for Acme",
  claims,
  matching_win: "Cut time to first transaction from 9 days to 3 days.",
  brief_url: "http://localhost:3000/b/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
};
const good: A18Output = {
  connection_note: "Hi Dana, I am a product marketer. Reviews of Acme keep coming back to how long signup takes, and you lead product marketing there.",
  message: "Thanks for connecting, Dana. Reviews of Acme mention a 6-step signup. At my last company I cut time to first transaction from 9 days to 3 days. The brief below is my take. Is signup length the right problem to look at?",
  follow_up: "Dana, one more idea from the brief: ask the profile questions after the first payment, not before. I will leave it here if the timing is wrong.",
  claim_ids_used: ["c1"],
};
const call = { userId: "u", campaignId: "c", step: "a18" };

describe("LinkedIn limits", () => {
  it("come from the engine, with the same defaults for an engine that has no LinkedIn settings", () => {
    expect(linkedinLimits(pmm.config)).toEqual({ note: 200, message: 400, follow_up: 400 });
    expect(linkedinLimits(loadEngine("product").config)).toEqual({ note: 200, message: 400, follow_up: 400 });
  });
});

describe("A18 LinkedIn message checks", () => {
  it("passes a short, specific set of messages", () => expect(checkLinkedIn(input, good, pmm.config)).toEqual([]));

  it("holds each message to its character limit", () => {
    const errs = checkLinkedIn(input, { ...good, connection_note: "x".repeat(201), message: `Acme ${"y".repeat(400)}`, follow_up: "z".repeat(401) }, pmm.config).join(" | ");
    expect(errs).toMatch(/connection note is 201 characters; max 200/);
    expect(errs).toMatch(/message is 405 characters; max 400/);
    expect(errs).toMatch(/follow-up is 401 characters; max 400/);
  });

  it("allows only plain text: the brief link is added by code", () => {
    const errs = checkLinkedIn(input, { ...good, connection_note: "Hi Dana, see https://acme.test/x", message: `${good.message} \u{1F680}`, follow_up: "Dana, [the brief](https://x.test)" }, pmm.config).join(" | ");
    expect(errs).toMatch(/connection note: no links/);
    expect(errs).toMatch(/message: no emoji/);
    expect(errs).toMatch(/follow-up: plain text only, no Markdown links or images/);
  });

  it("catches em dashes, banned phrases, uncited claims, invented numbers and a message that never names the company", () => {
    const errs = checkLinkedIn(input, {
      connection_note: "Hi Dana — I would love to pick your brain.",
      message: "Thanks for connecting. I grew pipeline 300% at my last company. The brief below is my take.",
      follow_up: good.follow_up,
      claim_ids_used: ["c9"],
    }, pmm.config).join(" | ");
    expect(errs).toMatch(/remove em dashes/);
    expect(errs).toMatch(/banned phrase: "pick your brain"/);
    expect(errs).toMatch(/uses claims that are not cited: c9/);
    expect(errs).toMatch(/numbers not in the win or the cited claims: 300/);
    expect(errs).toMatch(/message does not mention the company/);
  });
});

describe("the connection note does not announce the work (D236)", () => {
  // Manish, reviewing the first live notes on 2026-11-21: a note that says "I wrote a short brief on..." reads like
  // the AI outreach people are flooded with. The note points at what the sender noticed and stops there; the brief
  // is mentioned only in the message after the person accepts.
  it("rejects a note that says a brief, a document, a link or an assignment exists or is on offer", () => {
    for (const note of [
      "Jordan Ellis. I work on messaging. I wrote a short brief on Acme's homepage pitch and wanted to connect with you.",
      "Jordan Ellis. I wrote up how Acme's AI pitch compares with what reviewers value, and your team owns that message.",
      "Hi Dana, I put together a one-pager on Acme's signup for your team.",
      "Hi Dana, I have a document on Acme's signup. Happy to share it with you.",
      "Hi Dana, I did a teardown of Acme's signup and can send it over.",
      "Hi Dana, my write-up on Acme's signup is ready for you to read.",
      "Hi Dana, I made a short plan for Acme's signup, attached once we connect.",
      "Hi Dana, I recorded a video on Acme's signup. Link below.",
    ]) {
      expect(checkLinkedIn(input, { ...good, connection_note: note }, pmm.config).join(" | "), note).toMatch(/connection note must not mention/);
    }
  });

  it("passes a note that names what the sender noticed, including words a company's own product uses", () => {
    for (const note of [
      "Jordan Ellis. I work on B2B messaging. Acme's homepage leads with AI agents while reviewers praise its funnel analysis, and your team owns that message.",
      "Jordan Ellis here. Acme's category label changes across its homepage, brand launch and funding release, and you recruit for GTM there.",
      "Hi Dana, I built demand gen programs at two fintechs and follow how Acme explains audit-ready document workflows.",
      "Hi Dana, I wrote the launch messaging for a payments API and noticed Acme's reviews keep returning to signup length.",
    ]) {
      expect(checkLinkedIn(input, { ...good, connection_note: note }, pmm.config), note).toEqual([]);
    }
  });

  it("leaves the message and the follow-up free to mention the brief: the link sits under the message", () => {
    expect(good.message).toMatch(/brief below/);
    expect(checkLinkedIn(input, good, pmm.config)).toEqual([]);
  });

  it("tells the writer, in its own instructions and in the engine's rule", () => {
    const system = A18LinkedInWriter.system(input, pmm.config);
    expect(system).toMatch(/connection_note:[^\n]*Never say that you wrote, made or want to send anything/);
    expect(system).toMatch(/never says that a brief, a document, a link or an assignment exists/);
  });
});

describe("LinkedIn messages as the user will send them", () => {
  it("adds the brief link in code to the message only, on its own line, with no signature", () => {
    const f = finaliseLinkedIn(good, input.brief_url);
    expect(f.message.endsWith(`\n\n${input.brief_url}`)).toBe(true);
    expect(f.connection_note).toBe(good.connection_note);
    expect(f.follow_up).toBe(good.follow_up);
    for (const m of [f.connection_note, f.message, f.follow_up]) expect(m).not.toContain("Asha Rao");
    expect(finaliseLinkedIn(good, null).message).toBe(good.message);
  });
});

describe("A18 writer and its critic", () => {
  it("tells the writer the engine's limits, rules and template, and that nothing is sent for the user", () => {
    const sys = A18LinkedInWriter.system(input, pmm.config);
    expect(sys).toMatch(/At most 200 characters/);
    expect(sys).toMatch(/400 characters/);
    for (const r of pmm.config.linkedin_outreach!.rules) expect(sys).toContain(r.text);
    expect(sys).toMatch(/never write a URL yourself/);
    expect(A18LinkedInWriter.user(input, pmm.config)).toContain("Connection note");
  });

  it("rejects on code rules without a critic call, then passes the rewrite through the LinkedIn rubric", async () => {
    const tooLong = { ...good, connection_note: good.connection_note + " word".repeat(40) };
    const llm = new ScriptedLlm({ A18: [tooLong, good], A13: [{ pass: true, score: 8, reasons: [] }] });
    const actx = { llm, engine: pmm.config, call };
    const r = await runWithCritic({ ...A18LinkedInWriter, check: undefined }, input, actx, linkedinCritic(actx, input));
    expect(r.critic.pass).toBe(true);
    expect(r.output).toEqual(good);
    const a13 = llm.requests.filter((q) => q.agent === "A13");
    expect(a13).toHaveLength(1);
    // V8 rerun (2026-11-20): the small model rejected sound drafts on misread rules; LinkedIn review runs on the mid tier.
    expect(a13[0]!.tier).toBe("mid");
  });

  it("shows the critic the three messages as they will be sent, and judges them as LinkedIn messages", () => {
    const draft = renderLinkedInForCritic(good, input.brief_url);
    expect(draft).toContain("--- connection note ---");
    expect(draft).toContain("/b/AAAA");
    const sys = A13Critic.system({ kind: "linkedin", draft, evidence: { company: "Acme", problem: input.problem, claims, matching_win: input.matching_win, assignment_title: null, template_id: null, template_guidance: null } }, pmm.config);
    expect(sys).toMatch(/LinkedIn/);
    expect(sys).not.toMatch(/cold email/);
    // What the first live run got wrong (V8 rerun, 2026-11-20): the win is the candidate's own earlier result, the
    // three-message structure is fixed by the product, and naming the recipient's role is not a request.
    expect(sys).toMatch(/own earlier result, from a previous employer/);
    expect(sys).toMatch(/Do not fault the set for having a follow-up/);
    expect(sys).toMatch(/Naming the person's role or team is not a request/);
    for (const r of pmm.config.linkedin_outreach!.rules) expect(sys).toContain(r.text);
  });
});

describe("LinkedIn review is graded: only factual problems block (V8 rerun, following D201 for briefs)", () => {
  const actx = (a13: unknown) => ({ llm: new ScriptedLlm({ A13: [a13] }), engine: pmm.config, call });
  const minor = { id: "style", severity: "minor", reason: "'Jordan Ellis.' alone does not say who the sender is." };
  const blocking = { id: "facts", severity: "blocking", reason: "'four public sources' is not in the evidence." };

  it("passes a set whose only problems are minor, and keeps them as notes", async () => {
    const v = await linkedinCritic(actx({ pass: false, score: 5, reasons: ["thin intro"], findings: [minor] }), input)(good);
    expect(v.pass).toBe(true);
    expect(v.reasons).toEqual([]);
    expect(v.notes).toEqual(["[style] 'Jordan Ellis.' alone does not say who the sender is."]);
  });

  it("fails a set with a blocking problem and tells the writer both kinds", async () => {
    const v = await linkedinCritic(actx({ pass: false, score: 5, reasons: [], findings: [blocking, minor] }), input)(good);
    expect(v.pass).toBe(false);
    expect(v.reasons).toEqual(["[facts] 'four public sources' is not in the evidence.", "Minor (optional): [style] 'Jordan Ellis.' alone does not say who the sender is."]);
  });

  it("falls back to the reviewer's own verdict when it lists no graded findings", async () => {
    const v = await linkedinCritic(actx({ pass: false, score: 4, reasons: ["generic"] }), input)(good);
    expect(v.pass).toBe(false);
    expect(v.reasons).toEqual(["generic"]);
  });

  it("tells the reviewer who the recipient is, and what counts as blocking", async () => {
    const llm = new ScriptedLlm({ A13: [{ pass: true, score: 8, reasons: [], findings: [] }] });
    await linkedinCritic({ llm, engine: pmm.config, call }, input)(good);
    const req = llm.requests[0]!;
    expect(req.user).toContain('"recipient":{"first_name":"Dana","title":"Head of Product Marketing"}');
    expect(req.system).toMatch(/recipient is the person the messages go to/);
    expect(req.system).toMatch(/blocking: /);
    expect(req.system).toMatch(/Everything else is minor/);
  });
});

