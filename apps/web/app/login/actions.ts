"use server";

import { redirect } from "next/navigation";
import { serverEnv } from "@app/core/env";
import { requestSignInLink, type LoginState } from "@/lib/login";
import { safeNextPath } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export type { LoginState };

// Phase 0 auth is email magic link only (D22). The decisions (typo question, messages, timeout) are in lib/login.ts.
export async function sendMagicLink(_prev: LoginState, form: FormData): Promise<LoginState> {
  const next = safeNextPath(form.get("next")?.toString());
  return requestSignInLink(
    { email: String(form.get("email") ?? ""), confirmed: form.get("confirmed") === "1" },
    async (email) => {
      const supabase = await createClient();
      // https://supabase.com/docs/reference/javascript/auth-signinwithotp
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: true,
          emailRedirectTo: `${serverEnv().NEXT_PUBLIC_APP_URL}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      return { error: error ? { code: error.code, status: error.status } : null };
    },
    // Shows in the Vercel function log. Kind, code and status only: never the address.
    { log: (kind, detail) => console.error(`login: sign-in link ${kind}`, detail ?? {}) },
  );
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
