// Dry run of the live pipeline with the offline demo model and stub sources: proves every output file is written
// and costs are metered, without spending anything.
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DemoLlm } from "@app/agents";
import { MemoryLedger } from "@app/integrations/base";
import { Preferences } from "@app/schemas";
import { syntheticPdf } from "../../packages/docs/test/fixtures";
import { MeteredLlm, runLive } from "../src/live";

const prefs = Preferences.parse({
  target_markets: ["US", "IN"], locations: { preferred: ["Remote"], relocation_ok: [], excluded_onsite: ["Noida"] }, remote: "any",
  seniority_levels: ["senior_ic", "head", "director"], min_years_required: 5, company_stages: ["series_a", "series_b", "series_c", "growth"],
  industries_in: ["EdTech"], industries_out: ["Gambling"], role_families_out: ["Intern"], target_lanes: ["product"], salary_floor: null, notes: "",
});

describe("live run pipeline (dry run, demo model)", () => {
  it("writes the shortlist, 3 deep dives with PDFs, costs and a rating sheet", async () => {
    const outDir = mkdtempSync(join(tmpdir(), "live-"));
    const ledger = new MemoryLedger();
    const job = (company: string) => ({ source: "greenhouse" as const, source_job_id: "1", title: "Senior Product Manager", company, url: "https://boards.example/1", location: "Remote", country: "US", remote: true, posted_at: "2026-09-20T00:00:00Z", description: "Own activation. 8+ years." });
    const sources = {
      ats: { jobs: async (_p: string, _s: string, company: string) => [job(company)] },
      careers: { read: async () => ({ html: '<a href="https://boards.greenhouse.io/demo">Jobs</a>', jobs: [] }) },
      apify: { search: async () => { await ledger.write({ userId: null, campaignId: null, step: "6-roles:x", vendor: "apify", units: 1, costUsd: 0.005, isFixture: false }); return []; } },
    };
    const r = await runLive({ llm: new MeteredLlm(new DemoLlm()), cvBytes: await syntheticPdf(), cvIsDocx: false, preferences: prefs, sources: sources as never, vendorLedger: ledger, outDir, now: new Date("2026-10-05T10:00:00Z"), deepDives: 3 });
    expect(r.errors).toEqual([]);
    for (const f of ["00-README.md", "01-cv-parsed.md", "02-shortlist.md", "02-shortlist.json", "90-cost-per-step.csv", "91-rating-sheet.csv"]) expect(existsSync(join(outDir, f))).toBe(true);
    const companies = readdirSync(join(outDir, "companies"));
    expect(companies).toHaveLength(3);
    for (const c of companies) {
      for (const f of ["brief-and-problems.md", "assignment.pdf", "assignment.md", "roles.md", "email.md"]) expect(existsSync(join(outDir, "companies", c, f))).toBe(true);
      expect(readFileSync(join(outDir, "companies", c, "assignment.pdf")).subarray(0, 4).toString()).toBe("%PDF");
      expect(readFileSync(join(outDir, "companies", c, "email.md"), "utf8")).toMatch(/FIXTURE/);
    }
    const shortlist = readFileSync(join(outDir, "02-shortlist.md"), "utf8");
    expect(shortlist).toMatch(/\| Criterion \| Score \| Weight \| Judge \| Reason \|/);
    expect(shortlist).toMatch(/\[source\]\(https?:\/\//);
    const costs = readFileSync(join(outDir, "90-cost-per-step.csv"), "utf8");
    expect(costs).toMatch(/"1-parse-cv","A1"/);
    expect(costs).toMatch(/"2-shortlist","A3"/);
    expect(costs).toMatch(/^"TOTAL"/m);
    const sheet = readFileSync(join(outDir, "91-rating-sheet.csv"), "utf8").trim().split("\n");
    expect(sheet[0]).toBe("item_id,type,company,what_to_rate,file,score_1_to_10,notes");
    expect(sheet.filter((l) => l.includes('"assignment"'))).toHaveLength(3);
  }, 120_000);
});
