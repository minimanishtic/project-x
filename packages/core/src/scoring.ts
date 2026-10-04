// Scoring math (SPEC 9.2 A5: code applies weights; D24 escalation; D25 calibrated thresholds).
import type { EngineConfig, FitBreakdown, VerifiedSignal } from "@app/schemas";

const DAY = 86_400_000;

/** Linear decay to 0 at the end of the engine window. */
export function decay(observedAt: string, windowDays: number, now: Date): number {
  const age = (now.getTime() - new Date(observedAt).getTime()) / DAY;
  if (Number.isNaN(age) || age < 0) return age < 0 ? 1 : 0;
  return Math.max(0, 1 - age / windowDays);
}

/** hiring_signal_strength (0-100): strongest signal per type, weighted, minus negative signals. */
export function signalStrength(signals: VerifiedSignal[], engine: EngineConfig, now = new Date()): number {
  let score = 0;
  for (const def of engine.signals) {
    const best = signals
      .filter((s) => s.type === def.type)
      .reduce((m, s) => Math.max(m, decay(s.observed_at, def.window_days, now)), 0);
    score += (def.polarity === "negative" ? -1 : 1) * def.weight * best;
  }
  return round1(Math.max(0, Math.min(1, score)) * 100);
}

/** domain_overlap (0-100), judged in code from the CV's industries and the user's preferred industries. */
export function domainOverlap(companyIndustry: string, cvIndustries: string[], preferred: string[]): number {
  const c = tokens(companyIndustry);
  const pref = preferred.map(tokens);
  const cv = cvIndustries.map(tokens);
  const hit = (sets: Set<string>[]) => sets.some((s) => [...s].some((t) => c.has(t)));
  if (hit(pref) && hit(cv)) return 100;
  if (hit(pref) || hit(cv)) return 70;
  return 25;
}

export function weightedScore(scores: { id: string; score: number }[], weights: Record<string, number>): number {
  const total = scores.reduce((s, x) => s + (weights[x.id] ?? 0) * x.score, 0);
  return round1(total);
}

export function band(score: number, t: { approve: number; review: number }): FitBreakdown["band"] {
  return score >= t.approve ? "approve" : score >= t.review ? "review" : "below";
}

/** D24: re-score once on the next tier when the score is within the band of either threshold. */
export function isBorderline(score: number, t: { approve: number; review: number }, width: number): boolean {
  return Math.abs(score - t.approve) <= width || Math.abs(score - t.review) <= width;
}

export interface Scored<T> {
  item: T;
  fit: FitBreakdown;
}

/**
 * Top N by fit score. Calibrated engines drop "below"; uncalibrated (shadow mode, D25) engines keep the top N
 * regardless and flag the run for admin review.
 */
export function shortlist<T>(scored: Scored<T>[], engine: EngineConfig, n: number): { picked: Scored<T>[]; shadowMode: boolean } {
  const shadowMode = !engine.selection_rubric.thresholds.calibrated;
  const pool = shadowMode ? scored : scored.filter((s) => s.fit.band !== "below");
  const picked = [...pool].sort((a, b) => b.fit.fit_score - a.fit.fit_score).slice(0, n);
  return { picked, shadowMode };
}

function tokens(s: string): Set<string> {
  return new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2));
}
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
