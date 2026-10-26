// Lists which settings a staging deploy needs and where each would come from. Prints names only, never values.
//   node scripts/staging-env-plan.mjs
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const load = (f) => (existsSync(f) ? parseEnv(readFileSync(f, "utf8")) : {});
const staging = load(".env.staging.local");
const local = load(".env.local");

// packages/core/src/env.ts: DEPLOYED_REQUIRED and DEPLOYED_URLS for APP_ENV=staging, plus EMAIL_ALLOWLIST (the outside-production email rail).
const required = [
  "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY",
  "TRIGGER_PROJECT_REF", "TRIGGER_SECRET_KEY",
  "ANTHROPIC_API_KEY", "APIFY_TOKEN", "APOLLO_API_KEY",
  "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "RAZORPAY_PLAN_ID",
  "RESEND_API_KEY", "NOTIFY_FROM_EMAIL", "EMAIL_ALLOWLIST",
  "LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY", "LANGFUSE_BASE_URL",
  "SENTRY_DSN",
];
// Must come from staging, never from the local file (local Supabase, local Trigger.dev dev key, local webhook secret).
const stagingOnly = new Set(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "TRIGGER_SECRET_KEY", "RAZORPAY_WEBHOOK_SECRET"]);
const set = (o, k) => typeof o[k] === "string" && o[k].trim() !== "";
// Only the fixed prefix that names the key's environment, never a character of the secret itself.
const hint = (k, v) => {
  const m = k === "TRIGGER_SECRET_KEY" ? v.match(/^tr_(dev|stg|prod|preview)_/) : k === "RAZORPAY_KEY_ID" ? v.match(/^rzp_(test|live)_/) : null;
  return m ? ` (${m[0]}...)` : "";
};

for (const k of required) {
  let where;
  if (set(staging, k)) where = "staging file" + hint(k, staging[k]);
  else if (!stagingOnly.has(k) && set(local, k)) where = "local file" + hint(k, local[k]);
  else where = stagingOnly.has(k) && set(local, k) ? "MISSING (local value exists but must not be reused)" : "MISSING";
  console.log(`${k.padEnd(38)} ${where}`);
}
