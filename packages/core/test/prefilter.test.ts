import { describe, expect, it } from "vitest";
import { EngineConfig, type CompiledFilters } from "@app/schemas";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { prefilterCompany, prefilterRole, titlePhrase } from "../src/prefilter";

const engine = EngineConfig.parse(parse(readFileSync(new URL("../../../engines/product/engine.yaml", import.meta.url), "utf8")));
const f: CompiledFilters = {
  markets: ["IN"],
  stages: ["series_a", "series_b"],
  excluded_industries: ["Gambling", "iGaming"],
  excluded_role_families: ["Sales Executive", "Recruiter"],
  excluded_onsite_cities: ["Delhi"],
  remote: "remote_or_hybrid",
  seniority_levels: ["senior_ic", "manager"],
  allow_c_level: false,
  min_years_required: 6,
  target_lanes: ["product"],
  criteria_weights: {},
  applied: [],
};
const role = (o: Partial<{ title: string; location: string; description: string; company: string }>) => ({
  title: "Senior Product Manager",
  company: "Acme",
  location: "Bengaluru",
  description: "Own the onboarding funnel. 8+ years of experience.",
  ...o,
});
const company = (o: object = {}) => ({
  name: "Acme",
  domain: "acme.test",
  stage: "series_a" as const,
  industry: "fintech",
  hq_country: "IN",
  markets: ["IN" as const],
  size: null,
  careers_url: null,
  description: "Payments app",
  product_surface_urls: ["https://acme.test"],
  discovery_source: "test",
  ...o,
});

describe("prefilterRole (ported Gods-i rules)", () => {
  it("passes a normal senior role", () => expect(prefilterRole(role({}), f, engine).decision).toBe("pass"));
  it("rejects placeholder postings", () =>
    expect(prefilterRole(role({ title: "General Application - Product" }), f, engine)).toMatchObject({ rule: "placeholder_posting" }));
  it("does not treat International as Intern", () =>
    expect(prefilterRole(role({ title: "Senior Manager, International Expansion" }), f, engine).decision).toBe("pass"));
  it("rejects intern titles", () => expect(prefilterRole(role({ title: "Product Intern" }), f, engine)).toMatchObject({ rule: "junior_by_title" }));
  it("matches role families on the title only, never the body", () => {
    expect(prefilterRole(role({ title: "Recruiter" }), f, engine)).toMatchObject({ rule: "excluded_role_family" });
    expect(prefilterRole(role({ description: "Work with the recruiter and sales executive teams." }), f, engine).decision).toBe("pass");
  });
  it("rejects experience ranges below the floor but never open-ended N+", () => {
    expect(prefilterRole(role({ description: "We need 2-4 years of experience." }), f, engine)).toMatchObject({ rule: "junior_by_experience" });
    expect(prefilterRole(role({ description: "We need 4-7 years of experience." }), f, engine).decision).toBe("pass");
    expect(prefilterRole(role({ description: "3+ years of experience." }), f, engine).decision).toBe("pass");
  });
  it("rejects onsite in an excluded city unless a remote or hybrid signal exists", () => {
    expect(prefilterRole(role({ location: "Delhi" }), f, engine)).toMatchObject({ rule: "onsite_excluded_city" });
    expect(prefilterRole(role({ location: "Delhi (Hybrid)" }), f, engine).decision).toBe("pass");
    expect(prefilterRole(role({ location: "Delhi", description: "Remote-first team." }), f, engine).decision).toBe("pass");
  });
  it("rejects excluded industries in title, company or description head", () =>
    expect(prefilterRole(role({ company: "Lucky iGaming Ltd" }), f, engine)).toMatchObject({ rule: "excluded_industry" }));
});

describe("prefilterCompany", () => {
  it("passes a fitting company and unknown stages", () => {
    expect(prefilterCompany(company(), f).decision).toBe("pass");
    expect(prefilterCompany(company({ stage: null }), f).decision).toBe("pass");
  });
  it("rejects wrong market, stage and industry", () => {
    expect(prefilterCompany(company({ markets: ["US"] }), f)).toMatchObject({ rule: "market_in_preferences" });
    expect(prefilterCompany(company({ stage: "public" }), f)).toMatchObject({ rule: "stage_in_preferences" });
    expect(prefilterCompany(company({ industry: "Online Gambling" }), f)).toMatchObject({ rule: "excluded_industry" });
  });
});

describe("whole-phrase title matching (Q16)", () => {
  it("matches whole words only, case-insensitive, with hyphens and spaces", () => {
    expect(titlePhrase("Internal Communications Lead", ["intern"])).toBeNull();
    expect(titlePhrase("Marketing Intern", ["intern"])).toBe("intern");
    expect(titlePhrase("SDR Manager", ["sdr"])).toBe("sdr");
    expect(titlePhrase("Sr. PMM, Platform", ["pmm"])).toBe("pmm");
    expect(titlePhrase("Head of Account-Based Marketing", ["account-based marketing"])).toBe("account-based marketing");
    expect(titlePhrase("Product Marketing Manager", ["product manager"])).toBeNull();
  });
});

describe("PMM engine title exclusions (Q16)", () => {
  const pmm = EngineConfig.parse(parse(readFileSync(new URL("../../../engines/pmm/engine.yaml", import.meta.url), "utf8")));
  const pf = { ...f, markets: ["US" as const], excluded_role_families: pmm.prefilter.default_excluded_role_families, excluded_onsite_cities: [], min_years_required: 0 };
  const role = (title: string) => prefilterRole({ title, company: "Acme", location: "Remote", description: "Own positioning." }, pf, pmm);
  it("rejects product and non-marketing roles, never a guarded marketing title", () => {
    for (const t of ["Senior Product Manager", "Product Owner", "Marketing Operations Manager", "Sales Development Representative", "BDR Team Lead"]) expect(role(t)).toMatchObject({ decision: "reject", rule: "excluded_role_family" });
    for (const t of ["Senior Product Marketing Manager", "Director, Demand Generation", "ABM Manager", "Internal Comms and PMM Lead"]) expect(role(t)).toEqual({ decision: "pass" });
  });
});
