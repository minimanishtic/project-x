import { z } from "zod";

// Problem statements (A7) and proof-of-work assignments (A8). SPEC 9.2, 14.
export const ProblemCandidate = z.object({
  statement: z.string().max(400),
  evidence_claim_ids: z.array(z.string()).min(1),
  matching_win_id: z.string(),
  why_credible: z.string().max(400),
});
export type ProblemCandidate = z.infer<typeof ProblemCandidate>;

/** How an assignment is laid out. one_page: the original 8 slots (product, bd). kb_brief: KB §Q8 brief (pmm, D113). */
export const AssignmentLayout = z.enum(["one_page", "kb_brief"]);
export type AssignmentLayout = z.infer<typeof AssignmentLayout>;

export const AssignmentSlots = z.object({
  title: z.string().max(120),
  problem_statement: z.string(),
  why_it_matters: z.string(),
  move_1: z.string(),
  move_2: z.string(),
  move_3: z.string(),
  matching_win: z.string(),
  opening_question: z.string(),
});
export type AssignmentSlots = z.infer<typeof AssignmentSlots>;

/** KB §Q8 Sections and length, sections 0 to 7 (docs/research/pmm-playbook-research.md). Hypotheses are structured. */
export const BriefSections = z.object({
  headline: z.string().max(160),
  why_now: z.string(),
  what_you_do_well: z.string(),
  what_i_see: z.string(),
  sample_asset: z.string(),
  /** D186: 90-day next steps tied to the hypotheses, 100 words or less (KB §Q8 optional 30/60/90). */
  next_90_days: z.string(),
  questions: z.string(),
  who_i_am: z.string(),
});
export type BriefSections = z.infer<typeof BriefSections>;

/** Sections after the headline that get a visible heading written per company (D120). */
export const BRIEF_HEADED_SECTIONS = ["why_now", "what_you_do_well", "what_i_see", "hypotheses", "sample_asset", "next_90_days", "questions", "who_i_am"] as const;

/**
 * D120: the visible heading of each section, one point-first line written by A8 (KB §Q8: every heading states its
 * point). The section types stay fixed, so the structure, the editor and the critic still work.
 */
export const BriefHeadings = z.object(Object.fromEntries(BRIEF_HEADED_SECTIONS.map((k) => [k, z.string().max(160)])) as Record<(typeof BRIEF_HEADED_SECTIONS)[number], z.ZodString>);
export type BriefHeadings = z.infer<typeof BriefHeadings>;

/** KB §Q8 section 4 row; confidence uses the KB §Q7 ICD 203 terms. */
export const BriefHypothesis = z.object({
  hypothesis: z.string(),
  basis: z.string(),
  innocent_alternative: z.string(),
  confidence: z.enum(["roughly even chance", "likely", "very likely"]),
  test_30_day: z.string(),
});
export type BriefHypothesis = z.infer<typeof BriefHypothesis>;

/** Section keys, labels and roles per layout. Editor, PDF, edits and the outreach input all read this. */
export const ASSIGNMENT_LAYOUTS: Record<
  AssignmentLayout,
  { sections: readonly { key: string; label: string; rows: number }[]; titleKey: string; winKey: string; questionKey: string; firstMoveKey: string }
> = {
  one_page: {
    sections: [
      { key: "title", label: "Title", rows: 1 },
      { key: "problem_statement", label: "The problem", rows: 3 },
      { key: "why_it_matters", label: "Why it matters", rows: 3 },
      { key: "move_1", label: "Move 1", rows: 3 },
      { key: "move_2", label: "Move 2", rows: 3 },
      { key: "move_3", label: "Move 3", rows: 3 },
      { key: "matching_win", label: "Where I have done this before", rows: 3 },
      { key: "opening_question", label: "A question for you", rows: 3 },
    ],
    titleKey: "title",
    winKey: "matching_win",
    questionKey: "opening_question",
    firstMoveKey: "move_1",
  },
  kb_brief: {
    sections: [
      { key: "headline", label: "Headline", rows: 1 },
      { key: "why_now", label: "Why this role, why now", rows: 3 },
      { key: "what_you_do_well", label: "What you do well", rows: 4 },
      { key: "what_i_see", label: "What I see", rows: 10 },
      { key: "hypotheses", label: "Hypotheses", rows: 10 },
      { key: "sample_asset", label: "One sample asset", rows: 8 },
      { key: "next_90_days", label: "The first 90 days", rows: 4 },
      { key: "questions", label: "3 questions for our conversation", rows: 4 },
      { key: "who_i_am", label: "Who I am", rows: 3 },
    ],
    titleKey: "headline",
    winKey: "who_i_am",
    questionKey: "questions",
    firstMoveKey: "sample_asset",
  },
};

export const AssignmentLimits = z.object({
  min_words: z.number().int().positive().optional(),
  max_words: z.number().int().positive(),
  note_max_words: z.number().int().positive().optional(),
});
export type AssignmentLimits = z.infer<typeof AssignmentLimits>;

/** Sections added after briefs were already stored (D186); a stored body may lack them. Writers always fill them. */
const ADDED_SECTIONS = new Set(["next_90_days"]);

export const AssignmentBody = z
  .object({
    /** Missing on assignments written before D113: they are one_page. */
    layout: AssignmentLayout.default("one_page"),
    template_id: z.string(),
    slots: z.record(z.string(), z.string()),
    /** kb_brief: the short note sent with the brief (KB §Q8 How to deliver it). */
    note: z.string().optional(),
    /** kb_brief: visible heading per section type (D120). Missing on briefs written before D120. */
    headings: z.record(z.string(), z.string()).optional(),
    limits: AssignmentLimits.optional(),
    /** optional_user_recorded: the UI suggests a Loom of 2 minutes or less that the user records; nothing is generated. */
    loom: z.enum(["none", "optional_user_recorded"]).default("none"),
    citations: z.array(z.object({ claim_id: z.string(), source_url: z.url(), observed_at: z.string(), text: z.string() })),
    markdown: z.string(),
    word_count: z.number().int(),
    /**
     * Review result shown with the brief (D201, D202). mixed_quality: it did not pass the critic twice; unresolved holds
     * the blocking reasons. notes: the critic's minor, optional points. Missing on briefs written before D202.
     */
    review: z.object({ mixed_quality: z.boolean(), unresolved: z.array(z.string()), notes: z.array(z.string()) }).optional(),
  })
  .superRefine((b, ctx) => {
    for (const s of ASSIGNMENT_LAYOUTS[b.layout].sections) {
      if (ADDED_SECTIONS.has(s.key)) continue; // briefs written before the section existed stay valid
      if (typeof b.slots[s.key] !== "string") ctx.addIssue({ code: "custom", path: ["slots", s.key], message: `missing section ${s.key}` });
    }
  });
export type AssignmentBody = z.infer<typeof AssignmentBody>;
/** A stored body as read from the database (layout and loom may be missing on older rows). */
export type AssignmentBodyInput = z.input<typeof AssignmentBody>;

/** Word limits for an assignment body; bodies written before D113 have none and keep the one-page cap. */
export function assignmentLimits(b: { limits?: AssignmentLimits | undefined }): AssignmentLimits {
  return b.limits ?? { max_words: 450 };
}

/** Words with at least one letter or digit, so table pipes and rules do not count. */
export function countWords(s: string): number {
  return s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Words in the sections a reader sees (the note is counted separately). */
export function sectionWords(layout: AssignmentLayout, slots: Record<string, string>): number {
  return countWords(ASSIGNMENT_LAYOUTS[layout].sections.map((s) => slots[s.key] ?? "").join(" "));
}
