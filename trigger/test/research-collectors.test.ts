import { describe, expect, it, vi } from "vitest";
import type { ApifyActorRunner, FreeSources, ToolEnv } from "@app/integrations/research";
import type { CompanyTarget, EvidenceItem } from "@app/schemas";
import { collectBuyersSay, mentions, seniorityRank, within, type ResearchDeps } from "../src/research/collectors";
import { sourceType } from "../src/research/engine-run";

const ctx = { userId: null, campaignId: null, step: "research" };
const target: CompanyTarget = { name: "Vanta", domain: "vanta.com", linkedin_url: null, x_handle: null, youtube_url: null, facebook_url: null, g2_url: "https://www.g2.com/products/vanta/reviews", capterra_url: null, trustradius_url: null, careers_url: null };

describe("collector filters", () => {
  const it0: EvidenceItem = { need: "n", tool: "t", kind: "thread", url: "https://www.reddit.com/r/x/1", observed_at: "2025-01-01", fetched_at: "2026-10-28", title: "Vantage pricing", text: "about Vantage", meta: {} };

  it("keeps items that name the company and drops old ones", () => {
    expect(mentions({ ...it0, text: "We left Vanta" }, target)).toBe(true);
    expect(within(it0, "2026-10-28", 365)).toBe(false);
    expect(within({ ...it0, observed_at: null }, "2026-10-28", 365)).toBe(true);
  });

  it("orders people by seniority for choosing whose posts to read", () => {
    const titles = ["Product Marketing Manager", "VP Marketing", "Chief Marketing Officer", "Head of Product Marketing", "Senior PMM"];
    expect([...titles].sort((a, b) => seniorityRank(a) - seniorityRank(b))).toEqual(["Chief Marketing Officer", "VP Marketing", "Head of Product Marketing", "Senior PMM", "Product Marketing Manager"]);
  });

  it("types sources for the evidence bar", () => {
    expect(sourceType({ kind: "review", source_url: "https://g2.com/x", need: "g2_reviews" }, "vanta.com")).toBe("customer_voice");
    expect(sourceType({ kind: "page", source_url: "https://www.vanta.com/pricing", need: "product_pricing_docs" }, "vanta.com")).toBe("company_site");
    expect(sourceType({ kind: "post", source_url: "https://www.linkedin.com/posts/x", need: "people_posts" }, "vanta.com")).toBe("company_people");
    expect(sourceType({ kind: "page", source_url: "https://techcrunch.com/a", need: "press_pages" }, "vanta.com")).toBe("third_party");
  });
});

describe("buyers collector", () => {
  it("tops up G2 from the second actor, skips sites with no product page, and records the absences", async () => {
    const review = (id: number) => ({ reviewUrl: `https://www.g2.com/products/vanta/reviews/r-${id}`, submittedAt: "2026-10-01", overallRating: 2, reviewTitle: "Hard to use for audits", cons: "Too many manual screenshots" });
    const run = vi.fn(async (actor: string) => {
      if (actor === "factden/g2-reviews-scraper") return { items: [1, 2, 3].map(review), costUsd: 0.01, runId: "a", status: "SUCCEEDED" };
      if (actor === "automation-lab/g2-scraper") return { items: [4, 5, 6, 7, 8, 9, 10].map((id) => ({ url: `https://www.g2.com/products/vanta/reviews/${id}`, publishedAt: "2026-09-01", starRating: 1, title: "Support is slow", reviewText: "Support took weeks to answer an audit question" })), costUsd: 0.01, runId: "b", status: "SUCCEEDED" };
      return { items: [], costUsd: 0, runId: "c", status: "SUCCEEDED" };
    });
    const env: ToolEnv = { apify: { run } as unknown as ApifyActorRunner, free: { hackerNews: vi.fn().mockResolvedValue([]) } as unknown as FreeSources, ctx, today: "2026-10-28" };
    const out = await collectBuyersSay({ env, jobs: {} as ResearchDeps["jobs"] }, target);
    const g2 = out.needs.find((n) => n.need === "g2_reviews")!;
    expect(g2.items).toHaveLength(10);
    expect(g2.attempts.map((a) => a.tool)).toEqual(["factden/g2-reviews-scraper", "automation-lab/g2-scraper"]);
    expect(out.needs.find((n) => n.need === "capterra_reviews")!.absence).toBe("searched no tool (identifier not found): nothing found");
    expect(out.needs.find((n) => n.need === "hacker_news")!.absence).toBe("searched code:hn-algolia: nothing found");
  });
});
