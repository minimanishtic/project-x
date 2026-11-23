"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Google sign-in through Supabase Auth (D239). Shown only when NEXT_PUBLIC_GOOGLE_SIGNIN=true. */
export function GoogleButton({ next }: { next: string }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        onClick={async () => {
          const { error: e } = await createClient().auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
          });
          if (e) setError("Google sign-in is not available right now. Use your email and password.");
        }}
        className="w-full rounded border border-neutral-300 px-4 py-2"
      >
        Continue with Google
      </button>
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}
