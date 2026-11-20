import { z } from "zod";
import { BriefSectionId } from "./brief";

// Research collectors (D187 to D194, docs/research/research-tools-2026-10-28.md). Tools collect, code filters, Claude reads.

export const CollectorId = z.enum(["company_says", "invests_and_sells", "buyers_say", "people"]);
export type CollectorId = z.infer<typeof CollectorId>;

export const EvidenceKind = z.enum(["page", "review", "ad", "post", "job", "filing", "search_result", "profile", "video", "thread", "snapshot"]);
export type EvidenceKind = z.infer<typeof EvidenceKind>;

/** One item a tool returned, after code filters and personal-data removal. */
export const EvidenceItem = z.object({
  need: z.string(),
  tool: z.string(),
  kind: EvidenceKind,
  url: z.url(),
  /** Date of publication or event (YYYY-MM-DD) when the source gives one; null when it does not. */
  observed_at: z.string().nullable(),
  /** Date the tool fetched it (YYYY-MM-DD). */
  fetched_at: z.string(),
  title: z.string().nullable(),
  text: z.string(),
  /** Small structured extras (rating, speaker role, company size, ad run dates). Never personal fields of incidental people. */
  meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}),
});
export type EvidenceItem = z.infer<typeof EvidenceItem>;

export const AttemptStatus = z.enum(["ok", "empty", "thin", "failed", "skipped"]);
export const NeedAttempt = z.object({
  tool: z.string(),
  layer: z.number().int(),
  status: AttemptStatus,
  /** Usable items after code filters. */
  usable: z.number().int(),
  /** Items the tool returned before filters. */
  returned: z.number().int(),
  cost_usd: z.number(),
  error: z.string().nullable(),
});
export type NeedAttempt = z.infer<typeof NeedAttempt>;

export const NeedResult = z.object({
  need: z.string(),
  collector: CollectorId,
  minimum: z.number().int(),
  items: z.array(EvidenceItem),
  attempts: z.array(NeedAttempt),
  /**
   * "searched X, Y: nothing found" only when no item was kept and every tool that was tried ran and came back empty or
   * thin. Null otherwise. An absence can be used as a finding, so a failed or skipped tool never produces one (audit O1).
   */
  absence: z.string().nullable(),
  /** Why nothing is known for this need when it is not an absence: tools that failed or were skipped, or no tool could run. */
  unchecked: z.string().nullable().default(null),
});
export type NeedResult = z.infer<typeof NeedResult>;

/** Identifiers found by code for one company (homepage links, then search). Null when not found. */
export const CompanyTarget = z.object({
  name: z.string(),
  domain: z.string(),
  linkedin_url: z.string().nullable().default(null),
  /** Numeric LinkedIn company id (LinkedIn ads fallback) and LinkedIn headcount (team sizing, D190). */
  linkedin_id: z.string().nullable().default(null),
  employee_count: z.number().int().nullable().default(null),
  x_handle: z.string().nullable().default(null),
  youtube_url: z.string().nullable().default(null),
  facebook_url: z.string().nullable().default(null),
  g2_url: z.string().nullable().default(null),
  capterra_url: z.string().nullable().default(null),
  trustradius_url: z.string().nullable().default(null),
  careers_url: z.string().nullable().default(null),
});
export type CompanyTarget = z.infer<typeof CompanyTarget>;

// LLM steps. Claims point at an evidence item; code copies its URL, so a URL can never be invented.

export const ReadClaim = z.object({
  /** Index of the evidence item the claim comes from. */
  item: z.number().int(),
  section: BriefSectionId,
  text: z.string(),
  /** YYYY-MM-DD from the item text when the item has no date; null otherwise. */
  observed_at: z.string().nullable(),
});
export type ReadClaim = z.infer<typeof ReadClaim>;

export const Symptom = z.object({
  statement: z.string(),
  claim_ids: z.array(z.string()).min(1),
  /** Distinct source types behind the symptom (review, ad, job, page, post, filing, thread, search_result). */
  source_types: z.array(z.string()),
  evidence_level: z.enum(["observed", "inferred", "assumed"]),
  innocent_alternative: z.string(),
  /** Up to 3 web searches that would confirm or refute it. */
  confirm_queries: z.array(z.string()).max(3),
});
export type Symptom = z.infer<typeof Symptom>;

/**
 * The tool engine's synthesis, stored beside the brief on companies.brief_json (D199, first step), so the company's
 * research is reused for 14 days and only the pick against a CV runs again. The web app reads the brief fields only.
 */
export const CachedResearch = z.object({
  // v2 (2026-11-21, audit O1 and A2): absences come only from searches that ran, and every claim's quotes, numbers and
  // dates were checked against its source item. Research stored as v1 does not parse, so it is collected again.
  engine: z.literal("tools-v2"),
  symptoms: z.array(Symptom),
  claim_labels: z.record(z.string(), z.string()),
  claim_types: z.record(z.string(), z.string()),
  absences: z.array(z.string()),
});
export type CachedResearch = z.infer<typeof CachedResearch>;
