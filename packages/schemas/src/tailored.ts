import { z } from "zod";

// Tailored CV (SPEC 14, 9.3). Every bullet points at exactly one source bullet id (fact_map).
export const TailoredCv = z.object({
  headline: z.string(),
  summary: z.string(),
  roles: z.array(
    z.object({
      source_role_id: z.string(),
      employer: z.string(),
      title: z.string(),
      start: z.string().nullable(),
      end: z.string().nullable(),
      bullets: z.array(z.object({ text: z.string(), source_bullet_ids: z.array(z.string()).min(1) })),
    }),
  ),
  skills: z.array(z.string()),
});
export type TailoredCv = z.infer<typeof TailoredCv>;

/** fact_map: tailored bullet key (role index:bullet index) -> source bullet ids. Stored on tailored_cvs. */
export type FactMap = Record<string, string[]>;
