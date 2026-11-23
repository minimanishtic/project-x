import Link from "next/link";
import { redirect } from "next/navigation";
import { CYCLE_CAPS } from "@app/core";
import { AutoRefresh } from "@/components/client";
import { Clock, Inbox } from "lucide-react";
import { Callout, Card, CardTitle, PageTitle, StageTracker, Stat, StatusPill } from "@/components/blocks";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { currentCampaign, ownedCompanies, waitingGates } from "@/lib/data";
import { heldCompanyIds, isHeld, shownStatus } from "@/lib/hold";
import { reviewQueue } from "@/lib/queue";
import { effortStats } from "@/lib/scoreboard";
import { cn } from "@/lib/utils";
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

  const shown = companies.filter((c) => c.status !== "rejected");
  return (
    <main className="space-y-6">
      {running && <AutoRefresh seconds={4} />}
      <PageTitle title="Your search" sub={campaign.state === "paused" ? `Paused (${campaign.paused_reason?.replaceAll("_", " ")}).` : undefined} />
      {g1 && (
        <Card className="border-needs-border">
          <CardTitle sub={<>Check your CV and preferences in <Link className="link" href="/onboarding">setup</Link>, then confirm. We start finding companies right after.</>}>Confirm your profile</CardTitle>
          <div className="mt-4"><ConfirmProfile gateId={g1.id} /></div>
        </Card>
      )}
      {campaign.state === "failed" && (
        <Callout tone="failed">Your search stopped because of a problem on our side. Nothing was sent. Our team has been alerted and will get you going again; you do not need to do anything.</Callout>
      )}
      {["draft", "shortlisting"].includes(campaign.state) && !g1 && <Callout tone="running" role="status">Running: finding and scoring companies. Your shortlist is usually ready within two hours.</Callout>}
      {queue.length > 0 && (
        <Card className="overflow-hidden border-needs-border p-0 sm:p-0">
          <div className="flex items-start gap-3 border-b border-needs-border bg-needs px-5 py-4 text-needs-foreground sm:px-6">
            <Inbox className="mt-0.5 size-5 shrink-0" aria-hidden />
            <div>
              <h2 className="font-semibold tracking-tight">Review queue ({queue.length})</h2>
              <p className="mt-0.5 text-sm">Everything waiting for you, oldest first. Nothing moves on until you decide, and there is no time limit.</p>
            </div>
          </div>
          <ul className="divide-y divide-border">
            {queue.map((q) => (
              <li key={q.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3.5 sm:px-6">
                <span>
                  <Link className="link" href={q.href}>{q.label}</Link>
                  {q.company && <span className="text-muted-foreground"> for {q.company}</span>}
                </span>
                <span className={cn("flex items-center gap-1 text-xs", q.overdue ? "font-medium text-needs-foreground" : "text-muted-foreground")}>
                  <Clock className="size-3.5" aria-hidden />
                  waiting {q.waited}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {[
          ["Companies researched", `${stats.researched} of ${CYCLE_CAPS.approvedCompanies}`],
          ["Briefs approved", String(stats.briefsApproved)],
          ["Messages sent", String(stats.sent)],
          ["Replies", String(stats.replies)],
        ].map(([k, v]) => (
          <Stat key={k} label={k!} value={v!} />
        ))}
      </div>
      <Card className="p-0 sm:p-0">
        <div className="px-5 pt-5 sm:px-6 sm:pt-6">
          <CardTitle>Companies</CardTitle>
        </div>
        {shown.length === 0 ? (
          <p className="px-5 py-5 text-sm text-muted-foreground sm:px-6">No companies yet. They appear here once your shortlist is ready.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {shown.map((c) => (
              <li key={c.id} className="space-y-2 px-5 py-3.5 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link className="font-medium underline decoration-border underline-offset-4 hover:decoration-foreground" href={c.status === "proposed" ? "/app/shortlist" : `/app/company/${c.id}`}>{c.company.name}</Link>
                  <StatusPill status={shownStatus(c.status, held, c.id, { stopReason: c.stopReason, campaignPaused: c.campaignPaused })} />
                </div>
                <StageTracker status={c.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}
