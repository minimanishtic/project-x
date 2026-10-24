// Deterministic prefilter (SPEC 9.2a, D23). $0, runs before any LLM scoring.
// ported from gods-i:agents/prefilter.py. Principle (gods-i:agents/prefilter.py:9-14): bias toward passing; reject only
// obvious misses, send borderline cases to the LLM.
import type { CompanyCandidate, CompiledFilters, EngineConfig } from "@app/schemas";

export type PrefilterResult = { decision: "pass" } | { decision: "reject"; rule: string; detail: string };
const PASS: PrefilterResult = { decision: "pass" };

/**
 * Whole-phrase, case-insensitive match on a job title (Q16): "intern" never matches "Internal", "SDR" never matches
 * a longer word. Phrases may contain spaces or hyphens. Returns the first phrase found.
 */
export function titlePhrase(title: string | null | undefined, phrases: string[]): string | null {
  if (!title) return null;
  const t = title.toLowerCase();
  return phrases.find((p) => p && new RegExp(`(^|[^a-z0-9])${p.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(t)) ?? null;
}

// gods-i:agents/prefilter.py:63 — whole-word match so "Intern" never matches "International".
const JUNIOR_TITLE_RE = /\b(intern(?:ship)?|trainee|entry[\s-]?level)\b/i;
// gods-i:agents/prefilter.py:68-75 — only "X-Y years" ranges; open-ended "5+ years" never triggers a reject.
const EXP_RANGE_RE = /(\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)\s*(?:of\s+)?(?:experience|exp)?/gi;
// gods-i:agents/prefilter.py:76-82
const REMOTE_SIGNAL_RE = /\b(remote|hybrid|work[\s-]from[\s-]home|wfh|fully\s+remote|remote[\s-]first|distributed|anywhere)\b/i;

function containsAny(text: string | null | undefined, needles: string[]): string | null {
  if (!text) return null;
  const t = text.toLowerCase();
  return needles.find((n) => n && t.includes(n.toLowerCase())) ?? null;
}

/** Company-level hard filters (engine selection_rubric.hard_filters). */
export function prefilterCompany(c: CompanyCandidate, f: CompiledFilters): PrefilterResult {
  if (c.markets.length > 0 && !c.markets.some((m) => f.markets.includes(m))) {
    return { decision: "reject", rule: "market_in_preferences", detail: `hires in ${c.markets.join(", ")}` };
  }
  // Unknown stage passes (bias toward passing).
  if (c.stage && !f.stages.includes(c.stage)) return { decision: "reject", rule: "stage_in_preferences", detail: c.stage };
  const industry = containsAny(`${c.name} ${c.industry} ${c.description}`, f.excluded_industries);
  if (industry) return { decision: "reject", rule: "excluded_industry", detail: industry };
  if (c.product_surface_urls.length === 0 && !c.domain) {
    return { decision: "reject", rule: "has_public_product_surface", detail: "no public product" };
  }
  return PASS;
}

export interface RolePosting {
  title: string;
  company: string;
  location: string | null;
  description: string;
}

/** Role-level rules for A9 (gods-i:agents/prefilter.py decide()). */
export function prefilterRole(r: RolePosting, f: CompiledFilters, engine: EngineConfig): PrefilterResult {
  const head = r.description.slice(0, engine.prefilter.jd_head_chars);
  const placeholder = containsAny(r.title, engine.prefilter.placeholder_title_patterns);
  if (placeholder) return { decision: "reject", rule: "placeholder_posting", detail: placeholder };

  // gods-i:agents/prefilter.py:168 — title, company or the first chars of the description.
  const industry = containsAny(`${r.title} ${r.company} ${head}`, f.excluded_industries);
  if (industry) return { decision: "reject", rule: "excluded_industry", detail: industry };

  // gods-i:agents/prefilter.py:183 — role families match the TITLE only, never the body.
  // D117: engine-default exclusions never reject a title that also names a guarded target (e.g. "product marketing");
  // the user's own exclusions always apply.
  const defaults = new Set(engine.prefilter.default_excluded_role_families.map((d) => d.toLowerCase()));
  // Q16: title phrases match whole words only.
  const guarded = !!titlePhrase(r.title, engine.prefilter.role_family_exclusion_guards);
  const family = titlePhrase(r.title, guarded ? f.excluded_role_families.filter((x) => !defaults.has(x.toLowerCase())) : f.excluded_role_families);
  if (family) return { decision: "reject", rule: "excluded_role_family", detail: family };

  if (JUNIOR_TITLE_RE.test(r.title)) return { decision: "reject", rule: "junior_by_title", detail: r.title };

  if (f.min_years_required && f.min_years_required > 0) {
    for (const m of r.description.matchAll(EXP_RANGE_RE)) {
      const hi = Number(m[2]);
      if (hi < f.min_years_required) {
        return { decision: "reject", rule: "junior_by_experience", detail: `${m[1]}-${m[2]} years` };
      }
    }
  }

  // gods-i:agents/prefilter.py:235 — onsite exclusion only without any remote or hybrid signal.
  const city = containsAny(r.location, f.excluded_onsite_cities);
  if (city && !REMOTE_SIGNAL_RE.test(`${r.title} ${r.location ?? ""} ${r.description.slice(0, 1000)}`)) {
    return { decision: "reject", rule: "onsite_excluded_city", detail: city };
  }
  return PASS;
}
