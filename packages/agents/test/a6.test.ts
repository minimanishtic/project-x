import { describe, expect, it } from "vitest";
import { finaliseBrief, isBriefFresh, type A6Output } from "../src/a6-research-analyst";

const now = new Date("2026-10-04T00:00:00Z");
const raw: A6Output = {
  company_tier: "startup",
  verdict: "worth_it",
  verdict_summary: "Real company with recent funding.",
  sections: [
    {
      section: "recent_moves",
      claims: [
        { text: "Raised a Series B.", source_url: "https://news.test/b", observed_at: "2026-08-01", source_title: "News" },
        { text: "No source.", source_url: null, observed_at: "2026-08-01", source_title: null },
        { text: "No date.", source_url: "https://news.test/c", observed_at: null, source_title: null },
        { text: "Bad url.", source_url: "not a url", observed_at: "2026-08-01", source_title: null },
        { text: "Future.", source_url: "https://news.test/f", observed_at: "2027-01-01", source_title: null },
      ],
    },
    { section: "product_signals", claims: [{ text: "Users report slow onboarding.", source_url: "https://reviews.test/1", observed_at: "2026-09-10T08:00:00Z", source_title: null }] },
  ],
};

describe("A6 brief finalisation", () => {
  it("drops claims without url or date, ids the rest, flags limited sources", () => {
    const b = finaliseBrief(raw, "acme.test", now);
    expect(b.claims.map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(b.claims[1]!.observed_at).toBe("2026-09-10");
    expect(b.dropped_claims).toBe(4);
    expect(b.limited_sources).toBe(true);
  });

  it("forces unverified when nothing survives", () => {
    const b = finaliseBrief({ ...raw, sections: [{ section: "overview", claims: [raw.sections[0]!.claims[1]!] }] }, "acme.test", now);
    expect(b.verdict).toBe("unverified");
  });

  it("caches briefs for 14 days", () => {
    expect(isBriefFresh("2026-09-25T00:00:00Z", now)).toBe(true);
    expect(isBriefFresh("2026-09-15T00:00:00Z", now)).toBe(false);
    expect(isBriefFresh(null, now)).toBe(false);
  });
});
