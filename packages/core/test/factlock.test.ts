// Adversarial fact-lock tests (BUILD_PLAN 1.11): invented metric, invented employer, changed dates and inflated
// title must all fail; so must merged bullets, cross-role bullets, new content and invented skills.
import { describe, expect, it } from "vitest";
import type { CanonicalCv, TailoredCv } from "@app/schemas";
import { factLock, revertToSource } from "../src/factlock";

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
  headline: "Senior Product Manager, payments and loyalty",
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

// Audit A1 (2026-11-20): each case below passed the lock with zero errors before the fix.
describe("fact-lock holes found by the audit (A1)", () => {
  /** The CV and a tailoring of it with the first bullet of the first role replaced on each side. */
  const pair = (sourceText: string, tailoredText: string) => {
    const c = structuredClone(cv);
    c.roles[0]!.bullets[0]!.text = sourceText;
    const t = structuredClone(good);
    t.roles[0]!.bullets[0]!.text = tailoredText;
    return factLock(c, t).errors;
  };

  it("FAILS a headline or summary that names an employer or a title the CV does not have", () => {
    const h = lock(edit((t) => (t.headline = "VP Product Marketing, ex-Google and Stripe")));
    expect(h).toEqual(expect.arrayContaining([expect.stringMatching(/^headline uses words that are not in the CV: vp, marketing, ex, google, stripe$/)]));
    expect(lock(edit((t) => (t.summary = "Product leader with 9 years at Example Payments and Google.")))).toEqual(["summary uses words that are not in the CV: google"]);
    expect(lock(edit((t) => (t.summary = "Product leader with 9 years in payments, now an AI and Kubernetes expert.")))).toEqual(["summary uses words that are not in the CV: ai, kubernetes, expert"]);
  });

  it("FAILS a level in the headline that none of the CV's titles has, even when the word is elsewhere in the CV", () => {
    const c = structuredClone(cv);
    c.roles[0]!.bullets[1]!.text = "Managed a team of 6 product managers and 2 designers, reporting to the Director of Product.";
    const t = edit((x) => (x.headline = "Director of Product, payments"));
    expect(factLock(c, t).errors).toEqual(["headline claims a level that none of the CV's titles has: director"]);
    expect(factLock(c, edit((x) => (x.headline = "Senior Product Manager, payments"))).errors).toEqual([]);
  });

  it("FAILS a changed figure whatever follows the digits", () => {
    expect(pair("Grew revenue to $2MM in 6mo.", "Grew revenue to $20MM in 3mo.")).toEqual([expect.stringMatching(/numbers changed: source \[2m, 6month\] vs tailored \[20m, 3month\]/)]);
    expect(pair("Grew revenue to $2MM in 6mo.", "Grew revenue to $2M in 6 months.")).toEqual([]);
  });

  it("FAILS million becoming billion, in digits or in words", () => {
    expect(pair("Grew revenue to $2 million.", "Grew revenue to $2 billion.")).toEqual(expect.arrayContaining([expect.stringMatching(/numbers changed: source \[2m\] vs tailored \[2b\]/)]));
    expect(pair("Served millions of users.", "Served billions of users.")).toEqual([expect.stringMatching(/numbers written as words changed: source \[million\] vs tailored \[billion\]/)]);
    expect(pair("Grew the team from three to twelve.", "Grew the team from three to twenty.")).toEqual([expect.stringMatching(/numbers written as words changed/)]);
    expect(pair("Doubled sign-ups in two quarters.", "Tripled sign-ups in two quarters.")).toEqual([expect.stringMatching(/numbers written as words changed/)]);
  });

  it("FAILS a stronger verb than the source bullet has", () => {
    expect(pair("Supported the checkout redesign that lifted conversion by 18%.", "Led the checkout redesign that lifted conversion by 18%.")).toEqual(
      expect.arrayContaining([expect.stringMatching(/claims ownership the source bullet does not: led/)]),
    );
    expect(pair("Worked on the checkout redesign that lifted conversion by 18%.", "Drove the checkout redesign that lifted conversion by 18%.")).toEqual([expect.stringMatching(/claims ownership the source bullet does not: drove/)]);
    expect(pair("Worked on the checkout redesign that lifted conversion by 18%.", "Owned and managed the checkout redesign that lifted conversion by 18%.")).toEqual([expect.stringMatching(/claims ownership the source bullet does not: owned, managed/)]);
  });

  it("FAILS dropping the word that says the work was shared or assisted", () => {
    expect(pair("Supported the launch of a loyalty program.", "Launched a loyalty program.")).toEqual([expect.stringMatching(/drops "supported": the source bullet says the work was shared or assisted/)]);
    expect(pair("Co-led the launch of a loyalty program.", "Led the launch of a loyalty program.")).toEqual([expect.stringMatching(/drops "co-led"/)]);
    expect(pair("Helped launch a loyalty program.", "Helped launch a loyalty program for members.")).toEqual([]);
  });

  it("FAILS a changed currency or a changed period or product code", () => {
    expect(pair("Saved $2M in costs.", "Saved €2M in costs.")).toEqual([expect.stringMatching(/currency changed/)]);
    expect(pair("Beat the Q3 plan by 18%.", "Beat the Q4 plan by 18%.")).toEqual([expect.stringMatching(/adds a code the source bullet does not have: q4/)]);
    expect(pair("Beat the Q3 plan by 18% for B2B buyers.", "For B2B buyers, beat the Q3 plan by 18%.")).toEqual([]);
  });

  it("still accepts a plain rephrase: same verbs, same figures, the CV's own words", () => {
    expect(pair("Led a team of six that launched a loyalty program in 12 months.", "Led a six-person team launching a loyalty program in 12 months.")).toEqual([]);
    expect(pair("Managed checkout pricing tests. Lifted conversion by 18%.", "Lifted conversion by 18% through checkout pricing tests I managed.")).toEqual([]);
  });
});

describe("revertToSource: what code puts back when a tailored CV still fails the lock (audit A1)", () => {
  it("puts the CV's own headline, summary and bullet back where the tailored text fails, and keeps what passes", () => {
    const bad = edit((t) => {
      t.headline = "VP Product Marketing, ex-Google and Stripe";
      t.summary = "Product leader with 12 years and $50M ARR.";
      t.roles[0]!.bullets[0]!.text = "Led checkout redesign that lifted conversion by 25% across 2.4M monthly users.";
    });
    const r = revertToSource(cv, bad);
    expect(r.cv.headline).toBe("Senior Product Manager");
    expect(r.cv.summary).toBe("");
    expect(r.cv.roles[0]!.bullets[0]!.text).toBe("Led checkout redesign that lifted conversion by 18% across 2.4M monthly users.");
    expect(r.cv.roles[1]!.bullets[0]!.text).toBe(good.roles[1]!.bullets[0]!.text); // passed: kept as tailored
    expect(r.notes).toEqual(["headline put back to the CV's own", "summary put back to the CV's own", "bullet 0:0 put back to the CV's own wording"]);
    expect(factLock(cv, r.cv).errors).toEqual([]);
  });

  it("copies employer, title and dates from the CV, and drops roles, bullets and skills the CV does not back", () => {
    const bad = edit((t) => {
      t.roles[1]!.title = "Senior Product Manager";
      t.roles[1]!.start = "2016-01";
      t.roles.push({ source_role_id: "r9", employer: "Google", title: "Group PM", start: "2015-01", end: "2017-05", bullets: [] });
      t.roles[0]!.bullets.push({ text: "Won a national award.", source_bullet_ids: ["r1-b9"] });
      t.skills.push("Kubernetes");
    });
    const r = revertToSource(cv, bad);
    expect(r.cv.roles.map((x) => [x.employer, x.title, x.start])).toEqual([["Example Payments Pvt Ltd", "Senior Product Manager", "2021-03"], ["Example Retail Tech", "Product Manager", "2017-06"]]);
    expect(r.cv.roles[0]!.bullets).toHaveLength(1);
    expect(r.cv.skills).toEqual(["SQL", "checkout"]);
    expect(factLock(cv, r.cv).errors).toEqual([]);
  });

  it("changes nothing in a CV that already passes", () => {
    const r = revertToSource(cv, good);
    expect(r.cv).toEqual(good);
    expect(r.notes).toEqual([]);
  });
});
