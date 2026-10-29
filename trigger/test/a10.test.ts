import { describe, expect, it } from "vitest";
import { A10CvTailor, AgentNeedsHumanError, ScriptedLlm, runAgent } from "@app/agents";
import { loadEngine } from "@app/engines";
import { SYNTHETIC_CV } from "./synthetic";

const engine = loadEngine("product").config;
const r1 = SYNTHETIC_CV.roles[0]!;
const r2 = SYNTHETIC_CV.roles[1]!;
const tailored = (text: string) => ({
  headline: "Senior Product Manager, payments",
  summary: "Product leader with 9 years in payments.",
  roles: [
    { source_role_id: r1.id, employer: r1.employer, title: r1.title, start: r1.start, end: r1.end, bullets: [{ text, source_bullet_ids: [r1.bullets[0]!.id] }] },
    { source_role_id: r2.id, employer: r2.employer, title: r2.title, start: r2.start, end: r2.end, bullets: [{ text: r2.bullets[0]!.text, source_bullet_ids: [r2.bullets[0]!.id] }] },
  ],
  skills: ["SQL"],
});
const input = { cv: SYNTHETIC_CV, role: { title: "Senior PM, Checkout", company: "Acme", description: "Own checkout conversion." }, jd_keywords: ["conversion rate"], company_tier: "startup" };
const call = { userId: "u", campaignId: "c", step: "a10" };

describe("A10 CV Tailor under fact-lock", () => {
  it("accepts a faithful tailoring", async () => {
    const llm = new ScriptedLlm({ A10: [tailored("Lifted checkout conversion rate by 18% across 2.4M monthly users through a redesign I led.")] });
    const r = await runAgent(A10CvTailor, input, { llm, engine, call });
    expect(r.attempts).toBe(1);
  });

  it("retries with the fact-lock errors, then sends to a human if it invents again", async () => {
    const bad = tailored("Lifted checkout conversion by 35% across 5M monthly users.");
    const llm = new ScriptedLlm({ A10: [bad, bad] });
    await expect(runAgent(A10CvTailor, input, { llm, engine, call })).rejects.toBeInstanceOf(AgentNeedsHumanError);
    expect(llm.requests[1]!.userTail).toMatch(/numbers changed/);
  });
});
