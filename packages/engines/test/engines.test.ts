import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";
import { ASSIGNMENT_LAYOUTS, BRIEF_HEADED_SECTIONS, EngineConfig } from "@app/schemas";
import { compareSemver, draftCount, engineLanes, EngineValidationError, enginesRoot, loadEngine, pinEngineVersion, registerEngine, type EngineRegistryDb } from "../src";

function mutated(mutate: (y: any) => void): string {
  const root = mkdtempSync(join(tmpdir(), "eng-"));
  cpSync(join(enginesRoot(), "product"), join(root, "product"), { recursive: true });
  const f = join(root, "product", "engine.yaml");
  const y = parse(readFileSync(f, "utf8"));
  mutate(y);
  writeFileSync(f, stringify(y));
  return root;
}

describe("engine loader", () => {
  it("loads the product and bd engines with their templates", () => {
    const p = loadEngine("product");
    expect(p.config.status).toBe("draft");
    expect(Object.keys(p.templates)).toEqual(
      expect.arrayContaining(["teardown_3_fixes", "metric_tree_hypothesis", "first_90_days_opener", "lead_with_problem", "lead_with_shared_context"]),
    );
    expect(loadEngine("bd").config.function).toBe("bd");
  });

  it("every product engine item names its source", () => {
    const e = loadEngine("product").config;
    const items = [...e.selection_rubric.criteria, ...e.role_rubric.criteria, ...e.signals, ...e.stakeholder_map, ...e.outreach_angles];
    expect(items.every((i) => typeof i.source === "string" && i.source.length > 0)).toBe(true);
    expect(draftCount(e)).toBeGreaterThan(0);
  });

  it("rejects criteria weights that do not sum to 1.0", () => {
    const root = mutated((y) => (y.selection_rubric.criteria[0].weight = 0.5));
    expect(() => loadEngine("product", root)).toThrow(/criteria weights sum to/);
  });

  it("rejects role rubric and signal weights that do not sum to 1.0", () => {
    expect(() => loadEngine("product", mutated((y) => (y.role_rubric.criteria[0].weight = 0.1)))).toThrow(/role criteria weights/);
    expect(() => loadEngine("product", mutated((y) => (y.signals[0].weight = 0.9)))).toThrow(/signal weights/);
  });

  it("rejects an unknown hard filter id and a missing template", () => {
    expect(() => loadEngine("product", mutated((y) => y.selection_rubric.hard_filters.push({ id: "made_up", description: "x" })))).toThrow(
      EngineValidationError,
    );
    expect(() => loadEngine("product", mutated((y) => (y.assignment_templates[0].file = "templates/nope.md")))).toThrow(/missing template/);
  });

  it("refuses to mark an engine released while DRAFT items remain", () => {
    expect(() => loadEngine("product", mutated((y) => (y.status = "released")))).toThrow(/DRAFT items/);
  });
});

describe("version registry and pinning", () => {
  function memDb(): EngineRegistryDb & { rows: any[] } {
    const rows: any[] = [];
    return {
      rows,
      async upsertVersion(r) {
        const ex = rows.find((x) => x.function === r.function && x.semver === r.semver);
        if (ex) return Object.assign(ex, r);
        const row = { id: `id-${rows.length + 1}`, ...r };
        rows.push(row);
        return row;
      },
      async latestVersion(fn, statuses) {
        const c = rows.filter((x) => x.function === fn && statuses.includes(x.status)).sort((a, b) => compareSemver(b.semver, a.semver));
        return c[0] ?? null;
      },
    };
  }

  it("registers idempotently and pins drafts outside production only", async () => {
    const db = memDb();
    const e = loadEngine("product");
    const id1 = await registerEngine(db, e);
    const id2 = await registerEngine(db, e);
    expect(id1).toBe(id2);
    const pinned = await pinEngineVersion(db, "product", "staging");
    expect(pinned.semver).toBe("0.1.0");
    expect(EngineConfig.safeParse(pinned.config).success).toBe(true);
    expect(pinned.templates.teardown_3_fixes).toContain("{{problem_statement}}");
    await expect(pinEngineVersion(db, "product", "production")).rejects.toThrow(/No released engine/);
  });

  it("orders semver numerically and pre-releases first", () => {
    expect(["0.10.0", "0.2.0", "0.2.0-rc.1", "1.0.0"].sort(compareSemver)).toEqual(["0.2.0-rc.1", "0.2.0", "0.10.0", "1.0.0"]);
  });
});

describe("PMM engine (research-only draft, D96, D103)", () => {
  it("loads as a draft with every rule citing its source; only founder-reviewed items are out of draft (D149)", () => {
    const e = loadEngine("pmm");
    expect(e.config.function).toBe("pmm");
    expect(e.config.status).toBe("draft");
    const items = [
      ...e.config.selection_rubric.criteria, ...e.config.selection_rubric.hard_filters, ...e.config.selection_rubric.principles,
      ...e.config.role_rubric.criteria, ...e.config.role_rubric.principles, ...e.config.signals, ...e.config.company_tiers,
      ...e.config.problem_playbook.guidance, ...e.config.assignment_templates, ...e.config.stakeholder_map, ...e.config.outreach_angles,
      ...e.config.critic_rules.rules, ...e.config.research_rules, ...e.config.assignment_critic_rules,
      ...e.config.cv_rules.allowed_edits, ...e.config.cv_rules.forbidden_edits, ...e.config.cv_rules.selection,
      ...e.config.core_competencies,
    ];
    expect(items.length).toBeGreaterThan(50);
    expect(items.filter((x) => !x.source)).toEqual([]);
    // Only the parts on the founder's review checklist can leave draft, and only by his review (engine 0.5.0).
    const reviewable = new Set<object>([
      ...e.config.selection_rubric.criteria, ...e.config.signals, ...e.config.stakeholder_map, ...e.config.outreach_angles, ...e.config.critic_rules.rules,
      ...e.config.core_competencies, ...e.config.assignment_critic_rules.filter((x) => x.source?.includes("Courageous Careers")),
    ]);
    expect(items.filter((x) => !x.draft && !reviewable.has(x))).toEqual([]);
    expect(items.filter((x) => !x.draft).length).toBe(52);
    // A PLACEHOLDER weight is marked reviewed only when the founder accepted it as a starting value.
    expect(e.config.signals.filter((x) => !x.draft && x.source?.includes("PLACEHOLDER") && !x.source.includes("accepted by Manish"))).toEqual([]);
  });

  it("offers two lanes, product marketing and demand generation (C3)", () => {
    expect(engineLanes(loadEngine("pmm").config)).toEqual(["product_marketing", "demand_generation"]);
  });

  it("has a template per level and carries its own assignment critic rubric", () => {
    const e = loadEngine("pmm");
    expect(e.config.assignment_templates.map((t) => t.id)).toEqual(["pmm_brief", "senior_pmm_brief", "director_priorities", "demand_gen_brief"]);
    // kb_brief layout (D113): every template fills every KB §Q8 section and the citations.
    expect(e.config.assignment).toMatchObject({ layout: "kb_brief", min_words: 800, max_words: 1000, note_max_words: 100, selection: "by_level", loom: "optional_user_recorded" });
    for (const t of e.config.assignment_templates) {
      for (const s of ASSIGNMENT_LAYOUTS.kb_brief.sections) expect(e.templates[t.id]).toContain(`{{${s.key}}}`);
      expect(e.templates[t.id]).toContain("{{citations}}");
      for (const k of BRIEF_HEADED_SECTIONS) expect(e.templates[t.id]).toContain(`## {{${k}_heading}}`);
    }
    expect(e.config.assignment_critic_rules.length).toBeGreaterThan(0);
    expect(e.config.critic_rules.max_words_email).toBe(100);
    // D147: four core skills, each marked as needing expert input for its CV terms.
    expect(e.config.core_competencies.map((c) => c.id)).toEqual(["research_insights", "positioning_messaging", "launch_gtm", "enablement"]);
    for (const c of e.config.core_competencies) expect(c.source).toMatch(/DRAFT: needs expert input/);
    expect(loadEngine("product").config.core_competencies).toEqual([]);
  });

  it("leaves the product and BD engines without an engine-level assignment rubric or assignment setting", () => {
    expect(loadEngine("product").config.assignment_critic_rules).toEqual([]);
    expect(loadEngine("bd").config.assignment_critic_rules).toEqual([]);
    expect(loadEngine("product").config.assignment).toBeUndefined();
    expect(loadEngine("bd").config.assignment).toBeUndefined();
  });
});

describe("proof-of-work checklist (D185)", () => {
  it("gives every PMM item an id and a how line for the writer, and refuses unknown templates or duplicate ids", async () => {
    const { EngineConfig } = await import("@app/schemas");
    const e = loadEngine("pmm").config;
    for (const x of e.assignment_critic_rules) expect(x.how.length, x.id).toBeGreaterThan(20);
    const withItems = (items: unknown[]) => EngineConfig.safeParse({ ...e, assignment_critic_rules: items });
    const one = e.assignment_critic_rules[0]!;
    expect(withItems([{ ...one, templates: ["nope"] }]).success).toBe(false);
    expect(withItems([one, one]).success).toBe(false);
    expect(withItems([one]).success).toBe(true);
  });
});

describe("LinkedIn outreach settings (D211)", () => {
  it("PMM carries the limits, rules and template; every new item is still DRAFT with a source", () => {
    const e = loadEngine("pmm");
    expect(e.config.linkedin_outreach).toMatchObject({ note_max_chars: 200, message_max_chars: 400, follow_up_max_chars: 400, template: { id: "linkedin_note_then_message", draft: true } });
    expect(e.templates.linkedin_note_then_message).toContain("DRAFT");
    expect(e.config.linkedin_outreach!.rules.length).toBeGreaterThan(0);
    expect(e.config.linkedin_outreach!.rules.every((r) => r.draft && !!r.source)).toBe(true);
  });

  it("PMM rules judge the text only, and cover recruiters (0.5.13, V8 rerun)", () => {
    const rules = loadEngine("pmm").config.linkedin_outreach!.rules.map((r) => r.text);
    // "One follow-up only, never a second channel" is how the product works, not a property of one draft.
    expect(rules.some((r) => /second channel|one follow-up only/i.test(r))).toBe(false);
    expect(rules.some((r) => /recruiter/.test(r) && /hiring process/.test(r))).toBe(true);
    // D237: the note on the invitation is fixed wording, so no rule about it is given to the writer or the reviewer.
    expect(rules.some((r) => /connection note/i.test(r))).toBe(false);
  });

  it("PMM brings its own wording for the note on the invitation (D237)", () => {
    const note = loadEngine("pmm").config.linkedin_outreach!.note!;
    expect(note.field).toBe("B2B marketing");
    expect(note.role_fallback).toBe("B2B marketer");
    expect(note.variants.length).toBeGreaterThanOrEqual(2);
    expect(note.recruiter_variants!.every((v) => !/shared interest|share an interest/.test(v))).toBe(true);
    expect(note.source).toMatch(/D237/);
  });

  it("engines without the block stay valid", () => {
    expect(loadEngine("product").config.linkedin_outreach).toBeUndefined();
  });
});
