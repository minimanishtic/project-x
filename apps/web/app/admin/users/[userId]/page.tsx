import Link from "next/link";
import { notFound } from "next/navigation";
import { adminDb } from "@/lib/admin-db";
import { activateSubscriptionAction, deactivateSubscriptionAction, startCampaignAction } from "../../actions";
import { ActionForm } from "../../action-form";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminUser({ params }: { params: Promise<{ userId: string }> }) {
  // Page-level guard too: a layout check alone can be skipped on client navigation.
  await requireAdmin();
  const { userId } = await params;
  const db = adminDb();
  const [{ data: p }, { data: campaigns }, { data: sub }] = await Promise.all([
    db.from("profiles").select("email, function, concierge, cv_json, preferences_json").eq("user_id", userId).maybeSingle(),
    db.from("campaigns").select("id, state, created_at").eq("user_id", userId).order("created_at", { ascending: false }),
    db.from("subscriptions").select("provider, status, provider_status, current_period_end, needs_manual_renewal, card_network").eq("user_id", userId).maybeSingle(),
  ]);
  if (!p) notFound();
  const cv = p.cv_json as { name?: string; headline?: string; roles?: unknown[] } | null;
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-semibold">{p.email}</h1>
      <p className="text-sm text-neutral-700">
        Function: {p.function ?? "not set"} | Concierge: {p.concierge ? "yes" : "no"} | Subscription: {sub ? `${sub.status} (${sub.provider}${sub.provider_status && sub.provider_status !== sub.status ? `: ${sub.provider_status}` : ""})${sub.current_period_end ? ` until ${sub.current_period_end.slice(0, 10)}` : ""}` : "none"} | CV: {cv ? `${cv.name}, ${cv.roles?.length ?? 0} roles` : "not parsed"}
      </p>
      <ActionForm action={startCampaignAction} submit="Start a cycle for this user" hidden={{ userId }} />
      {sub?.needs_manual_renewal && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          Pays with {sub.card_network ?? "Amex"}: Razorpay cannot renew it automatically (D123). Renew by hand before {sub.current_period_end?.slice(0, 10) ?? "the period ends"}, after collecting payment.
        </p>
      )}
      {(p.concierge || sub?.needs_manual_renewal) && (
        <div className="space-y-2 rounded border border-neutral-200 p-3">
          <p className="text-sm">{sub?.needs_manual_renewal ? "Manual renewal (D123): 30 days from the end of the paid period, or from now if it has ended." : "Concierge access without payment (D122): active for 30 days from now; activate again to renew."}</p>
          <ActionForm action={activateSubscriptionAction} submit="Activate manually for 30 days" hidden={{ userId }} />
          {sub?.provider === "manual" && <ActionForm action={deactivateSubscriptionAction} submit="End manual access now" hidden={{ userId }} />}
        </div>
      )}
      <ul className="list-disc pl-5 text-sm">
        {(campaigns ?? []).map((c) => (
          <li key={c.id}><Link className="underline" href={`/admin/campaigns/${c.id}`}>{c.id.slice(0, 8)}</Link>, {c.state}</li>
        ))}
      </ul>
    </main>
  );
}
