import { describe, expect, it } from "vitest";
import { briefUrl, isBriefToken, newBriefToken } from "../src";

describe("brief link (D158)", () => {
  it("makes unguessable, URL-safe tokens of 32 characters", () => {
    const a = newBriefToken();
    expect(isBriefToken(a)).toBe(true);
    expect(new Set(Array.from({ length: 200 }, newBriefToken)).size).toBe(200);
  });
  it("rejects anything else and builds the URL", () => {
    for (const t of ["", "short", "a".repeat(33), "a".repeat(31) + "/", "../../etc/passwd" + "a".repeat(16)]) expect(isBriefToken(t)).toBe(false);
    expect(briefUrl("https://app.test/", "A".repeat(32))).toBe(`https://app.test/b/${"A".repeat(32)}`);
  });
});
