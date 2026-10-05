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
