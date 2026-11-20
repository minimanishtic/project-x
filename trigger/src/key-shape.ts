// What a secret on the worker looks like, without showing it (diagnostics). Reports the length, whether it has the
// vendor's public prefix, and the usual paste mistakes. Never returns any character of the value past that prefix.
const KNOWN_PREFIXES: [prefix: string, what: string][] = [
  ["sk-ant-", "an Anthropic key"],
  ["apify_api_", "an Apify token"],
  ["tr_", "a Trigger.dev key"],
  ["re_", "a Resend key"],
  ["sb_secret_", "a Supabase secret key"],
  ["rzp_", "a Razorpay key"],
];

export function describeKey(value: string | undefined, expectedPrefix: string): { ok: boolean; detail: string } {
  if (!value) return { ok: false, detail: "empty" };
  const n = `${value.length} characters`;
  if (/\s/.test(value)) return { ok: false, detail: `${n}, has spaces or line breaks around or inside it` };
  if (/^["']|["']$/.test(value)) return { ok: false, detail: `${n}, is wrapped in quotes` };
  if (!value.startsWith(expectedPrefix)) {
    const other = KNOWN_PREFIXES.find(([p]) => value.startsWith(p))?.[1];
    return { ok: false, detail: `${n}, does not start with ${expectedPrefix}${other ? `; it looks like ${other}` : ""}` };
  }
  return { ok: true, detail: `${n}, starts with ${expectedPrefix}` };
}
