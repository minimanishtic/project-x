import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { FixtureStore, MemoryLedger } from "../src/base";
import { ApifyJobs, AtsFeeds, CareersPage, dedupHash, detectAts, extractJobLinks, htmlToText } from "../src/jobs";

const ctx = { userId: "u", campaignId: "c", step: "roles" };
async function rt() {
  return { mode: "off" as const, fixtures: new FixtureStore(await mkdtemp(join(tmpdir(), "jobs-"))), ledger: new MemoryLedger(), retry: { sleep: async () => {}, random: () => 0 } };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("dedupHash (ported from gods-i:tasks/hashing.py)", () => {
  it("matches the Python implementation byte for byte", () => {
    // Reference values computed by running gods-i content_hash on 2026-10-04.
    expect(dedupHash({ source: "greenhouse", source_job_id: "123", title: "x", company: "y", url: "z" })).toBe(
      "6feb28440633222662cf08945644863498a2595e303cc35410a6373e42b8cf7e",
    );
    expect(dedupHash({ source: "careers_page", source_job_id: null, title: "  Senior   PM ", company: "Acme  Inc", url: "https://www.acme.test/jobs/1/?utm=x" })).toBe(
      "9d8adfa63d6a25e6f2607d22c845c251eea2f07ea1c0171c60215189004bc81e",
    );
  });
});

describe("ATS feeds", () => {
  it("reads Greenhouse jobs and decodes the escaped HTML content", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      json({ jobs: [{ id: 42, title: "Senior Product Manager", absolute_url: "https://boards.greenhouse.io/acme/jobs/42", updated_at: "2026-09-01T00:00:00Z", location: { name: "Remote - India" }, content: "&lt;p&gt;Own &lt;b&gt;onboarding&lt;/b&gt;&lt;/p&gt;" }] }),
    );
    const jobs = await new AtsFeeds(await rt(), fetchImpl).jobs("greenhouse", "acme", "Acme", ctx);
    expect(fetchImpl.mock.calls[0]![0]).toBe("https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true");
    expect(jobs[0]).toMatchObject({ source: "greenhouse", source_job_id: "42", remote: true, description: "Own onboarding" });
  });

  it("reads Lever (global and EU hosts) and Ashby (no id: url as id)", async () => {
    const lever = vi.fn().mockResolvedValue(json([{ id: "l1", text: "Product Lead", hostedUrl: "https://jobs.lever.co/acme/l1", workplaceType: "remote", country: "US", descriptionPlain: "x", categories: { location: "NYC" } }]));
    const r = await rt();
    expect((await new AtsFeeds(r, lever).jobs("lever", "acme", "Acme", ctx, { leverRegion: "eu" }))[0]).toMatchObject({ remote: true, country: "US" });
    expect(lever.mock.calls[0]![0]).toBe("https://api.eu.lever.co/v0/postings/acme?mode=json");
    const ashby = vi.fn().mockResolvedValue(json({ jobs: [{ title: "PM", jobUrl: "https://jobs.ashbyhq.com/acme/abc", isRemote: false, address: { postalAddress: { addressCountry: "India" } } }] }));
    expect((await new AtsFeeds(r, ashby).jobs("ashby", "acme", "Acme", ctx))[0]!.source_job_id).toBe("https://jobs.ashbyhq.com/acme/abc");
  });

  it("treats a missing board as no jobs, and retries 5xx", async () => {
    expect(await new AtsFeeds(await rt(), vi.fn().mockResolvedValue(json({}, 404))).jobs("greenhouse", "nope", "N", ctx)).toEqual([]);
    const flaky = vi.fn().mockResolvedValueOnce(json({}, 503)).mockResolvedValue(json({ jobs: [] }));
    expect(await new AtsFeeds(await rt(), flaky).jobs("greenhouse", "acme", "A", ctx)).toEqual([]);
    expect(flaky).toHaveBeenCalledTimes(2);
  });

  it("detects the ATS from a careers URL or embed", () => {
    expect(detectAts("https://boards.greenhouse.io/acme", null)).toEqual({ provider: "greenhouse", slug: "acme" });
    expect(detectAts(null, '<script src="https://boards.greenhouse.io/embed/job_board/js?for=acmeco"></script>')).toEqual({ provider: "greenhouse", slug: "acmeco" });
    expect(detectAts(null, '<a href="https://jobs.lever.co/acme-inc">Jobs</a>')).toEqual({ provider: "lever", slug: "acme-inc" });
    expect(detectAts("https://jobs.ashbyhq.com/Acme", null)).toEqual({ provider: "ashby", slug: "Acme" });
    expect(detectAts("https://acme.test/careers", "<p>We use a custom page</p>")).toBeNull();
  });
});

describe("careers page fallback", () => {
  it("keeps same-site job links and never LinkedIn", () => {
    const html = `<a href="/careers/senior-pm">Senior Product Manager</a><a href="https://www.linkedin.com/jobs/view/1">Senior Product Manager</a>
      <a href="https://other.test/jobs/x">Other company job</a><a href="/about">About us page</a><a href="/careers/">Careers</a>`;
    const jobs = extractJobLinks(html, "https://acme.test/careers/", "Acme");
    expect(jobs.map((j) => j.url)).toEqual(["https://acme.test/careers/senior-pm"]);
  });

  it("reads the page through the adapter", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('<a href="/jobs/1">Head of Product</a>', { status: 200 }));
    const res = await new CareersPage(await rt(), fetchImpl).read("https://acme.test/careers", "Acme", ctx);
    expect(res.jobs).toHaveLength(1);
  });

  it("strips tags and entities", () => expect(htmlToText("<div>A&amp;B<br>C</div>")).toBe("A&B\nC"));
});

describe("Apify fallback", () => {
  const counter = (n = 0) => ({ increment: vi.fn(async () => ++n) });

  it("falls back to the backup actor, maps items and drops LinkedIn links", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ error: "boom" }, 500))
      .mockResolvedValue(json([
        { positionName: "Senior PM", url: "https://in.indeed.com/viewjob?jk=1", company: "Acme", location: "Remote", description: "<p>x</p>" },
        { positionName: "PM", url: "https://www.linkedin.com/jobs/view/2", company: "Acme" },
      ]));
    const a = new ApifyJobs(await rt(), "apify_api_test", counter(), fetchImpl);
    const jobs = await a.search("apify_indeed", { query: '"Acme" product', country: "IN", maxItems: 20, company: "Acme" }, ctx);
    expect(jobs).toHaveLength(1);
    expect(fetchImpl.mock.calls[0]![0]).toContain("/acts/borderline~indeed-scraper/run-sync-get-dataset-items");
    expect(fetchImpl.mock.calls.at(-1)![0]).toContain("/acts/valig~indeed-jobs-scraper/");
    expect(JSON.parse(fetchImpl.mock.calls[0]![1].body).country).toBe("in");
    expect(fetchImpl.mock.calls[0]![1].headers.authorization).toBe("Bearer apify_api_test");
  });

  it("stops at the daily run cap and needs a token", async () => {
    const fetchImpl = vi.fn();
    // Audit O2: at the cap the search says so. It used to return an empty list, which read as "no roles".
    await expect(new ApifyJobs(await rt(), "t", counter(40), fetchImpl).search("apify_naukri", { query: "q", country: "IN", maxItems: 5, company: "A" }, ctx)).rejects.toThrow(/apify_naukri: daily run cap of \d+ reached; not searched/);
    expect(fetchImpl).not.toHaveBeenCalled();
    await expect(new ApifyJobs(await rt(), undefined, counter(), fetchImpl).search("apify_indeed", { query: "q", country: "US", maxItems: 5, company: "A" }, ctx)).rejects.toThrow(/NEEDS-KEY: APIFY_TOKEN/);
  });

  it("has no LinkedIn actor configured", async () => {
    const { APIFY_ACTORS } = await import("../src/jobs");
    expect(JSON.stringify(APIFY_ACTORS).toLowerCase()).not.toContain("linkedin");
  });
});
