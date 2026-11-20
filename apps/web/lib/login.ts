// Sign-in decisions, kept free of Next.js and Supabase so they can be tested: a typo check on the email's domain,
// plain error messages, and the rule that nothing is sent until the address is settled.
// Found on staging, 2026-11-20: a link was requested for "...@gmai.com", which used up the hour's email allowance;
// every failure showed the same "try again in a minute"; and one request left the form on "Sending..." for good.
import { SignInEmail } from "@app/schemas";

export interface LoginState {
  status: "idle" | "sent" | "error" | "confirm";
  message?: string;
  /** status "confirm": what the user typed and the address we think they meant. Nothing has been sent. */
  typed?: string;
  suggested?: string;
}

/** What the sign-in service answered. Only the code and status are used; a message is never shown to the user. */
export interface SendResult {
  error: { code?: string; status?: number } | null;
}

/** The sign-in request must never leave the form waiting: after this long the user is told to try again. */
export const SEND_TIMEOUT_MS = 15_000;

/** Mail providers people mistype. A domain one slip away from one of these gets a "did you mean" question. */
const PROVIDERS = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "protonmail.com"];
/** Real domains that sit one slip away from a provider; never "corrected". */
const REAL_LOOKALIKES = new Set(["ymail.com", "mail.com", "email.com", "gmx.com", "me.com", "live.com", "msn.com", "aol.com"]);

/** Edit distance where one insertion, deletion, substitution or swap of two neighbouring letters counts as 1. */
function slips(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[a.length]![b.length]!;
}

/**
 * The address the user probably meant, when the domain is one slip away from a common mail provider; null otherwise.
 * It is only ever offered as a question: the user can still send to what they typed.
 */
export function emailTypoSuggestion(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at <= 0 || at === email.length - 1) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1).trim().toLowerCase();
  if (PROVIDERS.includes(domain) || REAL_LOOKALIKES.has(domain)) return null;
  const provider = PROVIDERS.find((p) => slips(domain, p) === 1);
  return provider ? `${local}@${provider}` : null;
}

/**
 * What to tell the user when the link was not sent. Error codes are Supabase Auth's
 * (https://supabase.com/docs/guides/auth/rate-limits, https://supabase.com/docs/guides/auth/debugging/error-codes):
 * over_email_send_rate_limit is the project's hourly email allowance; over_request_rate_limit is per client.
 */
export function loginErrorMessage(error: { code?: string; status?: number } | "timeout" | null): string {
  if (error === "timeout") return "This is taking too long. Check your connection and try again.";
  if (error?.code === "over_email_send_rate_limit") {
    return "Too many sign-in emails were requested in the last hour. If you already have a link, use it. Otherwise wait about an hour and try once.";
  }
  if (error?.code === "over_request_rate_limit" || error?.status === 429) return "Too many attempts. Wait a few minutes and try again.";
  return "We could not send the link. Try again in a minute.";
}

/**
 * Decides what happens when the sign-in form is submitted. `send` is the only side effect and is called at most once,
 * with exactly the address the user settled on. `log` gets the kind of failure and the service's code, never the address.
 */
export async function requestSignInLink(
  input: { email: string; confirmed?: boolean },
  send: (email: string) => Promise<SendResult>,
  opts: { timeoutMs?: number; log?: (kind: "not_sent" | "timeout" | "threw", detail?: Record<string, unknown>) => void } = {},
): Promise<LoginState> {
  const parsed = SignInEmail.safeParse(input.email);
  if (!parsed.success) return { status: "error", message: "Enter a valid email address." };
  const email = parsed.data;

  if (!input.confirmed) {
    const suggested = emailTypoSuggestion(email);
    if (suggested) return { status: "confirm", typed: email, suggested, message: `Did you mean ${suggested}?` };
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      send(email),
      new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), opts.timeoutMs ?? SEND_TIMEOUT_MS);
      }),
    ]);
    if (result === "timeout") {
      opts.log?.("timeout");
      return { status: "error", message: loginErrorMessage("timeout") };
    }
    if (result.error) {
      opts.log?.("not_sent", { code: result.error.code, status: result.error.status });
      return { status: "error", message: loginErrorMessage(result.error) };
    }
  } catch (e) {
    opts.log?.("threw", { name: e instanceof Error ? e.name : "unknown" });
    return { status: "error", message: loginErrorMessage(null) };
  } finally {
    clearTimeout(timer);
  }
  return { status: "sent", message: `Check ${email} for a sign-in link.` };
}
