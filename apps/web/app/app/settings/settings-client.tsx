"use client";

import { useEffect, useState } from "react";
import { ErrorText, usePost } from "@/components/client";

const REASONS = [
  ["found_a_job", "I found a job"],
  ["too_expensive", "Too expensive"],
  ["not_enough_replies", "Not enough replies"],
  ["quality", "Drafts were not good enough"],
  ["pausing_search", "Pausing my search"],
  ["other", "Other"],
] as const;

/** provider: who bills this user (D122). razorpay: cancel at period end here; manual: concierge access set by our team. */
export function BillingButtons({ provider, status, cancelAtPeriodEnd }: { provider: string | null; status: string | null; cancelAtPeriodEnd: boolean }) {
  const { post, busy, error } = usePost();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState<string>("");
  const [note, setNote] = useState("");
  if (provider === "manual") return <p className="text-sm text-neutral-600">Your access was set up by our team. Reply to any of our emails to change it.</p>;
  // D125: a failed renewal (past_due, unpaid) or a paused subscription can be cancelled too, so Razorpay stops retrying the card.
  const retrying = provider === "razorpay" && (status === "past_due" || status === "unpaid" || status === "paused");
  if (provider !== "razorpay" || (status !== "active" && !retrying)) return <p className="text-sm text-neutral-600">No active subscription.</p>;
  if (cancelAtPeriodEnd) return <p className="text-sm text-neutral-600">Cancelled. You keep access until the end of this period, then you will not be charged again.</p>;
  return (
    <div className="space-y-3">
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
              if (await post("/api/billing/cancel-reason", { reason, note: note || undefined })) await post("/api/billing/cancel");
            }}
            className="rounded bg-red-700 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            {retrying ? "Cancel now" : "Cancel at the end of this period"}
          </button>
        </div>
      )}
      <ErrorText error={error} />
    </div>
  );
}

export function DataControls() {
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  async function exportData() {
    setMsg(null);
    const res = await fetch("/api/export");
    if (!res.ok) return setMsg(((await res.json()) as { error?: string }).error ?? "Export failed.");
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `project-x-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }
  async function deleteAccount() {
    setBusy(true);
    const res = await fetch("/api/account", { method: "DELETE" });
    const data = (await res.json()) as { error?: string; message?: string };
    setBusy(false);
    if (!res.ok) return setMsg(data.error ?? "Deletion failed.");
    window.location.href = "/?deleted=1";
  }
  return (
    <div className="space-y-3 text-sm">
      <button onClick={exportData} className="rounded border border-neutral-300 px-3 py-1.5">Download my data (JSON)</button>
      <div className="space-y-2 rounded border border-red-200 p-3">
        <p>Delete my account. Your search stops now and all your data is deleted within 7 days. This cannot be undone.</p>
        <input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder='Type "delete" to confirm' className="w-full rounded border border-neutral-300 px-2 py-1" />
        <button disabled={confirm !== "delete" || busy} onClick={deleteAccount} className="rounded bg-red-700 px-3 py-1.5 text-white disabled:opacity-50">
          Delete my account
        </button>
      </div>
      {msg && (
        <p role="alert" className="text-red-700">
          {msg} {msg.includes("sign in again") && <a className="underline" href="/login?next=/app/settings">Sign in again</a>}
        </p>
      )}
    </div>
  );
}

export function GmailDisconnect() {
  const { post, busy, error } = usePost();
  return (
    <div>
      <button disabled={busy} onClick={() => void post("/api/gmail/disconnect")} className="rounded border border-neutral-300 px-3 py-1.5 text-sm">
        Disconnect Gmail
      </button>
      <ErrorText error={error} />
    </div>
  );
}

/** Saves the browser's time zone once, so the send window has a fallback when a company's HQ is unknown. */
export function TimezoneCapture({ saved }: { saved: string | null }) {
  const [tz] = useState(() => (typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : null));
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!tz || tz === saved || done) return;
    setDone(true);
    void fetch("/api/profile/timezone", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ timezone: tz }) });
  }, [tz, saved, done]);
  return <p className="mt-2 text-xs text-neutral-500">Your time zone: {saved ?? tz ?? "unknown"}</p>;
}
