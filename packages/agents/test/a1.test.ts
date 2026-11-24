import { describe, expect, it } from "vitest";
import { loadEngine } from "@app/engines";
import { AgentNeedsHumanError, runAgent } from "../src/framework";
import { A1ProfileParser, dropUnverified, toCanonicalCv, verifyAgainstSource, type A1Output } from "../src/a1-profile-parser";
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
    expect(cv.facts.numbers).toEqual(expect.arrayContaining(["18%", "2.4m", "400k", "12month", "6", "2"]));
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

  it("retries once on an unfaithful parse, then leaves the unfaithful line out (D245)", async () => {
    const bad = structuredClone(good);
    bad.roles[0]!.bullets[0]!.text = "Lifted conversion by 40% for 9M users.";
    const llm = new ScriptedLlm({ A1: [bad, bad] });
    const r = await runAgent(A1ProfileParser, { cvText: CV }, { llm, engine, call });
    expect(llm.requests[1]!.userTail).toContain("failed these code checks");
    expect(r.attempts).toBe(2);
    expect(r.output.roles[0]!.bullets.map((b) => b.text)).toEqual(["Managed a team of 6 product managers and 2 designers."]);
    expect(r.repaired).toHaveLength(1);
  });

  it("asks for a human when the whole parse is unfaithful", async () => {
    const bad = structuredClone(good);
    bad.roles.forEach((role) => role.bullets.forEach((b, i) => (b.text = `Lifted conversion by ${40 + i}% for 9M users.`)));
    const llm = new ScriptedLlm({ A1: [bad, bad] });
    await expect(runAgent(A1ProfileParser, { cvText: CV }, { llm, engine, call })).rejects.toBeInstanceOf(AgentNeedsHumanError);
  });
});

// FB4 (2026-11-24): a real CV was read correctly and then rejected by the check. A made-up CV with the same three
// patterns: a phrase in curly quotation marks, a sentence ending in a full stop after an apostrophe year, and a date
// that the PDF layout glued to the job title.
const REAL_SHAPE_CV = `Rohan Mehta
Category Lead, Pune
EXPERIENCE
Jun 2019 - Mar 2024Category Lead | Example Learning Pvt Ltd, Pune
\u201cTop Performer\u201d in annual reviews consecutively in FY\u201922 & FY\u201923.
Grew the exam category from 2 Cr to 14 Cr ARR with 40K+ paid learners, leading 5 direct reports.
Mar 2015 - Dec 2016Founding Team | Examplekart.com, Nagpur
Bootstrapped an online store with 2 co-founders across design, marketing & support.
Education: B.Tech, Example Institute, 2011-2015`;

const realShape: A1Output = {
  name: "Rohan Mehta",
  headline: "Category Lead",
  summary: null,
  location: "Pune",
  roles: [
    {
      employer: "Example Learning Pvt Ltd",
      title: "Category Lead",
      start: "2019-06",
      end: "2024-03",
      location: "Pune",
      bullets: [
        { text: "Top Performer in annual reviews consecutively in FY'22 & FY'23", category: "other", ats_keywords: ["top performer"], weight: 0.5 },
        { text: "Grew the exam category from 2 Cr to 14 Cr ARR with 40K+ paid learners, leading 5 direct reports.", category: "growth", ats_keywords: ["ARR"], weight: 0.9 },
      ],
    },
    {
      employer: "Examplekart.com",
      title: "Founding Team",
      start: "2015-03",
      end: "2016-12",
      location: "Nagpur",
      bullets: [{ text: "Bootstrapped an online store with 2 co-founders across design, marketing & support.", category: "other", ats_keywords: ["e-commerce"], weight: 0.5 }],
    },
  ],
  education: [{ institution: "Example Institute", qualification: "B.Tech", year: "2015" }],
  skills: [],
  awards: [],
  industries: ["education"],
  seniority: "manager",
  years_experience: 9,
};

describe("A1 on a CV shaped like a real one (FB4)", () => {
  it("accepts a faithful reading of quoted phrases, sentence ends and a title glued to its date", () => {
    expect(verifyAgainstSource(REAL_SHAPE_CV, realShape)).toEqual([]);
  });

  it("still rejects a changed number and an invented line in that CV", () => {
    const bad = structuredClone(realShape);
    bad.roles[0]!.bullets[1]!.text = "Grew the exam category from 2 Cr to 24 Cr ARR with 40K+ paid learners, leading 5 direct reports.";
    bad.roles[1]!.bullets.push({ text: "Won a national award for innovation leadership excellence.", category: "other", ats_keywords: [], weight: 0.2 });
    const errors = verifyAgainstSource(REAL_SHAPE_CV, bad);
    expect(errors.some((e) => e.includes('number "24cr"'))).toBe(true);
    expect(errors.some((e) => e.includes("not copied from the CV"))).toBe(true);
  });
});

describe("A1 when a line still fails the check twice: leave out that line, keep the CV (FB4)", () => {
  const invented = "Won a national award for innovation leadership excellence.";
  const withInvented = (): A1Output => {
    const o = structuredClone(realShape);
    o.roles[0]!.bullets.push({ text: invented, category: "other", ats_keywords: [], weight: 0.2 });
    return o;
  };

  it("takes out only the line that cannot be matched and says which", async () => {
    const llm = new ScriptedLlm({ A1: [withInvented(), withInvented()] });
    const r = await runAgent(A1ProfileParser, { cvText: REAL_SHAPE_CV }, { llm, engine, call });
    expect(r.output.roles.map((role) => role.bullets.length)).toEqual([2, 1]);
    expect(JSON.stringify(r.output)).not.toContain("national award");
    expect(r.repaired).toHaveLength(1);
    expect(r.repaired![0]).toContain("Won a national award");
    expect(verifyAgainstSource(REAL_SHAPE_CV, r.output)).toEqual([]);
  });

  it("takes out a line whose number is not in the CV", () => {
    const o = structuredClone(realShape);
    o.roles[0]!.bullets[1]!.text = "Grew the exam category from 2 Cr to 24 Cr ARR with 40K+ paid learners, leading 5 direct reports.";
    const fix = dropUnverified(REAL_SHAPE_CV, o)!;
    expect(fix.output.roles[0]!.bullets.map((b) => b.text)).toEqual(["Top Performer in annual reviews consecutively in FY'22 & FY'23"]);
    expect(fix.notes).toHaveLength(1);
  });

  it("takes out a whole job when its employer or title is not in the CV, and keeps the others", () => {
    const o = structuredClone(realShape);
    o.roles[1]!.employer = "Imaginary Corp";
    const fix = dropUnverified(REAL_SHAPE_CV, o)!;
    expect(fix.output.roles.map((role) => role.employer)).toEqual(["Example Learning Pvt Ltd"]);
    expect(fix.notes[0]).toContain("Founding Team, Imaginary Corp");
  });

  it("never adds or rewrites: what is kept is exactly what the reader wrote", () => {
    const fix = dropUnverified(REAL_SHAPE_CV, withInvented())!;
    expect(fix.output.roles[0]!.bullets).toEqual(realShape.roles[0]!.bullets);
    expect(fix.output.roles[1]).toEqual(realShape.roles[1]);
  });

  it("gives up when less than half of the lines would be left, so a bad reading still fails", async () => {
    const o = structuredClone(realShape);
    o.roles[0]!.bullets = [1, 2, 3].map((n) => ({ text: `Invented achievement number ${n} about quantum blockchain synergy.`, category: "other" as const, ats_keywords: [], weight: 0.2 }));
    expect(dropUnverified(REAL_SHAPE_CV, o)).toBeNull();
    const llm = new ScriptedLlm({ A1: [o, o] });
    await expect(runAgent(A1ProfileParser, { cvText: REAL_SHAPE_CV }, { llm, engine, call })).rejects.toBeInstanceOf(AgentNeedsHumanError);
  });

  it("gives up when no job is left", () => {
    const o = structuredClone(realShape);
    o.roles.forEach((role) => (role.employer = "Imaginary Corp"));
    expect(dropUnverified(REAL_SHAPE_CV, o)).toBeNull();
  });

  it("has nothing to do when every line passes", () => {
    expect(dropUnverified(REAL_SHAPE_CV, realShape)).toBeNull();
  });
});
