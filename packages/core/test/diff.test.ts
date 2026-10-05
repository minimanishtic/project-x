import { describe, expect, it } from "vitest";
import { changedWords, wordDiff } from "../src/diff";

describe("wordDiff", () => {
  it("marks kept, removed and added words", () => {
    const d = wordDiff("cut signup to two steps", "cut signup to one short step");
    const words = (op: string) => d.filter((o) => o.op === op).flatMap((o) => o.text.split(/\s+/).filter(Boolean));
    expect(words("-")).toEqual(["two", "steps"]);
    expect(words("+")).toEqual(["one", "short", "step"]);
    expect(d.map((o) => (o.op === "-" ? "" : o.text)).join("")).toBe("cut signup to one short step");
    expect(changedWords(d)).toBe(5);
  });
  it("is empty of changes for identical text", () => {
    expect(wordDiff("same text", "same text")).toEqual([{ op: "=", text: "same text" }]);
  });
});
