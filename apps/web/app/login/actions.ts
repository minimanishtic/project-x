"use server";

import { redirect } from "next/navigation";
import { serverEnv } from "@app/core/env";
import { passwordSignIn, passwordSignUp, requestPasswordReset, setNewPassword, type AuthResult, type LoginState } from "@/lib/login";
import { safeNextPath } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export type { LoginState };

// Sign-in is Google, or email and password (D239, which replaces the email link of D22 and D235). The decisions
// (messages, the typo question, the time limit) are in lib/login.ts; these functions only talk to Supabase Auth.
// Each one redirects only after the decision is made: redirect() works by throwing, so it stays outside any try.

/** Shows in the Vercel function log. Kind, code and status only: never the address, never the password. */
const log = (step: string) => (kind: string, detail?: Record<string, unknown>) => console.error(`login: ${step} ${kind}`, detail ?? {});
const failure = (error: { code?: string; status?: number } | null): AuthResult["error"] => (error ? { code: error.code, status: error.status } : null);
/** Where an email's link lands: our own callback, which then moves on to `next`. */
const callback = (next: string) => `${serverEnv().NEXT_PUBLIC_APP_URL}/auth/callback?next=${encodeURIComponent(next)}`;

export async function signInWithPassword(_prev: LoginState, form: FormData): Promise<LoginState> {
  const next = safeNextPath(form.get("next")?.toString());
  const state = await passwordSignIn(
    { email: String(form.get("email") ?? ""), password: String(form.get("password") ?? "") },
    async (email, password) => {
      const supabase = await createClient();
      // https://supabase.com/docs/reference/javascript/auth-signinwithpassword
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return { error: failure(error) };
    },
    { log: log("sign-in") },
  );
  if (state.status === "done") redirect(next);
  return state;
}

export async function signUpWithPassword(_prev: LoginState, form: FormData): Promise<LoginState> {
  const next = safeNextPath(form.get("next")?.toString());
  const state = await passwordSignUp(
    { email: String(form.get("email") ?? ""), password: String(form.get("password") ?? ""), confirmed: form.get("confirmed") === "1" },
    async (email, password) => {
      const supabase = await createClient();
      // https://supabase.com/docs/reference/javascript/auth-signup
      // With "Confirm email" off in the project, the answer carries a session and the user is signed in at once.
      // With it on, there is no session and Supabase emails a confirmation link, which lands on our callback.
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: callback(next) } });
      return { error: failure(error), signedIn: !!data.session };
    },
    { log: log("sign-up") },
  );
  if (state.status === "done") redirect(next);
  return state;
}

export async function sendPasswordReset(_prev: LoginState, form: FormData): Promise<LoginState> {
  return requestPasswordReset(
    { email: String(form.get("email") ?? "") },
    async (email) => {
      const supabase = await createClient();
      // https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callback("/auth/new-password") });
      return { error: failure(error) };
    },
    { log: log("password reset") },
  );
}

export async function saveNewPassword(_prev: LoginState, form: FormData): Promise<LoginState> {
  const state = await setNewPassword(
    { password: String(form.get("password") ?? "") },
    async (password) => {
      const supabase = await createClient();
      // https://supabase.com/docs/reference/javascript/auth-updateuser
      const { error } = await supabase.auth.updateUser({ password });
      return { error: failure(error) };
    },
    { log: log("new password") },
  );
  if (state.status === "done") redirect("/app");
  return state;
}

/**
 * Ends the session in this browser only and returns to the sign-in page. Supabase's default scope is "global",
 * which signs the user out on every device: https://supabase.com/docs/reference/javascript/auth-signout
 */
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) console.error("login: sign-out failed", { code: error.code, status: error.status });
  redirect("/login");
}
