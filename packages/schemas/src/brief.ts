import { z } from "zod";

// Cited company brief (SPEC 9.2 A6, 9.3). Claims without source_url and observed_at are dropped by code.
export const BriefSectionId = z.enum(["overview", "product", "customers_market", "recent_moves", "product_signals", "hiring", "risks"]);

export const RawClaim = z.object({
  text: z.string(),
  source_url: z.string().nullable(),
  observed_at: z.string().nullable(),
  source_title: z.string().nullable(),
});

export const Claim = z.object({
  id: z.string(),
  section: BriefSectionId,
  text: z.string(),
  source_url: z.url(),
  observed_at: z.string(),
  source_title: z.string().nullable(),
});
export type Claim = z.infer<typeof Claim>;

export const CompanyTier = z.enum(["fortune_500", "gcc", "ai_native", "startup", "mid_stage", "unclear"]);
export const Verdict = z.enum(["worth_it", "maybe", "not_worth_it", "unverified"]);

export const Brief = z.object({
  company_domain: z.string(),
  company_tier: CompanyTier,
  verdict: Verdict,
  verdict_summary: z.string(),
  claims: z.array(Claim),
  limited_sources: z.boolean(),
  dropped_claims: z.number().int(),
  generated_at: z.string(),
});
export type Brief = z.infer<typeof Brief>;
