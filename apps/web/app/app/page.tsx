import Link from "next/link";
import { redirect } from "next/navigation";
import { CYCLE_CAPS } from "@app/core";
import { AutoRefresh } from "@/components/client";
import { Card, PageTitle, StageTracker, StatusPill } from "@/components/ui";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { currentCampaign, ownedCompanies, waitingGates } from "@/lib/data";
import { heldCompanyIds, isHeld, shownStatus } from "@/lib/hold";
import { reviewQueue } from "@/lib/queue";
import { effortStats } from "@/lib/scoreboard";
import { ConfirmProfile } from "./gate-actions";
import { must } from "@app/integrations/db";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const user = await requireUser("/app");
  const db = adminDb();
  const campaign = await currentCampaign(db, user.id);
  if (!campaign) redirect("/onboarding");
  const [gates, companies] = await Promise.all([waitingGates(db, campaign.id), ownedCompanies(db, user.id, campaign.id)]);
  const names = new Map(companies.map((c) => [c.id, c.company.name]));
  const msgs = must(await db
    .from("outreach_messages")
    .select("kind, status, reply_type, user_companies!inner(campaign_id)")
    .eq("user_companies.campaign_id", campaign.id), "outreach_messages read");
  const stats = effortStats(companies, msgs ?? []);
  // A paused or failed cycle is not running, whatever its companies' last status says (audit W7, P5).
  const stalled = campaign.state === "paused" || campaign.state === "failed";
  const running = !stalled && (companies.some((c) => ["researching", "enriching", "drafting"].includes(c.status)) || ["shortlisting", "draft"].includes(campaign.state));
  const g1 = gates.find((g) => g.kind === "g1");
  const held = heldCompanyIds(gates);
  const queue = reviewQueue(gates.filter((g) => !isHeld(g)), names, new Date());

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
      {campaign.state === "failed" && (
        <Card>
          <p className="text-sm text-red-800">Your search stopped because of a problem on our side. Nothing was sent. Our team has been alerted and will get you going again; you do not need to do anything.</p>
        </Card>
      )}
      {["draft", "shortlisting"].includes(campaign.state) && !g1 && <Card><p className="text-sm text-blue-800">Running: finding and scoring companies. Your shortlist is usually ready within two hours.</p></Card>}
      {queue.length > 0 && (
        <Card>
          <h2 className="font-semibold">Review queue ({queue.length})</h2>
          <p className="mt-1 text-xs text-neutral-600">Everything waiting for you, oldest first. Nothing moves on until you decide, and there is no time limit.</p>
          <ul className="mt-2 space-y-1 text-sm">
            {queue.map((q) => (
              <li key={q.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span>
                  <Link className="underline" href={q.href}>{q.label}</Link>
                  {q.company && <span className="text-neutral-600"> for {q.company}</span>}
                </span>
                <span className={q.overdue ? "text-xs text-amber-800" : "text-xs text-neutral-500"}>waiting {q.waited}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ["Companies researched", `${stats.researched} of ${CYCLE_CAPS.approvedCompanies}`],
          ["Briefs approved", String(stats.briefsApproved)],
          ["Messages sent", String(stats.sent)],
          ["Replies", String(stats.replies)],
        ].map(([k, v]) => (
          <Card key={k}><p className="text-xs text-neutral-600">{k}</p><p className="mt-1 font-semibold">{v}</p></Card>
        ))}
      </div>
      <Card>
        <h2 className="font-semibold">Companies</h2>
        <ul className="mt-2 divide-y divide-neutral-100">
          {companies.filter((c) => c.status !== "rejected").map((c) => (
            <li key={c.id} className="space-y-1 py-2 text-sm">
              <div className="flex items-center justify-between">
                <Link className="underline" href={c.status === "proposed" ? "/app/shortlist" : `/app/company/${c.id}`}>{c.company.name}</Link>
                <StatusPill status={shownStatus(c.status, held, c.id, { stopReason: c.stopReason, campaignPaused: c.campaignPaused })} />
              </div>
              <StageTracker status={c.status} />
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}
