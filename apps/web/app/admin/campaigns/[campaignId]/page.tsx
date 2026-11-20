import Link from "next/link";
import { notFound } from "next/navigation";
import { campaignCost } from "@/lib/admin";
import { adminDb } from "@/lib/admin-db";
import { closeCampaignAction, decideGateAction, resumeCampaignAction } from "../../actions";
import { ActionForm } from "../../action-form";
import { requireAdmin } from "@/lib/auth";
import { must } from "@app/integrations/db";

export const dynamic = "force-dynamic";

/** Example decisions an admin can edit before submitting (shapes from packages/schemas/src/gates.ts). */
function template(kind: string, ucIds: string[], gateUc: string | null): string {
  if (kind === "g1") return JSON.stringify({ kind: "g1", approved: true });
  if (kind === "g2") return JSON.stringify({ kind: "g2", companies: ucIds.map((id) => ({ userCompanyId: id, approve: true })) }, null, 1);
  if (kind === "g3") return JSON.stringify({ kind: "g3", problemStatementId: "<problem id from the company page>", assignmentVersion: 1, approve: true });
  if (kind === "g4") return JSON.stringify({ kind: "g4", roleIds: [], cvApproved: true });
  return JSON.stringify({ kind: "g5", messages: [{ messageId: `<id from /admin/companies/${gateUc}>`, action: "approve" }] });
}

export default async function AdminCampaign({ params }: { params: Promise<{ campaignId: string }> }) {
  // Page-level guard too: a layout check alone can be skipped on client navigation.
  await requireAdmin();
  const { campaignId } = await params;
  const db = adminDb();
  const c = must(await db.from("campaigns").select("id, user_id, state, paused_reason, resume_state, budget_usd, counters_json, engine_version_id").eq("id", campaignId).maybeSingle(), "campaigns read");
  if (!c) notFound();
  const [{ data: gates }, { data: ucs }, cost] = await Promise.all([
    db.from("gates").select("id, kind, status, user_company_id, created_at").eq("campaign_id", campaignId).order("created_at"),
    db.from("user_companies").select("id, status, fit_score, why_you, rejection_reason, companies!inner(name, domain)").eq("campaign_id", campaignId).order("fit_score", { ascending: false }),
    campaignCost(db, campaignId),
  ]);
  const ucIds = (ucs ?? []).map((u) => u.id);
  return (
    <main className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Campaign {c.id.slice(0, 8)}</h1>
        <p className="text-sm text-neutral-700">
          State: {c.state}{c.paused_reason ? ` (${c.paused_reason})` : ""} | Live cost ${cost.total.toFixed(2)} of ${Number(c.budget_usd).toFixed(0)}{" "}
          ({Object.entries(cost.byVendor).map(([v, usd]) => `${v} $${usd.toFixed(2)}`).join(", ") || "no live calls"}; {cost.fixtureCalls} fixture calls) | Counters {JSON.stringify(c.counters_json)}
        </p>
        {(c.state === "failed" || c.state === "paused") && (
          <div className="mt-3">
            <p className="text-sm text-neutral-700">
              This cycle is not running{c.state === "failed" && c.resume_state ? ` (it failed while ${c.resume_state.replaceAll("_", " ")})` : ""}. Resume starts it again where it stopped: saved work is kept and not paid for again. Closing it keeps the work done so far and lets the user start a new cycle; a closed cycle cannot be reopened.
            </p>
            <div className="mt-2 flex gap-6">
              <ActionForm action={resumeCampaignAction} submit="Resume this cycle" hidden={{ campaignId: c.id }} />
              <ActionForm action={closeCampaignAction} submit="Close this cycle" hidden={{ campaignId: c.id }} />
            </div>
          </div>
        )}
      </div>
      <section className="space-y-4">
        <h2 className="font-semibold">Gates</h2>
        {(gates ?? []).map((g) => (
          <div key={g.id} className="rounded border border-neutral-200 p-3">
            <p className="text-sm">{g.kind.toUpperCase()} | {g.status}{g.user_company_id ? ` | company ${g.user_company_id.slice(0, 8)}` : ""}</p>
            {g.status === "waiting" && (
              <ActionForm action={decideGateAction} submit="Decide on the user's behalf" hidden={{ gateId: g.id }}>
                <textarea name="decision" rows={4} className="w-full rounded border border-neutral-300 p-2 font-mono text-xs" defaultValue={template(g.kind, ucIds, g.user_company_id)} />
              </ActionForm>
            )}
          </div>
        ))}
      </section>
      <section>
        <h2 className="mb-2 font-semibold">Companies</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-neutral-600"><tr><th>Company</th><th>Fit</th><th>Status</th><th>Why you</th></tr></thead>
          <tbody>
            {(ucs ?? []).map((u) => {
              const co = u.companies as unknown as { name: string; domain: string };
              return (
                <tr key={u.id} className="border-t border-neutral-100 align-top">
                  <td><Link className="underline" href={`/admin/companies/${u.id}`}>{co.name}</Link><div className="text-xs text-neutral-500">{u.id}</div></td>
                  <td>{u.fit_score}</td>
                  <td>{u.status}{u.rejection_reason ? ` (${u.rejection_reason})` : ""}</td>
                  <td>{u.why_you}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </main>
  );
}
