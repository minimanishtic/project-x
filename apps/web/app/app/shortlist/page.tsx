import { Card, Empty, PageTitle, Pill, Source } from "@/components/blocks";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { currentCampaign, ownedCompanies, topSignals, waitingGates, type OwnedCompany } from "@/lib/data";
import { ShortlistDecision } from "../gate-actions";

export const dynamic = "force-dynamic";

export default async function Shortlist() {
  const user = await requireUser("/app/shortlist");
  const db = adminDb();
  const campaign = await currentCampaign(db, user.id);
  if (!campaign) return <Empty>No active search.</Empty>;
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
      {proposed.length === 0 && <Empty>No companies are waiting for a decision. Your approved companies are on the dashboard.</Empty>}
    </main>
  );
}

function CompanyBody({ c, n, signals }: { c: OwnedCompany; n: number; signals: Awaited<ReturnType<typeof topSignals>> }) {
  return (
    <>
      <div id={`uc-${c.id}`} className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight">{n}. {c.company.name}</h2>
        <span className="flex items-center gap-2 text-sm">
          <RoleLabel check={c.roleCheck} />
          <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium tabular-nums">Fit {c.fit?.fit_score ?? c.fit_score}</span>
        </span>
      </div>
      {c.roleCheck?.status === "open" && (
        <ul className="mt-2 space-y-0.5 text-sm">
          {c.roleCheck.postings.map((p) => <li key={p.url}><a className="link" href={p.url} target="_blank" rel="noreferrer">{p.title}</a></li>)}
        </ul>
      )}
      <p className="mt-3 text-[0.9375rem] leading-relaxed">{c.why_you}</p>
      <ul className="mt-3 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
        {signals.map((s, j) => (
          <li key={j} className="flex gap-2">
            <span className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground/50" aria-hidden />
            <span>{(s.value_json as { summary?: string })?.summary ?? s.type} <Source url={s.source_url} date={s.observed_at} /></span>
          </li>
        ))}
      </ul>
      <details className="group mt-3 text-sm">
        <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">Why this score</summary>
        <ul className="mt-2 space-y-1 leading-relaxed text-muted-foreground">{(c.fit?.criteria ?? []).map((k) => <li key={k.id}><span className="font-medium text-foreground">{k.id.replaceAll("_", " ")}: {k.score}</span> ({Math.round(k.weight * 100)}%) {k.reason}</li>)}</ul>
      </details>
    </>
  );
}

function RoleLabel({ check }: { check: OwnedCompany["roleCheck"] }) {
  if (!check) return null;
  const [text, tone] =
    check.status === "open" ? (["Open role", "done"] as const) : check.status === "none" ? (["No role yet", "idle"] as const) : (["Roles not checked", "needs"] as const);
  return <Pill tone={tone}>{text}</Pill>;
}
