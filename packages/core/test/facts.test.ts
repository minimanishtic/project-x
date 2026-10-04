import { describe, expect, it } from "vitest";
import { extractNumbers, sameNumbers, tokenCoverage } from "../src/facts";

describe("facts", () => {
  it("extracts numbers with units, normalised", () => {
    expect(extractNumbers("lifted conversion by 18% across 2.4M users in 12 months, 1,200 seats")).toEqual([
      "18%",
      "2.4m",
      "12months",
      "1200seats",
    ]);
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
