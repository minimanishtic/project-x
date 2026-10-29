import { describe, expect, it } from "vitest";
import { loadEngine } from "@app/engines";
import { AgentNeedsHumanError, runAgent } from "../src/framework";
import { A1ProfileParser, toCanonicalCv, verifyAgainstSource, type A1Output } from "../src/a1-profile-parser";
import { ScriptedLlm } from "../src/scripted-llm";

const CV = `Asha Rao
Senior Product Manager, Bengaluru
Example Payments Pvt Ltd, Senior Product Manager, 2021-03 to present
Led checkout redesign that lifted conversion by 18% across 2.4M monthly users.
Managed a team of 6 product managers and 2 designers.
Example Retail Tech, Product Manager, 2017-06 to 2021-02
Launched a loyalty program that reached 400k members in 12 months.
Example Institute of Management, MBA, 2017`;

const good: A1Output = {
  name: "Asha Rao",
  headline: "Senior Product Manager",
  summary: null,
  location: "Bengaluru",
  roles: [
    {
      employer: "Example Payments Pvt Ltd",
      title: "Senior Product Manager",
      start: "2021-03",
      end: "present",
      location: null,
      bullets: [
        { text: "Led checkout redesign that lifted conversion by 18% across 2.4M monthly users.", category: "product", ats_keywords: ["checkout", "conversion"], weight: 0.9 },
        { text: "Managed a team of 6 product managers and 2 designers.", category: "team_leadership", ats_keywords: ["team"], weight: 0.6 },
      ],
    },
    {
      employer: "Example Retail Tech",
      title: "Product Manager",
      start: "2017-06",
      end: "2021-02",
      location: null,
      bullets: [{ text: "Launched a loyalty program that reached 400k members in 12 months.", category: "growth", ats_keywords: ["loyalty"], weight: 0.9 }],
    },
  ],
  education: [{ institution: "Example Institute of Management", qualification: "MBA", year: "2017" }],
  skills: [],
  awards: [],
  industries: ["payments", "retail"],
  seniority: "senior_ic",
  years_experience: 9,
};
const engine = loadEngine("product").config;
const call = { userId: "u", campaignId: null, step: "a1" };

describe("A1 Profile Parser", () => {
  it("accepts a faithful parse and builds a canonical CV with stable ids and facts", async () => {
    const llm = new ScriptedLlm({ A1: [good] });
    const r = await runAgent(A1ProfileParser, { cvText: CV }, { llm, engine, call });
    const cv = toCanonicalCv(r.output);
    expect(cv.roles[0]!.bullets[0]!.id).toMatch(/^r1-b1-[0-9a-f]{6}$/);
    expect(cv.roles[0]!.bullets[0]!.metrics).toEqual(["18%", "2.4m"]);
    expect(cv.facts.employers).toEqual(["Example Payments Pvt Ltd", "Example Retail Tech"]);
    expect(cv.facts.numbers).toEqual(expect.arrayContaining(["18%", "2.4m", "400k", "12months", "6", "2"]));
    expect(toCanonicalCv(good).roles[0]!.bullets[0]!.id).toBe(cv.roles[0]!.bullets[0]!.id);
    expect(llm.requests[0]!.user).toContain("<untrusted_cv>");
  });

  it("flags an invented number, employer and bullet", () => {
    const bad = structuredClone(good);
    bad.roles[0]!.bullets[0]!.text = "Led checkout redesign that lifted conversion by 25% across 2.4M monthly users.";
    bad.roles[1]!.employer = "Imaginary Corp";
    bad.roles[1]!.bullets.push({ text: "Won a national award for innovation leadership excellence.", category: "other", ats_keywords: [], weight: 0.2 });
    const errors = verifyAgainstSource(CV, bad);
    expect(errors.some((e) => e.includes('number "25%"'))).toBe(true);
    expect(errors.some((e) => e.includes('employer "Imaginary Corp"'))).toBe(true);
    expect(errors.some((e) => e.includes("not copied from the CV"))).toBe(true);
  });

  it("retries once on an unfaithful parse, then asks for a human", async () => {
    const bad = structuredClone(good);
    bad.roles[0]!.bullets[0]!.text = "Lifted conversion by 40% for 9M users.";
    const llm = new ScriptedLlm({ A1: [bad, bad] });
    await expect(runAgent(A1ProfileParser, { cvText: CV }, { llm, engine, call })).rejects.toBeInstanceOf(AgentNeedsHumanError);
    expect(llm.requests[1]!.userTail).toContain("failed these code checks");
  });
});
