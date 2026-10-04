import { beforeEach, describe, expect, it } from "vitest";
import { redact, redactEvent, redactString, reloadSecretValues } from "../src/redaction";

describe("redaction", () => {
  beforeEach(() =>
    reloadSecretValues({
      ANTHROPIC_API_KEY: "sk-ant-test-1234567890",
      SUPABASE_DB_URL: "postgresql://postgres:hunter2pass@db.example.com:5432/postgres",
      APIFY_TOKEN: "short", // below 8 chars: ignored
    }),
  );

  it("scrubs known secret values and their URL passwords", () => {
    expect(redactString("key=sk-ant-test-1234567890 used")).not.toContain("sk-ant-test");
    expect(redactString("failed with password hunter2pass")).not.toContain("hunter2pass");
  });

  it("scrubs URI credentials, keyword secrets and bearer tokens", () => {
    expect(redactString("postgres://u:p4ss@h/db")).toBe("postgres://<REDACTED>:<REDACTED>@h/db");
    expect(redactString(`{"api_key": "abc123xyz"}`)).not.toContain("abc123xyz");
    expect(redactString("token=abcdef123")).toBe("token=<REDACTED>");
    expect(redactString("Authorization: Bearer eyJhbGciOi.x.y")).not.toContain("eyJhbGciOi");
  });

  it("scrubs emails and phone numbers but keeps ordinary numbers", () => {
    expect(redactString("contact jane.doe@acme.com now")).toBe("contact <EMAIL> now");
    expect(redactString("call +91 98765 43210 today")).toBe("call <PHONE> today");
    expect(redactString("call (415) 555-0134")).toBe("call <PHONE>");
    expect(redactString("raised $25M in 2026, 120 people")).toBe("raised $25M in 2026, 120 people");
    expect(redactString("does not touch 'short'")).toContain("short");
  });

  it("walks nested objects and arrays", () => {
    const out = redact({ a: ["x@y.io", { b: "token=zzzzzzzz" }], n: 3 });
    expect(out).toEqual({ a: ["<EMAIL>", { b: "token=<REDACTED>" }], n: 3 });
  });

  it("returns a redacted copy for Sentry events", () => {
    expect(redactEvent({ message: "x@y.io" })).toEqual({ message: "<EMAIL>" });
  });
});
