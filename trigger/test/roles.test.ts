import { describe, expect, it, vi } from "vitest";
import { ScriptedLlm } from "@app/agents";
import { loadEngine } from "@app/engines";
import type { JobPosting } from "@app/integrations/jobs";
import type { Preferences } from "@app/schemas";
import { checkOpenRoles, findRoles, laneWords, matchRoles, relevantTitle, type RoleSources } from "../src/stages/roles";
import { FILTERS, SYNTHETIC_CV } from "./synthetic";

const engine = loadEngine("product").config;
const ctx = { userId: "u", campaignId: "c", step: "roles" };
const job = (title: string, o: Partial<JobPosting> = {}): JobPosting => ({
  source: "greenhouse", source_job_id: title, title, company: "Acme", url: `https://x.test/${encodeURIComponent(title)}`,
  location: "Bengaluru", country: "IN", remote: false, posted_at: null, description: "Own the onboarding funnel. 8+ years.", ...o,
});
const prefs: Preferences = {
  target_markets: ["IN"], locations: { preferred: ["Bengaluru"], relocation_ok: [], excluded_onsite: ["Delhi"] }, remote: "remote_or_hybrid",
  seniority_levels: ["senior_ic", "manager"], min_years_required: 6, company_stages: ["series_b"], industries_in: [], industries_out: [],
  role_families_out: [], target_lanes: ["product"], salary_floor: null, notes: "",
};
const company = { name: "Acme", domain: "acme.test", careers_url: "https://acme.test/careers", ats_provider: "unknown" as const, ats_slug: null, markets: ["IN" as const] };

function sources(o: { html?: string; atsJobs?: JobPosting[]; pageJobs?: JobPosting[]; apifyJobs?: JobPosting[] }): RoleSources & { spies: { ats: ReturnType<typeof vi.fn>; careers: ReturnType<typeof vi.fn>; apify: ReturnType<typeof vi.fn> } } {
  const spies = {
    ats: vi.fn(async () => o.atsJobs ?? []),
    careers: vi.fn(async () => ({ html: o.html ?? "", jobs: o.pageJobs ?? [] })),
    apify: vi.fn(async () => o.apifyJobs ?? []),
  };
  return { ats: { jobs: spies.ats } as never, careers: { read: spies.careers } as never, apify: { search: spies.apify } as never, spies };
}

describe("findRoles", () => {
  it("detects the ATS from the careers page and uses its feed", async () => {
    const s = sources({ html: '<a href="https://jobs.lever.co/acme">Jobs</a>', atsJobs: [job("Senior Product Manager")] });
    const r = await findRoles(s, company, ["product"], ctx);
    expect(r).toMatchObject({ via: "ats", detected: { provider: "lever", slug: "acme" }, paidSearches: 0 });
    expect(s.spies.apify).not.toHaveBeenCalled();
  });

  it("uses careers page links when there is no known ATS", async () => {
    const s = sources({ pageJobs: [job("Product Lead", { source: "careers_page" })] });
    expect((await findRoles(s, company, ["product"], ctx)).via).toBe("careers_page");
  });

  it("falls back to Apify (Naukri and Google Jobs for India) and keeps this company's postings only", async () => {
    const s = sources({ apifyJobs: [job("Senior Product Manager", { source: "apify_naukri" }), job("PM", { company: "Other Corp" })] });
    const r = await findRoles(s, company, ["product"], ctx);
    expect(r.via).toBe("apify");
    expect(r.jobs.every((j) => j.company === "Acme")).toBe(true);
    expect(s.spies.apify.mock.calls.map((c) => c[0])).toEqual(["apify_naukri", "apify_google_jobs"]);
    expect(r.paidSearches).toBe(2);
  });
});

// Audit O2: the careers page and each job board failed silently and the result read "no role". This is why "0 roles
// for every company" in V8 could not be diagnosed.
describe("role search records every attempt, and a failed source is never 'no role' (audit O2)", () => {
  it("records what each source returned", async () => {
    const s = sources({ html: '<a href="https://jobs.lever.co/acme">Jobs</a>', atsJobs: [job("Senior Product Manager"), job("Office Manager")] });
    const r = await findRoles(s, company, ["product"], ctx);
    expect(r.attempts).toEqual([
      { source: "careers_page", status: "ok", found: 0, error: null },
      { source: "ats:lever", status: "ok", found: 2, error: null },
    ]);
  });

  it("records a careers page that could not be read and each job board that failed, and still uses the ones that answered", async () => {
    const s = sources({});
    s.spies.careers.mockRejectedValueOnce(new Error("careers page HTTP 403"));
    s.spies.apify.mockRejectedValueOnce(new Error("apify HTTP 502")).mockResolvedValueOnce([job("Senior Product Manager", { source: "apify_google_jobs" })]);
    const r = await findRoles(s, company, ["product"], ctx);
    expect(r.attempts).toEqual([
      { source: "careers_page", status: "failed", found: 0, error: "careers page HTTP 403" },
      { source: "apify_naukri", status: "failed", found: 0, error: "apify HTTP 502" },
      { source: "apify_google_jobs", status: "ok", found: 1, error: null },
    ]);
    expect(r.via).toBe("apify");
  });

  it("records an ATS feed that failed instead of losing the whole search, and goes on to the job boards", async () => {
    const s = sources({ html: '<a href="https://jobs.lever.co/acme">Jobs</a>' });
    s.spies.ats.mockRejectedValueOnce(new Error("lever HTTP 500"));
    const r = await findRoles(s, company, ["product"], ctx);
    expect(r.attempts.map((a) => [a.source, a.status])).toEqual([["careers_page", "ok"], ["ats:lever", "failed"], ["apify_naukri", "empty"], ["apify_google_jobs", "empty"]]);
  });

  it("says unknown, not none, when nothing was found and a source failed", async () => {
    const s = sources({});
    s.spies.apify.mockRejectedValue(new Error("apify HTTP 502"));
    const r = await checkOpenRoles(s, company, FILTERS, engine, ctx);
    expect(r.status).toBe("unknown");
    expect(r.attempts.filter((a) => a.status === "failed").map((a) => a.source)).toEqual(["apify_naukri", "apify_google_jobs"]);
  });

  it("says none only when every source answered and no posting matched, and keeps why postings were left out", async () => {
    const s = sources({ html: '<a href="https://jobs.lever.co/acme">Jobs</a>', atsJobs: [job("Office Manager"), job("Product Lead", { location: "Delhi" })] });
    const r = await checkOpenRoles(s, company, FILTERS, engine, ctx);
    expect(r.status).toBe("none");
    expect(r.counts).toEqual({ found: 2, title_matches: 1, passed_filters: 0 });
    expect(r.rejected).toEqual([{ title: "Product Lead", reason: expect.any(String) }]);
  });

  it("is open when a posting matches even if another source failed", async () => {
    const s = sources({ pageJobs: [job("Senior Product Manager", { source: "careers_page" })] });
    s.spies.apify.mockRejectedValue(new Error("apify HTTP 502"));
    expect((await checkOpenRoles(s, company, FILTERS, engine, ctx)).status).toBe("open");
  });
});

describe("checkOpenRoles (D164: Gate 2 label, no AI calls)", () => {
  it("is open when a focus-word title passes the hard filters, and lists it", async () => {
    const s = sources({ html: '<a href="https://jobs.lever.co/acme">Jobs</a>', atsJobs: [job("Senior Product Manager"), job("Product Lead", { location: "Delhi" }), job("Office Manager")] });
    const r = await checkOpenRoles(s, company, FILTERS, engine, ctx);
    expect(r).toMatchObject({ status: "open", via: "ats", postings: [{ title: "Senior Product Manager", url: "https://x.test/Senior%20Product%20Manager" }] });
  });

  it("is none when no posting has the focus words or every match fails a hard filter", async () => {
    const s = sources({ html: '<a href="https://jobs.lever.co/acme">Jobs</a>', atsJobs: [job("Office Manager"), job("Product Lead", { location: "Delhi" })] });
    expect(await checkOpenRoles(s, company, FILTERS, engine, ctx)).toMatchObject({ status: "none", postings: [] });
  });
});

describe("matchRoles", () => {
  it("prefilters, scores relevant titles, applies the role rubric in code, keeps the best", async () => {
    const jobs = [job("Senior Product Manager"), job("Product Intern"), job("Product Manager, Growth", { location: "Delhi" }), job("Office Manager")];
    const llm = new ScriptedLlm({
      A9: (req) => ({
        scores: engine.role_rubric.criteria.map((c) => ({ criterion_id: c.id, score: /Senior/.test(req.user) ? 92 : 40, reason: "r" })),
        deal_breakers: [],
        summary: "fit",
      }),
    });
    const r = await matchRoles({ llm, engine, call: ctx }, { jobs, cv: SYNTHETIC_CV, filters: FILTERS, preferences: prefs, maxScored: 10, keep: 3 });
    expect(r.rejected.map((x) => x.rule).sort()).toEqual(["junior_by_title", "onsite_excluded_city"]);
    expect(llm.requests.filter((q) => q.agent === "A9")).toHaveLength(1); // only the relevant, passing title
    expect(r.matched).toHaveLength(1);
    expect(r.matched[0]).toMatchObject({ job: { title: "Senior Product Manager" }, fit: { fit_score: 92, band: "approve" } });
  });

  it("matches lane words in titles", () => {
    expect(relevantTitle("Head of Product", laneWords(["product"], {}))).toBe(true);
    expect(relevantTitle("Program Manager", laneWords(["program_mgmt"], {}))).toBe(false);
  });

  it("uses the PMM engine's title words (Q16), whole words only", () => {
    const pmm = loadEngine("pmm").config;
    const words = laneWords(["product_marketing", "demand_generation"], pmm.prefilter.lane_title_words);
    expect(words).toEqual(["product marketing", "pmm", "demand generation", "demand gen", "account-based marketing", "account based marketing", "abm"]);
    for (const t of ["Senior Product Marketing Manager", "Sr. PMM", "Demand Gen Manager", "Head of Demand Generation", "ABM Lead"]) expect(relevantTitle(t, words)).toBe(true);
    for (const t of ["Senior Product Manager", "Growth Marketing Manager", "Marketing Manager", "Sabm Analyst"]) expect(relevantTitle(t, words)).toBe(false);
  });
});
