import { describe, expect, it } from "vitest";
import { EngineConfig, type CompiledFilters } from "@app/schemas";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { prefilterCompany, prefilterRole } from "../src/prefilter";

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
