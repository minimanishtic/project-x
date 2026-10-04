import { z } from "zod";
import { Seniority } from "./cv";
import { RejectionReason } from "./gates";

// Gate 1 preferences (SPEC 4.1) and the compiled filters A2 produces.
export const Market = z.enum(["US", "IN"]);
export const CompanyStage = z.enum(["seed", "series_a", "series_b", "series_c", "growth", "public", "gcc"]);
export type CompanyStage = z.infer<typeof CompanyStage>;

export const Preferences = z.object({
  target_markets: z.array(Market).min(1),
  locations: z.object({
    preferred: z.array(z.string()),
    relocation_ok: z.array(z.string()),
    excluded_onsite: z.array(z.string()),
  }),
  remote: z.enum(["remote_only", "remote_or_hybrid", "any"]),
  seniority_levels: z.array(Seniority).min(1),
  min_years_required: z.number().int().min(0).max(30).nullable(),
  company_stages: z.array(CompanyStage).min(1),
  industries_in: z.array(z.string()),
  industries_out: z.array(z.string()),
  role_families_out: z.array(z.string()),
  target_lanes: z.array(z.string()).min(1),
  salary_floor: z.object({ amount: z.number().positive(), currency: z.enum(["USD", "INR"]) }).nullable(),
  notes: z.string().max(2000).default(""),
});
export type Preferences = z.infer<typeof Preferences>;

export const RejectionRecord = z.object({
  company_name: z.string(),
  company_stage: CompanyStage.nullable(),
  company_industry: z.string().nullable(),
  reason: RejectionReason,
  note: z.string().nullable(),
});
export type RejectionRecord = z.infer<typeof RejectionRecord>;

export const CompiledFilters = z.object({
  markets: z.array(Market),
  stages: z.array(CompanyStage),
  excluded_industries: z.array(z.string()),
  excluded_role_families: z.array(z.string()),
  excluded_onsite_cities: z.array(z.string()),
  remote: Preferences.shape.remote,
  seniority_levels: z.array(Seniority),
  allow_c_level: z.boolean(),
  min_years_required: z.number().nullable(),
  target_lanes: z.array(z.string()),
  /** Final company-selection weights after nudges (sum 1.0). */
  criteria_weights: z.record(z.string(), z.number()),
  applied: z.array(z.string()),
});
export type CompiledFilters = z.infer<typeof CompiledFilters>;
