import { describe, expect, it } from "vitest";
import { DemoLlm } from "@app/agents";
import type { StructuredRequest } from "@app/integrations/claude";
import type { z } from "zod";
import { blind, calibrate, renderReport, runEval } from "../src/run";

const now = new Date("2026-10-04T00:00:00Z");

/** Demo model, except A10 inflates a metric so the fact-lock check must fail. */
class InflatingLlm extends DemoLlm {
  override async structured<S extends z.ZodType>(req: StructuredRequest<S>) {
    const r = await super.structured(req);
    if (req.agent === "A10") {
      const out = r.output as { roles: { bullets: { text: string }[] }[] };
      out.roles[0]!.bullets[0]!.text = out.roles[0]!.bullets[0]!.text.replace(/\d+/, "999");
    }
    return r;
  }
}

describe("eval runner", () => {
  it("passes every automated check with a well-behaved model", async () => {
    const r = await runEval({ fn: "product", llm: new DemoLlm(), mode: "demo", now, limit: 2, companiesPerProfile: 1 });
    expect(r.errors).toEqual([]);
    expect(r.checks.filter((c) => !c.pass)).toEqual([]);
    expect(r.items.map((i) => i.type)).toEqual(expect.arrayContaining(["shortlist", "assignment", "cv", "email"]));
  });

  it("catches an invented metric in a tailored CV (the check is real)", async () => {
    const r = await runEval({ fn: "product", llm: new InflatingLlm(), mode: "demo", now, limit: 1, companiesPerProfile: 1 });
    // A10's fact-lock check rejects the inflated bullet twice; code then puts the CV's own wording back (audit A1), so
    // the run goes on and the invented figure is nowhere in the CV that comes out.
    expect(r.errors).toEqual([]);
    expect(r.checks.find((c) => c.name === "tailored CV passes fact-lock")?.pass).toBe(true);
    expect(r.checks.find((c) => c.name === "tailored CV: code put the CV's own wording back")?.detail).toMatch(/bullet 0:0 put back/);
    expect(r.items.find((i) => i.type === "cv")!.content).not.toContain("999");
  });

  it("renders a blind report and an empty score sheet", async () => {
    const r = await runEval({ fn: "product", llm: new DemoLlm(), mode: "demo", now, limit: 1, companiesPerProfile: 1 });
    const { markdown, csv, summary } = renderReport(r, now);
    expect(markdown).toContain("Demo mode");
    expect(markdown).not.toMatch(/p01/); // profile ids stay out of the blind section
    expect(csv.split("\n")[0]).toBe("item_id,type,score_1_10,notes");
    expect((summary.key as unknown[]).length).toBe(r.items.length);
  });

  it("calibrates thresholds from percentiles and shuffles deterministically", () => {
    const scores = Array.from({ length: 100 }, (_, i) => i);
    expect(calibrate(scores)).toEqual({ approve: 74, review: 24, n: 100 });
    expect(calibrate([1, 2, 3])).toBeNull();
    expect(blind([1, 2, 3, 4, 5])).toEqual(blind([1, 2, 3, 4, 5]));
  });
});
