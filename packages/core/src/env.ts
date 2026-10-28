import { z } from "zod";

// Validated environment for web and workers (BUILD_PLAN 0.3).
// Local and preview: vendor keys are optional; adapters fall back to fixtures and report NEEDS-KEY.
// Staging and production: every key is required, so a misconfigured deploy fails at boot, not mid-campaign.
// Every deployed env (preview, staging, production) needs FIXTURE_MODE=off and real app and Supabase URLs (D137).

const appEnv = z.enum(["local", "preview", "staging", "production"]);
const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== "" ? v : undefined));
const usd = z.coerce.number().positive();
const bool = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");
const csv = z
  .string()
  .optional()
  .transform((v) =>
    (v ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );

export const VENDOR_KEYS = [
  "SUPABASE_SECRET_KEY",
  "TRIGGER_SECRET_KEY",
  "ANTHROPIC_API_KEY",
  "APIFY_TOKEN",
  "APOLLO_API_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_PRICE_ID_MONTHLY",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
  "RAZORPAY_PLAN_ID",
  "RESEND_API_KEY",
  "LANGFUSE_PUBLIC_KEY",
  "LANGFUSE_SECRET_KEY",
  "SENTRY_DSN",
  "GOOGLE_OAUTH_CLIENT_ID",
  "GOOGLE_OAUTH_CLIENT_SECRET",
] as const;
export type VendorKey = (typeof VENDOR_KEYS)[number];

export const serverEnvSchema = z.object({
  APP_ENV: appEnv.default("local"),
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),

  NEXT_PUBLIC_SUPABASE_URL: z.url().default("http://127.0.0.1:54321"),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optional,
  SUPABASE_SECRET_KEY: optional,
  SUPABASE_DB_URL: z.string().default("postgresql://postgres:postgres@127.0.0.1:54322/postgres"),

  TRIGGER_PROJECT_REF: optional,
  TRIGGER_SECRET_KEY: optional,

  ANTHROPIC_API_KEY: optional,
  DEV_MAX_LLM_USD: usd.default(5),
  CAMPAIGN_BUDGET_USD: usd.default(30),

  APIFY_TOKEN: optional,
  APIFY_WEBHOOK_SECRET: optional,
  // SEC EDGAR fair access: a User-Agent naming the requester with a contact address (research filings, D192).
  SEC_USER_AGENT: optional,
  APOLLO_API_KEY: optional,
  APOLLO_WEBHOOK_SECRET: optional,

  GOOGLE_OAUTH_CLIENT_ID: optional,
  GOOGLE_OAUTH_CLIENT_SECRET: optional,
  GOOGLE_OAUTH_REDIRECT_URI: optional,
  /** True while the Google OAuth app is in "Testing" status: refresh tokens expire after 7 days (Q18). */
  GOOGLE_OAUTH_APP_TESTING: bool.default(true),
  // D167: v1 never sends outreach (D133). Connect Gmail stays hidden until this is true.
  GMAIL_SEND_ENABLED: bool.default(false),

  RESEND_API_KEY: optional,
  NOTIFY_FROM_EMAIL: optional,
  EMAIL_ALLOWLIST: csv,

  STRIPE_SECRET_KEY: optional,
  STRIPE_WEBHOOK_SECRET: optional,
  STRIPE_PRICE_ID_MONTHLY: optional,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: optional,

  // Razorpay billing (D98, D122). Test mode outside production: key ids start with rzp_test_.
  RAZORPAY_KEY_ID: optional,
  RAZORPAY_KEY_SECRET: optional,
  RAZORPAY_WEBHOOK_SECRET: optional,
  // Plan id printed by `pnpm billing:create-plan` (not a secret).
  RAZORPAY_PLAN_ID: optional,
  // Local only: keep verified webhook bodies in fixtures/razorpay/.captured/ (gitignored) to make fixtures from.
  RAZORPAY_CAPTURE_WEBHOOKS: bool,

  LANGFUSE_PUBLIC_KEY: optional,
  LANGFUSE_SECRET_KEY: optional,
  LANGFUSE_BASE_URL: optional,
  SENTRY_DSN: optional,
  NEXT_PUBLIC_SENTRY_DSN: optional,
  N8N_ALERT_WEBHOOK_URL: optional,

  FIXTURE_MODE: z.enum(["record", "replay", "off"]).default("replay"),
  // Not read by code: the profiles.concierge column default decides (false since D144).
  CONCIERGE_DEFAULT: bool.default(false),
  GLOBAL_SEND_PAUSE: bool,
});
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export const DEPLOYED_REQUIRED = [
  // Google OAuth is Phase 4 and optional until then; Stripe is replaced by Razorpay and stays unused (D98, D122).
  ...VENDOR_KEYS.filter((k) => !k.startsWith("GOOGLE_OAUTH") && !k.startsWith("STRIPE_")),
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "TRIGGER_PROJECT_REF",
  "NOTIFY_FROM_EMAIL",
  "LANGFUSE_BASE_URL",
] as const;

/** Have localhost defaults for local dev, so they must be set explicitly on any deploy. */
export const DEPLOYED_URLS = ["NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_SUPABASE_URL"] as const;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "[::1]"]);

export class EnvError extends Error {}

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new EnvError(`Invalid environment: ${issues}`);
  }
  const env = result.data;
  if (env.APP_ENV === "local") return env;
  // Checked against the raw source: the schema default would hide an unset URL.
  const missing: string[] = DEPLOYED_URLS.filter((k) => (source[k] ?? "").trim() === "");
  if (env.APP_ENV === "staging" || env.APP_ENV === "production") {
    missing.push(...DEPLOYED_REQUIRED.filter((k) => !env[k]));
  }
  if (missing.length > 0) {
    throw new EnvError(`Missing required variables for ${env.APP_ENV}: ${missing.join(", ")}`);
  }
  for (const k of DEPLOYED_URLS) {
    if (LOCAL_HOSTS.has(new URL(env[k]).hostname)) throw new EnvError(`${k} points at localhost in ${env.APP_ENV}`);
  }
  if (env.FIXTURE_MODE !== "off") {
    throw new EnvError(`FIXTURE_MODE must be "off" in ${env.APP_ENV}`);
  }
  return env;
}

let cached: ServerEnv | undefined;
/** Server-side env, parsed once. Never import this from client components. */
export function serverEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}

/** Test helper: clear the cached env. */
export function resetEnvCache(): void {
  cached = undefined;
}

/** Thrown by adapters when a live call is needed but its key is not configured. */
export class NeedsKeyError extends Error {
  constructor(public readonly key: VendorKey | string) {
    super(`NEEDS-KEY: ${key} is not set. Add it to .env.local, or run with FIXTURE_MODE=replay.`);
  }
}

export interface EnvVarStatus {
  name: string;
  set: boolean;
  /** Required when APP_ENV is staging or production (the URLs also in preview). */
  requiredDeployed: boolean;
  /** Present but rejected by the schema (wrong format). */
  invalid: boolean;
  /** Not set, but the schema supplies a default (fine for local). */
  hasDefault: boolean;
}

/**
 * Names only, never values (`pnpm env:check`). A variable is SET when it is present and not blank.
 * Invalid = the schema rejects its value; the reason is not reported because a message could echo the value.
 */
export function envStatus(source: Record<string, string | undefined>): EnvVarStatus[] {
  const parsed = serverEnvSchema.safeParse(source);
  const invalid = new Set(parsed.success ? [] : parsed.error.issues.map((i) => String(i.path[0])));
  const required = new Set<string>([...DEPLOYED_REQUIRED, ...DEPLOYED_URLS]);
  return Object.keys(serverEnvSchema.shape).map((name) => ({
    name,
    set: (source[name] ?? "").trim() !== "",
    requiredDeployed: required.has(name),
    invalid: invalid.has(name),
    hasDefault: serverEnvSchema.shape[name as keyof typeof serverEnvSchema.shape].safeParse(undefined).data !== undefined,
  }));
}
