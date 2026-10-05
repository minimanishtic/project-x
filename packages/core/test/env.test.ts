import { describe, expect, it } from "vitest";
import { EnvError, parseServerEnv } from "../src/env";

describe("parseServerEnv", () => {
  it("accepts an empty local env with defaults", () => {
    const env = parseServerEnv({});
    expect(env.APP_ENV).toBe("local");
    expect(env.FIXTURE_MODE).toBe("replay");
    expect(env.DEV_MAX_LLM_USD).toBe(5);
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.CONCIERGE_DEFAULT).toBe(true);
  });

  it("treats blank strings as unset", () => {
    expect(parseServerEnv({ ANTHROPIC_API_KEY: "  " }).ANTHROPIC_API_KEY).toBeUndefined();
  });

  it("parses the allowlist as lowercase list", () => {
    expect(parseServerEnv({ EMAIL_ALLOWLIST: "A@x.com, b@y.com ," }).EMAIL_ALLOWLIST).toEqual([
      "a@x.com",
      "b@y.com",
    ]);
  });

  it("fails fast in staging when keys are missing", () => {
    expect(() => parseServerEnv({ APP_ENV: "staging", FIXTURE_MODE: "off" })).toThrow(EnvError);
  });

  it("refuses fixture mode in production", () => {
    const full: Record<string, string> = { APP_ENV: "production", FIXTURE_MODE: "replay" };
    for (const k of [
      "SUPABASE_SECRET_KEY", "TRIGGER_SECRET_KEY", "ANTHROPIC_API_KEY", "APIFY_TOKEN", "APOLLO_API_KEY",
      "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PRICE_ID_MONTHLY", "RESEND_API_KEY",
      "LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY", "SENTRY_DSN", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "TRIGGER_PROJECT_REF", "NOTIFY_FROM_EMAIL", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "LANGFUSE_BASE_URL",
    ]) full[k] = "x";
    expect(() => parseServerEnv(full)).toThrow(/FIXTURE_MODE/);
    expect(() => parseServerEnv({ ...full, FIXTURE_MODE: "off" })).not.toThrow();
  });

  it("rejects a non-numeric budget", () => {
    expect(() => parseServerEnv({ DEV_MAX_LLM_USD: "lots" })).toThrow(EnvError);
  });
});

describe("envStatus (pnpm env:check)", () => {
  it("reports names as set, missing or invalid and never includes a value", async () => {
    const { envStatus } = await import("../src/env");
    const secret = "sk-ant-should-never-print-123";
    const rows = envStatus({ ANTHROPIC_API_KEY: secret, NEXT_PUBLIC_APP_URL: "not a url", RESEND_API_KEY: "  " });
    const by = Object.fromEntries(rows.map((r) => [r.name, r]));
    expect(by.ANTHROPIC_API_KEY).toMatchObject({ set: true, invalid: false, requiredDeployed: true });
    expect(by.NEXT_PUBLIC_APP_URL).toMatchObject({ set: true, invalid: true });
    expect(by.RESEND_API_KEY).toMatchObject({ set: false });
    expect(by.STRIPE_SECRET_KEY).toMatchObject({ set: false, requiredDeployed: true });
    expect(JSON.stringify(rows)).not.toContain(secret);
  });
});
