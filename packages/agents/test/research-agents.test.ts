import { describe, expect, it } from "vitest";
import { loadEngine } from "@app/engines";
import type { EvidenceItem } from "@app/schemas";
import { A14EvidenceReader, A15SymptomLister, A16PickAndConfirm, batchItems, briefFromClaims, claimsFromItems, renderItems } from "../src";

const engine = loadEngine("pmm").config;
const now = new Date("2026-10-28T12:00:00Z");
const item = (url: string, extra: Partial<EvidenceItem> = {}): EvidenceItem => ({
  need: "g2_reviews", tool: "factden/g2-reviews-scraper", kind: "review", url, observed_at: "2026-10-20", fetched_at: "2026-10-28", title: null, text: "Busy UI", meta: { rating: "3" }, ...extra,
});

describe("claimsFromItems (code copies URL and date from the item)", () => {
  it("takes the URL from the item, never from the model", () => {
    const { claims } = claimsFromItems([{ item: 0, section: "product_signals", text: "A G2 reviewer said the UI is busy", observed_at: null }], [item("https://www.g2.com/r/1")], now);
    expect(claims[0]).toMatchObject({ id: "c1", source_url: "https://www.g2.com/r/1", observed_at: "2026-10-20", date_source: "source", kind: "review" });
  });

  it("uses a date from the text when the item has none, the fetch date only for current pages, and drops the rest", () => {
    const items = [item("https://a.test/post", { kind: "post", observed_at: null }), item("https://a.test/pricing", { kind: "page", observed_at: null }), item("https://a.test/thread", { kind: "thread", observed_at: null })];
    const { claims, dropped } = claimsFromItems(
      [
        { item: 0, section: "recent_moves", text: "Launched X", observed_at: "2026-09-02" },
        { item: 1, section: "product", text: "Three plans", observed_at: null },
        { item: 2, section: "product_signals", text: "Undated thread", observed_at: null },
        { item: 7, section: "risks", text: "Points nowhere", observed_at: null },
        { item: 0, section: "risks", text: "Future date", observed_at: "2027-05-01" },
      ],
      items,
      now,
    );
    expect(claims.map((c) => [c.observed_at, c.date_source])).toEqual([["2026-09-02", "text"], ["2026-10-28", "fetched"]]);
    expect(dropped).toBe(3);
  });

  it("builds a brief with no verdict at this step", () => {
    const { claims } = claimsFromItems([{ item: 0, section: "product_signals", text: "t", observed_at: null }], [item("https://www.g2.com/r/1")], now);
    const brief = briefFromClaims("vanta.com", claims, 0, now);
    expect(brief).toMatchObject({ verdict: "unverified", company_tier: "unclear", limited_sources: true });
    expect(brief.claims[0]).not.toHaveProperty("kind");
  });
});

describe("batching and rendering", () => {
  it("splits items into batches under the size limit with running offsets", () => {
    const items = Array.from({ length: 5 }, (_, i) => item(`https://a.test/${i}`, { text: "x".repeat(400) }));
    const b = batchItems(items, 1500);
    expect(b.map((x) => [x.offset, x.items.length])).toEqual([[0, 2], [2, 2], [4, 1]]);
    expect(renderItems(b[1]!.items, b[1]!.offset)).toMatch(/^\[2\] review \| factden/);
  });
});

describe("agent checks", () => {
  it("A14 rejects claims that point outside the batch", () => {
    const errs = A14EvidenceReader.check!(
      { company: { name: "V", domain: "v.test" }, collector: "buyers_say", as_of: "2026-10-28", items: [item("https://a.test/1")], offset: 10, absences: [], focus: null },
      { claims: [{ item: 3, section: "risks", text: "x", observed_at: null }] },
      engine,
    );
    expect(errs[0]).toMatch(/not in this batch/);
  });

  it("A15 rejects an inferred symptom resting on one source type", () => {
    const claims = [
      { id: "c1", section: "product_signals", text: "a", observed_at: "2026-10-01", source_type: "customer_voice", source_url: "https://g2.test/1" },
      { id: "c2", section: "product_signals", text: "b", observed_at: "2026-10-02", source_type: "customer_voice", source_url: "https://g2.test/2" },
    ];
    const errs = A15SymptomLister.check!(
      { company: { name: "V", domain: "v.test" }, as_of: "2026-10-28", claims, absences: [] },
      { symptoms: [{ statement: "s", claim_ids: ["c1", "c2"], source_types: ["customer_voice"], evidence_level: "inferred", innocent_alternative: "x", confirm_queries: [] }] },
      engine,
    );
    expect(errs[0]).toMatch(/one source type/);
  });

  it("A16 holds picks to the same rule as A7: two claims from different sources and a real win", () => {
    const { claims } = claimsFromItems([{ item: 0, section: "product_signals", text: "a", observed_at: null }], [item("https://www.g2.com/r/1")], now);
    const brief = briefFromClaims("v.test", claims, 0, now);
    const errs = A16PickAndConfirm.check!(
      { company: { name: "V", domain: "v.test" }, symptoms: [], brief, claim_types: {}, profile: { top_wins: [{ id: "w1", text: "win" }] } as never },
      { problems: [{ statement: "p", evidence_claim_ids: ["c1"], matching_win_id: "w9", why_credible: "x" }], insufficient_public_evidence: false, missing_evidence: null },
      engine,
    );
    expect(errs.join(" ")).toMatch(/different sources/);
    expect(errs.join(" ")).toMatch(/w9/);
  });

  it("prompts carry the engine's research rules and evidence bar", () => {
    const sys = A15SymptomLister.system({ company: { name: "V", domain: "v.test" }, as_of: "x", claims: [], absences: [] }, engine);
    expect(sys).toContain(engine.problem_playbook.guidance[0]!.text);
    const sys14 = A14EvidenceReader.system({ company: { name: "V", domain: "v.test" }, collector: "people", as_of: "x", items: [], offset: 0, absences: [], focus: null }, engine);
    expect(sys14).toContain(engine.research_rules[0]!.text);
  });
});

describe("writer and critic realigned to the research (D198)", async () => {
  const { A8BriefWriter, orderClaims, runWithCritic, AgentNeedsHumanError, ScriptedLlm } = await import("../src");
  const claims = Array.from({ length: 300 }, (_, k) => ({ id: `c${k + 1}`, section: "product" as const, text: `claim ${k + 1} ${"x".repeat(380)}`, source_url: `https://a.test/${k + 1}`, observed_at: "2026-10-01", source_title: null }));
  const brief = { company_domain: "a.test", company_tier: "unclear" as const, verdict: "unverified" as const, verdict_summary: "", claims, limited_sources: false, dropped_claims: 0, generated_at: "2026-10-28T00:00:00Z" };
  const base = {
    company_name: "Acme",
    template_id: engine.assignment_templates[0]!.id,
    template: "{{headline}}",
    problem: { statement: "p", evidence_claim_ids: ["c250", "c299"], matching_win_id: "w1", why_credible: "x" },
    brief,
    matching_win: { id: "w1", text: "Grew pipeline 30%" },
  };
  const research = {
    symptoms: [{ statement: "story differs by page", claim_ids: ["c120"], source_types: ["company_site"], evidence_level: "observed" as const, innocent_alternative: "layered portfolio", confirm_queries: [] }],
    claim_labels: { c250: "one buyer review (customer_voice): can start a hypothesis, never proves one alone" },
    absences: ["trustradius_reviews: searched x: nothing found"],
  };

  it("puts the problem's evidence first, then the symptoms' claims, and keeps the old order without research", () => {
    expect(orderClaims({ ...base, research }).slice(0, 3).map((c) => c.id)).toEqual(["c250", "c299", "c120"]);
    expect(orderClaims(base)[0]!.id).toBe("c1");
  });

  it("sees every claim of a large research run, with labels and the synthesis", () => {
    const user = A8BriefWriter.user({ ...base, research }, engine);
    expect(user.length).toBeGreaterThan(110_000);
    expect(user.length).toBeLessThan(A8BriefWriter.budget.maxUserChars);
    expect(user).toContain('"evidence":"one buyer review');
    expect(user).toContain("Research synthesis");
    expect(user).toContain("an absence can be a finding");
    expect(A8BriefWriter.system({ ...base, research }, engine)).toContain("never turn it into a statement about");
  });

  it("gives the critic the same claims, order and labels", async () => {
    const { assignmentEvidence, CriticEvidence } = await import("../src");
    const ev = CriticEvidence.parse(assignmentEvidence({ ...base, research }));
    expect(ev.claims.slice(0, 2).map((c) => c.id)).toEqual(["c250", "c299"]);
    expect(ev.claims[0]!.evidence).toMatch(/^one buyer review/);
    expect(ev.claims[1]!.evidence).toBeUndefined();
  });

  it("keeps the last draft when the critic fails twice", async () => {
    const { z } = await import("zod");
    const def = { id: "A8" as const, name: "t", promptVersion: "t", tier: "mid" as const, input: z.any(), output: z.object({ v: z.number() }), budget: { maxOutputTokens: 10, maxUserChars: 100 }, system: () => "s", user: () => "u" };
    const llm = new ScriptedLlm({ A8: [{ v: 1 }, { v: 2 }] });
    const err = await runWithCritic(def, {}, { llm, engine, call: { userId: null, campaignId: null, step: "s" } }, async () => ({ pass: false, reasons: ["overstated"] })).catch((e) => e);
    expect(err).toBeInstanceOf(AgentNeedsHumanError);
    expect(err.draft).toEqual({ v: 2 });
  });
});

describe("writer quality checks (D200)", async () => {
  const { checkQuotes, checkSentenceCitations, quotedSpans, runAgent, runWithCritic, ScriptedLlm } = await import("../src");
  const { z } = await import("zod");
  const claim = (id: string, text: string) => ({ id, section: "product_signals" as const, text, source_url: `https://a.test/${id}`, observed_at: "2026-10-01", source_title: null });
  const brief = { company_domain: "a.test", company_tier: "unclear" as const, verdict: "unverified" as const, verdict_summary: "", claims: [claim("c1", 'A G2 reviewer titled a review "Great tech, but costs can add up fast".'), claim("c2", "The page shows a 'Last chance to register' banner.")], limited_sources: false, dropped_claims: 0, generated_at: "" };
  const input = { company_name: "Acme", template_id: "t", template: "", problem: { statement: "p", evidence_claim_ids: ["c1"], matching_win_id: "w", why_credible: "x" }, brief, matching_win: { id: "w", text: "win" } };
  const out = (what_i_see: string, ids = ["c1"]) => ({
    sections: { headline: "h", why_now: "Now.", what_you_do_well: "Well.", what_i_see, sample_asset: "Card: Will only engineers be able to use it?", next_90_days: "Days 1-30: test.", questions: "1. Q?", who_i_am: "Me." },
    headings: {} as never,
    hypotheses: [{ hypothesis: "h", basis: "b", innocent_alternative: "i", confidence: "likely", test_30_day: "t" }],
    note: "n",
    citation_claim_ids: ids,
  });

  it("finds quoted passages of three or more words", () => {
    expect(quotedSpans('He wrote “costs can add up fast” and "ok".')).toEqual(["costs can add up fast"]);
  });

  it("passes exact quotes from cited claims, curly or straight", () => {
    expect(checkQuotes(input as never, out("A reviewer wrote “costs can add up fast” [c1].") as never)).toEqual([]);
  });

  it("fails a made-up quote and a quote from a claim the brief does not cite", () => {
    const made = checkQuotes(input as never, out('Teams ask "Will only engineers be able to use it?" [c1].') as never);
    expect(made[0]).toMatch(/not word for word in any claim/);
    const uncited = checkQuotes(input as never, out('The banner says "Last chance to register" [c1].') as never);
    expect(uncited[0]).toMatch(/is in claim c2, which the brief does not cite/);
  });

  it("accepts grouped citations in brackets or parentheses", () => {
    expect(checkSentenceCitations(out("The site promises ease, while 3-star reviewers describe a learning curve [c15, c166, c169]. Third parties name Snowflake (c130; c180).") as never)).toEqual([]);
  });

  it("needs a claim id on every fact sentence with a number or quote", () => {
    const errs = checkSentenceCitations(out("1. The page lists 897 openings. These are single reviews and posts.\n2. A reviewer wrote “costs can add up fast” [c1].") as never);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatch(/897 openings/);
  });

  it("revises the rejected draft in place after a critic failure", async () => {
    const def = { id: "A8" as const, name: "t", promptVersion: "t", tier: "mid" as const, input: z.any(), output: z.object({ v: z.number() }), budget: { maxOutputTokens: 10, maxUserChars: 1000 }, system: () => "s", user: () => "u" };
    const llm = new ScriptedLlm({ A8: [{ v: 1 }, { v: 2 }] });
    let calls = 0;
    await runWithCritic(def, {}, { llm, engine, call: { userId: null, campaignId: null, step: "s" } }, async () => (calls++ === 0 ? { pass: false, reasons: ['[facts] "x" is not in the evidence'] } : { pass: true, reasons: [] }));
    expect(llm.requests[1]!.user).toBe(llm.requests[0]!.user); // stable input, read from the prompt cache (D203)
    const second = llm.requests[1]!.userTail!;
    expect(second).toContain('<previous_draft>\n{"v":1}');
    expect(second).toContain("Keep every other sentence exactly as it is");
    expect(second).toContain('[facts] "x" is not in the evidence');
  });

  it("revises in place after a code-check failure, and keeps the draft if it fails twice", async () => {
    const def = { id: "A8" as const, name: "t", promptVersion: "t", tier: "mid" as const, input: z.any(), output: z.object({ v: z.number() }), budget: { maxOutputTokens: 10, maxUserChars: 1000 }, system: () => "s", user: () => "u", check: () => ["bad quote"] };
    const llm = new ScriptedLlm({ A8: [{ v: 1 }, { v: 2 }] });
    const err = await runAgent(def, {}, { llm, engine, call: { userId: null, campaignId: null, step: "s" } }).catch((e) => e);
    expect(llm.requests[1]!.userTail).toContain('<previous_draft>\n{"v":1}');
    expect(err.draft).toEqual({ v: 2 });
  });

  it("asks the critic to quote the failing sentence", async () => {
    const { A13Critic } = await import("../src");
    const sys = A13Critic.system({ kind: "assignment", draft: "d", evidence: { company: "A", problem: "p", claims: [{ id: "c1", text: "t", source_url: "https://a.test", observed_at: "2026-10-01" }], matching_win: "w", template_id: "t", template_guidance: null } } as never, engine);
    expect(sys).toContain("quote the exact sentence or table row and say what would fix it");
  });
});

describe("graded critic (D201)", async () => {
  const { criticFor, ScriptedLlm, A13Critic } = await import("../src");
  const ev = { company: "A", problem: "p", claims: [{ id: "c1", text: "t", source_url: "https://a.test", observed_at: "2026-10-01" }], matching_win: "w", template_id: engine.assignment_templates[0]!.id, template_guidance: null };
  const run = async (findings: unknown[], score = 8) => {
    const llm = new ScriptedLlm({ A13: [{ pass: false, score, reasons: [], findings }] });
    return criticFor({ llm, engine, call: { userId: null, campaignId: null, step: "s" } }, "assignment", ev, () => "draft")("d");
  };

  it("passes with only minor findings and keeps them as notes", async () => {
    const v = await run([{ id: "facts", severity: "minor", reason: 'Heading "a number executives can check" overstates; say "from your own benchmark".' }]);
    expect(v.pass).toBe(true);
    expect(v.reasons).toEqual([]);
    expect(v.notes![0]).toMatch(/^\[facts\] Heading/);
  });

  it("fails on a blocking finding and sends minor ones along as optional", async () => {
    const v = await run([{ id: "facts", severity: "blocking", reason: "quote not in source" }, { id: "sameness", severity: "minor", reason: "tone" }]);
    expect(v.pass).toBe(false);
    expect(v.reasons).toEqual(["[facts] quote not in source", "Minor (optional): [sameness] tone"]);
  });

  it("never fails on an item the engine marks non-blocking", async () => {
    expect(engine.assignment_critic_rules.find((x) => x.id === "no_internal_claims")!.blocking).toBe(false);
    const v = await run([{ id: "no_internal_claims", severity: "blocking", reason: "small fix claim" }]);
    expect(v.pass).toBe(true);
    expect(v.notes).toEqual(["[no_internal_claims] small fix claim"]);
  });

  it("still fails a low score", async () => {
    expect((await run([], 4)).pass).toBe(false);
  });

  it("tells the critic how to grade and which items never block", () => {
    const sys = A13Critic.system({ kind: "assignment", draft: "d", evidence: ev } as never, engine);
    expect(sys).toContain("Never blocking: [no_internal_claims]");
    expect(sys).toContain("weak judgement is minor, not a fact failure");
    expect(sys).toContain("counts as the company's own statement when attributed");
  });

  it("asks the writer for the logic behind inferences about internals", () => {
    const item = engine.assignment_critic_rules.find((x) => x.id === "no_internal_claims")!;
    expect(item.how).toContain("How I got here:");
  });
});
