"use client";

import { useState } from "react";
import { ErrorText, usePost } from "@/components/client";

const REASONS = [
  ["found_a_job", "I found a job"],
  ["too_expensive", "Too expensive"],
  ["not_enough_replies", "Not enough replies"],
  ["quality", "Drafts were not good enough"],
  ["pausing_search", "Pausing my search"],
  ["other", "Other"],
] as const;

export function BillingButtons({ hasCustomer }: { hasCustomer: boolean }) {
  const { post, busy, error } = usePost();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState<string>("");
  const [note, setNote] = useState("");
  if (!hasCustomer) return <p className="text-sm text-neutral-600">No billing account yet.</p>;
  return (
    <div className="space-y-3">
      <button disabled={busy} onClick={() => void post("/api/billing/portal")} className="rounded border border-neutral-300 px-3 py-1.5 text-sm">
        Manage billing
      </button>
      {!cancelling ? (
        <button onClick={() => setCancelling(true)} className="ml-3 text-sm text-red-700 underline">Cancel subscription</button>
      ) : (
        <div className="space-y-2 rounded border border-neutral-200 p-3">
          <p className="text-sm font-medium">Before you go, why are you cancelling?</p>
          {REASONS.map(([v, l]) => (
            <label key={v} className="block text-sm"><input type="radio" name="reason" checked={reason === v} onChange={() => setReason(v)} /> {l}</label>
          ))}
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything else (optional)" rows={2} className="w-full rounded border border-neutral-300 p-2 text-sm" />
          <button
            disabled={!reason || busy}
            onClick={async () => {
              if (await post("/api/billing/cancel-reason", { reason, note: note || undefined })) await post("/api/billing/portal");
            }}
            className="rounded bg-red-700 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            Continue to cancel
          </button>
        </div>
      )}
      <ErrorText error={error} />
    </div>
  );
}
