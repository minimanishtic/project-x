import { Card, PageTitle, Source } from "@/components/ui";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { currentCampaign, ownedCompanies, topSignals, waitingGates, type OwnedCompany } from "@/lib/data";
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
      <PageTitle title="Your shortlist" sub={g2 ? "Approve the companies worth your time. Takes about five minutes. \u201cOpen role\u201d means we found a posting in your focus today; with \u201cNo role yet\u201d the brief and outreach still work, but there is nothing to apply to right now." : "Nothing to review right now."} />
      {g2 && proposed.length > 0 ? (
        <ShortlistDecision gateId={g2.id} items={proposed.map((c, i) => ({ id: c.id, name: c.company.name, body: <CompanyBody c={c} n={i + 1} signals={signals[i]!} /> }))} />
      ) : (
        proposed.map((c, i) => <Card key={c.id}><CompanyBody c={c} n={i + 1} signals={signals[i]!} /></Card>)
      )}
    </main>
  );
}

function CompanyBody({ c, n, signals }: { c: OwnedCompany; n: number; signals: Awaited<ReturnType<typeof topSignals>> }) {
  return (
    <>
      <div id={`uc-${c.id}`} className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">{n}. {c.company.name}</h2>
        <span className="flex items-baseline gap-2 text-sm text-neutral-600">
          <RoleLabel check={c.roleCheck} />
          Fit {c.fit?.fit_score ?? c.fit_score}
        </span>
      </div>
      {c.roleCheck?.status === "open" && (
        <ul className="mt-1 text-sm">
          {c.roleCheck.postings.map((p) => <li key={p.url}><a className="underline" href={p.url} target="_blank" rel="noreferrer">{p.title}</a></li>)}
        </ul>
      )}
      <p className="mt-1 text-sm">{c.why_you}</p>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-neutral-700">Why this score</summary>
        <ul className="mt-1 space-y-0.5">{(c.fit?.criteria ?? []).map((k) => <li key={k.id}>{k.id.replaceAll("_", " ")}: {k.score} ({Math.round(k.weight * 100)}%) {k.reason}</li>)}</ul>
      </details>
      <ul className="mt-2 space-y-0.5 text-sm">
        {signals.map((s, j) => (
          <li key={j}>{(s.value_json as { summary?: string })?.summary ?? s.type} <Source url={s.source_url} date={s.observed_at} /></li>
        ))}
      </ul>
    </>
  );
}

function RoleLabel({ check }: { check: OwnedCompany["roleCheck"] }) {
  if (!check) return null;
  const [text, cls] =
    check.status === "open" ? ["Open role", "bg-green-50 text-green-800"] : check.status === "none" ? ["No role yet", "bg-neutral-100 text-neutral-700"] : ["Roles not checked", "bg-amber-50 text-amber-800"];
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${cls}`}>{text}</span>;
}
