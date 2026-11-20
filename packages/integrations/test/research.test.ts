import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { EvidenceItem } from "@app/schemas";
import { FixtureStore, MemoryLedger } from "../src/base";
import {
  ApifyActorRunner, FreeSources, SpendGuard, capterraReviews, formDSummary, cleanMarkdown, dedupeKey, dropPersonalFields, g2Reviews, metaAds, normaliseName,
  reviewSiteUrls, runNeed, scrubText, siteLinks, socialFromSearch, socialLinks, toDay, type ToolCall, type ToolEnv,
} from "../src/research";

const ctx = { userId: null, campaignId: null, step: "research" };
async function rt() {
  return { mode: "off" as const, fixtures: new FixtureStore(await mkdtemp(join(tmpdir(), "research-"))), ledger: new MemoryLedger(), retry: { sleep: async () => {}, random: () => 0 } };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const item = (url: string, text = "x".repeat(50), extra: Partial<EvidenceItem> = {}): EvidenceItem => ({
  need: "n", tool: "t", kind: "review", url, observed_at: "2026-10-01", fetched_at: "2026-10-28", title: null, text, meta: {}, ...extra,
});
const tool = (name: string, items: EvidenceItem[], fail = false): ToolCall & { calls: number } => {
  const t = {
    tool: name,
    calls: 0,
    run: async () => {
      t.calls++;
      if (fail) throw new Error(`${name} broke`);
      return { items, returned: items.length, costUsd: 0.01 };
    },
  };
  return t;
};

describe("ApifyActorRunner", () => {
  it("starts a run, polls to the end, reads the dataset and records the run's real cost", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ data: { id: "run1", status: "RUNNING" } }))
      .mockResolvedValueOnce(json({ data: { id: "run1", status: "SUCCEEDED", usageTotalUsd: 0.0123, defaultDatasetId: "ds1" } }))
      .mockResolvedValueOnce(json({ data: { id: "run1", status: "SUCCEEDED", usageTotalUsd: 0.0123, defaultDatasetId: "ds1" } }))
      .mockResolvedValueOnce(json([{ url: "https://a.test/1", markdown: "hello" }, { error: "bad input" }]));
    const r = await rt();
    const guard = new SpendGuard(1);
    const runner = new ApifyActorRunner(r, "tok", guard, fetchImpl, async () => {});
    const out = await runner.run("apify/web-fetch", { url: "https://a.test/1" }, { maxItems: 1 }, ctx);
    expect(out.items).toEqual([{ url: "https://a.test/1", markdown: "hello" }]); // the error item is not evidence
    expect(out.costUsd).toBe(0.0123);
    expect(guard.spentUsd).toBe(0.0123);
    expect(r.ledger.entries[0]).toMatchObject({ vendor: "apify", costUsd: 0.0123, isFixture: false });
    const [startUrl, startInit] = fetchImpl.mock.calls[0]!;
    expect(String(startUrl)).toMatch(/^https:\/\/api\.apify\.com\/v2\/acts\/apify~web-fetch\/runs\?waitForFinish=60/);
    expect(String(startUrl)).toContain("maxTotalChargeUsd=0.5");
    expect(startInit.method).toBe("POST");
  });

  it("treats an account-wide refusal as blocking: the run fails and later runs fail without calling Apify (V8)", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ error: { type: "platform-feature-disabled", message: "Monthly usage hard limit exceeded" } }, 403));
    const runner = new ApifyActorRunner(await rt(), "tok", new SpendGuard(3), fetchImpl, async () => {});
    await expect(runner.run("apify/web-fetch", {}, { maxItems: 1 }, ctx)).rejects.toThrow(/account blocked: platform-feature-disabled: Monthly usage hard limit exceeded/);
    expect(runner.blocked).toMatch(/hard limit/);
    const calls = fetchImpl.mock.calls.length;
    await expect(runner.run("apify/google-search-scraper", { q: 1 }, { maxItems: 1 }, ctx)).rejects.toThrow(/account blocked/);
    expect(fetchImpl.mock.calls.length).toBe(calls);
  });

  it("reads the room left under the account's monthly limit", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ data: { limits: { maxMonthlyUsageUsd: 129 }, current: { monthlyUsageUsd: 129.07 } } }));
    const runner = new ApifyActorRunner(await rt(), "tok", new SpendGuard(3), fetchImpl);
    expect(await runner.accountHeadroomUsd()).toBeCloseTo(-0.07);
    expect(String(fetchImpl.mock.calls[0]![0])).toBe("https://api.apify.com/v2/users/me/limits");
    expect(runner.capUsd).toBe(3);
  });

  it("starts nothing once the research spend cap is reached", async () => {
    const fetchImpl = vi.fn();
    const guard = new SpendGuard(0.5);
    guard.add(0.6);
    const out = await new ApifyActorRunner(await rt(), "tok", guard, fetchImpl).run("apify/web-fetch", {}, { maxItems: 1 }, ctx);
    expect(out.status).toBe("SKIPPED_BUDGET");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("throws on a failed run with no items so the next layer runs", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ data: { id: "r", status: "FAILED", usageTotalUsd: 0.001, defaultDatasetId: "d" } }))
      .mockResolvedValueOnce(json({ data: { id: "r", status: "FAILED", usageTotalUsd: 0.001, defaultDatasetId: "d" } }))
      .mockResolvedValueOnce(json([]));
    await expect(new ApifyActorRunner(await rt(), "tok", new SpendGuard(1), fetchImpl, async () => {}).run("x/y", {}, { maxItems: 5 }, ctx)).rejects.toThrow(/FAILED/);
  });
});

// Audit I1: starting the run and polling it sat inside one retried block, so a 429, 5xx or timeout while polling
// started a second paid run and the first was never recorded.
describe("ApifyActorRunner starts a paid run once (audit I1)", () => {
  const posts = (f: ReturnType<typeof vi.fn>) => f.mock.calls.filter((c) => (c[1] as RequestInit).method === "POST");
  const done = { data: { id: "r1", status: "SUCCEEDED", usageTotalUsd: 0.01, defaultDatasetId: "d" } };

  it("retries a failed poll on its own, without starting the run again", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ data: { id: "r1", status: "RUNNING", defaultDatasetId: "d" } })) // start
      .mockResolvedValueOnce(json({}, 503)) // poll fails
      .mockResolvedValueOnce(json(done)) // poll, retried
      .mockResolvedValueOnce(json(done)) // settled cost
      .mockResolvedValueOnce(json([{ a: 1 }])); // dataset
    const r = await rt();
    const out = await new ApifyActorRunner(r, "tok", new SpendGuard(1), fetchImpl, async () => {}).run("x/y", {}, { maxItems: 5 }, ctx);
    expect(out).toMatchObject({ items: [{ a: 1 }], runId: "r1", costUsd: 0.01 });
    expect(posts(fetchImpl)).toHaveLength(1);
    expect(r.ledger.entries).toHaveLength(1);
  });

  it("does not send the start request again when it fails: whether a run began is unknown", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({}, 503));
    await expect(new ApifyActorRunner(await rt(), "tok", new SpendGuard(1), fetchImpl, async () => {}).run("x/y", {}, { maxItems: 5 }, ctx)).rejects.toThrow(/apify HTTP 503/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("keeps the run's id when polling never succeeds, so its cost is still read at the end", async () => {
    const fetchImpl = vi.fn().mockImplementation(async (_u: string, init: RequestInit) => (init.method === "POST" ? json({ data: { id: "r9", status: "RUNNING" } }) : json({}, 503)));
    const runner = new ApifyActorRunner(await rt(), "tok", new SpendGuard(1), fetchImpl, async () => {});
    await expect(runner.run("x/y", {}, { maxItems: 5 }, ctx)).rejects.toThrow(/apify HTTP 503/);
    expect(posts(fetchImpl)).toHaveLength(1);
    expect(runner.runIds).toEqual(["r9"]);
  });
});

describe("runNeed layers (D192 to D194)", () => {
  it("falls back to layer 2 when layer 1 is empty", async () => {
    const l1 = tool("a", []);
    const l2 = tool("b", [item("https://r.test/1")]);
    const r = await runNeed({ need: "g2", collector: "buyers_say", minimum: 1, layers: [() => [l1], () => [l2]] });
    expect(r.items).toHaveLength(1);
    expect(r.attempts.map((a) => [a.tool, a.status])).toEqual([["a", "empty"], ["b", "ok"]]);
    expect(r.absence).toBeNull();
  });

  it("tops up from layer 2 when layer 1 is below the minimum, merging without duplicates", async () => {
    const l1 = tool("a", [item("https://r.test/1"), item("https://r.test/2")]);
    const l2 = tool("b", [item("https://r.test/2"), item("https://r.test/3")]);
    const r = await runNeed({ need: "g2", collector: "buyers_say", minimum: 3, layers: [() => [l1], () => [l2]] });
    expect(r.items.map((i) => i.url)).toEqual(["https://r.test/1", "https://r.test/2", "https://r.test/3"]);
  });

  it("stops at layer 1 when the minimum is met", async () => {
    const l2 = tool("b", [item("https://r.test/9")]);
    await runNeed({ need: "g2", collector: "buyers_say", minimum: 1, layers: [() => [tool("a", [item("https://r.test/1")])], () => [l2]] });
    expect(l2.calls).toBe(0);
  });

  it("runs the tools of one layer together and merges them (D193)", async () => {
    const r = await runNeed({ need: "jobs", collector: "invests_and_sells", minimum: 10, layers: [() => [tool("ats", [item("https://j.test/1")]), tool("indeed", [item("https://j.test/2")])]] });
    expect(r.items).toHaveLength(2);
  });

  it("counts filtered-out items as thin and records failures without stopping", async () => {
    const r = await runNeed({
      need: "g2",
      collector: "buyers_say",
      minimum: 1,
      usable: (i) => i.text.length > 100,
      layers: [() => [tool("a", [item("https://r.test/1", "short")])], () => [tool("b", [], true)]],
    });
    expect(r.attempts.map((a) => a.status)).toEqual(["thin", "failed"]);
    // Audit O1: b never answered, so "nothing found" would be a guess. It is a gap, not a finding.
    expect(r.absence).toBeNull();
    expect(r.unchecked).toBe("not checked: b failed (b broke)");
  });

  it("records an absence only when every tool ran and came back empty or thin (audit O1)", async () => {
    const r = await runNeed({ need: "g2", collector: "buyers_say", minimum: 1, usable: (i) => i.text.length > 100, layers: [() => [tool("a", [item("https://r.test/1", "short")])], () => [tool("b", [])]] });
    expect(r.attempts.map((a) => a.status)).toEqual(["thin", "empty"]);
    expect(r.absence).toBe("searched a, b: 1 returned, none usable; newest dated 2026-10-01");
    expect(r.unchecked).toBeNull();
  });

  it("never turns a failed tool into 'nothing found' (audit O1: a vendor outage must not become a claim)", async () => {
    const r = await runNeed({ need: "g2", collector: "buyers_say", minimum: 1, layers: [() => [tool("a", [], true)], () => [tool("b", [], true)]] });
    expect(r.items).toEqual([]);
    expect(r.absence).toBeNull();
    expect(r.unchecked).toBe("not checked: a failed (a broke); b failed (b broke)");
  });

  it("never turns a tool skipped for budget into 'nothing found' (audit O1)", async () => {
    const skipped: ToolCall = { tool: "paid", run: async () => ({ items: [], returned: 0, costUsd: 0, skipped: "research spend cap reached" }) };
    const r = await runNeed({ need: "g2", collector: "buyers_say", minimum: 1, layers: [() => [skipped], () => [tool("free", [])]] });
    expect(r.attempts.map((a) => a.status)).toEqual(["skipped", "empty"]);
    expect(r.absence).toBeNull();
    expect(r.unchecked).toBe("not checked: paid skipped (research spend cap reached)");
  });

  it("leaves both notes empty when items were found, even if a tool failed on the way", async () => {
    const r = await runNeed({ need: "g2", collector: "buyers_say", minimum: 1, layers: [() => [tool("a", [], true)], () => [tool("b", [item("https://r.test/1")])]] });
    expect(r.items).toHaveLength(1);
    expect(r.absence).toBeNull();
    expect(r.unchecked).toBeNull();
  });

  it("dates the newest rejected item, so a dormant account reads as a finding", async () => {
    const r = await runNeed({
      need: "x_posts",
      collector: "company_says",
      minimum: 10,
      usable: (i) => (i.observed_at ?? "") >= "2026-05-01",
      layers: [() => [tool("x", [item("https://x.test/1", undefined, { observed_at: "2024-09-19" }), item("https://x.test/2", undefined, { observed_at: "2022-03-18" })])]],
    });
    expect(r.absence).toBe("searched x: 2 returned, none usable; newest dated 2024-09-19");
  });

  it("says when no tool could run because an identifier was missing", async () => {
    const r = await runNeed({ need: "x_posts", collector: "company_says", minimum: 10, layers: [() => [], () => []] });
    // Audit O1: nothing was searched, so there is no finding to report.
    expect(r.absence).toBeNull();
    expect(r.unchecked).toBe("not checked: no tool could run (identifier not found)");
  });

  it("treats the same page with tracking parameters, www or a trailing slash as one", () => {
    const a = item("https://a.test/p?utm_source=1", "x", { kind: "page" });
    const b = item("https://www.a.test/p/", "y", { kind: "page" });
    expect(dedupeKey(a)).toBe(dedupeKey(b));
  });
});

describe("personal data of incidental people (D190)", () => {
  it("drops personal keys at any depth and keeps role and company size", () => {
    const out = dropPersonalFields({ reviewerName: "Jane Doe", reviewerRole: "Administrator", companySize: "Mid-Market", reviewer: { reviewer_name: "Jane", business_size: "51-1000" }, author: { name: "x" } });
    expect(out).toEqual({ reviewerRole: "Administrator", companySize: "Mid-Market", reviewer: { business_size: "51-1000" } });
  });

  it("removes handles, profile links and names in vendor sign-offs from free text", () => {
    const t = scrubText("Thanks u/jdoe and @janedoe, see https://www.linkedin.com/in/jane-doe. Response from Maria Lopez: sorry.");
    expect(t).not.toMatch(/jdoe|janedoe|jane-doe|Maria|Lopez/);
    expect(t).toContain("[user]");
    expect(t).toContain("[handle]");
  });
});

describe("tool mapping", () => {
  const fakeEnv = (items: Record<string, unknown>[]): ToolEnv => ({
    apify: { run: vi.fn().mockResolvedValue({ items, costUsd: 0.02, runId: "r", status: "SUCCEEDED" }) } as unknown as ApifyActorRunner,
    free: {} as FreeSources,
    ctx,
    today: "2026-10-28",
  });

  it("maps a G2 review with rating, role and size, and no reviewer name", async () => {
    const env = fakeEnv([{ reviewerName: "Jane Doe", submittedAt: "2026-10-20T17:56:35+00:00", reviewerRole: "Administrator", companySize: "Mid-Market", overallRating: 3, reviewTitle: "Busy UI", pros: "All in one place", cons: "Lots of tabs", reviewUrl: "https://www.g2.com/products/vanta/reviews/r-1", isIncentivized: false }]);
    const out = await g2Reviews(env, "g2_reviews", "https://www.g2.com/products/vanta/reviews").run();
    expect(out.items[0]).toMatchObject({ kind: "review", observed_at: "2026-10-20", meta: { site: "G2", rating: "3", role: "Administrator", company_size: "Mid-Market" } });
    expect(JSON.stringify(out.items[0])).not.toContain("Jane");
    expect(out.costUsd).toBe(0.02);
  });

  it("reads Capterra's written date and dynamic Meta ad cards", async () => {
    const cap = await capterraReviews(fakeEnv([{ reviewUrl: "https://www.capterra.com/p/1/X/reviews/2/", title: "Not sure", writtenOn: "December 17, 2025", overallRating: 3, consText: "Expensive" }]), "c", "https://www.capterra.com/p/1/X/").run();
    expect(cap.items[0]!.observed_at).toBe("2025-12-17");
    const meta = await metaAds(fakeEnv([{ ad_archive_id: "9", start_date_formatted: "2026-08-26 07:00:00", snapshot: { cards: [{ title: "SOC 2 in weeks", body: "The enterprise deal is ready." }] } }]), "m", "vanta.com").run();
    expect(meta.items[0]).toMatchObject({ url: "https://www.facebook.com/ads/library/?id=9", observed_at: "2026-08-26" });
    expect(meta.items[0]!.text).toContain("The enterprise deal is ready.");
  });

  it("parses the date formats the tools return", () => {
    expect(toDay("Tue Oct 27 19:00:11 +0000 2026")).toBe("2026-10-27");
    expect(toDay("2026-10-27 10:00")).toBe("2026-10-27");
    expect(toDay("23h ago")).toBeNull();
    expect(toDay(1761609600)).toBe("2025-10-28");
  });

  it("strips image tags so a logo table is not counted as text", () => {
    expect(cleanMarkdown("![logo](a.png)![logo](b.png)\n[Plans](https://x.test/p) cost")).toBe("Plans cost");
  });
});

describe("identifiers from links and search (code)", () => {
  it("finds the company's social pages in homepage links", () => {
    const s = socialLinks(["https://twitter.com/intent/tweet", "https://www.linkedin.com/company/vanta-security", "https://x.com/TrustVanta", "https://www.youtube.com/channel/UCv7", "https://www.facebook.com/TrustVanta/"]);
    expect(s).toEqual({ linkedin_url: "https://www.linkedin.com/company/vanta-security/", x_handle: "TrustVanta", youtube_url: "https://www.youtube.com/channel/UCv7", facebook_url: "https://www.facebook.com/TrustVanta/" });
  });

  it("finds unlinked X and YouTube accounts in search results, skipping staff and namesakes", () => {
    const results = [
      { url: "https://x.com/LindaMLian", title: "Linda Lian (@LindaMLian) / X" },
      { url: "https://x.com/CommonRoomHQ/status/1894475035676442752", title: "Post" },
      { url: "https://x.com/CommonRoomHQ", title: "Common Room (@CommonRoomHQ)" },
      { url: "https://www.youtube.com/watch?v=1ozebGn-aBQ", title: "Common Room- Product Demo" },
      { url: "https://music.youtube.com/@commonroomviewspodcast", title: "The 'Common Room Views' Podcast" },
      { url: "https://www.youtube.com/@CommonRoomHQ", title: "Common Room by Zoom" },
    ];
    expect(socialFromSearch(results, "Common Room")).toEqual({ x_handle: "CommonRoomHQ", youtube_url: "https://www.youtube.com/@CommonRoomHQ" });
    expect(socialFromSearch([{ url: "https://www.youtube.com/channel/UCYWrNEL35ocP3vDM7B77Spw/videos", title: "Gong.io" }], "Gong").youtube_url).toBe("https://www.youtube.com/channel/UCYWrNEL35ocP3vDM7B77Spw");
    expect(socialFromSearch([{ url: "https://www.youtube.com/@factadventures-ex4wy", title: "SpaceAtlas" }], "Gong")).toEqual({ x_handle: null, youtube_url: null });
  });

  it("picks review-site product pages that match the company name", () => {
    const r = reviewSiteUrls(
      [{ url: "https://www.g2.com/products/vantage/reviews" }, { url: "https://www.g2.com/products/vanta/reviews" }, { url: "https://www.capterra.com/p/211459/Vanta/" }, { url: "https://www.trustradius.com/products/vanta/reviews" }],
      "Vanta",
    );
    expect(r.capterra_url).toBe("https://www.capterra.com/p/211459/Vanta/");
    expect(r.trustradius_url).toBe("https://www.trustradius.com/products/vanta/reviews");
    expect(r.g2_url).toMatch(/g2\.com\/products\/vanta/);
  });

  it("keeps same-site links that match a path", () => {
    expect(siteLinks(["https://www.vanta.com/pricing?x=1", "https://other.test/pricing", "https://www.vanta.com/customers", "https://www.vanta.com/pricing"], "vanta.com", /pricing/, 5)).toEqual(["https://www.vanta.com/pricing"]);
  });

  it("compares company names without legal suffixes", () => {
    expect(normaliseName("Databricks, Inc.")).toBe(normaliseName("databricks"));
  });
});

describe("free sources", () => {
  it("picks the CDX capture closest to the date", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json([["urlkey", "timestamp", "original"], ["com,vanta)/", "20250901120000", "https://www.vanta.com/"], ["com,vanta)/", "20251025080000", "https://www.vanta.com/"]]));
    const snap = await new FreeSources(await rt(), undefined, fetchImpl).wayback("https://vanta.com/", "2025-10-28", ctx);
    expect(String(fetchImpl.mock.calls[0]![0])).toContain("web.archive.org/cdx/search/cdx?url=https%3A%2F%2Fvanta.com%2F&from=20250829&to=20251227");
    expect(snap).toEqual({ url: "https://web.archive.org/web/20251025080000/https://www.vanta.com/", timestamp: "20251025080000", raw_url: "https://web.archive.org/web/20251025080000id_/https://www.vanta.com/" });
  });

  it("falls back to the availability endpoint when CDX fails", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(new Response("busy", { status: 404 })).mockResolvedValue(json({ archived_snapshots: { closest: { available: true, url: "http://web.archive.org/web/20251028000000/https://vanta.com/", timestamp: "20251028000000" } } }));
    const snap = await new FreeSources(await rt(), undefined, fetchImpl).wayback("https://vanta.com/", "2025-10-28", ctx);
    expect(snap).toEqual({ url: "http://web.archive.org/web/20251028000000/https://vanta.com/", timestamp: "20251028000000", raw_url: "https://web.archive.org/web/20251028000000id_/https://vanta.com/" });
  });

  it("keeps Hacker News text but not author names", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ hits: [{ objectID: "1", author: "pg", comment_text: "We moved off Vanta", created_at: "2026-09-01T00:00:00Z" }] }));
    const hits = await new FreeSources(await rt(), undefined, fetchImpl).hackerNews("Vanta", "2025-10-28", ctx);
    expect(hits[0]).toEqual({ url: "https://news.ycombinator.com/item?id=1", title: null, text: "We moved off Vanta", created_at: "2026-09-01T00:00:00Z", points: null });
  });

  it("treats a blocked page as empty instead of working around it", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("blocked", { status: 403 }));
    expect(await new FreeSources(await rt(), undefined, fetchImpl).plainGet("https://blocked.test/", ctx)).toBeNull();
  });

  it("needs SEC_USER_AGENT before calling EDGAR", async () => {
    await expect(new FreeSources(await rt(), undefined, vi.fn()).secFilings("Databricks", ctx, "2025-10-28")).rejects.toThrow(/SEC_USER_AGENT/);
  });
});

describe("SEC Form D (private companies)", () => {
  it("reads offering facts from the raw Form D XML", () => {
    const xml = "<offeringData><industryGroup><industryGroupType>Other Technology</industryGroupType></industryGroup><typeOfFiling><dateOfFirstSale><value>2026-08-12</value></dateOfFirstSale></typeOfFiling><offeringSalesAmounts><totalOfferingAmount>5000000000</totalOfferingAmount><totalAmountSold>4999997255</totalAmountSold></offeringSalesAmounts></offeringData>";
    expect(formDSummary(xml)).toBe("Form D: total offering $5,000,000,000, amount sold $4,999,997,255, first sale 2026-08-12, industry Other Technology");
    expect(formDSummary("<html>styled view</html>")).toBeNull();
  });

  it("finds a private company through full-text search and keeps only an exact name match", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes("company_tickers")) return json({ 0: { cik_str: 1, ticker: "SNOW", title: "Snowflake Inc." } });
      if (url.includes("efts.sec.gov")) return json({ hits: { hits: [{ _source: { display_names: ["Databricks Holdings LLC  (CIK 0000000009)"] } }, { _source: { display_names: ["Databricks, Inc.  (CIK 0001587468)"] } }] } });
      if (url.includes("CIK0001587468.json")) return json({ filings: { recent: { form: ["D", "D"], filingDate: ["2026-08-27", "2024-01-01"], accessionNumber: ["0001-26-1", "0001-24-1"], primaryDocument: ["xslFormDX01/primary_doc.xml", "xslFormDX01/primary_doc.xml"] } } });
      if (url.endsWith("/000126 1/primary_doc.xml".replace(" ", ""))) return new Response("<totalOfferingAmount>100</totalOfferingAmount><totalAmountSold>100</totalAmountSold>", { status: 200 });
      return new Response("<totalOfferingAmount>100</totalOfferingAmount><totalAmountSold>100</totalAmountSold>", { status: 200 });
    });
    const f = await new FreeSources(await rt(), "Test test@example.com", fetchImpl as never).secFilings("Databricks", ctx, "2025-10-28");
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ form: "D", filed: "2026-08-27", description: "Form D: total offering $100, amount sold $100" });
    expect(fetchImpl.mock.calls.some(([u]) => String(u).endsWith("/000126 1/primary_doc.xml".replace(" ", "")))).toBe(true);
  });
});

describe("fixes from the Databricks collection run (2026-10-28)", () => {
  it("counts per-event charges that post after the run ends", async () => {
    const { runCostUsd } = await import("../src/research");
    expect(runCostUsd({ usageTotalUsd: 0.0001, eventUsage: { "apify-default-dataset-item": { eventTotalUsd: 0.025 } } })).toBe(0.025);
    expect(runCostUsd({ usageTotalUsd: 0, chargedEventCounts: { ad: 15 }, pricingInfo: { pricingPerEvent: { actorChargeEvents: { ad: { eventPriceUsd: 0.002 } } } } })).toBeCloseTo(0.03);
  });

  it("re-reads the run after it ends to get the settled cost", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ data: { id: "r", status: "SUCCEEDED", usageTotalUsd: 0.0001, defaultDatasetId: "d" } }))
      .mockResolvedValueOnce(json({ data: { id: "r", status: "SUCCEEDED", usageTotalUsd: 0.04, defaultDatasetId: "d" } }))
      .mockResolvedValueOnce(json([{ url: "https://a.test/1" }]));
    const out = await new ApifyActorRunner(await rt(), "tok", new SpendGuard(1), fetchImpl, async () => {}).run("x/y", {}, { maxItems: 1 }, ctx);
    expect(out.costUsd).toBe(0.04);
  });

  it("uses the card copy when a dynamic Meta ad body is a template", async () => {
    const env = { apify: { run: vi.fn().mockResolvedValue({ items: [{ ad_archive_id: "1", snapshot: { body: { text: "{{product.brand}}" }, cards: [{ body: "Agents need live state" }] } }], costUsd: 0, runId: "r", status: "SUCCEEDED" }) } as unknown as ApifyActorRunner, free: {} as FreeSources, ctx, today: "2026-10-28" };
    const out = await metaAds(env, "m", "databricks.com").run();
    expect(out.items[0]!.text).toBe("Agents need live state");
  });

  it("matches profiles asked for by internal-id URL when the actor answers with a vanity URL", async () => {
    const { personProfiles } = await import("../src/research");
    const people = [{ name: "Ada Lovelace", title: "VP Marketing", profile_url: "https://www.linkedin.com/in/ACwAAA123", started_on: null, location: null }];
    const env = { apify: { run: vi.fn().mockResolvedValue({ items: [{ firstName: "Ada", lastName: "Lovelace", linkedinUrl: "https://www.linkedin.com/in/ada", originalQuery: { query: "https://linkedin.com/in/ACwAAA123" }, headline: "VP Marketing at X", about: "Builds category narratives for data teams" }], costUsd: 0, runId: "r", status: "SUCCEEDED" }) } as unknown as ApifyActorRunner, free: {} as FreeSources, ctx, today: "2026-10-28" };
    const out = await personProfiles(env, "people_profiles", people).run();
    expect(out.items).toHaveLength(1);
    expect(out.items[0]!.text).toContain("Builds category narratives");
  });

  it("keeps item ids in the query string apart and drops tracking parameters", () => {
    expect(dedupeKey(item("https://news.ycombinator.com/item?id=1", "x", { kind: "page" }))).not.toBe(dedupeKey(item("https://news.ycombinator.com/item?id=2", "x", { kind: "page" })));
    expect(dedupeKey(item("https://a.test/p?utm_source=x", "x", { kind: "page" }))).toBe(dedupeKey(item("https://a.test/p", "x", { kind: "page" })));
  });
});

describe("settled Apify cost", () => {
  it("re-reads every run it started and sums the final charges", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ data: { id: "r1", status: "SUCCEEDED", usageTotalUsd: 0, defaultDatasetId: "d" } }))
      .mockResolvedValueOnce(json({ data: { id: "r1", status: "SUCCEEDED", usageTotalUsd: 0, defaultDatasetId: "d" } }))
      .mockResolvedValueOnce(json([{ a: 1 }]))
      .mockResolvedValueOnce(json({ data: { id: "r1", status: "SUCCEEDED", eventUsage: { item: { eventTotalUsd: 0.07 } } } }));
    const runner = new ApifyActorRunner(await rt(), "tok", new SpendGuard(1), fetchImpl, async () => {});
    await runner.run("x/y", {}, { maxItems: 1 }, ctx);
    expect(await runner.settledCostUsd()).toEqual({ usd: 0.07, runs: 1, unread: 0 });
  });
});
