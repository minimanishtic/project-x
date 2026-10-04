import { describe, expect, it } from "vitest";
import { applyWeightDeltas } from "@app/core";
import { loadEngine } from "@app/engines";
import type { Preferences } from "@app/schemas";
import { runAgent } from "../src/framework";
import { A2PreferenceCompiler, compileFilters } from "../src/a2-preference-compiler";
import { ScriptedLlm } from "../src/scripted-llm";

const engine = loadEngine("product").config;
export const prefs: Preferences = {
  target_markets: ["IN"],
  locations: { preferred: ["Bengaluru", "Remote"], relocation_ok: ["Mumbai"], excluded_onsite: ["Delhi"] },
  remote: "remote_or_hybrid",
  seniority_levels: ["senior_ic", "manager", "senior_manager", "director"],
  min_years_required: 6,
  company_stages: ["series_a", "series_b", "series_c"],
  industries_in: ["fintech"],
  industries_out: ["Crypto trading"],
  role_families_out: ["Sales"],
  target_lanes: ["product", "growth"],
  salary_floor: null,
  notes: "",
};
const rejections = [
  { company_name: "A", company_stage: "series_a" as const, company_industry: "edtech", reason: "wrong_industry" as const, note: null },
  { company_name: "B", company_stage: "series_b" as const, company_industry: "edtech", reason: "wrong_industry" as const, note: "no edtech" },
];

describe("A2 Preference Compiler", () => {
  it("compiles base filters in code, merging engine defaults", () => {
    const f = compileFilters({ preferences: prefs, rejections: [] }, null, engine);
    expect(f.excluded_industries).toEqual(expect.arrayContaining(["Gambling", "Crypto trading"]));
    expect(f.allow_c_level).toBe(false);
    expect(Object.values(f.criteria_weights).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });

  it("applies clamped suggestions from rejections and keeps weights summing to 1", async () => {
    const llm = new ScriptedLlm({
      A2: [{ add_excluded_industries: ["EdTech"], add_excluded_stages: [], weight_deltas: [{ criterion_id: "stage_fit", delta: 0.4 }], rationale: ["2 rejections cite edtech"] }],
    });
    const input = { preferences: prefs, rejections };
    const r = await runAgent(A2PreferenceCompiler, input, { llm, engine, call: { userId: "u", campaignId: "c", step: "a2" } });
    const f = compileFilters(input, r.output, engine);
    expect(f.excluded_industries).toContain("EdTech");
    expect(f.criteria_weights.stage_fit!).toBeLessThanOrEqual(0.2 + 0.001);
    expect(Object.values(f.criteria_weights).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    expect(llm.requests[0]!.user).toContain("<untrusted_rejections>");
  });

  it("rejects unknown criteria and never removes every stage", async () => {
    const llm = new ScriptedLlm({
      A2: [
        { add_excluded_industries: [], add_excluded_stages: [], weight_deltas: [{ criterion_id: "vibes", delta: 0.01 }], rationale: [] },
        { add_excluded_industries: [], add_excluded_stages: ["series_a", "series_b", "series_c"], weight_deltas: [], rationale: [] },
      ],
    });
    const input = { preferences: prefs, rejections };
    const r = await runAgent(A2PreferenceCompiler, input, { llm, engine, call: { userId: "u", campaignId: "c", step: "a2" } });
    expect(r.attempts).toBe(2);
    expect(compileFilters(input, r.output, engine).stages).toEqual(prefs.company_stages);
  });

  it("renormalises weights after nudges", () => {
    const w = applyWeightDeltas({ a: 0.5, b: 0.5 }, [{ criterion_id: "a", delta: 0.05 }]);
    expect(w.a! + w.b!).toBeCloseTo(1, 6);
    expect(w.a!).toBeGreaterThan(w.b!);
  });
});
