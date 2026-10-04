import { describe, expect, it } from "vitest";
import { ScriptedLlm } from "@app/agents";
import { loadEngine } from "@app/engines";
import { runShortlist } from "../src/stages/shortlist";
import { company, FILTERS, SYNTHETIC_CV } from "./synthetic";

const engine = loadEngine("product").config;
const now = new Date("2026-10-04T00:00:00Z");

describe("shortlist stage", () => {
  it("scouts, prefilters, verifies signals, scores in code and keeps the top N", async () => {
    const candidates = [
      ...Array.from({ length: 12 }, (_, i) => company(i + 1)),
      company(99, { industry: "Online Gambling" }), // prefilter: excluded industry
      company(98, { stage: "public" }), // prefilter: stage
      company(1), // duplicate domain
    ];
    const llm = new ScriptedLlm({
      A3: [{ companies: candidates }],
      A4: (req) => {
        const n = Number(/Example Co (\d+)/.exec(req.user)?.[1] ?? 0);
        return {
          signals: [
            { type: "funding_round", summary: "Series B", source_url: n % 3 === 0 ? null : "https://news.test/a", observed_at: "2026-09-01" },
            { type: "made_up_signal", summary: "x", source_url: "https://news.test/b", observed_at: "2026-09-01" },
          ],
        };
      },
      A5: (req) => {
        const n = Number(/Example Co (\d+)/.exec(req.user)?.[1] ?? 0);
        const s = 40 + n * 4;
        return {
          scores: engine.selection_rubric.criteria.filter((c) => c.judge === "llm").map((c) => ({ criterion_id: c.id, score: Math.min(100, s), reason: "r" })),
          why_you: "Your checkout redesign maps to their conversion problem.",
        };
      },
    });
    const res = await runShortlist(
      { llm, engine, call: { userId: "u", campaignId: "c", step: "shortlist" } },
      { cv: SYNTHETIC_CV, filters: FILTERS, excludeDomains: ["example-co-12.test"], n: 5, now },
    );
    expect(res.picked).toHaveLength(5);
    expect(res.rejected.map((r) => r.rule).sort()).toEqual(["excluded_industry", "stage_in_preferences"]);
    expect(res.picked.every((p) => p.company.domain !== "example-co-12.test")).toBe(true);
    // Unknown types and signals without a URL are dropped (SPEC 9.3).
    expect(res.picked.every((p) => p.signals.every((s) => s.type === "funding_round" && s.source_url.startsWith("https://")))).toBe(true);
    expect(res.droppedSignals).toBeGreaterThan(0);
    // Sorted by code-computed fit, shadow mode because the engine is not calibrated.
    const scores = res.picked.map((p) => p.fit.fit_score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(res.shadowMode).toBe(true);
    // Borderline scores were escalated to the mid tier.
    const escalations = llm.requests.filter((r) => r.agent === "A5" && r.tier === "mid");
    expect(escalations.length).toBeGreaterThan(0);
    expect(res.picked.some((p) => p.fit.escalated) || escalations.length > 0).toBe(true);
    expect(res.runs.length).toBe(1 + 11 * 2 + escalations.length);
  });
});
