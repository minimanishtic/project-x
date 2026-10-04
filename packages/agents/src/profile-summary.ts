// Compact, stable profile layer for prompts (SPEC 11.2 layer 3). Built in code from the canonical CV.
import type { CanonicalCv, CompiledFilters } from "@app/schemas";

export interface ProfileSummary {
  headline: string | null;
  seniority: string;
  years_experience: number;
  industries: string[];
  target_lanes: string[];
  top_wins: { id: string; text: string }[];
}

export function profileSummary(cv: CanonicalCv, filters: CompiledFilters, maxWins = 8): ProfileSummary {
  const wins = cv.roles
    .flatMap((r) => r.bullets.map((b) => ({ id: b.id, text: `${b.text} (${r.title}, ${r.employer})`, weight: b.weight })))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, maxWins)
    .map(({ id, text }) => ({ id, text }));
  return {
    headline: cv.headline,
    seniority: cv.seniority,
    years_experience: cv.years_experience,
    industries: cv.industries,
    target_lanes: filters.target_lanes,
    top_wins: wins,
  };
}
