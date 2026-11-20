import Link from "next/link";
import { PRODUCT_NAME } from "@app/core/config";
import { serverEnv } from "@app/core/env";
import { Card, PageTitle } from "@/components/ui";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { BillingButtons, DataControls, GmailDisconnect, TimezoneCapture } from "./settings-client";
import { found, must } from "@app/integrations/db";

export const dynamic = "force-dynamic";

const GMAIL_NOTICE: Record<string, string> = {
  connected: "Gmail is connected. Approved emails will send from your mailbox during the recipient's working hours.",
  cancelled: "Gmail was not connected. You can still copy and send emails yourself.",
  failed: "We could not connect Gmail. Try again.",
  taken: "This Gmail account is already connected to another account.",
  unavailable: "Sending from Gmail is not available yet. Copy and send emails yourself for now.",
};

export default async function Settings({ searchParams }: { searchParams: Promise<{ gmail?: string }> }) {
  const notice = GMAIL_NOTICE[(await searchParams).gmail ?? ""];
  const gmailOn = serverEnv().GMAIL_SEND_ENABLED; // D167
  const user = await requireUser("/app/settings");
  const db = adminDb();
  const mailbox = must(await db.from("mailboxes").select("email, status, connected_at, last_error").eq("user_id", user.id).maybeSingle(), "mailboxes read");
  const profile = found(await db.from("profiles").select("timezone").eq("user_id", user.id).single(), "profiles read");
  const sub = must(await db.from("subscriptions").select("provider, status, provider_status, current_period_end, cancel_at_period_end, needs_manual_renewal").eq("user_id", user.id).maybeSingle(), "subscriptions read");
  return (
    <main className="space-y-4">
      <PageTitle title="Settings" />
      <Card>
        <h2 className="font-semibold">Preferences</h2>
        <p className="mt-1 text-sm text-neutral-700">Change where and what you want in <Link className="underline" href="/onboarding">setup</Link>. Changes apply from your next cycle.</p>
      </Card>
      <Card>
        <h2 className="font-semibold">Sending email</h2>
        {notice ? <p role="status" className="mt-1 text-sm text-neutral-900">{notice}</p> : null}
        {mailbox?.status === "connected" ? (
          <>
            <p className="mt-1 text-sm text-neutral-700">Sending from {mailbox.email}. Up to 10 emails a day, spaced out, on weekdays between 9:00 and 17:00 in the recipient&apos;s time zone. We can only send email; we cannot read your inbox.</p>
            <div className="mt-3"><GmailDisconnect /></div>
          </>
        ) : !gmailOn ? (
          <p className="mt-1 text-sm text-neutral-700">You send each email yourself, from your own inbox. {PRODUCT_NAME} never sends outreach. Only you do.</p>
        ) : mailbox?.status === "revoked" ? (
          <>
            <p className="mt-1 text-sm text-red-800">Gmail stopped accepting our access, so sending is paused. Your approved emails are kept. Reconnect to resume.</p>
            <a href="/api/gmail/connect" className="mt-3 inline-block rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">Reconnect Gmail</a>
          </>
        ) : (
          <>
            <p className="mt-1 text-sm text-neutral-700">Connect Gmail to send approved emails from your own address. We ask only for permission to send. Without it, copy each email and send it yourself.</p>
            <a href="/api/gmail/connect" className="mt-3 inline-block rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">Connect Gmail</a>
          </>
        )}
        <TimezoneCapture saved={profile?.timezone ?? null} />
      </Card>
      <Card>
        <h2 className="font-semibold">Subscription</h2>
        <p className="mt-1 text-sm text-neutral-700">
          {sub ? `Status: ${sub.status}${sub.current_period_end ? `, ${sub.provider === "manual" || sub.cancel_at_period_end ? "until" : "renews"} ${sub.current_period_end.slice(0, 10)}` : ""}${sub.cancel_at_period_end ? " (cancels at the end of this period)" : ""}` : "No subscription."}
        </p>
        {sub?.provider === "razorpay" && sub.status === "past_due" && (
          <p className="mt-1 text-sm text-red-800">Your last payment failed. Razorpay will retry your card, and you keep access while it does. Update your card from the link in Razorpay&apos;s email, or cancel below.</p>
        )}
        {sub?.provider === "razorpay" && sub.status === "unpaid" && (
          <p className="mt-1 text-sm text-red-800">Your payments failed after several retries, so access is paused. Subscribe again with a Visa or Mastercard to continue.</p>
        )}
        {sub?.needs_manual_renewal && (
          <p className="mt-1 text-sm text-amber-800">American Express cannot renew automatically. We will contact you before this period ends to renew by hand, or you can subscribe again with Visa or Mastercard.</p>
        )}
        <div className="mt-3"><BillingButtons provider={sub?.provider ?? null} status={sub?.status ?? null} cancelAtPeriodEnd={sub?.cancel_at_period_end ?? false} /></div>
      </Card>
      <Card>
        <h2 className="font-semibold">Your data</h2>
        <div className="mt-3"><DataControls /></div>
      </Card>
    </main>
  );
}
