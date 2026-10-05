import { describe, expect, it } from "vitest";
import { APIFY_ACTORS } from "../src/jobs/apify";

// Input fields checked against each primary actor's input schema on the Apify Store (2026-10-05).
describe("Apify actor inputs", () => {
  const q = { query: '"Acme" product', country: "IN" as const, maxItems: 20 };

  it("Indeed uses fromDays (not datePosted) and a lowercase country", () => {
    const i = APIFY_ACTORS.apify_indeed.input(q);
    expect(i).toMatchObject({ country: "in", fromDays: "14", maxRows: 20 });
    expect(i).not.toHaveProperty("datePosted");
  });

  it("Google Jobs caps pages explicitly (the actor's default 0 means unlimited)", () => {
    expect(APIFY_ACTORS.apify_google_jobs.input(q)).toMatchObject({ num_results: 20, max_pagination: 2, country: "in" });
    expect(APIFY_ACTORS.apify_google_jobs.input({ ...q, maxItems: 5 }).max_pagination).toBe(1);
  });

  it("Naukri keeps its documented fields", () => {
    expect(APIFY_ACTORS.apify_naukri.input(q)).toMatchObject({ keyword: q.query, experience: "8", maxJobs: 50, freshness: "15" });
  });
});
