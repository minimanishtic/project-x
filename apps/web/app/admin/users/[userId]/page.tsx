import Link from "next/link";
import { notFound } from "next/navigation";
import { adminDb } from "@/lib/admin-db";
import { startCampaignAction } from "../../actions";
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
    db.from("subscriptions").select("status, current_period_end").eq("user_id", userId).maybeSingle(),
  ]);
  if (!p) notFound();
  const cv = p.cv_json as { name?: string; headline?: string; roles?: unknown[] } | null;
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-semibold">{p.email}</h1>
      <p className="text-sm text-neutral-700">
        Function: {p.function ?? "not set"} | Concierge: {p.concierge ? "yes" : "no"} | Subscription: {sub?.status ?? "none"} | CV: {cv ? `${cv.name}, ${cv.roles?.length ?? 0} roles` : "not parsed"}
      </p>
      <ActionForm action={startCampaignAction} submit="Start a cycle for this user" hidden={{ userId }} />
      <ul className="list-disc pl-5 text-sm">
        {(campaigns ?? []).map((c) => (
          <li key={c.id}><Link className="underline" href={`/admin/campaigns/${c.id}`}>{c.id.slice(0, 8)}</Link>, {c.state}</li>
        ))}
      </ul>
    </main>
  );
}
