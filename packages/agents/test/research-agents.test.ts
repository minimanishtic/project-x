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

// Audit A2: the brief's quotes are checked against these claims, so a claim must not say more than its source item.
describe("claimsFromItems drops what the item does not say (audit A2)", () => {
  const g2 = item("https://www.g2.com/r/1", {
    title: "Busy UI, slow setup",
    text: "The UI is busy and setup took us 3 weeks. Support answered in 2 days, which we liked. We pay about $40k a year.",
    meta: { rating: "3", company_size: "51-200", reviewer_role: "Compliance Manager" },
  });
  const read = (text: string) => claimsFromItems([{ item: 0, section: "product_signals", text, observed_at: null }], [g2], now, 1, { ignore: ["6sense", "6sense.com"] });

  it("keeps a claim whose quote and numbers are in the item", () => {
    const r = read('A G2 reviewer (Compliance Manager, 51-200 employees) said "the UI is busy" and that setup took 3 weeks.');
    expect(r.claims).toHaveLength(1);
    expect(r.unsupported).toEqual([]);
  });

  it("drops a claim whose quoted words are not in the item", () => {
    const r = read('A G2 reviewer said "the UI is unusable" and setup took 3 weeks.');
    expect(r.claims).toEqual([]);
    expect(r.dropped).toBe(1);
    expect(r.unsupported).toEqual([{ item: 0, text: 'A G2 reviewer said "the UI is unusable" and setup took 3 weeks.', reason: 'the quote "the UI is unusable" is not in the source item' }]);
  });

  it("drops a claim with a number the item does not have, or a changed unit", () => {
    expect(read("A G2 reviewer said setup took 6 weeks.").unsupported[0]!.reason).toBe("the number 6week is not in the source item");
    expect(read("A G2 reviewer said setup took 3 months.").unsupported[0]!.reason).toBe("the number 3month is not in the source item");
    expect(read("A G2 reviewer pays about $40M a year.").unsupported[0]!.reason).toBe("the number 40m is not in the source item");
    expect(read("A G2 reviewer pays about $40k a year.").claims).toHaveLength(1);
  });

  it("checks passages in single quotes too, without mistaking an apostrophe for one", () => {
    expect(read("A G2 reviewer's title was 'Busy UI, slow setup' and they said support answered in 2 days.").claims).toHaveLength(1);
    expect(read("A G2 reviewer's title was 'Clean UI, fast setup'.").unsupported[0]!.reason).toBe('the quote "Clean UI, fast setup" is not in the source item');
    expect(read("The reviewer's team doesn't like the UI; it's busy.").claims).toHaveLength(1);
  });

  it("compares words, not punctuation, letter case or quote style, and allows a cut marked with an ellipsis", () => {
    expect(read("A G2 reviewer said \u201cThe UI is busy \u2026 support answered in 2 days\u201d.").claims).toHaveLength(1);
    expect(read('A G2 reviewer said "support answered in 2 days which we liked".').claims).toHaveLength(1);
    expect(read('A G2 reviewer said "support answered ... in a week".').claims).toEqual([]);
  });

  it("accepts numbers from the item's title, date and extras, and the scale of a rating", () => {
    expect(read("On 2026-10-20 a reviewer at a 51-200 person company rated it 3/5.").claims).toHaveLength(1);
    expect(read("A reviewer rated it 3 out of 5 in October 2026.").claims).toHaveLength(1);
    expect(read("A reviewer rated it 4/5.").claims).toEqual([]);
  });

  it("checks a date the reader wrote out against the item's own dates or the date as the page words it", () => {
    const press = item("https://news.test/a", { kind: "page", observed_at: null, fetched_at: "2026-10-28", title: "Zoom buys a startup", text: "July 2, 2026. Terms of the deal were not revealed. The round closed in Sept. 2021.", meta: {} });
    const say = (text: string) => claimsFromItems([{ item: 0, section: "recent_moves", text, observed_at: null }], [press], now);
    expect(say("Observed (news site, 2026-07-02): terms of the deal were not revealed.").claims).toHaveLength(1);
    expect(say("Observed (fetched 2026-10-28): the round closed in 2021-09.").claims).toHaveLength(1);
    expect(say("Observed (news site, 2026-08-02): terms of the deal were not revealed.").unsupported[0]!.reason).toBe("the date 2026-08-02 is not in the source item");
    expect(say("Observed (news site, 2026-07-12): terms of the deal were not revealed.").unsupported[0]!.reason).toBe("the date 2026-07-12 is not in the source item");
    expect(read("A G2 review dated 2026-10-20 says setup took 3 weeks.").claims).toHaveLength(1);
  });

  // Each case below was a false alarm on a saved research run (Common Room, Gong, Vanta; 2026-10-29).
  it("does not drop a claim for the way a number, a code, a link or a date is written", () => {
    const page = item("https://www.g2.com/products/acme/person-360/busy-ui-slow-setup", {
      kind: "page", observed_at: null, fetched_at: "2026-10-28", title: "2025 in review",
      text: "Updated 8/12/2026. SOC2 and ISO27001 audits. Ranked #10 of 10 in the 2021-22 guide. Used by 16,000+ teams.", meta: {},
    });
    const say = (text: string) => claimsFromItems([{ item: 0, section: "product", text, observed_at: null }], [page], now);
    expect(say("The page covers SOC 2 and ISO 27001 audits.").unsupported).toEqual([]);
    expect(say("The guide ranks it 10th of 10.").unsupported).toEqual([]);
    expect(say("The 2025 year-in-review page says 16,000+ teams use it.").unsupported).toEqual([]);
    expect(say("The 2021-22 guide ranks it last (updated 2026-08-12).").unsupported).toEqual([]);
    expect(say('The link ends in "busy-ui-slow-setup" (g2.com/products/acme/person-360/busy-ui-slow-setup, fetched 2026-10-28).').unsupported).toEqual([]);
    expect(say("See https://www.g2.com/products/acme/person-360/busy-ui-slow-setup for the 10 entries.").unsupported).toEqual([]);
    // Still caught: a count the page does not have, and a unit it does not use.
    expect(say("Used by 18,000+ teams.").unsupported[0]!.reason).toBe("the number 18000 is not in the source item");
    expect(say("SOC 2 audits take 10 weeks.").unsupported[0]!.reason).toBe("the number 10week is not in the source item");
  });

  it("does not read a company name that carries a digit as a number", () => {
    expect(read("A G2 reviewer said 6sense setup took 3 weeks.").claims).toHaveLength(1);
  });

  it("numbers the kept claims without gaps", () => {
    const r = claimsFromItems(
      [
        { item: 0, section: "product_signals", text: "Setup took 3 weeks.", observed_at: null },
        { item: 0, section: "product_signals", text: "Setup took 9 weeks.", observed_at: null },
        { item: 0, section: "product_signals", text: "Support answered in 2 days.", observed_at: null },
      ],
      [g2],
      now,
      5,
    );
    expect(r.claims.map((c) => c.id)).toEqual(["c5", "c6"]);
    expect(r.dropped).toBe(1);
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
  const { checkLinks, checkQuotes, checkSentenceCitations, quotedSpans, runAgent, runWithCritic, ScriptedLlm, stripLinks, unquoteResearcherWording } = await import("../src");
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

  // Audit A2: a claim's quoted passages are checked against the source page when claims are built; the rest of a claim is
  // the researcher's summary. So a brief may only put in quotation marks what a cited claim itself has in quotation marks.
  describe("quotes must be the source's words, not the researcher's summary (audit A2)", () => {
    const c3 = claim("c3", "A G2 reviewer said the setup was slow and painful, and titled the review 'Six weeks to first value'.");
    const input3 = { ...input, brief: { ...brief, claims: [...brief.claims, c3] } };

    it("fails a quote that is only the researcher's wording in the claim", () => {
      const errs = checkQuotes(input3 as never, out('One reviewer wrote "the setup was slow and painful" [c3].', ["c1", "c3"]) as never);
      expect(errs).toHaveLength(1);
      expect(errs[0]).toMatch(/researcher's wording in claim c3, not a quotation from the source: remove the quotation marks/);
    });

    it("passes a quote the claim has in single or double quotation marks", () => {
      expect(checkQuotes(input3 as never, out('One review is titled "Six weeks to first value" [c3].', ["c1", "c3"]) as never)).toEqual([]);
    });

    it("code can take the quotation marks off the researcher's wording, and nothing else", () => {
      const draft = out('One reviewer wrote "the setup was slow and painful" [c3]. Teams ask "Will only engineers be able to use it?" [c1]. A title reads "Six weeks to first value" [c3].', ["c1", "c3"]);
      const fixed = unquoteResearcherWording(input3 as never, draft as never)!;
      expect(fixed.sections.what_i_see).toBe('One reviewer wrote the setup was slow and painful [c3]. Teams ask "Will only engineers be able to use it?" [c1]. A title reads "Six weeks to first value" [c3].');
      // The made-up quote is in no claim: code cannot fix it, so the draft still fails.
      expect(checkQuotes(input3 as never, fixed as never)).toEqual([expect.stringMatching(/not word for word in any claim/)]);
      expect(unquoteResearcherWording(input3 as never, out("No quotes here [c1].") as never)).toBeNull();
    });
  });

  // Audit A7: sources are listed by code from the cited claims. A link in the brief's own text can only come from the
  // writer or from text planted in a page it read, and the brief goes to a hiring manager under the user's name.
  describe("no links in the brief's own text (audit A7)", () => {
    it("fails a web address or a Markdown link in any section, heading, hypothesis or the note", () => {
      expect(checkLinks(out("Their pricing page hides plans, see https://evil.test/pay?x=1 [c1].") as never)).toEqual([expect.stringMatching(/^what_i_see has a link \(https:\/\/evil\.test\/pay\?x=1\): remove it/)]);
      expect(checkLinks({ ...out("Fine [c1]."), note: "Book time at www.evil.test/cal" } as never)).toEqual([expect.stringMatching(/^note has a link/)]);
      expect(checkLinks({ ...out("Fine [c1]."), hypotheses: [{ hypothesis: "h", basis: "see [this page](http://evil.test)", innocent_alternative: "i", confidence: "likely", test_30_day: "t" }] } as never)).toEqual([expect.stringMatching(/^hypotheses has a link/)]);
    });

    it("allows a site named in plain words, and claim ids", () => {
      expect(checkLinks(out("On vanta.com the pricing page lists three plans [c1]. G2.com reviewers agree (c1; c2).") as never)).toEqual([]);
    });

    it("code can take a link out and keep the sentence", () => {
      expect(stripLinks("See [this page](http://evil.test/a) or https://evil.test/pay?x=1 for more, and www.evil.test too.")).toBe("See this page or for more, and too.");
      expect(stripLinks("No links here [c1].")).toBe("No links here [c1].");
    });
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
