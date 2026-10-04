// ported from gods-i:observability/redaction.py
// Redaction for logs, Sentry events and ops alerts (SPEC 15, D30).
// Changes from the original: also scrubs email addresses and phone numbers (SPEC 15: logs redact emails and
// phone numbers), and a failing redaction drops the event instead of sending it unscrubbed.

const REDACTED = "<REDACTED>";

const SECRET_ENV_VARS = [
  "SUPABASE_SECRET_KEY",
  "SUPABASE_DB_URL",
  "TRIGGER_SECRET_KEY",
  "ANTHROPIC_API_KEY",
  "APIFY_TOKEN",
  "APIFY_WEBHOOK_SECRET",
  "APOLLO_API_KEY",
  "APOLLO_WEBHOOK_SECRET",
  "GOOGLE_OAUTH_CLIENT_SECRET",
  "RESEND_API_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "LANGFUSE_SECRET_KEY",
  "SENTRY_DSN",
  "N8N_ALERT_WEBHOOK_URL",
];

const URI_CREDENTIAL_RE = /([a-zA-Z][a-zA-Z0-9+\-.]*:\/\/)([^:@/\s]+):([^@/\s]+)@/g;
const KEYWORD_RE = /(['"]?(?:password|passwd|pwd|secret|api[_-]?key|token|authorization)['"]?\s*[:=]\s*['"]?)([^'"\s,;}]+)/gi;
const BEARER_RE = /\b(Bearer\s+)[A-Za-z0-9._~+/=-]+/g;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// International or local phone numbers with at least 9 digits, allowing spaces, dots, dashes and brackets.
const PHONE_RE = /(?<![\w.])\+?\(?\d[\d\s().-]{7,}\d(?![\w.])/g;

function collectSecretValues(env: Record<string, string | undefined>): string[] {
  const out = new Set<string>();
  for (const name of SECRET_ENV_VARS) {
    const v = env[name];
    if (!v || v.length < 8) continue; // short placeholders would redact ordinary words
    out.add(v);
    if (v.includes("://")) {
      try {
        const pw = new URL(v).password;
        if (pw) out.add(decodeURIComponent(pw));
      } catch {
        /* not a URL */
      }
    }
  }
  return [...out].sort((a, b) => b.length - a.length);
}

let secretValues = collectSecretValues(process.env);

/** Re-read secrets from the environment (tests, or after env changes). */
export function reloadSecretValues(env: Record<string, string | undefined> = process.env): void {
  secretValues = collectSecretValues(env);
}

export function redactString(s: string): string {
  let out = s;
  for (const secret of secretValues) {
    if (out.includes(secret)) out = out.split(secret).join(REDACTED);
  }
  return out
    .replace(URI_CREDENTIAL_RE, `$1${REDACTED}:${REDACTED}@`)
    .replace(BEARER_RE, `$1${REDACTED}`)
    .replace(KEYWORD_RE, `$1${REDACTED}`)
    .replace(EMAIL_RE, "<EMAIL>")
    .replace(PHONE_RE, (m) => (m.replace(/\D/g, "").length >= 9 ? "<PHONE>" : m));
}

/** Recursively redacts strings in any JSON-like value. */
export function redact<T>(value: T, seen = new WeakSet<object>()): T {
  if (typeof value === "string") return redactString(value) as T;
  if (value && typeof value === "object") {
    if (seen.has(value as object)) return value;
    seen.add(value as object);
    if (Array.isArray(value)) return value.map((v) => redact(v, seen)) as T;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = redact(v, seen);
    return out as T;
  }
  return value;
}

/** Sentry `beforeSend` hook. Returns null (drop) if redaction fails. */
export function redactEvent<T>(event: T): T | null {
  try {
    return redact(event);
  } catch {
    return null;
  }
}
