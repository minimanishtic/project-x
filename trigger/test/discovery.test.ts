import { describe, expect, it, vi } from "vitest";
import { ScriptedLlm } from "@app/agents";
import { loadEngine } from "@app/engines";
import type { JobPosting } from "@app/integrations/jobs";
import { collectHiringLeads, laneQuery } from "../src/stages/discovery";
import { DiscoveryNoSearchError, runShortlist } from "../src/stages/shortlist";
import { company, FILTERS, SYNTHETIC_CV } from "./synthetic";

const engine = loadEngine("product").config;
const ctx = { userId: null, campaignId: null, step: "discovery" };
const posting = (company: string, title: string): JobPosting => ({ source: "apify_indeed", source_job_id: null, title, company, url: `https://jobs.example/${company}/${title.length}`, location: "Remote", country: null, remote: true, posted_at: null, description: "" } as never);

describe("discovery leads from live job listings", () => {
  it("turns lane ids into job-board queries", () => {
    expect(laneQuery("product")).toBe("product manager");
    expect(laneQuery("category_management")).toBe("category manager");
    expect(laneQuery("business_development")).toBe("business development");
  });

  it("queries the right boards per market, merges postings per company, drops excluded titles and records failures", async () => {
    const search = vi.fn(async (source: string, q: { country: string }) => {
      if (source === "apify_google_jobs" && q.country === "IN") throw new Error("actor timeout");
      return [posting("Acme", "Senior Product Manager"), posting("ACME ", "Product Manager"), posting("Beta", "Product Intern"), posting("Gamma", "Head of Product")];
    });
    const r = await collectHiringLeads({ search } as never, { lanes: ["product"], markets: ["US", "IN"], maxPerQuery: 30, excludeTitles: ["Intern"] }, ctx);
    expect(search.mock.calls.map((c) => `${c[1].country}:${c[0]}`)).toEqual(["US:apify_indeed", "US:apify_google_jobs", "IN:apify_naukri", "IN:apify_google_jobs"]);
    expect(search.mock.calls[0]![1]).toMatchObject({ query: "product manager", maxItems: 30, company: "" });
    expect(r.leads.map((l) => l.company)).toEqual(["Acme", "Gamma"]); // merged case-insensitively, sorted by postings; intern dropped
    expect(r.leads[0]!.postings).toBe(6);
    expect(r.queries.find((q) => q.error)).toMatchObject({ source: "apify_google_jobs", country: "IN", error: "actor timeout" });
  });
});

describe("discovery must search the web", () => {
  const llm = (searches: number) => {
    const s = new ScriptedLlm({
      A3: [{ companies: Array.from({ length: 12 }, (_, i) => company(i + 1)) }],
      A4: () => ({ signals: [] }),
      A5: () => ({ scores: engine.selection_rubric.criteria.filter((c) => c.judge === "llm").map((c) => ({ criterion_id: c.id, score: 70, reason: "r" })), why_you: "w" }),
    });
    const inner = s.structured.bind(s);
    s.structured = (async (req: Parameters<typeof inner>[0]) => {
      const r = await inner(req);
      return req.agent === "A3" ? { ...r, usage: { ...r.usage, server_tool_use: { web_search_requests: searches } } } : r;
    }) as typeof s.structured;
    return s;
  };
  const input = { cv: SYNTHETIC_CV, filters: FILTERS, excludeDomains: [], n: 3, now: new Date("2026-10-05T00:00:00Z") };

  it("fails loudly when discovery ran 0 web searches", async () => {
    await expect(runShortlist({ llm: llm(0), engine, call: ctx }, input, { requireDiscoverySearch: true })).rejects.toBeInstanceOf(DiscoveryNoSearchError);
  });

  it("passes the hiring leads to the scout and continues when it searched", async () => {
    const l = llm(4);
    const res = await runShortlist({ llm: l, engine, call: ctx }, input, {
      requireDiscoverySearch: true,
      hiringLeads: [{ company: "Leadco", titles: ["Senior Product Manager"], location: "Bengaluru", url: "https://jobs.example/leadco", sources: ["apify_naukri"], postings: 3 }],
    });
    expect(res.picked.length).toBe(3);
    const a3 = l.requests.find((r) => r.agent === "A3")!;
    expect(a3.user).toContain("Leadco");
    expect(a3.maxWebSearches).toBe(10);
    expect(res.runs.find((r) => r.agent === "A3")!.webSearches).toBe(4);
  });
});
