import Link from "next/link";
import { redirect } from "next/navigation";
import { CYCLE_CAPS } from "@app/core";
import { AutoRefresh } from "@/components/client";
import { Card, PageTitle, StageTracker, StatusPill } from "@/components/ui";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { currentCampaign, ownedCompanies, waitingGates } from "@/lib/data";
import { heldCompanyIds, isHeld, shownStatus } from "@/lib/hold";
import { replyStats } from "@/lib/outreach";
import { ConfirmProfile } from "./gate-actions";

export const dynamic = "force-dynamic";

const GATE_LINK: Record<string, (uc: string | null) => string> = {
  g2: () => "/app/shortlist",
  g3: (uc) => `/app/company/${uc}`,
  g4: (uc) => `/app/company/${uc}/roles`,
  g5: (uc) => `/app/company/${uc}/outreach`,
};
const GATE_LABEL: Record<string, string> = { g2: "Review your shortlist", g3: "Review an assignment", g4: "Approve roles and CV", g5: "Approve emails" };

export default async function Dashboard() {
  const user = await requireUser("/app");
  const db = adminDb();
  const campaign = await currentCampaign(db, user.id);
  if (!campaign) redirect("/onboarding");
  const [gates, companies] = await Promise.all([waitingGates(db, campaign.id), ownedCompanies(db, user.id, campaign.id)]);
  const names = new Map(companies.map((c) => [c.id, c.company.name]));
  const { data: msgs } = await db
    .from("outreach_messages")
    .select("kind, status, reply_type, contact_id, followup_confirmed_at, user_companies!inner(campaign_id)")
    .eq("user_companies.campaign_id", campaign.id);
  const stats = replyStats(msgs ?? []);
  const counters = (campaign.counters_json ?? {}) as Record<string, number>;
  const approved = companies.filter((c) => !["proposed", "rejected"].includes(c.status)).length;
  const running = companies.some((c) => ["researching", "enriching", "drafting"].includes(c.status)) || ["shortlisting", "draft"].includes(campaign.state);
  const g1 = gates.find((g) => g.kind === "g1");
  const held = heldCompanyIds(gates);
  const needsYou = gates.filter((g) => g.kind !== "g1" && !isHeld(g));

  return (
    <main className="space-y-6">
      {running && <AutoRefresh seconds={4} />}
      <PageTitle title="Your search" sub={campaign.state === "paused" ? `Paused (${campaign.paused_reason?.replaceAll("_", " ")}).` : undefined} />
      {g1 && (
        <Card>
          <h2 className="font-semibold">Confirm your profile</h2>
          <p className="mt-1 text-sm text-neutral-700">Check your CV and preferences in <Link className="underline" href="/onboarding">setup</Link>, then confirm. We start finding companies right after.</p>
          <div className="mt-3"><ConfirmProfile gateId={g1.id} /></div>
        </Card>
      )}
      {["draft", "shortlisting"].includes(campaign.state) && !g1 && <Card><p className="text-sm text-blue-800">Running: finding and scoring companies. Your shortlist is usually ready within two hours.</p></Card>}
      {needsYou.length > 0 && (
        <Card>
          <h2 className="font-semibold">Needs you</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {needsYou.map((g) => (
              <li key={g.id}>
                <Link className="underline" href={GATE_LINK[g.kind]!(g.user_company_id)}>{GATE_LABEL[g.kind]}</Link>
                {g.user_company_id && <span className="text-neutral-600"> for {names.get(g.user_company_id)}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ["Companies approved", `${approved} of ${CYCLE_CAPS.approvedCompanies}`],
          ["Contacts found", `${counters.contacts ?? 0} of ${CYCLE_CAPS.enrichedContacts}`],
          ["Emails sent", String(stats.sent)],
          ["Reply rate", stats.sent ? `${Math.round(stats.replyRate * 100)}% (${Math.round(stats.completeness * 100)}% of outcomes known)` : "No sends yet"],
        ].map(([k, v]) => (
          <Card key={k}><p className="text-xs text-neutral-600">{k}</p><p className="mt-1 font-semibold">{v}</p></Card>
        ))}
      </div>
      <p className="text-xs text-neutral-500">Benchmark: about 7.5% average reply rate on headhunting outreach (Hunter, State of Cold Email 2025).</p>
      <Card>
        <h2 className="font-semibold">Companies</h2>
        <ul className="mt-2 divide-y divide-neutral-100">
          {companies.filter((c) => c.status !== "rejected").map((c) => (
            <li key={c.id} className="space-y-1 py-2 text-sm">
              <div className="flex items-center justify-between">
                <Link className="underline" href={c.status === "proposed" ? "/app/shortlist" : `/app/company/${c.id}`}>{c.company.name}</Link>
                <StatusPill status={shownStatus(c.status, held, c.id)} />
              </div>
              <StageTracker status={c.status} />
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}
