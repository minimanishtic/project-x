// Sign-in decisions, kept free of Next.js and Supabase so they can be tested: plain error messages, a typo check on
// the email's domain before an account is made, and the rule that no request is left waiting.
// Sign-in is Google, or email and password, with no link and no code (Manish, 2026-11-23, D239). The only email left
// is the one that sets a new password.
// Found on staging, 2026-11-20: an address typed as "...@gmai.com" used up the hour's email allowance; every failure
// showed the same "try again in a minute"; and one request left the form on "Sending..." for good.
import { NewPassword, PASSWORD_MAX, PASSWORD_MIN, SignInEmail } from "@app/schemas";

export interface LoginState {
  /** "done": signed in, the caller moves on. "sent": an email is on its way. "confirm": a question, nothing done yet. */
  status: "idle" | "done" | "sent" | "error" | "confirm";
  message?: string;
  /** status "confirm": what the user typed and the address we think they meant. No account has been made. */
  typed?: string;
  suggested?: string;
}

/** What the sign-in service answered. Only the code and status are used; a message is never shown to the user. */
export interface AuthResult {
  error: { code?: string; status?: number } | null;
  /** Sign-up only: false when the service made the account but wants the address confirmed before signing in. */
  signedIn?: boolean;
}

/** Which step failed; picks the fallback message. */
export type LoginStep = "sign_in" | "sign_up" | "reset" | "new_password";

type Log = (kind: "refused" | "timeout" | "threw", detail?: Record<string, unknown>) => void;
interface Opts {
  timeoutMs?: number;
  /** Gets the kind of failure and the service's code. Never the address, never the password. */
  log?: Log;
}

/** A request to the sign-in service must never leave the form waiting: after this long the user is told to try again. */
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
 * It is only ever offered as a question: the user can still use what they typed.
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

const FALLBACK: Record<LoginStep, string> = {
  sign_in: "We could not sign you in. Try again in a minute.",
  sign_up: "We could not create your account. Try again in a minute.",
  reset: "We could not send the email. Try again in a minute.",
  new_password: "We could not save your password. Try again in a minute.",
};

const TOO_SHORT = `Use at least ${PASSWORD_MIN} characters for your password.`;
const TOO_LONG = `Use at most ${PASSWORD_MAX} characters for your password.`;

/**
 * What to tell the user when a sign-in step failed. Error codes are Supabase Auth's
 * (https://supabase.com/docs/guides/auth/debugging/error-codes, https://supabase.com/docs/guides/auth/rate-limits,
 * read 2026-11-23). A wrong email and a wrong password get the same words, so the page does not say which was wrong.
 */
export function loginErrorMessage(error: { code?: string; status?: number } | "timeout" | null, step: LoginStep): string {
  if (error === "timeout") return "This is taking too long. Check your connection and try again.";
  switch (error?.code) {
    case "invalid_credentials":
      return 'That email and password do not match. Check both, or use "Forgot password?" to set a new one.';
    case "user_already_exists":
    case "email_exists":
      return "This email already has an account. Sign in instead.";
    case "weak_password":
      return TOO_SHORT;
    case "same_password":
      return "Choose a password you have not used on this account.";
    case "email_not_confirmed":
      return "Confirm your email first. Open the link we sent to your inbox, then sign in.";
    case "email_address_invalid":
      return "That email address is not accepted. Use a different one.";
    case "signup_disabled":
      return "New accounts are not open right now.";
    case "reauthentication_needed":
      return 'For this change you need to have signed in recently. Sign out, then use "Forgot password?" on the sign-in page.';
    case "session_not_found":
      return "That link has run out. Ask for a new link and try again.";
    case "over_email_send_rate_limit":
      return "Too many emails were requested in the last hour. If you already have a link, use it. Otherwise wait about an hour and try once.";
    case "over_request_rate_limit":
      return "Too many attempts. Wait a few minutes and try again.";
  }
  if (error?.status === 429) return "Too many attempts. Wait a few minutes and try again.";
  return FALLBACK[step];
}

/** Runs the one call to the sign-in service with a time limit; a failure of any kind comes back as a message. */
async function attempt(step: LoginStep, call: () => Promise<AuthResult>, opts: Opts): Promise<{ ok: true; result: AuthResult } | { ok: false; message: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      call(),
      new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), opts.timeoutMs ?? SEND_TIMEOUT_MS);
      }),
    ]);
    if (result === "timeout") {
      opts.log?.("timeout");
      return { ok: false, message: loginErrorMessage("timeout", step) };
    }
    if (result.error) {
      opts.log?.("refused", { code: result.error.code, status: result.error.status });
      return { ok: false, message: loginErrorMessage(result.error, step) };
    }
    return { ok: true, result };
  } catch (e) {
    opts.log?.("threw", { name: e instanceof Error ? e.name : "unknown" });
    return { ok: false, message: loginErrorMessage(null, step) };
  } finally {
    clearTimeout(timer);
  }
}

function newPasswordProblem(password: string): string | null {
  if (NewPassword.safeParse(password).success) return null;
  return password.length > PASSWORD_MAX ? TOO_LONG : TOO_SHORT;
}

/** Signs in with an email and a password. The password is passed on exactly as typed. */
export async function passwordSignIn(
  input: { email: string; password: string },
  signIn: (email: string, password: string) => Promise<AuthResult>,
  opts: Opts = {},
): Promise<LoginState> {
  const email = SignInEmail.safeParse(input.email);
  if (!email.success) return { status: "error", message: "Enter a valid email address." };
  if (!input.password) return { status: "error", message: "Enter your password." };
  const r = await attempt("sign_in", () => signIn(email.data, input.password), opts);
  return r.ok ? { status: "done" } : { status: "error", message: r.message };
}

/**
 * Makes a new account. `signUp` is the only side effect and is called at most once, with exactly the address the user
 * settled on. With no confirmation email (D239) the service signs the new user in at once; if it is set to confirm
 * addresses first, the user is told to check the inbox.
 */
export async function passwordSignUp(
  input: { email: string; password: string; confirmed?: boolean },
  signUp: (email: string, password: string) => Promise<AuthResult>,
  opts: Opts = {},
): Promise<LoginState> {
  const parsed = SignInEmail.safeParse(input.email);
  if (!parsed.success) return { status: "error", message: "Enter a valid email address." };
  const email = parsed.data;
  const problem = newPasswordProblem(input.password);
  if (problem) return { status: "error", message: problem };

  if (!input.confirmed) {
    const suggested = emailTypoSuggestion(email);
    if (suggested) return { status: "confirm", typed: email, suggested, message: `Did you mean ${suggested}?` };
  }

  const r = await attempt("sign_up", () => signUp(email, input.password), opts);
  if (!r.ok) return { status: "error", message: r.message };
  if (r.result.signedIn === false) {
    return { status: "sent", message: `Check ${email} for a link to confirm your address. If you already have an account, sign in instead.` };
  }
  return { status: "done" };
}

/** Asks for the email that sets a new password. The answer is the same whether or not the address has an account. */
export async function requestPasswordReset(
  input: { email: string },
  send: (email: string) => Promise<AuthResult>,
  opts: Opts = {},
): Promise<LoginState> {
  const parsed = SignInEmail.safeParse(input.email);
  if (!parsed.success) return { status: "error", message: "Enter a valid email address." };
  const email = parsed.data;
  const r = await attempt("reset", () => send(email), opts);
  if (!r.ok) return { status: "error", message: r.message };
  return { status: "sent", message: `If ${email} has an account, an email with a link to set a new password is on its way.` };
}

/** Saves the password chosen after the reset link. */
export async function setNewPassword(
  input: { password: string },
  update: (password: string) => Promise<AuthResult>,
  opts: Opts = {},
): Promise<LoginState> {
  const problem = newPasswordProblem(input.password);
  if (problem) return { status: "error", message: problem };
  const r = await attempt("new_password", () => update(input.password), opts);
  return r.ok ? { status: "done" } : { status: "error", message: r.message };
}
