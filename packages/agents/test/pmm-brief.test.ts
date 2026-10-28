import { describe, expect, it } from "vitest";
import { prefilterRole } from "@app/core";
import { loadEngine } from "@app/engines";
import { AssignmentBody, type Brief, type CompanyStage, type CompiledFilters } from "@app/schemas";
import { A13Critic, A8BriefWriter, assignmentSettings, briefChecklist, templateGuidance, buildBrief, checkBrief, pickTemplate, stakeholdersFor, strongestCompetency, type A8BriefOutput, type A8Input } from "../src";

const pmm = loadEngine("pmm");
const product = loadEngine("product");

describe("PMM stakeholders by stage and lane (D116)", () => {
  const titles = (stage: CompanyStage | null, lanes: string[]) => stakeholdersFor(pmm.config, { stage, lanes }).map((s) => s.title);
  it("picks titles for the company's stage and the user's lane", () => {
    expect(titles("seed", ["product_marketing"])).toEqual(["Founder", "CEO", "Head of Sales", "Marketing Recruiter", "GTM Recruiter", "Recruiter"]);
    expect(titles("series_b", ["product_marketing"]).slice(0, 2)).toEqual(["Head of Product Marketing", "Director of Product Marketing"]);
    expect(titles("series_b", ["demand_generation"]).slice(0, 2)).toEqual(["Head of Demand Generation", "Head of Growth"]);
    expect(titles("public", ["product_marketing"])[0]).toBe("Director of Product Marketing");
  });
  it("ranks specialist recruiters above a general recruiter (D150 R4)", () => {
    const t = titles("series_c", ["product_marketing"]);
    expect(t.indexOf("Marketing Recruiter")).toBeLessThan(t.indexOf("Recruiter"));
    expect(t.indexOf("GTM Recruiter")).toBeLessThan(t.indexOf("Recruiter"));
  });
  it("keeps the recruiter at every stage (KB wins over PR, D107)", () => {
    for (const stage of ["seed", "series_c", "public"] as const) expect(titles(stage, ["product_marketing"])).toContain("Recruiter");
  });
  it("uses every entry for the lane when the stage is unknown, best priority per title", () => {
    expect(titles(null, ["product_marketing"])).toContain("Head of Product Marketing");
    expect(titles(null, ["product_marketing"])).not.toContain("Head of Demand Generation");
    const dpm = stakeholdersFor(pmm.config, { stage: null, lanes: ["product_marketing"] }).find((s) => s.title === "Director of Product Marketing");
    expect(dpm?.priority).toBe(1);
  });
  it("leaves the product engine's map unchanged", () => {
    expect(stakeholdersFor(product.config, { stage: "series_a", lanes: ["product"] })).toEqual(
      [...product.config.stakeholder_map].sort((a, b) => a.priority - b.priority).map((s) => ({ title: s.title, priority: s.priority, role: s.role })),
    );
  });
});

describe("PMM default role-family exclusions with guards (D108, D117)", () => {
  const engine = pmm.config;
  const f = {
    markets: ["US"], stages: ["series_b"], excluded_industries: [], excluded_role_families: [...engine.prefilter.default_excluded_role_families, "agency"],
    excluded_onsite_cities: [], remote: "any", seniority_levels: ["senior_ic"], allow_c_level: false, min_years_required: null,
    target_lanes: ["product_marketing"], criteria_weights: {}, applied: [],
  } as unknown as CompiledFilters;
  const decide = (title: string) => prefilterRole({ title, company: "Acme", location: null, description: "" }, f, engine).decision;
  it("rejects content and execution marketing titles", () => {
    expect(decide("Content Marketing Manager")).toBe("reject");
    expect(decide("Social Media Manager")).toBe("reject");
  });
  it("never rejects a title that also says product marketing or demand gen", () => {
    expect(decide("Product Marketing Manager, Content Marketing")).not.toBe("reject");
    expect(decide("Demand Generation and Events Marketing Lead")).not.toBe("reject");
    expect(decide("Demand Gen Manager, Social Media")).not.toBe("reject");
  });
  it("still applies the user's own exclusions to guarded titles", () => {
    expect(decide("Product Marketing Manager, Agency")).toBe("reject");
  });
});

describe("Template by level (D113)", () => {
  const pick = (seniority: string, lanes: string[], i = 0) => pickTemplate(pmm.config, i, { seniority: seniority as never, lanes }).id;
  it("picks the PMM template for the candidate's level", () => {
    expect(pick("ic", ["product_marketing"])).toBe("pmm_brief");
    expect(pick("manager", ["product_marketing"])).toBe("pmm_brief");
    expect(pick("senior_ic", ["product_marketing"])).toBe("senior_pmm_brief");
    expect(pick("director", ["product_marketing"])).toBe("director_priorities");
    expect(pick("head", ["product_marketing"], 2)).toBe("director_priorities");
  });
  it("picks the demand gen template for the demand gen lane at any level", () => {
    expect(pick("senior_ic", ["demand_generation"])).toBe("demand_gen_brief");
    expect(pick("head", ["demand_generation"])).toBe("demand_gen_brief");
  });
  it("never picks a template tied to another lane", () => {
    for (let i = 0; i < 6; i++) expect(pick("c_level", ["product_marketing"], i)).not.toBe("demand_gen_brief");
  });
  it("keeps rotation for engines without the setting", () => {
    expect(assignmentSettings(product.config)).toMatchObject({ layout: "one_page", max_words: 450, selection: "rotation" });
    expect(pickTemplate(product.config, 1, { seniority: "director", lanes: ["product"] }).id).toBe(product.config.assignment_templates[1 % product.config.assignment_templates.length]!.id);
  });
});

describe("KB brief checks and build (D113)", () => {
  const brief: Brief = {
    company_domain: "acme.test", company_tier: "startup", verdict: "worth_it", verdict_summary: "ok",
    claims: [
      { id: "c1", section: "product_signals", text: "The NIS 2 page shows one US audit firm quote.", source_url: "https://acme.test/nis2", observed_at: "2026-10-01", source_title: null },
      { id: "c2", section: "recent_moves", text: "32 of 117 customer stories are EMEA-based.", source_url: "https://acme.test/customers", observed_at: "2026-10-01", source_title: null },
    ],
    limited_sources: false, dropped_claims: 0, generated_at: "2026-10-08T00:00:00Z",
  };
  const tpl = pickTemplate(pmm.config, 0, { seniority: "ic", lanes: ["product_marketing"] });
  const input: A8Input = {
    company_name: "Acme", template_id: tpl.id, template: pmm.templates[tpl.id]!, brief,
    problem: { statement: "EMEA proof is missing from the NIS 2 page.", evidence_claim_ids: ["c1", "c2"], matching_win_id: "w1", why_credible: "Two sources." },
    matching_win: { id: "w1", text: "Led messaging for 3 product launches, lifting trial-to-paid conversion from 4.1% to 5.6%." },
  };
  const s = assignmentSettings(pmm.config);
  const fill = (n: number) => Array.from({ length: n }, () => "word").join(" ");
  const out = (o: Partial<A8BriefOutput> = {}): A8BriefOutput => ({
    sections: {
      headline: "Acme EMEA: the proof exists, it is not on the pages yet",
      why_now: fill(50), what_you_do_well: `${fill(85)} [c2]`, what_i_see: `${fill(300)} [c1]`, sample_asset: fill(140), next_90_days: fill(60), questions: fill(50),
      who_i_am: "I led messaging for 3 product launches and lifted trial-to-paid from 4.1% to 5.6%.",
    },
    headings: {
      why_now: "Your EMEA posting lands as NIS 2 deadlines bite", what_you_do_well: "A quarter of your customer stories are already EMEA",
      what_i_see: "The proof exists but the NIS 2 page does not show it", hypotheses: "Two likely reasons the proof is missing",
      sample_asset: "A rewritten proof block for the NIS 2 page", next_90_days: "Test the proof gap first, then ship the EMEA page", questions: "Three things only you can answer", who_i_am: "I have shipped launch messaging that moved conversion",
    },
    hypotheses: [{ hypothesis: fill(60), basis: "Company page and customer stories | two types", innocent_alternative: fill(15), confidence: "likely", test_30_day: fill(20) }],
    note: fill(60),
    citation_claim_ids: ["c1", "c2"],
    ...o,
  });
  it("accepts a brief within 800 to 1,000 words with a short note", () => {
    expect(checkBrief(input, out(), s)).toEqual([]);
  });
  it("rejects short and long briefs, long notes, invented numbers and unknown claims", () => {
    expect(checkBrief(input, out({ sections: { ...out().sections, what_i_see: fill(50) } }), s).join(" ")).toMatch(/at least 800/);
    expect(checkBrief(input, out({ sections: { ...out().sections, sample_asset: fill(600) } }), s).join(" ")).toMatch(/1000 or fewer/);
    expect(checkBrief(input, out({ note: fill(120) }), s).join(" ")).toMatch(/note is 120 words/);
    expect(checkBrief(input, out({ sections: { ...out().sections, who_i_am: "I lifted conversion from 4.1% to 9%." } }), s).join(" ")).toMatch(/who_i_am adds numbers not in the win: 9%/);
    expect(checkBrief(input, out({ citation_claim_ids: ["c9"] }), s).join(" ")).toMatch(/not in the brief: c9/);
  });
  it("caps the 90-day next steps at 100 words and keeps older briefs without them valid (D186)", () => {
    expect(checkBrief(input, out({ sections: { ...out().sections, sample_asset: fill(60), next_90_days: fill(140) } }), s).join(" ")).toMatch(/next_90_days is 140 words/);
    const body = buildBrief(input, out(), s);
    const { next_90_days: _n, ...older } = body.slots;
    expect(AssignmentBody.safeParse({ ...body, slots: older }).success).toBe(true);
  });

  it("requires a point-first heading per section, not a generic label (D120)", () => {
    expect(checkBrief(input, out({ headings: { ...out().headings, what_i_see: "What I see" } }), s).join(" ")).toMatch(/what_i_see is a generic label/);
    expect(checkBrief(input, out({ headings: { ...out().headings, questions: " " } }), s).join(" ")).toMatch(/heading for questions is empty/);
    expect(checkBrief(input, out({ headings: { ...out().headings, why_now: fill(20) } }), s).join(" ")).toMatch(/why_now is 20 words/);
  });
  it("builds a kb_brief body: every section filled, hypotheses as a table, note and limits kept", () => {
    const body = buildBrief(input, out(), s);
    expect(body.layout).toBe("kb_brief");
    expect(body.note).toBe(out().note);
    expect(body.limits).toEqual({ min_words: 800, max_words: 1000, note_max_words: 100 });
    expect(body.loom).toBe("optional_user_recorded");
    expect(body.markdown).not.toContain("{{");
    expect(body.markdown).not.toContain("DRAFT");
    expect(body.markdown).toContain("| Hypothesis | Basis | Innocent alternative | Confidence | 30-day test |");
    expect(body.markdown).toContain("## The proof exists but the NIS 2 page does not show it\n");
    expect(body.markdown).not.toContain("## What I see");
    expect(body.headings?.sample_asset).toBe("A rewritten proof block for the NIS 2 page");
    expect(body.slots.hypotheses).toContain("Company page and customer stories / two types");
    expect(body.markdown).toContain("https://acme.test/nis2");
    expect(body.word_count).toBeGreaterThanOrEqual(800);
  });
});

describe("clearest core skill steers the sample asset (D147)", () => {
  const cv = (...texts: string[]) => ({ roles: [{ bullets: texts.map((text, i) => ({ id: `b${i}`, text })) }] }) as never;

  it("picks the skill with the most CV bullets that show it", () => {
    const s = strongestCompetency(pmm.config, cv("Rebuilt the messaging framework for 3 segments", "New positioning lifted demo requests 22%", "Launched 2 products"));
    expect(s).toMatchObject({ id: "positioning_messaging", label: "Positioning and messaging" });
    expect(s!.asset_examples.length).toBeGreaterThan(0);
  });

  it("matches whole words only, so 'gtm' does not match inside another word", () => {
    expect(strongestCompetency(pmm.config, cv("Owned the GTM plan for the EU release"))?.id).toBe("launch_gtm");
    expect(strongestCompetency(pmm.config, cv("Worked on algtmx tooling"))).toBeNull();
  });

  it("gives no steer without evidence, on a tie, or for an engine without core skills", () => {
    expect(strongestCompetency(pmm.config, cv("Managed a team of 6"))).toBeNull();
    expect(strongestCompetency(pmm.config, cv("Built battlecards for sales", "Ran 30 customer interviews"))).toBeNull();
    expect(strongestCompetency(product.config, cv("Rebuilt the messaging framework"))).toBeNull();
  });

  it("tells the brief writer the skill and asset types, and asks for the customer's own words", () => {
    const base = { company_name: "Acme", template_id: "pmm_brief", template: "t", problem: { statement: "s", evidence_claim_ids: ["c1"], matching_win_id: "b0", why_credible: "w" }, brief: { claims: [] }, matching_win: { id: "b0", text: "x" } } as unknown as A8Input;
    const strength = { id: "enablement", label: "Sales and field enablement", asset_examples: ["a battlecard outline"] };
    expect(A8BriefWriter.user({ ...base, strength }, pmm.config)).toContain("Candidate's clearest core skill (from CV evidence): Sales and field enablement. For the sample asset, among assets that close the gap, prefer one of: a battlecard outline.");
    expect(A8BriefWriter.user({ ...base, strength: null }, pmm.config)).not.toContain("clearest core skill");
    expect(A8BriefWriter.system(base, pmm.config)).toContain("customer's own words");
  });
});

describe("one checklist for the brief writer and the critic (D185)", () => {
  const base = { company_name: "Acme", problem: { statement: "s", evidence_claim_ids: ["c1"], matching_win_id: "b0", why_credible: "w" }, brief: { claims: [] }, matching_win: { id: "b0", text: "x" } };
  const evidence = { company: "Acme", problem: "s", claims: [{ id: "c1", text: "t", source_url: "https://acme.test", observed_at: "2026-10-01" }], matching_win: "x", assignment_title: null };

  it("tells the writer and the critic exactly the same items for every template", () => {
    const all = pmm.config.assignment_critic_rules;
    for (const t of pmm.config.assignment_templates) {
      const writer = A8BriefWriter.system({ ...base, template_id: t.id, template: pmm.templates[t.id]! } as unknown as A8Input, pmm.config);
      const critic = A13Critic.system({ kind: "assignment", draft: "d", evidence: { ...evidence, template_id: t.id, template_guidance: null } }, pmm.config);
      const applies = briefChecklist(pmm.config, t.id);
      for (const x of all) {
        const on = applies.includes(x);
        expect(writer.includes(x.text), `${t.id} writer ${x.id}`).toBe(on);
        expect(writer.includes(x.how), `${t.id} writer how ${x.id}`).toBe(on);
        expect(critic.includes(`[${x.id}] ${x.text}`), `${t.id} critic ${x.id}`).toBe(on);
      }
    }
  });

  it("reaches level- and lane-specific items only to their template", () => {
    const ids = (t: string) => briefChecklist(pmm.config, t).map((x) => x.id);
    expect(ids("director_priorities")).toContain("director_priorities");
    expect(ids("pmm_brief")).not.toContain("director_priorities");
    expect(ids("demand_gen_brief")).toContain("pipeline_metric");
    expect(ids("senior_pmm_brief")).not.toContain("pipeline_metric");
    for (const t of pmm.config.assignment_templates) expect(ids(t.id)).toContain("ninety_days");
    expect(ids("pmm_brief")).toEqual(expect.arrayContaining(["segment_and_buyer", "alternatives", "committed_choice", "test_and_metric", "customer_words"]));
  });

  it("tells the critic which brief type it reviews and what that template asked for", () => {
    const t = "director_priorities";
    const g = templateGuidance(pmm.templates[t]!);
    expect(g).toContain("three ranked priorities");
    expect(g).not.toContain("section why_now");
    const sys = A13Critic.system({ kind: "assignment", draft: "d", evidence: { ...evidence, template_id: t, template_guidance: g } }, pmm.config);
    expect(sys).toContain(`Brief type: ${t}.`);
    expect(sys).toContain("three ranked priorities");
    expect(A13Critic.user({ kind: "assignment", draft: "d", evidence: { ...evidence, template_id: t, template_guidance: g } }, pmm.config)).not.toContain("template_guidance");
  });
});
