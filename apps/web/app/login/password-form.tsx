"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { PASSWORD_MIN } from "@app/schemas";
import { signInWithPassword, signUpWithPassword, type LoginState } from "./actions";

const BUTTON = "w-full rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-60";
const BUTTON_PLAIN = "w-full rounded border border-neutral-300 px-4 py-2 disabled:opacity-60";
const INPUT = "mt-1 block w-full rounded border border-neutral-300 px-3 py-2";

/** The server gives up after 15 seconds; if nothing has come back well after that, say so instead of waiting silently. */
export function useSlow(pending: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setSlow(true), 25_000);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [pending]);
  return pending && slow;
}

export function SlowNote() {
  return (
    <p role="status" className="text-sm text-neutral-700">
      This is taking longer than it should. Reload the page and try again.
    </p>
  );
}

/** A password box with a button that shows what was typed, so one box is enough when choosing a password. */
export function PasswordField({ value, onChange, isNew }: { value: string; onChange: (v: string) => void; isNew: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor="password" className="text-sm font-medium">
          Password
        </label>
        <button type="button" onClick={() => setShown(!shown)} aria-pressed={shown} aria-controls="password" className="text-sm underline">
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      <input
        id="password"
        name="password"
        type={shown ? "text" : "password"}
        required
        minLength={isNew ? PASSWORD_MIN : undefined}
        autoComplete={isNew ? "new-password" : "current-password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={isNew ? "password-rule" : undefined}
        className={INPUT}
      />
      {isNew && (
        <p id="password-rule" className="mt-1 text-xs text-neutral-600">
          At least {PASSWORD_MIN} characters.
        </p>
      )}
    </div>
  );
}

/**
 * Email and password, for signing in or for a new account. The fields are kept in the page's own state, so a refused
 * attempt leaves what was typed in place, and the "did you mean" question can pass the password on without asking again.
 */
export function PasswordForm({ mode, next }: { mode: "sign_in" | "sign_up"; next: string }) {
  const signUp = mode === "sign_up";
  const [state, action, pending] = useActionState<LoginState, FormData>(signUp ? signUpWithPassword : signInWithPassword, { status: "idle" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const slow = useSlow(pending);

  if (state.status === "sent") {
    return (
      <div role="status" className="rounded border border-green-200 bg-green-50 p-4 text-green-900">
        <p>{state.message}</p>
        <p className="mt-2 text-sm">
          <Link className="underline" href={`/login?next=${encodeURIComponent(next)}`}>
            Go to sign in
          </Link>
        </p>
      </div>
    );
  }

  if (state.status === "confirm" && state.typed && state.suggested) {
    return (
      <div className="space-y-3">
        <p role="alert" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          You typed <span className="font-medium">{state.typed}</span>. {state.message} No account has been made yet.
        </p>
        {[state.suggested, state.typed].map((address, i) => (
          <form action={action} key={address}>
            <input type="hidden" name="next" value={next} />
            <input type="hidden" name="email" value={address} />
            <input type="hidden" name="password" value={password} />
            <input type="hidden" name="confirmed" value="1" />
            <button type="submit" disabled={pending} className={i === 0 ? BUTTON : BUTTON_PLAIN}>
              {i === 0 ? `Yes, use ${address}` : `No, use ${address}`}
            </button>
          </form>
        ))}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <input name="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />
      </label>
      <PasswordField value={password} onChange={setPassword} isNew={signUp} />
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={BUTTON}>
        {signUp ? (pending ? "Creating your account..." : "Create account") : pending ? "Signing in..." : "Sign in"}
      </button>
      {slow && <SlowNote />}
      {!signUp && (
        <p className="text-sm">
          <Link className="underline" href="/login/forgot">
            Forgot password?
          </Link>
        </p>
      )}
    </form>
  );
}
