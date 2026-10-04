import { describe, expect, it } from "vitest";
import { isProtectedPath, safeNextPath } from "../lib/routes";

describe("isProtectedPath", () => {
  it("protects app, admin and onboarding", () => {
    for (const p of ["/app", "/app/shortlist", "/admin", "/admin/users", "/onboarding/1"]) expect(isProtectedPath(p)).toBe(true);
  });
  it("leaves public pages open", () => {
    for (const p of ["/", "/pricing", "/terms", "/privacy", "/login", "/auth/callback", "/application"]) {
      expect(isProtectedPath(p)).toBe(false);
    }
  });
});

describe("safeNextPath", () => {
  it("keeps same-site paths with query", () => {
    expect(safeNextPath("/app/shortlist?x=1")).toBe("/app/shortlist?x=1");
  });
  it("rejects open redirects", () => {
    for (const bad of ["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)", "", null, undefined]) {
      expect(safeNextPath(bad)).toBe("/app");
    }
  });
});
