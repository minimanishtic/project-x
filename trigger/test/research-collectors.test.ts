import { describe, expect, it, vi } from "vitest";
import type { ApifyActorRunner, FreeSources, ToolEnv } from "@app/integrations/research";
import { CachedResearch, type CompanyTarget, type EvidenceItem } from "@app/schemas";
import { absences, collectBuyersSay, collectCompanySays, lookupPeople, mentions, peopleTarget, seniorityRank, within, type ResearchDeps } from "../src/research/collectors";
import { sourceType } from "../src/research/engine-run";

const ctx = { userId: null, campaignId: null, step: "research" };
const target: CompanyTarget = { name: "Vanta", domain: "vanta.com", linkedin_url: null, linkedin_id: null, employee_count: null, x_handle: null, youtube_url: null, facebook_url: null, g2_url: "https://www.g2.com/products/vanta/reviews", capterra_url: null, trustradius_url: null, careers_url: null };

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
    // Audit O1: a site with no product page was not searched; that is a gap, not "nothing found".
    expect(out.needs.find((n) => n.need === "capterra_reviews")!.absence).toBeNull();
    expect(out.needs.find((n) => n.need === "capterra_reviews")!.unchecked).toBe("not checked: no tool could run (identifier not found)");
    // Reddit and Hacker News were searched and answered with nothing: those are the only absences passed on.
    expect(absences([out])).toEqual([expect.stringMatching(/^reddit: searched .+: nothing found$/), "hacker_news: searched code:hn-algolia: nothing found"]);
    expect(out.needs.find((n) => n.need === "hacker_news")!.absence).toBe("searched code:hn-algolia: nothing found");
  });
});

describe("absences passed to the writers (audit O1)", () => {
  const attempt = (tool: string, status: "ok" | "empty" | "thin" | "failed" | "skipped") => ({ tool, layer: 1, status, usable: 0, returned: 0, cost_usd: 0, error: status === "failed" ? "timeout" : null });
  const need = (name: string, attempts: ReturnType<typeof attempt>[], absence: string | null) => ({ need: name, collector: "buyers_say" as const, minimum: 1, items: [], attempts, absence, unchecked: null });

  it("passes on only searches that ran and found nothing, also for research stored before the fix", () => {
    const stored = [
      need("g2_reviews", [attempt("a", "empty")], "searched a: nothing found"),
      need("capterra_reviews", [attempt("a", "empty"), attempt("b", "failed")], "searched a, b: nothing found"),
      need("reddit", [attempt("a", "skipped")], "searched a: nothing found"),
      need("people_posts", [], "searched no tool (LinkedIn company page not found on the homepage): nothing found"),
    ];
    expect(absences([{ collector: "buyers_say", needs: stored }])).toEqual(["g2_reviews: searched a: nothing found"]);
  });
});

describe("research cached before the audit fixes (O1, A2)", () => {
  it("is not reused: its absences and quotes were never checked against the sources", () => {
    const stored = { symptoms: [], claim_labels: {}, claim_types: {}, absences: [] };
    expect(CachedResearch.safeParse({ ...stored, engine: "tools-v1" }).success).toBe(false);
    expect(CachedResearch.safeParse({ ...stored, engine: "tools-v2" }).success).toBe(true);
  });
});

describe("team sizing and LinkedIn ads layers", () => {
  it("maps more people for bigger teams, within 2 to 15 (D190)", () => {
    expect([null, 50, 500, 2000, 20000].map(peopleTarget)).toEqual([8, 5, 8, 12, 15]);
  });

  it("falls back from the company-URL ads tool to the numeric id, then to an exact advertiser-name search", async () => {
    const run = vi.fn(async (actor: string) => {
      if (actor === "scrapesage/linkedin-ad-library-scraper")
        return {
          items: [
            { advertiserName: "Vanta", adUrl: "https://www.linkedin.com/ad-library/detail/1", bodyText: "Compliance doesn't have to slow you down." },
            { advertiserName: "Vantage", adUrl: "https://www.linkedin.com/ad-library/detail/2", bodyText: "Retail media on Vantage" },
          ],
          costUsd: 0.01,
          runId: "s",
          status: "SUCCEEDED",
        };
      return { items: [], costUsd: 0, runId: "x", status: "SUCCEEDED" };
    });
    const env: ToolEnv = { apify: { run } as unknown as ApifyActorRunner, free: { wayback: vi.fn().mockResolvedValue(null), plainGet: vi.fn().mockResolvedValue(null) } as unknown as FreeSources, ctx, today: "2026-10-28" };
    const t = { ...target, linkedin_url: "https://www.linkedin.com/company/vanta-security/", linkedin_id: "35462987" };
    const out = await collectCompanySays({ env, jobs: {} as ResearchDeps["jobs"] }, t, []);
    const ads = out.needs.find((n) => n.need === "linkedin_ads")!;
    expect(ads.attempts.map((a) => a.tool)).toEqual(["silva95gustavo/linkedin-ad-library-scraper", "memo23/linkedin-ads-scraper", "scrapesage/linkedin-ad-library-scraper"]);
    expect(ads.items.map((i) => i.url)).toEqual(["https://www.linkedin.com/ad-library/detail/1"]);
    expect(run).toHaveBeenCalledWith("memo23/linkedin-ads-scraper", expect.objectContaining({ startUrls: ["https://www.linkedin.com/ad-library/search?companyIds=35462987"] }), expect.anything(), ctx);
    // Audit O1: the page was not fetched, which says nothing about the company.
    expect(out.needs.find((n) => n.need === "linkedin_company_page")!.absence).toBeNull();
    expect(out.needs.find((n) => n.need === "linkedin_company_page")!.unchecked).toMatch(/LinkedIn company page/);
  });
});

describe("collection fixes from the Databricks run (2026-10-28)", () => {
  it("counts open roles by function", async () => {
    const { jobsSummary } = await import("../src/research/collectors");
    const job = (title: string): EvidenceItem => ({ need: "jobs", tool: "greenhouse", kind: "job", url: `https://j.test/${title}`, observed_at: null, fetched_at: "2026-10-28", title, text: title, meta: {} });
    const items = [...Array(6)].map(() => job("Senior Software Engineer")).concat([job("Product Marketing Manager"), job("Account Executive"), job("Account Executive"), job("Field Marketing Manager")]);
    const s = jobsSummary(items, "https://boards.greenhouse.io/x", "2026-10-28")!;
    expect(s.text).toContain("engineering and data: 6 (60%)");
    expect(s.text).toContain("product marketing: 1 (10%)");
    expect(s.text).toContain("other marketing: 1");
  });

  it("takes search results in turn from each query and skips repeated stories", async () => {
    const { roundRobin } = await import("../src/research/collectors");
    const r = (q: string, n: number, title: string): EvidenceItem => ({ need: "p", tool: "g", kind: "search_result", url: `https://n.test/${q}/${n}`, observed_at: null, fetched_at: "2026-10-28", title, text: title, meta: { query: q } });
    const items = [r("funding", 1, "Databricks raises $5B at $190B valuation"), r("funding", 2, "Databricks raises $5B at $190B valuation, report"), r("funding", 3, "Another funding story"), r("launch", 1, "Databricks launches Genie 4"), r("vs", 1, "Databricks vs Snowflake")];
    expect(roundRobin(items, 4)).toEqual(["https://n.test/funding/1", "https://n.test/launch/1", "https://n.test/vs/1", "https://n.test/funding/3"]);
  });

  it("drops job seekers' threads from buyer voice", async () => {
    const { jobSeekerThread } = await import("../src/research/collectors");
    const th = (title: string, community: string): EvidenceItem => ({ need: "reddit", tool: "r", kind: "thread", url: "https://reddit.com/x", observed_at: null, fetched_at: "2026-10-28", title, text: title, meta: { community } });
    expect(jobSeekerThread(th("Databricks interview process: waste of time", "r/FAANGJobs"))).toBe(true);
    expect(jobSeekerThread(th("Databricks Offer", "r/levels_fyi"))).toBe(true);
    expect(jobSeekerThread(th("What if Databricks showed the cost next to every job?", "r/databricks"))).toBe(false);
  });
});

describe("evidence labels (D198)", () => {
  it("says how far each kind of source can carry", async () => {
    const { evidenceLabel } = await import("../src/research/engine-run");
    const c = (kind: string, url: string, need: string) => ({ kind, source_url: url, need, observed_at: "2026-10-28", date_source: "fetched" });
    expect(evidenceLabel(c("review", "https://www.g2.com/r/1", "g2_reviews"), "databricks.com")).toMatch(/^one buyer review/);
    expect(evidenceLabel(c("post", "https://www.linkedin.com/posts/x", "people_posts"), "databricks.com")).toMatch(/not what the company does/);
    expect(evidenceLabel(c("page", "https://www.databricks.com/product/platform", "homepage"), "databricks.com")).toBe("company page as captured on 2026-10-28: first-hand");
    expect(evidenceLabel(c("ad", "https://www.linkedin.com/ad-library/detail/1", "linkedin_ads"), "databricks.com")).toMatch(/low confidence/);
  });
});

describe("leader posts count as the company's own statement (D201)", () => {
  it("labels leaders' posts first-hand and other employees' posts as one person's view", async () => {
    const { evidenceLabel } = await import("../src/research/engine-run");
    const post = (title: string) => ({ kind: "post", source_url: "https://www.linkedin.com/posts/x", need: "people_posts", observed_at: "2026-10-14", date_source: "source", source_title: title });
    expect(evidenceLabel(post("Josh Howard, Sr. Director, Product Marketing @ Databricks"), "databricks.com")).toMatch(/^first-hand statement by a company leader/);
    expect(evidenceLabel(post("Sam Lee, Solutions Engineer"), "databricks.com")).toMatch(/^one public post by a company employee/);
  });
});

describe("people-only lookup (D211)", () => {
  const actors = (links: string[]) =>
    vi.fn(async (actor: string, _input?: unknown) => {
      if (actor === "apify/web-fetch") return { items: [{ markdown: "Acme home", links }], costUsd: 0.001, runId: "h", status: "SUCCEEDED" };
      if (actor === "harvestapi/linkedin-company") return { items: [{ employeeCount: 150 }], costUsd: 0.004, runId: "c", status: "SUCCEEDED" };
      if (actor === "harvestapi/linkedin-company-employees") {
        return {
          items: [
            { name: "Sam Lee", linkedinUrl: "https://www.linkedin.com/in/sam-lee", title: "Senior Product Marketing Manager" },
            { name: "Dana Reyes", linkedinUrl: "https://www.linkedin.com/in/dana-reyes", title: "VP Marketing" },
          ],
          costUsd: 0.02, runId: "e", status: "SUCCEEDED",
        };
      }
      if (actor === "harvestapi/linkedin-profile-search") {
        return { items: [{ firstName: "Rita", lastName: "Cole", linkedinUrl: "https://www.linkedin.com/in/rita-cole", currentPositions: [{ title: "Senior Recruiter" }] }], costUsd: 0.01, runId: "r", status: "SUCCEEDED" };
      }
      throw new Error(`unexpected actor ${actor}`);
    });
  const deps = (run: ReturnType<typeof actors>): ResearchDeps => ({ env: { apify: { run } as unknown as ApifyActorRunner, free: {} as FreeSources, ctx, today: "2026-11-20" }, jobs: {} as ResearchDeps["jobs"] });

  it("finds the company page from the homepage, then the people and recruiters, and runs nothing else", async () => {
    const run = actors(["https://acme.test/pricing", "https://www.linkedin.com/company/acme/"]);
    const out = await lookupPeople(deps(run), "Acme", "acme.test");
    // Most senior first, recruiters last.
    expect(out.people.map((p) => p.name)).toEqual(["Dana Reyes", "Sam Lee", "Rita Cole"]);
    expect(out.people[0]).toMatchObject({ title: "VP Marketing", profile_url: "https://www.linkedin.com/in/dana-reyes" });
    expect(run.mock.calls.map((c) => c[0]).sort()).toEqual(["apify/web-fetch", "harvestapi/linkedin-company", "harvestapi/linkedin-company-employees", "harvestapi/linkedin-profile-search"]);
    // 150 employees: 5 people (D190 sizing).
    expect(run.mock.calls.find((c) => c[0] === "harvestapi/linkedin-company-employees")![1]).toMatchObject({ maxItems: 5, companies: ["https://www.linkedin.com/company/acme/"] });
    expect(out.costUsd).toBeCloseTo(0.035, 5);
  });

  it("returns no one, with the reason, when the homepage links no LinkedIn company page", async () => {
    const run = actors(["https://acme.test/pricing"]);
    const out = await lookupPeople(deps(run), "Acme", "acme.test");
    expect(out.people).toEqual([]);
    expect(out.note).toBe("LinkedIn company page not found");
    expect(run.mock.calls.map((c) => c[0])).toEqual(["apify/web-fetch"]);
  });
});
