"use client";

import { useActionState, useState } from "react";
import { saveNewPassword, type LoginState } from "@/app/login/actions";
import { FormError, PasswordField, SlowNote, useSlow } from "@/app/login/password-form";
import { Button } from "@/components/ui/button";

export function NewPasswordForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(saveNewPassword, { status: "idle" });
  const [password, setPassword] = useState("");
  const slow = useSlow(pending);
  return (
    <form action={action} className="mt-8 space-y-4">
      <PasswordField value={password} onChange={setPassword} isNew />
      {state.status === "error" && <FormError message={state.message} />}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Saving..." : "Save password"}
      </Button>
      {slow && <SlowNote />}
    </form>
  );
}
