"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sendPasswordReset, type LoginState } from "../actions";
import { FormError, FormSent, SlowNote, useSlow } from "../password-form";

export function ForgotForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendPasswordReset, { status: "idle" });
  const [email, setEmail] = useState("");
  const slow = useSlow(pending);

  if (state.status === "sent") {
    return (
      <div className="mt-8">
        <FormSent>
          <p>{state.message}</p>
          <p className="mt-2">The link works once and expires after an hour. It can take a minute to arrive.</p>
        </FormSent>
      </div>
    );
  }

  return (
    <form action={action} className="mt-8 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10" />
      </div>
      {state.status === "error" && <FormError message={state.message} />}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Sending..." : "Email me a link"}
      </Button>
      {slow && <SlowNote />}
    </form>
  );
}
