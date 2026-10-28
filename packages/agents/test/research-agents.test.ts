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
