import Link from "next/link";
import { PRODUCT_NAME } from "@app/core/config";
import { serverEnv } from "@app/core/env";
import { ButtonLink, Callout, Card, CardTitle, PageTitle } from "@/components/blocks";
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
    <main className="space-y-5">
      <PageTitle title="Settings" />
      <Card>
        <CardTitle sub={<>Signed in as <span className="font-medium text-foreground">{user.email ?? "this account"}</span>.</>}>Account</CardTitle>
        <p className="mt-3 text-sm"><Link className="link" href="/auth/new-password">Set a new password</Link></p>
      </Card>
      <Card>
        <CardTitle sub={<>Change where and what you want in <Link className="link" href="/onboarding">setup</Link>. Changes apply from your next cycle.</>}>Preferences</CardTitle>
      </Card>
      <Card>
        <CardTitle>Sending email</CardTitle>
        {notice ? <Callout tone="idle" role="status" className="mt-3">{notice}</Callout> : null}
        {mailbox?.status === "connected" ? (
          <>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Sending from {mailbox.email}. Up to 10 emails a day, spaced out, on weekdays between 9:00 and 17:00 in the recipient&apos;s time zone. We can only send email; we cannot read your inbox.</p>
            <div className="mt-4"><GmailDisconnect /></div>
          </>
        ) : !gmailOn ? (
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">You send each email yourself, from your own inbox. {PRODUCT_NAME} never sends outreach. Only you do.</p>
        ) : mailbox?.status === "revoked" ? (
          <>
            <Callout tone="failed" className="mt-3">Gmail stopped accepting our access, so sending is paused. Your approved emails are kept. Reconnect to resume.</Callout>
            <ButtonLink href="/api/gmail/connect" className="mt-4">Reconnect Gmail</ButtonLink>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Connect Gmail to send approved emails from your own address. We ask only for permission to send. Without it, copy each email and send it yourself.</p>
            <ButtonLink href="/api/gmail/connect" className="mt-4">Connect Gmail</ButtonLink>
          </>
        )}
        <TimezoneCapture saved={profile?.timezone ?? null} />
      </Card>
      <Card>
        <CardTitle>Subscription</CardTitle>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {sub ? `Status: ${sub.status}${sub.current_period_end ? `, ${sub.provider === "manual" || sub.cancel_at_period_end ? "until" : "renews"} ${sub.current_period_end.slice(0, 10)}` : ""}${sub.cancel_at_period_end ? " (cancels at the end of this period)" : ""}` : "No subscription."}
        </p>
        {sub?.provider === "razorpay" && sub.status === "past_due" && (
          <Callout tone="failed" className="mt-3">Your last payment failed. Razorpay will retry your card, and you keep access while it does. Update your card from the link in Razorpay&apos;s email, or cancel below.</Callout>
        )}
        {sub?.provider === "razorpay" && sub.status === "unpaid" && (
          <Callout tone="failed" className="mt-3">Your payments failed after several retries, so access is paused. Subscribe again with a Visa or Mastercard to continue.</Callout>
        )}
        {sub?.needs_manual_renewal && (
          <Callout tone="needs" className="mt-3">American Express cannot renew automatically. We will contact you before this period ends to renew by hand, or you can subscribe again with Visa or Mastercard.</Callout>
        )}
        <div className="mt-4"><BillingButtons provider={sub?.provider ?? null} status={sub?.status ?? null} cancelAtPeriodEnd={sub?.cancel_at_period_end ?? false} /></div>
      </Card>
      <Card>
        <CardTitle>Your data</CardTitle>
        <div className="mt-4"><DataControls /></div>
      </Card>
    </main>
  );
}
