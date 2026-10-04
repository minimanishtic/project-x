import { z } from "zod";
import { CompanyStage, Market } from "./preferences";

// Company candidates, signals and fit (SPEC 9.2 A3-A5).
export const CompanyCandidate = z.object({
  name: z.string(),
  domain: z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, "bare domain like example.com"),
  stage: CompanyStage.nullable(),
  industry: z.string(),
  hq_country: z.string().nullable(),
  markets: z.array(Market),
  size: z.string().nullable(),
  careers_url: z.string().nullable(),
  description: z.string(),
  product_surface_urls: z.array(z.string()),
  discovery_source: z.string(),
});
export type CompanyCandidate = z.infer<typeof CompanyCandidate>;

export const SignalObservation = z.object({
  type: z.string(),
  summary: z.string(),
  source_url: z.string().nullable(),
  observed_at: z.string().nullable(),
});
export type SignalObservation = z.infer<typeof SignalObservation>;

/** A signal that passed provenance checks (SPEC 9.3: no source_url/observed_at, no claim). */
export const VerifiedSignal = z.object({
  type: z.string(),
  summary: z.string(),
  source_url: z.url(),
  observed_at: z.string(),
  weight: z.number(),
  polarity: z.enum(["positive", "negative"]),
});
export type VerifiedSignal = z.infer<typeof VerifiedSignal>;

export const FitBreakdown = z.object({
  criteria: z.array(z.object({ id: z.string(), score: z.number(), weight: z.number(), judge: z.enum(["llm", "code"]), reason: z.string() })),
  fit_score: z.number(),
  escalated: z.boolean(),
  band: z.enum(["approve", "review", "below"]),
});
export type FitBreakdown = z.infer<typeof FitBreakdown>;
