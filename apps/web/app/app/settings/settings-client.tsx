"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { ErrorText, usePost } from "@/components/client";
import { CHOICE, HINT } from "@/components/form-styles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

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
  if (provider === "manual") return <p className="text-sm text-muted-foreground">Your access was set up by our team. Reply to any of our emails to change it.</p>;
  // D125: a failed renewal (past_due, unpaid) or a paused subscription can be cancelled too, so Razorpay stops retrying the card.
  const retrying = provider === "razorpay" && (status === "past_due" || status === "unpaid" || status === "paused");
  if (provider !== "razorpay" || (status !== "active" && !retrying)) return <p className="text-sm text-muted-foreground">No active subscription.</p>;
  if (cancelAtPeriodEnd) return <p className="text-sm text-muted-foreground">Cancelled. You keep access until the end of this period, then you will not be charged again.</p>;
  return (
    <div className="space-y-3">
      {!cancelling ? (
        <Button variant="destructive" size="sm" onClick={() => setCancelling(true)}>Cancel subscription</Button>
      ) : (
        <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-4">
          <p className="text-sm font-medium">Before you go, why are you cancelling?</p>
          <div className="space-y-2">
            {REASONS.map(([v, l]) => (
              <label key={v} className={CHOICE}><input type="radio" name="reason" checked={reason === v} onChange={() => setReason(v)} /> <span>{l}</span></label>
            ))}
          </div>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything else (optional)" rows={2} />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              disabled={!reason || busy}
              onClick={async () => {
                if (await post("/api/billing/cancel-reason", { reason, note: note || undefined })) await post("/api/billing/cancel");
              }}
            >
              {retrying ? "Cancel now" : "Cancel at the end of this period"}
            </Button>
            <Button variant="ghost" onClick={() => setCancelling(false)}>Keep my subscription</Button>
          </div>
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
    <div className="space-y-4 text-sm">
      <Button variant="outline" onClick={exportData}><Download aria-hidden />Download my data (JSON)</Button>
      <div className="space-y-3 rounded-lg border border-failed-border bg-failed/40 p-4">
        <p className="leading-relaxed">Delete my account. Your search stops now and all your data is deleted within 7 days. This cannot be undone.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder='Type "delete" to confirm' aria-label='Type "delete" to confirm' className="max-w-xs" />
          <Button variant="danger" disabled={confirm !== "delete" || busy} onClick={deleteAccount}>
            Delete my account
          </Button>
        </div>
      </div>
      {msg && (
        <p role="alert" className="font-medium text-destructive">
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
      <Button variant="outline" size="sm" disabled={busy} onClick={() => void post("/api/gmail/disconnect")}>
        Disconnect Gmail
      </Button>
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
  return <p className={`mt-3 ${HINT}`}>Your time zone: {saved ?? tz ?? "unknown"}</p>;
}
