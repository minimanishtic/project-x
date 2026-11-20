"use client";

import { useActionState, useEffect, useState } from "react";
import { sendMagicLink, type LoginState } from "./actions";

const BUTTON = "w-full rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-60";
const BUTTON_PLAIN = "w-full rounded border border-neutral-300 px-4 py-2 disabled:opacity-60";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendMagicLink, { status: "idle" });
  // The server gives up after 15 seconds; if nothing has come back well after that, say so instead of waiting silently.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setSlow(true), 25_000);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [pending]);

  if (state.status === "sent") {
    return (
      <div role="status" className="rounded border border-green-200 bg-green-50 p-4 text-green-900">
        <p>{state.message}</p>
        <p className="mt-2 text-sm">
          Wrong address? <a className="underline" href={`/login?next=${encodeURIComponent(next)}`}>Use a different one</a>.
        </p>
      </div>
    );
  }

  if (state.status === "confirm" && state.typed && state.suggested) {
    return (
      <div className="space-y-3">
        <p role="alert" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          You typed <span className="font-medium">{state.typed}</span>. {state.message} Nothing has been sent yet.
        </p>
        <form action={action}>
          <input type="hidden" name="next" value={next} />
          <input type="hidden" name="email" value={state.suggested} />
          <input type="hidden" name="confirmed" value="1" />
          <button type="submit" disabled={pending} className={BUTTON}>
            {pending ? "Sending..." : `Yes, send it to ${state.suggested}`}
          </button>
        </form>
        <form action={action}>
          <input type="hidden" name="next" value={next} />
          <input type="hidden" name="email" value={state.typed} />
          <input type="hidden" name="confirmed" value="1" />
          <button type="submit" disabled={pending} className={BUTTON_PLAIN}>
            No, send it to {state.typed}
          </button>
        </form>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className="mt-1 block w-full rounded border border-neutral-300 px-3 py-2"
        />
      </label>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={BUTTON}>
        {pending ? "Sending..." : "Email me a sign-in link"}
      </button>
      {pending && slow && (
        <p role="status" className="text-sm text-neutral-700">
          This is taking longer than it should. Reload the page and try again.
        </p>
      )}
    </form>
  );
}
