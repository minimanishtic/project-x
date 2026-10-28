import { describe, expect, it } from "vitest";
import type { Brief } from "@app/schemas";
import { comparisonMarkdown, problemChecks, sideStats, sourceTypeFromUrl } from "../src/research/compare";

const brief = (claims: [string, string, string][]): Brief => ({
  company_domain: "databricks.com",
  company_tier: "unclear",
  verdict: "unverified",
  verdict_summary: "",
  claims: claims.map(([id, url, date]) => ({ id, section: "product_signals", text: `claim ${id}`, source_url: url, observed_at: date, source_title: null })),
  limited_sources: false,
  dropped_claims: 0,
  generated_at: "2026-10-28T00:00:00Z",
});

describe("old vs new comparison (code only)", () => {
  it("types sources from the URL", () => {
    expect(sourceTypeFromUrl("https://www.databricks.com/product/genie", "databricks.com")).toBe("company_site");
    expect(sourceTypeFromUrl("https://www.g2.com/products/databricks/reviews/1", "databricks.com")).toBe("customer_voice");
    expect(sourceTypeFromUrl("https://boards.greenhouse.io/databricks/jobs/1", "databricks.com")).toBe("company_jobs");
    expect(sourceTypeFromUrl("https://www.sec.gov/Archives/edgar/data/1/2/x.xml", "databricks.com")).toBe("filing");
    expect(sourceTypeFromUrl("https://techcrunch.com/x", "databricks.com")).toBe("third_party");
  });

  it("counts claims, sources, types and recency", () => {
    const s = sideStats(brief([["c1", "https://www.g2.com/r/1", "2026-10-01"], ["c2", "https://www.g2.com/r/1?x=1", "2025-01-01"], ["c3", "https://databricks.com/p", "2026-05-01"]]), "databricks.com", "2026-10-28");
    expect(s).toMatchObject({ claims: 3, sources: 2, domains: 2, dated_last_6_months: 2, dated_last_12_months: 2, by_type: { customer_voice: 2, company_site: 1 } });
  });

  it("checks each problem against the two-source-type bar", () => {
    const b = brief([["c1", "https://www.g2.com/r/1", "2026-10-01"], ["c2", "https://databricks.com/pricing", "2026-10-01"], ["c3", "https://www.g2.com/r/2", "2026-10-01"]]);
    const out = { problems: [{ statement: "p1", evidence_claim_ids: ["c1", "c2"], matching_win_id: "w", why_credible: "x" }, { statement: "p2", evidence_claim_ids: ["c1", "c3"], matching_win_id: "w", why_credible: "y" }], insufficient_public_evidence: false, missing_evidence: null };
    expect(problemChecks(out, b, "databricks.com").map((p) => p.two_source_types)).toEqual([true, false]);
  });

  it("writes the side-by-side with sources only the old path found", () => {
    const none = { problems: [], insufficient_public_evidence: true, missing_evidence: "no reviews" };
    const md = comparisonMarkdown({
      company: "Databricks",
      domain: "databricks.com",
      today: "2026-10-28",
      old: { brief: brief([["c1", "https://techcrunch.com/a", "2026-10-01"]]), problems: none, costUsd: 0.5, webSearches: 12, briefMd: null, words: null, criticFirst: null },
      new: { brief: brief([["c1", "https://www.g2.com/r/1", "2026-10-01"]]), problems: none, costUsd: 1.2, briefMd: null, words: null, criticFirst: null },
    });
    expect(md).toContain("| Claims kept | 1 | 1 |");
    expect(md).toContain("Sources only the old path found: 1.");
    expect(md).toContain("- https://techcrunch.com/a");
    expect(md).toContain("**Old:** no problem picked");
  });
});
