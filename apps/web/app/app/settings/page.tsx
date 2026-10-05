import Link from "next/link";
import { Card, PageTitle } from "@/components/ui";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { BillingButtons } from "./settings-client";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const user = await requireUser("/app/settings");
  const db = adminDb();
  const { data: sub } = await db.from("subscriptions").select("status, current_period_end, cancel_at_period_end, stripe_customer_id").eq("user_id", user.id).maybeSingle();
  return (
    <main className="space-y-4">
      <PageTitle title="Settings" />
      <Card>
        <h2 className="font-semibold">Preferences</h2>
        <p className="mt-1 text-sm text-neutral-700">Change where and what you want in <Link className="underline" href="/onboarding">setup</Link>. Changes apply from your next cycle.</p>
      </Card>
      <Card>
        <h2 className="font-semibold">Subscription</h2>
        <p className="mt-1 text-sm text-neutral-700">
          {sub ? `Status: ${sub.status}${sub.current_period_end ? `, renews ${sub.current_period_end.slice(0, 10)}` : ""}${sub.cancel_at_period_end ? " (cancels at the end of this period)" : ""}` : "No subscription."}
        </p>
        <div className="mt-3"><BillingButtons hasCustomer={!!sub?.stripe_customer_id} /></div>
      </Card>
      <Card>
        <h2 className="font-semibold">Your data</h2>
        <p className="mt-1 text-sm text-neutral-700">Export and account deletion arrive with the next release. To delete your account now, reply to any email from us.</p>
      </Card>
    </main>
  );
}
