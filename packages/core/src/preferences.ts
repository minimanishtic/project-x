// Deterministic part of preference compilation (SPEC 9.2 A2, 18). The LLM only interprets free-text rejections.
import type { CompiledFilters, EngineConfig, Preferences } from "@app/schemas";

export const MAX_WEIGHT_DELTA = 0.05;

export function compileBaseFilters(p: Preferences, engine: EngineConfig): CompiledFilters {
  const weights = Object.fromEntries(engine.selection_rubric.criteria.map((c) => [c.id, c.weight]));
  return {
    markets: p.target_markets,
    stages: p.company_stages,
    excluded_industries: dedupe([...engine.prefilter.default_excluded_industries, ...p.industries_out]),
    excluded_role_families: dedupe([...engine.prefilter.default_excluded_role_families, ...p.role_families_out]),
    excluded_onsite_cities: dedupe(p.locations.excluded_onsite),
    remote: p.remote,
    seniority_levels: p.seniority_levels,
    allow_c_level: p.seniority_levels.includes("c_level"), // D36
    min_years_required: p.min_years_required,
    target_lanes: p.target_lanes,
    criteria_weights: weights,
    applied: [],
  };
}

/** Clamps each delta to ±0.05, ignores unknown criteria, keeps weights positive and renormalises to 1.0. */
export function applyWeightDeltas(
  weights: Record<string, number>,
  deltas: { criterion_id: string; delta: number }[],
): Record<string, number> {
  const out = { ...weights };
  for (const d of deltas) {
    if (!(d.criterion_id in out)) continue;
    const clamped = Math.max(-MAX_WEIGHT_DELTA, Math.min(MAX_WEIGHT_DELTA, d.delta));
    out[d.criterion_id] = Math.max(0.01, out[d.criterion_id]! + clamped);
  }
  const total = Object.values(out).reduce((s, v) => s + v, 0);
  const keys = Object.keys(out);
  let running = 0;
  keys.forEach((k, i) => {
    if (i === keys.length - 1) out[k] = Math.round((1 - running) * 1000) / 1000;
    else {
      out[k] = Math.round((out[k]! / total) * 1000) / 1000;
      running += out[k]!;
    }
  });
  return out;
}

export function dedupe(xs: string[]): string[] {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = x.trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
