"use server";

import { z } from "zod";
import { serverEnv } from "@app/core/env";
import { safeNextPath } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export interface LoginState {
  status: "idle" | "sent" | "error";
  message?: string;
}

const Input = z.object({ email: z.email(), next: z.string().optional() });

// Phase 0 auth is email magic link only (D22).
export async function sendMagicLink(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = Input.safeParse({ email: form.get("email"), next: form.get("next") ?? undefined });
  if (!parsed.success) return { status: "error", message: "Enter a valid email address." };

  const next = safeNextPath(parsed.data.next);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${serverEnv().NEXT_PUBLIC_APP_URL}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { status: "error", message: "We could not send the link. Try again in a minute." };
  return { status: "sent", message: `Check ${parsed.data.email} for a sign-in link.` };
}
