import { describe, expect, it } from "vitest";
import { digitCodes, extractNumbers, numberWords, sameNumbers, tokenCoverage } from "../src/facts";

describe("facts", () => {
  it("extracts numbers with units, normalised", () => {
    expect(extractNumbers("lifted conversion by 18% across 2.4M users in 12 months, 1,200 seats")).toEqual([
      "18%",
      "2.4m",
      "12month",
      "1200seat",
    ]);
  });

  // Audit A1: the old pattern skipped any digits followed by a suffix it did not list, so "$2MM in 6mo" had no numbers
  // at all and could become "$20MM in 3mo" unnoticed.
  it("never skips a run of digits, whatever follows it", () => {
    expect(extractNumbers("$2MM in 6mo")).toEqual(["2m", "6month"]);
    expect(extractNumbers("$20MM in 3mo")).toEqual(["20m", "3month"]);
    expect(extractNumbers("ranked 5th of 12, shipped in 3D, 50bps better, 24x7 cover")).toEqual(["5th", "12", "3d", "50bps", "24x"]);
    expect(extractNumbers("grew 30%. Hired 14 people in 2024.")).toEqual(["30%", "14", "2024"]);
    expect(extractNumbers("51-200 employees, 10–15% churn, rated 4.5/5")).toEqual(["51", "200", "10", "15%", "4.5", "5"]);
    expect(extractNumbers("1,20,000 users and 10,15,20 day plans on 2026-10-20")).toEqual(["120000", "10", "15", "20day", "2026", "10", "20"]);
  });

  it("writes the same quantity the same way: magnitude and time words, attached or spaced", () => {
    expect(extractNumbers("$2 million, $2M, $2MM, 2mn")).toEqual(["2m", "2m", "2m", "2m"]);
    expect(extractNumbers("3 billion, 3bn, 3B, 7 thousand, 7k, 1 trillion")).toEqual(["3b", "3b", "3b", "7k", "7k", "1t"]);
    expect(extractNumbers("40 percent, 40 %, 40pct, 40%")).toEqual(["40%", "40%", "40%", "40%"]);
    expect(extractNumbers("12 months, 12-month, 12mo, 6 yrs, 6 years, 24hrs, 2 quarters")).toEqual(["12month", "12month", "12month", "6year", "6year", "24hour", "2quarter"]);
    expect(sameNumbers("raised $2 million in 6 months", "raised $2M in 6mo")).toBe(true);
    expect(sameNumbers("raised $2 million", "raised $2 billion")).toBe(false);
    expect(sameNumbers("in 6 months", "in 6 years")).toBe(false);
  });

  it("leaves codes that only contain a digit to the word checks", () => {
    expect(extractNumbers("B2B SaaS, Q3 results, H1 plan, GA4, web3, v2.0, 2 B2B products")).toEqual(["2"]);
  });

  it("finds numbers written as words and codes that carry a digit", () => {
    expect(numberWords("Grew the team from three to twelve and doubled revenue to two million")).toEqual(["three", "twelve", "double", "two", "million"]);
    expect(numberWords("One of the largest launches, with hundreds of customers and a dozen partners")).toEqual(["hundred", "dozen"]);
    expect(digitCodes("B2B SaaS in Q3 and H1, on GA4, 2.4M users, 18%")).toEqual(["b2b", "q3", "h1", "ga4"]);
  });
  it("compares numeric tokens as multisets", () => {
    expect(sameNumbers("cut cost by 30% in 2 quarters", "Reduced cost 30% over 2 quarters")).toBe(true);
    expect(sameNumbers("cut cost by 30%", "cut cost by 35%")).toBe(false);
    expect(sameNumbers("grew 3x", "grew 3x and added 10 seats")).toBe(false);
  });
  it("measures token coverage against a source", () => {
    expect(tokenCoverage("Led checkout redesign", "I led the checkout redesign project")).toBe(1);
    expect(tokenCoverage("Invented quantum blockchain", "I led checkout")).toBe(0);
  });
});

// FB4 (2026-11-24): a real CV was rejected because the comparison kept punctuation glued to words. Made-up lines with
// the same patterns; the wording check must find a word whatever punctuation sits around it, and nothing more.
describe("tokenCoverage: punctuation around a word does not hide it", () => {
  it("finds words the CV puts in quotation marks, curly or straight", () => {
    const source = "\u201cTop Performer\u201d in annual reviews for two years running.";
    expect(tokenCoverage("Top Performer in annual reviews for two years running", source)).toBe(1);
    expect(tokenCoverage('"Top Performer" in annual reviews', 'Named "Top Performer" in annual reviews')).toBe(1);
    expect(tokenCoverage("Top Performer in annual reviews", "Named 'Top Performer' in annual reviews")).toBe(1);
  });

  it("finds the last word of a sentence with or without its full stop", () => {
    const source = "Rated above target in FY\u201922 & FY\u201923. Led the launch of Atlas.";
    expect(tokenCoverage("Rated above target in FY'22 & FY'23", source)).toBe(1);
    expect(tokenCoverage("Led the launch of Atlas", source)).toBe(1);
    expect(tokenCoverage("Rated above target in FY'22 & FY'23.", "Rated above target in FY'22 & FY'23")).toBe(1);
  });

  it("keeps a full stop or an apostrophe that sits inside a word", () => {
    expect(tokenCoverage("Lifted trial conversion to 2.7%", "Lifted trial conversion to 27%")).toBeLessThan(1);
    expect(tokenCoverage("Rated above target in FY'24", "Rated above target in FY'22 & FY'23.")).toBeLessThan(1);
    expect(tokenCoverage("Ran growth for examplesoft.io", "Ran growth for Examplesoft.io, Pune")).toBe(1);
  });

  it("finds a word that a PDF layout glued to a number, in either order", () => {
    expect(tokenCoverage("Founding Engineer", "Mar 2015 - Dec 2016Founding Engineer | Examplesoft, Pune")).toBe(1);
    expect(tokenCoverage("Founding Engineer", "Founding Engineer2015 - 2016 | Examplesoft, Pune")).toBe(1);
  });

  it("does not split short codes that carry a digit", () => {
    // "FY24" in the parse must be in the CV as "FY24": "FY" and "24" somewhere else are not enough.
    expect(tokenCoverage("FY24 plan", "The plan for FY 24")).toBe(0.5);
    expect(tokenCoverage("FY24 plan", "The FY24 plan")).toBe(1);
  });

  it("finds a word the CV breaks over two lines with a hyphen", () => {
    expect(tokenCoverage("Owned stakeholder management", "Owned stake-\nholder management across teams")).toBe(1);
  });

  it("still counts a word that is not in the CV as missing", () => {
    expect(tokenCoverage("Won a national award for innovation", "\u201cTop Performer\u201d in annual reviews.")).toBe(0);
    // top, performer and reviews are there; "global" is not ("in" is too short to count).
    expect(tokenCoverage("Top Performer in global reviews", "\u201cTop Performer\u201d in annual reviews.")).toBe(0.75);
  });
});
