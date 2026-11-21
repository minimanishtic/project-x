import { z } from "zod";
import { AssignmentLayout } from "./assignment";
import { Seniority } from "./cv";
import { CompanyStage } from "./preferences";

// Engine package schema (SPEC 10.2). An engine is versioned data, not code.
// Every content item may carry `source` (e.g. "gods-i:agents/prefilter.py:9-14") and `draft: true`
// until the founder approves it (CLAUDE.md: never invent practitioner knowledge).

// "pmm": product marketing / demand gen, US B2B SaaS (D93). The only function offered in the app (OfferedFunction, D143).
export const EngineFunction = z.enum(["product", "bd", "sales", "marketing", "project_management", "hr", "pmm"]);
export type EngineFunction = z.infer<typeof EngineFunction>;

const Provenance = {
  source: z.string().optional(),
  draft: z.boolean().default(true),
};

const Semver = z.string().regex(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/, "semver like 0.1.0");

export const HardFilter = z.object({
  /** Implemented in code (packages/core/src/prefilter.ts); unknown ids fail validation in the loader. */
  id: z.enum([
    "placeholder_posting",
    "excluded_industry",
    "excluded_role_family",
    "junior_by_title",
    "junior_by_experience",
    "onsite_excluded_city",
    "stage_in_preferences",
    "market_in_preferences",
    "has_public_product_surface",
  ]),
  description: z.string(),
  ...Provenance,
});

export const Criterion = z.object({
  id: z.string().regex(/^[a-z_]+$/),
  weight: z.number().gt(0).lte(1),
  judge: z.enum(["llm", "code"]),
  description: z.string(),
  /** Scoring guidance given to the LLM judge, one line each. */
  guidance: z.array(z.string()).default([]),
  ...Provenance,
});

export const Signal = z.object({
  type: z.string().regex(/^[a-z_]+$/),
  window_days: z.number().int().positive(),
  weight: z.number().gt(0).lte(1),
  description: z.string(),
  polarity: z.enum(["positive", "negative"]).default("positive"),
  ...Provenance,
});

export const GuidanceItem = z.object({ text: z.string(), ...Provenance });

/**
 * One item of the proof-of-work checklist (D185). The writer is given text and how; the critic checks text. Both read
 * the same list, so what the writer is asked and what the critic checks cannot drift apart. templates: the assignment
 * templates the item applies to (empty: every template), so level- or lane-specific items reach only those briefs.
 */
export const BriefCheck = GuidanceItem.extend({
  id: z.string().regex(/^[a-z0-9_]+$/),
  how: z.string().min(1),
  templates: z.array(z.string()).default([]),
  /** D201: false means a miss on this item is a note for the user, never a reason to fail the brief. */
  blocking: z.boolean().default(true),
});
export type BriefCheck = z.infer<typeof BriefCheck>;

/**
 * A core skill of the function (D147). cv_terms: words in a CV bullet that count as evidence of it; asset_examples: sample
 * assets that show it. The brief writer prefers those assets when this is the candidate's clearest strength.
 */
export const CoreCompetency = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/),
  label: z.string(),
  cv_terms: z.array(z.string()).min(1),
  asset_examples: z.array(z.string()).min(1),
  ...Provenance,
});
export type CoreCompetency = z.infer<typeof CoreCompetency>;

export const AssignmentTemplateRef = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/),
  file: z.string(),
  description: z.string(),
  /** selection by_level: candidate seniorities this template is for. Empty: any level. */
  levels: z.array(Seniority).default([]),
  /** selection by_level: target lanes this template is for. Empty: any lane. */
  lanes: z.array(z.string()).default([]),
  ...Provenance,
});

/** Per-engine assignment shape (D113). Absent: one_page, 450 words, templates by rotation (product, bd). */
export const AssignmentSettings = z.object({
  layout: AssignmentLayout,
  min_words: z.number().int().positive().optional(),
  max_words: z.number().int().positive(),
  note_max_words: z.number().int().positive().optional(),
  selection: z.enum(["rotation", "by_level"]),
  loom: z.enum(["none", "optional_user_recorded"]).default("none"),
  ...Provenance,
});
export type AssignmentSettings = z.infer<typeof AssignmentSettings>;

export const StakeholderTitle = z.object({
  title: z.string(),
  priority: z.number().int().positive(),
  /** Company stages this entry applies to (D116). Empty: every stage, and companies with an unknown stage. */
  stages: z.array(CompanyStage).default([]),
  /** Target lanes this entry applies to (D116). Empty: every lane. */
  lanes: z.array(z.string()).default([]),
  /** lead: a hiring-manager path; recruiter: the recruiter for the role (D119). */
  role: z.enum(["lead", "recruiter"]).default("lead"),
  ...Provenance,
});

export const OutreachAngle = z.object({
  id: z.string().regex(/^[a-z_]+$/),
  description: z.string(),
  file: z.string(),
  ...Provenance,
});

export const EngineConfig = z
  .object({
    function: EngineFunction,
    version: Semver,
    status: z.enum(["draft", "released"]),
    selection_rubric: z.object({
      hard_filters: z.array(HardFilter),
      criteria: z.array(Criterion).min(1),
      /** Score cut-offs on 0-100. Calibrated from score percentiles (D25); shadow mode until calibrated. */
      thresholds: z.object({
        approve: z.number().min(0).max(100),
        review: z.number().min(0).max(100),
        calibrated: z.boolean(),
        method: z.string(),
      }),
      escalation_band: z.number().min(0).max(30),
      principles: z.array(GuidanceItem).default([]),
    }),
    /** A9 Role Matcher scores open roles at approved companies (Gods-i scored jobs with this shape). */
    role_rubric: z.object({
      criteria: z.array(Criterion).min(1),
      thresholds: z.object({
        approve: z.number().min(0).max(100),
        review: z.number().min(0).max(100),
        calibrated: z.boolean(),
        method: z.string(),
      }),
      escalation_band: z.number().min(0).max(30),
      principles: z.array(GuidanceItem).default([]),
    }),
    prefilter: z.object({
      placeholder_title_patterns: z.array(z.string()),
      junior_title_tokens: z.array(z.string()),
      /** Defaults merged with the user's own exclusions. */
      default_excluded_industries: z.array(z.string()),
      default_excluded_role_families: z.array(z.string()),
      /** A title containing one of these is never rejected by a default role-family exclusion (D117). */
      role_family_exclusion_guards: z.array(z.string()).default([]),
      /** Q16: job-title phrases per target lane, matched as whole words. A lane without an entry matches its own name. */
      lane_title_words: z.record(z.string(), z.array(z.string())).default({}),
      jd_head_chars: z.number().int().positive(),
      ...Provenance,
    }),
    signals: z.array(Signal).min(1),
    company_tiers: z.array(z.object({ id: z.string(), description: z.string(), ...Provenance })),
    problem_playbook: z.object({
      sources: z.array(z.string()),
      credible_if: z.array(z.string()),
      guidance: z.array(GuidanceItem),
    }),
    assignment_templates: z.array(AssignmentTemplateRef).min(1),
    assignment: AssignmentSettings.optional(),
    stakeholder_map: z.array(StakeholderTitle).min(1),
    /** any: the top-ranked contacts up to the per-company cap. one_lead_plus_recruiter (D119): at most one lead and one recruiter. */
    contact_mix: z.enum(["any", "one_lead_plus_recruiter"]).default("any"),
    /**
     * D215: when nobody at a company holds a lead role by title, the most senior person whose LinkedIn headline names
     * one of these functions (tried in order) is the lead. Empty: no fallback.
     */
    lead_fallback_functions: z.array(z.string().regex(/^[a-z ]+$/)).default([]),
    outreach_angles: z.array(OutreachAngle).min(1),
    outreach_timing: z.object({
      follow_up_1_business_days: z.number().int().positive(),
      follow_up_2_business_days: z.number().int().positive(),
      ...Provenance,
    }),
    critic_rules: z.object({
      max_words_email: z.number().int().positive(),
      max_words_follow_up: z.number().int().positive(),
      banned_phrases: z.array(z.string()),
      rules: z.array(GuidanceItem),
      /** Code checks on every email (D157). Absent: not checked. */
      subject_words: z.object({ min: z.number().int().positive(), max: z.number().int().positive() }).optional(),
      /** No digits in the subject line. */
      subject_no_numbers: z.boolean().default(false),
      /** Plain text only: no links, HTML, Markdown links or images, or emoji in what the writer drafts. */
      plain_text: z.boolean().default(false),
    }),
    /**
     * LinkedIn messages the user sends by hand (D211): a connection note, a message once the person accepts, and one
     * follow-up. Absent: the engine has no LinkedIn rules of its own and the code limits apply.
     */
    linkedin_outreach: z
      .object({
        note_max_chars: z.number().int().positive(),
        message_max_chars: z.number().int().positive(),
        follow_up_max_chars: z.number().int().positive(),
        /** Loaded like an outreach angle: templates[template.id]. */
        template: OutreachAngle,
        rules: z.array(GuidanceItem),
        /**
         * The note on the invitation (D237): fixed wording filled in by code, so it makes no claim about the company.
         * No model writes it. Placeholders: {first_name}, {sender}, {role}, {field}, {company}.
         */
        note: z
          .object({
            /** What the sender's field is called, for example "product marketing". */
            field: z.string().min(1),
            /** Used for {role} when the CV's latest title cannot be used, for example "product marketer". */
            role_fallback: z.string().min(1),
            variants: z.array(z.string().min(1)).min(1),
            /** For recruiters, who do not share the sender's field. Absent: the general wording is used. */
            recruiter_variants: z.array(z.string().min(1)).min(1).optional(),
            ...Provenance,
          })
          .optional(),
        ...Provenance,
      })
      .optional(),
    cv_rules: z.object({
      allowed_edits: z.array(GuidanceItem),
      forbidden_edits: z.array(GuidanceItem),
      selection: z.array(GuidanceItem),
      format: z.array(GuidanceItem),
    }),
    research_rules: z.array(GuidanceItem),
    /**
     * The proof-of-work checklist (D185): the brief writer (A8) is told every item that applies to its template and how to
     * meet it; the critic (A13) checks the same items. Empty: the critic uses ASSIGNMENT_CRITIC_RULES (D90).
     */
    assignment_critic_rules: z.array(BriefCheck).default([]),
    /** Core skills used to steer the sample asset toward the candidate's clearest strength (D147). Empty: no steer. */
    core_competencies: z.array(CoreCompetency).default([]),
  })
  .superRefine((e, ctx) => {
    const sum = (xs: { weight: number }[]) => Math.round(xs.reduce((s, x) => s + x.weight, 0) * 1000) / 1000;
    const c = sum(e.selection_rubric.criteria);
    if (c !== 1) ctx.addIssue({ code: "custom", path: ["selection_rubric", "criteria"], message: `criteria weights sum to ${c}, not 1.0` });
    const r = sum(e.role_rubric.criteria);
    if (r !== 1) ctx.addIssue({ code: "custom", path: ["role_rubric", "criteria"], message: `role criteria weights sum to ${r}, not 1.0` });
    const positive = e.signals.filter((s) => s.polarity === "positive");
    const s = sum(positive);
    if (s !== 1) ctx.addIssue({ code: "custom", path: ["signals"], message: `positive signal weights sum to ${s}, not 1.0` });
    if (e.selection_rubric.thresholds.review > e.selection_rubric.thresholds.approve) {
      ctx.addIssue({ code: "custom", path: ["selection_rubric", "thresholds"], message: "review threshold must not exceed approve" });
    }
    const ids = e.selection_rubric.criteria.map((x) => x.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["selection_rubric", "criteria"], message: "duplicate criterion id" });
    const checkIds = e.assignment_critic_rules.map((x) => x.id);
    if (new Set(checkIds).size !== checkIds.length) ctx.addIssue({ code: "custom", path: ["assignment_critic_rules"], message: "duplicate checklist id" });
    const templateIds = new Set(e.assignment_templates.map((t) => t.id));
    for (const x of e.assignment_critic_rules) {
      const unknown = x.templates.filter((t) => !templateIds.has(t));
      if (unknown.length) ctx.addIssue({ code: "custom", path: ["assignment_critic_rules"], message: `checklist item ${x.id} names unknown templates: ${unknown.join(", ")}` });
    }
    if (e.status === "released") {
      const drafts = [
        ...e.selection_rubric.criteria,
        ...e.signals,
        ...e.stakeholder_map,
        ...e.outreach_angles,
        ...e.critic_rules.rules,
        ...(e.linkedin_outreach ? [e.linkedin_outreach.template, ...e.linkedin_outreach.rules] : []),
      ].filter((x) => x.draft);
      if (drafts.length) ctx.addIssue({ code: "custom", path: ["status"], message: `released engine still has ${drafts.length} DRAFT items` });
    }
  });
export type EngineConfig = z.infer<typeof EngineConfig>;
