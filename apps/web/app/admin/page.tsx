import Link from "next/link";
import { adminDb } from "@/lib/admin-db";
import { ActionForm } from "./action-form";
import { sendPauseAction } from "./actions";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  // Page-level guard too: a layout check alone can be skipped on client navigation.
  await requireAdmin();
  const db = adminDb();
  const [profiles, campaigns, waiting, failed, pause, unknown, manualRenewal] = await Promise.all([
    db.from("profiles").select("user_id, email, function, concierge, role, created_at").order("created_at", { ascending: false }).limit(100),
    db.from("campaigns").select("id, user_id, state, paused_reason, created_at").order("created_at", { ascending: false }).limit(50),
    db.from("gates").select("id", { count: "exact", head: true }).eq("status", "waiting"),
    db.from("user_companies").select("id", { count: "exact", head: true }).in("status", ["failed", "stopped"]),
    db.from("app_settings").select("value_json").eq("key", "global_send_pause").single(),
    db.from("outreach_messages").select("id", { count: "exact", head: true }).eq("status", "send_unknown"),
    // Amex payers renew by hand each month (D123).
    db.from("subscriptions").select("id", { count: "exact", head: true }).eq("needs_manual_renewal", true),
  ]);
  const paused = pause.data?.value_json === true;
  const stats = [
    ["Users", profiles.data?.length ?? 0],
    ["Campaigns", campaigns.data?.length ?? 0],
    ["Gates waiting", waiting.count ?? 0],
    ["Failed or stopped companies", failed.count ?? 0],
    ["Sends to check", unknown.count ?? 0],
    ["Manual renewals (Amex)", manualRenewal.count ?? 0],
  ] as const;
  return (
    <main className="space-y-8">
      <h1 className="text-2xl font-semibold">Overview</h1>
      <section className={`rounded border p-4 ${paused ? "border-red-300 bg-red-50" : "border-neutral-200"}`}>
        <h2 className="font-semibold">Sending</h2>
        <p className="mb-2 text-sm text-neutral-700">{paused ? "All sending is paused: Gmail sends and copy-to-send are blocked." : "Sending is on."}</p>
        <ActionForm action={sendPauseAction} submit={paused ? "Resume sending" : "Pause all sending"} hidden={{ paused: String(!paused) }} />
      </section>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded border border-neutral-200 p-4">
            <dt className="text-sm text-neutral-600">{k}</dt>
            <dd className="text-2xl font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h2 className="mb-2 font-semibold">Campaigns</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-neutral-600"><tr><th>Campaign</th><th>State</th><th>Created</th></tr></thead>
          <tbody>
            {(campaigns.data ?? []).map((c) => (
              <tr key={c.id} className="border-t border-neutral-100">
                <td><Link className="underline" href={`/admin/campaigns/${c.id}`}>{c.id.slice(0, 8)}</Link></td>
                <td>{c.state}{c.paused_reason ? ` (${c.paused_reason})` : ""}</td>
                <td>{new Date(c.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h2 className="mb-2 font-semibold">Users</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-neutral-600"><tr><th>Email</th><th>Function</th><th>Concierge</th><th>Role</th></tr></thead>
          <tbody>
            {(profiles.data ?? []).map((p) => (
              <tr key={p.user_id} className="border-t border-neutral-100">
                <td><Link className="underline" href={`/admin/users/${p.user_id}`}>{p.email ?? p.user_id.slice(0, 8)}</Link></td>
                <td>{p.function ?? "not set"}</td>
                <td>{p.concierge ? "yes" : "no"}</td>
                <td>{p.role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
