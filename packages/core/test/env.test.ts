import { describe, expect, it } from "vitest";
import { DEPLOYED_REQUIRED, EnvError, parseServerEnv } from "../src/env";

describe("parseServerEnv", () => {
  it("accepts an empty local env with defaults", () => {
    const env = parseServerEnv({});
    expect(env.APP_ENV).toBe("local");
    expect(env.FIXTURE_MODE).toBe("replay");
    expect(env.DEV_MAX_LLM_USD).toBe(5);
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.CONCIERGE_DEFAULT).toBe(false);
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
    full.NEXT_PUBLIC_SUPABASE_URL = "https://abc.supabase.co";
    full.NEXT_PUBLIC_APP_URL = "https://app.example.com";
    expect(() => parseServerEnv(full)).toThrow(/FIXTURE_MODE/);
    expect(() => parseServerEnv({ ...full, FIXTURE_MODE: "off" })).not.toThrow();
  });

  // C1 (D137): every deployed env (preview, staging, production) needs real URLs and FIXTURE_MODE=off.
  const urls = { NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co", NEXT_PUBLIC_APP_URL: "https://app.example.com" };

  it("refuses a deployed preview unless FIXTURE_MODE is off", () => {
    expect(() => parseServerEnv({ APP_ENV: "preview", ...urls })).toThrow(/FIXTURE_MODE must be "off" in preview/);
    expect(() => parseServerEnv({ APP_ENV: "preview", ...urls, FIXTURE_MODE: "replay" })).toThrow(/FIXTURE_MODE/);
    expect(() => parseServerEnv({ APP_ENV: "preview", ...urls, FIXTURE_MODE: "record" })).toThrow(/FIXTURE_MODE/);
    expect(parseServerEnv({ APP_ENV: "preview", ...urls, FIXTURE_MODE: "off" }).APP_ENV).toBe("preview");
  });

  it("refuses a deployed env whose app or Supabase URL is unset, so it never falls back to localhost", () => {
    expect(() => parseServerEnv({ APP_ENV: "preview", FIXTURE_MODE: "off" })).toThrow(
      /NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_SUPABASE_URL/,
    );
    expect(() =>
      parseServerEnv({ APP_ENV: "preview", FIXTURE_MODE: "off", NEXT_PUBLIC_APP_URL: urls.NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_SUPABASE_URL: " " }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("refuses a deployed env whose URL points at localhost", () => {
    expect(() =>
      parseServerEnv({ APP_ENV: "preview", FIXTURE_MODE: "off", ...urls, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL points at localhost/);
    expect(() =>
      parseServerEnv({ APP_ENV: "preview", FIXTURE_MODE: "off", ...urls, NEXT_PUBLIC_APP_URL: "http://localhost:3000" }),
    ).toThrow(/NEXT_PUBLIC_APP_URL points at localhost/);
  });

  it("requires the URLs in staging and production too", () => {
    const full: Record<string, string> = { APP_ENV: "staging", FIXTURE_MODE: "off" };
    for (const k of DEPLOYED_REQUIRED) full[k] = "x";
    expect(() => parseServerEnv(full)).toThrow(/NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_SUPABASE_URL/);
    expect(() => parseServerEnv({ ...full, ...urls })).not.toThrow();
  });

  it("keeps local defaults for the URLs", () => {
    const env = parseServerEnv({});
    expect(env.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("http://127.0.0.1:54321");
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
    // C1: the two URLs have local defaults but are required when deployed.
    expect(by.NEXT_PUBLIC_SUPABASE_URL).toMatchObject({ requiredDeployed: true, hasDefault: true });
    expect(by.NEXT_PUBLIC_APP_URL).toMatchObject({ requiredDeployed: true });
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
