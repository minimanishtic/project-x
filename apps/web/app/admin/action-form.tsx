"use client";

import { useActionState, type ReactNode } from "react";
import type { ActionResult } from "./actions";

export function ActionForm({
  action,
  children,
  submit,
  hidden,
}: {
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>;
  children?: ReactNode;
  submit: string;
  hidden?: Record<string, string>;
}) {
  const [state, run, pending] = useActionState(action, { ok: true, message: "" });
  return (
    <form action={run} className="space-y-2">
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-50">
          {pending ? "Working..." : submit}
        </button>
        {state.message && <span className={`text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}>{state.message}</span>}
      </div>
    </form>
  );
}
