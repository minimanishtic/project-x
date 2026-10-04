// Adversarial fact-lock tests (BUILD_PLAN 1.11): invented metric, invented employer, changed dates and inflated
// title must all fail; so must merged bullets, cross-role bullets, new content and invented skills.
import { describe, expect, it } from "vitest";
import type { CanonicalCv, TailoredCv } from "@app/schemas";
import { factLock } from "../src/factlock";

const cv: CanonicalCv = {
  name: "Asha Rao", headline: "Senior Product Manager", summary: null, location: null,
  roles: [
    { id: "r1", employer: "Example Payments Pvt Ltd", title: "Senior Product Manager", start: "2021-03", end: "present", location: null, bullets: [
      { id: "r1-b1", text: "Led checkout redesign that lifted conversion by 18% across 2.4M monthly users.", category: "product", metrics: ["18%", "2.4m"], ats_keywords: ["checkout", "conversion rate"], weight: 0.9 },
      { id: "r1-b2", text: "Managed a team of 6 product managers and 2 designers.", category: "team_leadership", metrics: ["6", "2"], ats_keywords: ["team leadership"], weight: 0.6 },
    ] },
    { id: "r2", employer: "Example Retail Tech", title: "Product Manager", start: "2017-06", end: "2021-02", location: null, bullets: [
      { id: "r2-b1", text: "Launched a loyalty program that reached 400k members in 12 months.", category: "growth", metrics: ["400k", "12months"], ats_keywords: ["loyalty"], weight: 0.9 },
    ] },
  ],
  education: [], skills: ["SQL", "Experimentation"], awards: [], industries: ["payments"], seniority: "senior_ic", years_experience: 9,
  facts: { employers: ["Example Payments Pvt Ltd", "Example Retail Tech"], titles: ["Senior Product Manager", "Product Manager"], dates: ["2021-03", "present", "2017-06", "2021-02"], numbers: ["18%", "2.4m", "6", "2", "400k", "12months"] },
};

const good: TailoredCv = {
  headline: "Senior Product Manager, payments and growth",
  summary: "Product leader with 9 years in payments and retail.",
  roles: [
    { source_role_id: "r1", employer: "Example Payments Pvt Ltd", title: "Senior Product Manager", start: "2021-03", end: "present", bullets: [
      { text: "Lifted checkout conversion rate by 18% across 2.4M monthly users through a redesign I led.", source_bullet_ids: ["r1-b1"] },
    ] },
    { source_role_id: "r2", employer: "Example Retail Tech", title: "Product Manager", start: "2017-06", end: "2021-02", bullets: [
      { text: "Launched a loyalty program reaching 400k members in 12 months.", source_bullet_ids: ["r2-b1"] },
    ] },
  ],
  skills: ["SQL", "checkout"],
};
const lock = (t: TailoredCv, opts = {}) => factLock(cv, t, opts).errors;
const edit = (f: (t: TailoredCv) => void) => {
  const t = structuredClone(good);
  f(t);
  return t;
};

describe("fact-lock", () => {
  it("accepts reordering, tense changes and ATS synonyms, and builds the fact map", () => {
    const r = factLock(cv, good);
    expect(r.errors).toEqual([]);
    expect(r.factMap).toEqual({ "0:0": ["r1-b1"], "1:0": ["r2-b1"] });
  });

  it("FAILS an invented metric", () => {
    expect(lock(edit((t) => (t.roles[0]!.bullets[0]!.text = "Lifted checkout conversion by 25% across 2.4M monthly users.")))).toEqual(
      expect.arrayContaining([expect.stringMatching(/numbers changed/)]),
    );
    expect(lock(edit((t) => (t.roles[0]!.bullets[0]!.text += " Saved $1M.")))).toEqual(expect.arrayContaining([expect.stringMatching(/numbers changed/)]));
  });

  it("FAILS an invented employer", () => {
    expect(lock(edit((t) => t.roles.push({ source_role_id: "r9", employer: "Google", title: "Group PM", start: "2015-01", end: "2017-05", bullets: [] })))).toEqual(
      expect.arrayContaining([expect.stringMatching(/not in the source CV/)]),
    );
    expect(lock(edit((t) => (t.roles[0]!.employer = "Example Payments Global Inc")))).toEqual(expect.arrayContaining([expect.stringMatching(/employer changed/)]));
  });

  it("FAILS changed dates", () => {
    expect(lock(edit((t) => (t.roles[1]!.start = "2016-01")))).toEqual(expect.arrayContaining([expect.stringMatching(/dates changed/)]));
  });

  it("FAILS an inflated title", () => {
    expect(lock(edit((t) => (t.roles[1]!.title = "Senior Product Manager")))).toEqual(expect.arrayContaining([expect.stringMatching(/title changed/)]));
  });

  it("FAILS merged bullets, cross-role bullets and reused bullets", () => {
    expect(lock(edit((t) => (t.roles[0]!.bullets[0]!.source_bullet_ids = ["r1-b1", "r1-b2"])))).toEqual(expect.arrayContaining([expect.stringMatching(/combines 2/)]));
    expect(lock(edit((t) => (t.roles[0]!.bullets[0]!.source_bullet_ids = ["r2-b1"])))).toEqual(expect.arrayContaining([expect.stringMatching(/not a bullet of this role/)]));
    expect(lock(edit((t) => t.roles[0]!.bullets.push({ ...t.roles[0]!.bullets[0]! })))).toEqual(expect.arrayContaining([expect.stringMatching(/used twice/)]));
  });

  it("FAILS new achievements and another employer's name in a bullet", () => {
    expect(lock(edit((t) => (t.roles[0]!.bullets[0]!.text = "Led checkout redesign that lifted conversion by 18% across 2.4M monthly users and won national innovation awards from industry bodies.")))).toEqual(
      expect.arrayContaining([expect.stringMatching(/adds new content/)]),
    );
    expect(lock(edit((t) => (t.roles[0]!.bullets[0]!.text = "Led checkout redesign, as at Example Retail Tech, lifting conversion by 18% across 2.4M monthly users.")))).toEqual(
      expect.arrayContaining([expect.stringMatching(/names another employer/)]),
    );
  });

  it("FAILS invented skills and numbers in the summary, and enforces the length budget", () => {
    expect(lock(edit((t) => t.skills.push("Kubernetes")))).toEqual(expect.arrayContaining([expect.stringMatching(/skills not backed/)]));
    expect(lock(edit((t) => (t.summary = "Product leader with 12 years and $50M ARR.")))).toEqual(expect.arrayContaining([expect.stringMatching(/summary has numbers/)]));
    expect(lock(good, { maxBulletChars: 50 })).toEqual(expect.arrayContaining([expect.stringMatching(/max 50 for one page/)]));
  });

  it("allows a job-description keyword only where a bullet backs it", () => {
    expect(lock(edit((t) => t.skills.push("Loyalty")), { allowedNewWords: ["loyalty"] })).toEqual([]);
    expect(lock(edit((t) => t.skills.push("Kubernetes")), { allowedNewWords: ["Kubernetes"] })).toEqual(
      expect.arrayContaining([expect.stringMatching(/not backed by any CV bullet/)]),
    );
  });
});
