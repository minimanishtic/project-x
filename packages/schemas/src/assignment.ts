import { z } from "zod";

// Problem statements (A7) and one-page assignments (A8). SPEC 9.2, 14.
export const ProblemCandidate = z.object({
  statement: z.string().max(400),
  evidence_claim_ids: z.array(z.string()).min(1),
  matching_win_id: z.string(),
  why_credible: z.string().max(400),
});
export type ProblemCandidate = z.infer<typeof ProblemCandidate>;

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

export const AssignmentBody = z.object({
  template_id: z.string(),
  slots: AssignmentSlots,
  citations: z.array(z.object({ claim_id: z.string(), source_url: z.url(), observed_at: z.string(), text: z.string() })),
  markdown: z.string(),
  word_count: z.number().int(),
});
export type AssignmentBody = z.infer<typeof AssignmentBody>;
