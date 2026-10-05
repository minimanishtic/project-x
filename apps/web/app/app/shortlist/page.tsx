import { Card, PageTitle, Source } from "@/components/ui";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { currentCampaign, ownedCompanies, topSignals, waitingGates } from "@/lib/data";
import { ShortlistDecision } from "../gate-actions";

export const dynamic = "force-dynamic";

export default async function Shortlist() {
  const user = await requireUser("/app/shortlist");
  const db = adminDb();
  const campaign = await currentCampaign(db, user.id);
  if (!campaign) return <p>No active search.</p>;
  const [companies, gates] = await Promise.all([ownedCompanies(db, user.id, campaign.id), waitingGates(db, campaign.id)]);
  const proposed = companies.filter((c) => c.status === "proposed");
  const g2 = gates.find((g) => g.kind === "g2");
  const signals = await Promise.all(proposed.map((c) => topSignals(db, c.company.id)));
  return (
    <main className="space-y-4">
      <PageTitle title="Your shortlist" sub={g2 ? "Approve the companies worth your time. Takes about five minutes." : "Nothing to review right now."} />
      {proposed.map((c, i) => (
        <Card key={c.id}>
          <div id={`uc-${c.id}`} className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">{i + 1}. {c.company.name}</h2>
            <span className="text-sm text-neutral-600">Fit {c.fit?.fit_score ?? c.fit_score}</span>
          </div>
          <p className="mt-1 text-sm">{c.why_you}</p>
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-neutral-700">Why this score</summary>
            <ul className="mt-1 space-y-0.5">{(c.fit?.criteria ?? []).map((k) => <li key={k.id}>{k.id.replaceAll("_", " ")}: {k.score} ({Math.round(k.weight * 100)}%) {k.reason}</li>)}</ul>
          </details>
          <ul className="mt-2 space-y-0.5 text-sm">
            {signals[i]!.map((s, j) => (
              <li key={j}>{(s.value_json as { summary?: string })?.summary ?? s.type} <Source url={s.source_url} date={s.observed_at} /></li>
            ))}
          </ul>
        </Card>
      ))}
      {g2 && proposed.length > 0 && <Card><ShortlistDecision gateId={g2.id} ids={proposed.map((c) => c.id)} /></Card>}
    </main>
  );
}
