import { describe, expect, it } from "vitest";
import { errorReference } from "../lib/error-reference";

describe("errorReference: one line a user can read back to us from an error page", () => {
  it("gives the kind of error, its first words and the page", () => {
    const e = Object.assign(new Error("Failed to execute 'removeChild' on 'Node'"), { name: "NotFoundError" });
    expect(errorReference(e, "/login")).toBe("NotFoundError: Failed to execute 'removeChild' on 'Node' (on /login)");
  });

  it("adds the server's reference number when there is one", () => {
    const e = Object.assign(new Error("An error occurred in the Server Components render."), { digest: "1587930032" });
    expect(errorReference(e, "/app")).toBe("Error: An error occurred in the Server Components render. (ref 1587930032, on /app)");
  });

  it("keeps it to one short line", () => {
    const line = errorReference(new Error(`first line\n  second   line ${"x".repeat(400)}`), "/login");
    expect(line).not.toMatch(/\n/);
    expect(line.startsWith("Error: first line second line xxx")).toBe(true);
    expect(line).toContain("... (on /login)");
    expect(line.length).toBeLessThanOrEqual(200);
  });

  it("never shows an email address", () => {
    const line = errorReference(new Error("could not send to pat.lee+jobs@example.com today"), "/login");
    expect(line).toBe("Error: could not send to (address removed) today (on /login)");
  });

  it("still says something when the error carries nothing", () => {
    expect(errorReference(null, "/onboarding")).toBe("Error (on /onboarding)");
    expect(errorReference({ name: "", message: "" }, "")).toBe("Error");
  });
});
