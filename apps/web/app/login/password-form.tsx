"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { PASSWORD_MIN } from "@app/schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInWithPassword, signUpWithPassword, type LoginState } from "./actions";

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
    <p role="status" className="text-sm text-muted-foreground">
      This is taking longer than it should. Reload the page and try again.
    </p>
  );
}

/** What the form says when an attempt is refused. */
export function FormError({ message }: { message?: string }) {
  return (
    <p role="alert" className="rounded-lg border border-failed-border bg-failed px-3 py-2 text-sm text-failed-foreground">
      {message}
    </p>
  );
}

/** What the form says when an email is on its way. */
export function FormSent({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="rounded-xl border border-done-border bg-done p-4 text-sm leading-relaxed text-done-foreground">
      {children}
    </div>
  );
}

/** A password box with a button that shows what was typed, so one box is enough when choosing a password. */
export function PasswordField({ value, onChange, isNew }: { value: string; onChange: (v: string) => void; isNew: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <Label htmlFor="password">Password</Label>
        <button type="button" onClick={() => setShown(!shown)} aria-pressed={shown} aria-controls="password" className="text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground">
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      <Input
        id="password"
        name="password"
        type={shown ? "text" : "password"}
        required
        minLength={isNew ? PASSWORD_MIN : undefined}
        autoComplete={isNew ? "new-password" : "current-password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={isNew ? "password-rule" : undefined}
        className="h-10"
      />
      {isNew && (
        <p id="password-rule" className="text-xs text-muted-foreground">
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
      <FormSent>
        <p>{state.message}</p>
        <p className="mt-2">
          <Link className="font-medium underline underline-offset-2" href={`/login?next=${encodeURIComponent(next)}`}>
            Go to sign in
          </Link>
        </p>
      </FormSent>
    );
  }

  if (state.status === "confirm" && state.typed && state.suggested) {
    return (
      <div className="space-y-3">
        <p role="alert" className="rounded-xl border border-needs-border bg-needs p-4 text-sm leading-relaxed text-needs-foreground">
          You typed <span className="font-medium">{state.typed}</span>. {state.message} No account has been made yet.
        </p>
        {[state.suggested, state.typed].map((address, i) => (
          <form action={action} key={address}>
            <input type="hidden" name="next" value={next} />
            <input type="hidden" name="email" value={address} />
            <input type="hidden" name="password" value={password} />
            <input type="hidden" name="confirmed" value="1" />
            <Button type="submit" size="lg" variant={i === 0 ? "default" : "outline"} disabled={pending} className="h-auto min-h-11 w-full py-2 whitespace-normal [overflow-wrap:anywhere]">
              {i === 0 ? `Yes, use ${address}` : `No, use ${address}`}
            </Button>
          </form>
        ))}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10" />
      </div>
      <PasswordField value={password} onChange={setPassword} isNew={signUp} />
      {state.status === "error" && <FormError message={state.message} />}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {signUp ? (pending ? "Creating your account..." : "Create account") : pending ? "Signing in..." : "Sign in"}
      </Button>
      {slow && <SlowNote />}
      {!signUp && (
        <p className="text-sm">
          <Link className="link" href="/login/forgot">
            Forgot password?
          </Link>
        </p>
      )}
    </form>
  );
}
