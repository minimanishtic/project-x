"use client";

import { useActionState, useState } from "react";
import { saveNewPassword, type LoginState } from "@/app/login/actions";
import { PasswordField, SlowNote, useSlow } from "@/app/login/password-form";

export function NewPasswordForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(saveNewPassword, { status: "idle" });
  const [password, setPassword] = useState("");
  const slow = useSlow(pending);
  return (
    <form action={action} className="mt-8 space-y-4">
      <PasswordField value={password} onChange={setPassword} isNew />
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className="w-full rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-60">
        {pending ? "Saving..." : "Save password"}
      </button>
      {slow && <SlowNote />}
    </form>
  );
}
