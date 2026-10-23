import { describe, expect, it } from "vitest";
import { checkProfileUpdate } from "../lib/profile";

const prefs = {
  target_markets: ["US"],
  locations: { preferred: ["Remote"], relocation_ok: [], excluded_onsite: [] },
  remote: "remote_or_hybrid",
  seniority_levels: ["manager"],
  min_years_required: 5,
  company_stages: ["series_b"],
  industries_in: [],
  industries_out: [],
  role_families_out: [],
  target_lanes: ["product_marketing"],
  salary_floor: null,
  notes: "",
};
const issues = (r: ReturnType<typeof checkProfileUpdate>) => (r.ok ? [] : r.body.issues);

describe("profile update checks (C3)", () => {
  it("accepts PMM with its own lanes, US only", () => {
    const r = checkProfileUpdate({ function: "pmm", preferences: { ...prefs, target_lanes: ["product_marketing", "demand_generation"], salary_floor: { amount: 150000, currency: "USD" } } });
    expect(r.ok).toBe(true);
  });

  it("refuses the hidden functions (D143)", () => {
    for (const fn of ["product", "bd", "marketing"]) expect(issues(checkProfileUpdate({ function: fn, preferences: prefs }))).toContain("function");
  });

  it("refuses India and INR (S.4)", () => {
    expect(issues(checkProfileUpdate({ function: "pmm", preferences: { ...prefs, target_markets: ["US", "IN"] } }))).toContain("preferences.target_markets.1");
    expect(issues(checkProfileUpdate({ function: "pmm", preferences: { ...prefs, salary_floor: { amount: 3000000, currency: "INR" } } }))).toContain("preferences.salary_floor.currency");
  });

  it("refuses lanes the engine does not have, and no lane at all", () => {
    expect(issues(checkProfileUpdate({ function: "pmm", preferences: { ...prefs, target_lanes: ["product"] } }))).toEqual(["preferences.target_lanes"]);
    expect(issues(checkProfileUpdate({ function: "pmm", preferences: { ...prefs, target_lanes: [] } }))).toContain("preferences.target_lanes");
  });
});
