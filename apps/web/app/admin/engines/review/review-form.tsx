"use client";

import { useActionState, useState } from "react";
import type { ActionResult } from "../../actions";

// One item's verdict (D149). The buttons set the status; the note is required for "Needs change".
export function ReviewForm({
  action,
  fn,
  itemKey,
  note,
}: {
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>;
  fn: string;
  itemKey: string;
  note: string;
}) {
  const [state, run, pending] = useActionState(action, { ok: true, message: "" });
  const [status, setStatus] = useState("approved");
  const btn = "rounded px-3 py-1.5 text-sm disabled:opacity-50";
  return (
    <form action={run} className="space-y-2">
      <input type="hidden" name="function" value={fn} />
      <input type="hidden" name="key" value={itemKey} />
      <input type="hidden" name="status" value={status} />
      <textarea name="note" defaultValue={note} rows={2} placeholder="Note (required for Needs change)" className="w-full rounded border border-neutral-300 p-2 text-sm" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} onClick={() => setStatus("approved")} className={`${btn} bg-green-700 text-white`}>Approve</button>
        <button type="submit" disabled={pending} onClick={() => setStatus("needs_change")} className={`${btn} bg-amber-600 text-white`}>Needs change</button>
        <button type="submit" disabled={pending} onClick={() => setStatus("open")} className={`${btn} border border-neutral-300`}>Reopen</button>
        {pending && <span className="text-sm text-neutral-600">Saving...</span>}
        {!pending && state.message && <span className={`text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}>{state.message}</span>}
      </div>
    </form>
  );
}
