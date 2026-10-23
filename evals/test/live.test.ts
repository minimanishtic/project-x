// Dry run of the live pipeline with the offline demo model and stub sources: proves every output file is written
// and costs are metered, without spending anything.
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DemoLlm } from "@app/agents";
import { extractCvText, PDF_MIME } from "@app/docs";
import { MemoryLedger } from "@app/integrations/base";
import { Preferences } from "@app/schemas";
import { syntheticPdf } from "../../packages/docs/test/fixtures";
import { foundBy, LIVE_DEFAULTS, MeteredLlm, runLive } from "../src/live";

const FIXTURES = join(__dirname, "..", "..", "fixtures", "cv");

const prefs = Preferences.parse({
  target_markets: ["US", "IN"], locations: { preferred: ["Remote"], relocation_ok: [], excluded_onsite: ["Noida"] }, remote: "any",
  seniority_levels: ["senior_ic", "head", "director"], min_years_required: 5, company_stages: ["series_a", "series_b", "series_c", "growth"],
  industries_in: ["EdTech"], industries_out: ["Gambling"], role_families_out: ["Intern"], target_lanes: ["product"], salary_floor: null, notes: "",
});

// Stub job sources and a demo model that reports a few discovery searches (the "discovery must search" rule).
function dryRunDeps(ledger: MemoryLedger, title: string) {
  const job = (company: string) => ({ source: "greenhouse" as const, source_job_id: "1", title, company, url: "https://boards.example/1", location: "Remote", country: "US", remote: true, posted_at: "2026-09-20T00:00:00Z", description: "Own activation. 8+ years." });
  const sources = {
    ats: { jobs: async (_p: string, _s: string, company: string) => [job(company)] },
    careers: { read: async () => ({ html: '<a href="https://boards.greenhouse.io/demo">Jobs</a>', jobs: [] }) },
    apify: { search: async (_s: string, q: { company: string }) => q.company === "" ? [job("Leadco")] : (await ledger.write({ userId: null, campaignId: null, step: "6-roles:x", vendor: "apify", units: 1, costUsd: 0.005, isFixture: false }), []) },
  };
  const demo = new DemoLlm();
  const searching = { structured: (async (req: Parameters<DemoLlm["structured"]>[0]) => {
    const r = await demo.structured(req);
    return req.agent === "A3" ? { ...r, usage: { ...r.usage, server_tool_use: { web_search_requests: 3 } } } : r;
  }) as DemoLlm["structured"] };
  return { sources, searching };
}

describe("live run pipeline (dry run, demo model)", () => {
  it("writes the shortlist, 3 deep dives with PDFs, costs and a rating sheet", async () => {
    const outDir = mkdtempSync(join(tmpdir(), "live-"));
    const ledger = new MemoryLedger();
    const { sources, searching } = dryRunDeps(ledger, "Senior Product Manager");
    const r = await runLive({ llm: new MeteredLlm(searching), cvBytes: await syntheticPdf(), cvIsDocx: false, preferences: prefs, sources: sources as never, vendorLedger: ledger, outDir, now: new Date("2026-10-05T10:00:00Z"), deepDives: 3, settings: LIVE_DEFAULTS, engine: "product" });
    expect(r.errors).toEqual([]);
    for (const f of ["00-README.md", "00-settings.json", "01-cv-parsed.md", "02a-hiring-leads.md", "02-shortlist.md", "02-shortlist.json", "03-candidates.md", "03-candidates.csv", "90-cost-per-step.csv", "90-cost-per-phase.csv", "91-rating-sheet.csv"]) expect(existsSync(join(outDir, f))).toBe(true);
    const companies = readdirSync(join(outDir, "companies"));
    expect(companies).toHaveLength(3);
    for (const c of companies) {
      for (const f of ["brief-and-problems.md", "assignment.pdf", "assignment.md", "roles.md", "email.md"]) expect(existsSync(join(outDir, "companies", c, f))).toBe(true);
      expect(readFileSync(join(outDir, "companies", c, "assignment.pdf")).subarray(0, 4).toString()).toBe("%PDF");
      expect(readFileSync(join(outDir, "companies", c, "email.md"), "utf8")).toMatch(/FIXTURE/);
    }
    expect(readFileSync(join(outDir, "02a-hiring-leads.md"), "utf8")).toMatch(/Leadco/);
    const readme = readFileSync(join(outDir, "00-README.md"), "utf8");
    expect(readme).toMatch(/discovery web searches: 3/);
    expect(readme).toMatch(/signal drops by reason/);
    expect(readFileSync(join(outDir, "03-candidates.md"), "utf8")).toMatch(/## Signals: kept and dropped/);
    expect(readFileSync(join(outDir, "03-candidates.csv"), "utf8").split("\n")[0]).toContain("drop_reasons");
    const shortlist = readFileSync(join(outDir, "02-shortlist.md"), "utf8");
    expect(shortlist).toMatch(/\| Criterion \| Score \| Weight \| Judge \| Reason \|/);
    expect(shortlist).toMatch(/\[source\]\(https?:\/\//);
    const cands = readFileSync(join(outDir, "03-candidates.csv"), "utf8").trim().split("\n");
    expect(cands[0]).toMatch(/^scout_order,company,domain,prefilter,free_score,free_rank,signals_checked/);
    expect(cands.length).toBeGreaterThan(15);
    expect(JSON.parse(readFileSync(join(outDir, "00-settings.json"), "utf8"))).toMatchObject({ signals_top_n: 40, max_searches_per_company: 8, search_cache: false });
    const costs = readFileSync(join(outDir, "90-cost-per-step.csv"), "utf8");
    expect(costs).toMatch(/"2-shortlist:signals:[^"]+","A4"/);
    expect(costs).toMatch(/"1-parse-cv","A1"/);
    expect(costs).toMatch(/"2-shortlist","A3"/);
    expect(costs).toMatch(/^"TOTAL"/m);
    const sheet = readFileSync(join(outDir, "91-rating-sheet.csv"), "utf8").trim().split("\n");
    expect(sheet[0]).toBe("item_id,type,company,what_to_rate,file,score_1_to_10,notes");
    expect(sheet.filter((l) => l.includes('"assignment"'))).toHaveLength(3);
  }, 120_000);

  it("runs the PMM engine on the fictional PMM CV and preferences (C9)", async () => {
    const cvPdf = new Uint8Array(readFileSync(join(FIXTURES, "pmm-senior.pdf")));
    // The PDF is rendered from the reviewed text file (pnpm cv:pdf); it must not drift from it.
    const text = (await extractCvText(cvPdf, PDF_MIME)).text.replace(/\s+/g, " ");
    for (const line of readFileSync(join(FIXTURES, "pmm-senior.txt"), "utf8").split("\n").filter(Boolean)) expect(text).toContain(line.trim().replace(/\s+/g, " "));
    const preferences = Preferences.parse(JSON.parse(readFileSync(join(FIXTURES, "pmm-preferences.json"), "utf8")));
    expect(preferences.target_lanes).toEqual(["product_marketing"]);

    const outDir = mkdtempSync(join(tmpdir(), "live-pmm-"));
    const ledger = new MemoryLedger();
    const { sources, searching } = dryRunDeps(ledger, "Senior Product Marketing Manager");
    const r = await runLive({ llm: new MeteredLlm(searching), cvBytes: cvPdf, cvIsDocx: false, preferences, sources: sources as never, vendorLedger: ledger, outDir, now: new Date("2026-10-23T10:00:00Z"), deepDives: 1, settings: LIVE_DEFAULTS, engine: "pmm" });
    expect(r.errors).toEqual([]);
    expect(readFileSync(join(outDir, "00-README.md"), "utf8")).toMatch(/Engine: pmm\./);
    const [company] = readdirSync(join(outDir, "companies"));
    expect(readFileSync(join(outDir, "companies", company!, "assignment.md"), "utf8")).toMatch(/Note sent with the brief/);
  }, 120_000);

  it("finds which search returned a signal's URL", () => {
    const s = [{ query: "acme funding", urls: ["https://www.news.example/a/"] }, { query: "acme hiring", urls: ["https://jobs.example/1"] }];
    expect(foundBy("https://news.example/a", s)).toBe('search 1: "acme funding"');
    expect(foundBy("https://jobs.example/1#apply", s)).toBe('search 2: "acme hiring"');
    expect(foundBy("https://other.example", s)).toBe("not in this call's search results");
  });
});
