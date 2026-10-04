import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { EngineConfig, type FitBreakdown } from "@app/schemas";
import { band, decay, domainOverlap, isBorderline, shortlist, signalStrength, weightedScore } from "../src/scoring";

const engine = EngineConfig.parse(parse(readFileSync(new URL("../../../engines/product/engine.yaml", import.meta.url), "utf8")));
const now = new Date("2026-10-04T00:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const sig = (type: string, d: number, polarity: "positive" | "negative" = "positive") => ({
  type, summary: "x", source_url: "https://x.test", observed_at: daysAgo(d), weight: 0, polarity,
});

describe("scoring", () => {
  it("decays linearly to zero at the window end", () => {
    expect(decay(daysAgo(0), 100, now)).toBe(1);
    expect(decay(daysAgo(50), 100, now)).toBeCloseTo(0.5);
    expect(decay(daysAgo(150), 100, now)).toBe(0);
  });

  it("scores signal strength from the engine weights, best per type, negatives subtract", () => {
    expect(signalStrength([sig("funding_round", 0)], engine, now)).toBe(35);
    expect(signalStrength([sig("funding_round", 0), sig("funding_round", 90)], engine, now)).toBe(35);
    expect(signalStrength([sig("funding_round", 0), sig("new_product_leader", 0)], engine, now)).toBe(65);
    expect(signalStrength([sig("funding_round", 0), sig("agency_or_staffing", 0, "negative")], engine, now)).toBe(0);
    expect(signalStrength([sig("unknown_type", 0)], engine, now)).toBe(0);
  });

  it("judges domain overlap in code", () => {
    expect(domainOverlap("Fintech payments", ["payments"], ["fintech"])).toBe(100);
    expect(domainOverlap("Fintech", [], ["fintech"])).toBe(70);
    expect(domainOverlap("Agritech", ["payments"], ["fintech"])).toBe(25);
  });

  it("applies weights in code and bands the result", () => {
    const s = weightedScore([{ id: "a", score: 80 }, { id: "b", score: 40 }], { a: 0.75, b: 0.25 });
    expect(s).toBe(70);
    expect(band(70, { approve: 70, review: 52 })).toBe("approve");
    expect(band(60, { approve: 70, review: 52 })).toBe("review");
    expect(band(10, { approve: 70, review: 52 })).toBe("below");
  });

  it("detects borderline scores near either threshold", () => {
    expect(isBorderline(63, { approve: 70, review: 52 }, 8)).toBe(true);
    expect(isBorderline(45, { approve: 70, review: 52 }, 8)).toBe(true);
    expect(isBorderline(90, { approve: 70, review: 52 }, 8)).toBe(false);
  });

  it("keeps the top N; shadow mode keeps below-threshold items for admin review", () => {
    const fit = (score: number): FitBreakdown => ({ criteria: [], fit_score: score, escalated: false, band: band(score, { approve: 70, review: 52 }) });
    const scored = [10, 90, 60, 75].map((s, i) => ({ item: i, fit: fit(s) }));
    const shadow = shortlist(scored, engine, 3);
    expect(shadow.shadowMode).toBe(true);
    expect(shadow.picked.map((p) => p.fit.fit_score)).toEqual([90, 75, 60]);
    const calibrated = { ...engine, selection_rubric: { ...engine.selection_rubric, thresholds: { ...engine.selection_rubric.thresholds, calibrated: true } } };
    expect(shortlist(scored, calibrated, 4).picked.map((p) => p.fit.fit_score)).toEqual([90, 75, 60]);
  });
});
