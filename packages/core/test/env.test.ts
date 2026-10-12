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
      "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "RAZORPAY_PLAN_ID", "RESEND_API_KEY",
      "LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY", "SENTRY_DSN", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "TRIGGER_PROJECT_REF", "NOTIFY_FROM_EMAIL", "LANGFUSE_BASE_URL",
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
    // D122: Razorpay replaces Stripe; Stripe stays in the schema, unused and not required.
    expect(by.STRIPE_SECRET_KEY).toMatchObject({ set: false, requiredDeployed: false });
    expect(JSON.stringify(rows)).not.toContain(secret);
  });

  it("lists the Razorpay keys as required when deployed and never prints their values", async () => {
    const { envStatus } = await import("../src/env");
    const values = { RAZORPAY_KEY_ID: "rzp_test_never_print", RAZORPAY_KEY_SECRET: "secret_never_print", RAZORPAY_WEBHOOK_SECRET: "whsec_never_print" };
    const rows = envStatus(values);
    const by = Object.fromEntries(rows.map((r) => [r.name, r]));
    for (const k of ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"]) expect(by[k]).toMatchObject({ set: true, requiredDeployed: true });
    expect(by.RAZORPAY_PLAN_ID).toMatchObject({ set: false, requiredDeployed: true });
    for (const v of Object.values(values)) expect(JSON.stringify(rows)).not.toContain(v);
  });
});
