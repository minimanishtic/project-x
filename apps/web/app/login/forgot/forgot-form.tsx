"use client";

import { useActionState, useState } from "react";
import { sendPasswordReset, type LoginState } from "../actions";
import { SlowNote, useSlow } from "../password-form";

export function ForgotForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendPasswordReset, { status: "idle" });
  const [email, setEmail] = useState("");
  const slow = useSlow(pending);

  if (state.status === "sent") {
    return (
      <div role="status" className="mt-8 rounded border border-green-200 bg-green-50 p-4 text-green-900">
        <p>{state.message}</p>
        <p className="mt-2 text-sm">The link works once and expires after an hour. It can take a minute to arrive.</p>
      </div>
    );
  }

  return (
    <form action={action} className="mt-8 space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 block w-full rounded border border-neutral-300 px-3 py-2"
        />
      </label>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className="w-full rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-60">
        {pending ? "Sending..." : "Email me a link"}
      </button>
      {slow && <SlowNote />}
    </form>
  );
}
