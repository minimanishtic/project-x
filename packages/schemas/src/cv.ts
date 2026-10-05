import { z } from "zod";

// Canonical CV JSON (SPEC 7, 14; D28). Bullet ids and extracted facts are assigned by code, never by the LLM.
export const Seniority = z.enum(["ic", "senior_ic", "manager", "senior_manager", "director", "vp", "head", "c_level"]);
export type Seniority = z.infer<typeof Seniority>;

export const BulletCategory = z.enum([
  "growth",
  "product",
  "ops",
  "program_mgmt",
  "customer_experience",
  "pnl_unit_economics",
  "team_leadership",
  "zero_to_one",
  "marketing_gtm",
  "business_development", // D85: BD engine (partnerships, channel, alliances)
  "strategy",
  "ai_native",
  "other",
]);

export const CvBullet = z.object({
  id: z.string(),
  text: z.string(),
  category: BulletCategory,
  metrics: z.array(z.string()),
  ats_keywords: z.array(z.string()),
  weight: z.number().min(0).max(1),
});
export type CvBullet = z.infer<typeof CvBullet>;

export const YearMonth = z.string().regex(/^\d{4}(-\d{2})?$/, "YYYY or YYYY-MM");

export const CvRole = z.object({
  id: z.string(),
  employer: z.string(),
  title: z.string(),
  start: YearMonth.nullable(),
  end: z.union([YearMonth, z.literal("present")]).nullable(),
  location: z.string().nullable(),
  bullets: z.array(CvBullet),
});
export type CvRole = z.infer<typeof CvRole>;

export const CvFacts = z.object({
  employers: z.array(z.string()),
  titles: z.array(z.string()),
  dates: z.array(z.string()),
  numbers: z.array(z.string()),
});
export type CvFacts = z.infer<typeof CvFacts>;

export const CanonicalCv = z.object({
  name: z.string(),
  headline: z.string().nullable(),
  summary: z.string().nullable(),
  location: z.string().nullable(),
  roles: z.array(CvRole).min(1),
  education: z.array(z.object({ institution: z.string(), qualification: z.string().nullable(), year: z.string().nullable() })),
  skills: z.array(z.string()),
  awards: z.array(z.string()),
  industries: z.array(z.string()),
  seniority: Seniority,
  years_experience: z.number().min(0).max(60),
  facts: CvFacts,
});
export type CanonicalCv = z.infer<typeof CanonicalCv>;
