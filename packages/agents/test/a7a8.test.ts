import { describe, expect, it } from "vitest";
import { loadEngine } from "@app/engines";
import type { Brief } from "@app/schemas";
import { buildAssignment, checkAssignment, checkProblems, pickTemplate, type A8Input } from "../src";

const engine = loadEngine("product");
const brief: Brief = {
  company_domain: "acme.test",
  company_tier: "startup",
  verdict: "worth_it",
  verdict_summary: "ok",
  claims: [
    { id: "c1", section: "product_signals", text: "App reviews mention a 6-step signup.", source_url: "https://reviews.test/1", observed_at: "2026-09-01", source_title: null },
    { id: "c2", section: "product_signals", text: "Changelog added a signup survey.", source_url: "https://acme.test/changelog", observed_at: "2026-09-10", source_title: null },
    { id: "c3", section: "recent_moves", text: "Raised a Series B.", source_url: "https://news.test/b", observed_at: "2026-08-01", source_title: null },
  ],
  limited_sources: true,
  dropped_claims: 0,
  generated_at: "2026-10-04T00:00:00Z",
};
const profile = { headline: null, seniority: "senior_ic", years_experience: 9, industries: [], target_lanes: [], top_wins: [{ id: "r1-b2-aaaaaa", text: "Built a merchant onboarding flow that cut time to first transaction from 9 days to 3 days." }] };
const problem = { statement: "Signup has too many steps.", evidence_claim_ids: ["c1", "c2"], matching_win_id: "r1-b2-aaaaaa", why_credible: "Two sources." };
const tpl = pickTemplate(engine.config, 0);
const input: A8Input = { company_name: "Acme", template_id: tpl.id, template: engine.templates[tpl.id]!, problem, brief, matching_win: profile.top_wins[0]! };
const slots = {
  title: "Shorter signup for Acme",
  problem_statement: "New users face a 6-step signup.",
  why_it_matters: "Every extra step loses people before they see the product.",
  move_1: "Cut signup to email and password.",
  move_2: "Move profile questions after first value.",
  move_3: "Track step-level drop-off weekly.",
  matching_win: "I built a merchant onboarding flow that cut time to first transaction from 9 days to 3 days.",
  opening_question: "Which signup step loses the most people today?",
};

describe("A7 problem checks", () => {
  const out = (problems: (typeof problem)[], extra: Partial<{ insufficient_public_evidence: boolean; missing_evidence: string | null }> = {}) => ({
    problems, insufficient_public_evidence: false, missing_evidence: null, ...extra,
  });
  it("accepts 1 to 3 credible problems tied to real claims and wins", () => {
    expect(checkProblems({ brief, profile }, out([problem, problem, problem]))).toEqual([]);
    expect(checkProblems({ brief, profile }, out([problem]))).toEqual([]);
  });
  it("accepts insufficient_public_evidence with no problems and a reason, instead of an invented problem", () => {
    expect(checkProblems({ brief, profile }, out([], { insufficient_public_evidence: true, missing_evidence: "No reviews, changelog or job posts describe product issues." }))).toEqual([]);
  });
  it("rejects an empty answer without the fallback, and the fallback without a reason or with problems", () => {
    expect(checkProblems({ brief, profile }, out([])).join(" ")).toMatch(/1 to 3 problems/);
    expect(checkProblems({ brief, profile }, out([], { insufficient_public_evidence: true })).join(" ")).toMatch(/what evidence is missing/);
    expect(checkProblems({ brief, profile }, out([problem], { insufficient_public_evidence: true, missing_evidence: "x" })).join(" ")).toMatch(/must come with no problems/);
  });
  it("rejects single-source evidence, unknown claims and unknown wins", () => {
    const errs = checkProblems({ brief, profile }, out([{ ...problem, evidence_claim_ids: ["c1"] }, { ...problem, evidence_claim_ids: ["c1", "c9"] }, { ...problem, matching_win_id: "nope" }]));
    expect(errs.join(" ")).toMatch(/different sources/);
    expect(errs.join(" ")).toMatch(/unknown claims c9/);
    expect(errs.join(" ")).toMatch(/not one of the candidate's wins/);
  });
});

describe("A8 assignment checks and build", () => {
  it("accepts a faithful page and fills the template with sources", () => {
    const out = { slots, citation_claim_ids: ["c1", "c2"] };
    expect(checkAssignment(input, out)).toEqual([]);
    const body = buildAssignment(input, out);
    expect(body.markdown).toContain("## Three moves, in order");
    expect(body.markdown).toContain("https://reviews.test/1");
    expect(body.markdown).not.toContain("{{");
    expect(body.markdown).not.toContain("DRAFT");
    expect(body.citations.map((c) => c.claim_id)).toEqual(["c1", "c2"]);
  });
  it("rejects invented numbers in the matching win, unknown citations, em dashes and long pages", () => {
    const errs = checkAssignment(input, {
      slots: { ...slots, matching_win: "I cut onboarding from 9 days to 1 day for 50k merchants.", move_1: "x — y " + "word ".repeat(460) },
      citation_claim_ids: ["c7"],
    });
    expect(errs.join(" ")).toMatch(/adds numbers not in the win: 1day, 50k/);
    expect(errs.join(" ")).toMatch(/not in the brief: c7/);
    expect(errs.join(" ")).toMatch(/em dashes/);
    expect(errs.join(" ")).toMatch(/under 450/);
  });
});
