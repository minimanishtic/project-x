import { describe, expect, it } from "vitest";
import { setupSteps } from "../lib/onboarding";

const base = { paid: true, cvStatus: "none", hasCv: false, hasPrefs: false };

describe("setupSteps: which setup step is open (FB4, D245)", () => {
  it("before payment only the subscription step is open", () => {
    const s = setupSteps({ ...base, paid: false });
    expect([s.cv.state, s.preferences.state, s.start.state]).toEqual(["locked", "locked", "locked"]);
  });

  it("after payment the CV step asks for a file and the rest waits for it", () => {
    const s = setupSteps(base);
    expect(s.cv).toEqual({ state: "current", view: "upload" });
    expect(s.preferences).toEqual({ state: "locked", locked: "After you upload your CV." });
    expect(s.start.state).toBe("locked");
  });

  it("opens preferences as soon as the file is uploaded, while the CV is still being read", () => {
    const s = setupSteps({ ...base, cvStatus: "parsing" });
    expect(s.cv).toEqual({ state: "current", view: "reading" });
    expect(s.preferences.state).toBe("current");
    expect(s.start).toEqual({ state: "locked", locked: "After you save your preferences." });
  });

  it("with preferences saved, only Start waits for the reading and says so", () => {
    const s = setupSteps({ ...base, cvStatus: "parsing", hasPrefs: true });
    expect(s.preferences.state).toBe("done");
    expect(s.start).toEqual({ state: "locked", locked: "When we have finished reading your CV." });
  });

  it("opens Start once the CV is read and preferences are saved", () => {
    const s = setupSteps({ ...base, cvStatus: "parsed", hasCv: true, hasPrefs: true });
    expect(s.cv).toEqual({ state: "done", view: "read" });
    expect(s.start.state).toBe("current");
  });

  it("a CV read before preferences leaves preferences as the open step", () => {
    const s = setupSteps({ ...base, cvStatus: "parsed", hasCv: true });
    expect([s.cv.state, s.preferences.state, s.start.state]).toEqual(["done", "current", "locked"]);
    expect(s.start.locked).toBe("After you save your preferences.");
  });

  it("a failed reading keeps preferences open and Start waiting for a CV", () => {
    const s = setupSteps({ ...base, cvStatus: "failed", hasPrefs: true });
    expect(s.cv).toEqual({ state: "current", view: "failed" });
    expect(s.preferences.state).toBe("done");
    expect(s.start).toEqual({ state: "locked", locked: "After we have read your CV." });
  });

  it("while a replacement file is being read, Start waits even though an older CV exists", () => {
    const s = setupSteps({ ...base, cvStatus: "parsing", hasCv: true, hasPrefs: true });
    expect(s.cv.view).toBe("reading");
    expect(s.start).toEqual({ state: "locked", locked: "When we have finished reading your CV." });
  });
});
