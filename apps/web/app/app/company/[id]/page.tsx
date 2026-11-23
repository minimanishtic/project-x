import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/client";
import { Download } from "lucide-react";
import { ButtonLink, Callout, Card, CardTitle, PageTitle, Source, StageTracker, StatusPill } from "@/components/blocks";
import { BriefBody } from "@/components/brief-body";
import { CompanyNav } from "@/components/company-nav";
import { AssignmentBody } from "@app/schemas";
import { defendItChecklist } from "@/lib/edits";
import { AssignmentEditor, Checklist } from "../../editors";
import { adminDb, signedUrl } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { ownedCompany, problemsFor, releasedAssignment, waitingGates } from "@/lib/data";
import { heldCompanyIds, shownStatus } from "@/lib/hold";
import { assignmentPlaceholder } from "@/lib/status-labels";
import { ProblemDecision } from "../../gate-actions";

export const dynamic = "force-dynamic";

/** A review point without the internal rule id and retry prefix ("[facts] ...", "critic failed twice: ..."). */
function reviewPoint(r: string): string {
  return r.replace(/^critic failed twice:\s*/, "").replace(/^(Minor \(optional\): )?\[[a-z_]+\]\s*/, "");
}

export default async function CompanyWorkspace({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/app/company/${id}`);
  const db = adminDb();
  const uc = await ownedCompany(db, user.id, id);
  if (!uc) notFound();
  const [problems, assignment, gates] = await Promise.all([problemsFor(db, id), releasedAssignment(db, id), waitingGates(db, uc.campaignId)]);
  const g3 = gates.find((g) => g.kind === "g3" && g.user_company_id === id);
  const pdf = await signedUrl(assignment?.file_path ?? null);
  const body = assignment ? AssignmentBody.parse(assignment.body_json) : undefined;
  const claims = uc.company.brief?.claims ?? [];
  const shown = shownStatus(uc.status, heldCompanyIds(gates), id, { stopReason: uc.stopReason, campaignPaused: uc.campaignPaused });
  return (
    <main className="space-y-5">
      {["researching"].includes(uc.status) && <AutoRefresh />}
      <div>
        <PageTitle title={uc.company.name} sub={uc.company.domain} back={{ href: "/app", label: "Dashboard" }}>
          <StatusPill status={shown} />
        </PageTitle>
        <StageTracker status={uc.status} />
      </div>
      <CompanyNav id={id} active="brief" />
      <Card>
        <CardTitle>What we found</CardTitle>
        {uc.company.brief?.limited_sources && <Callout tone="needs" className="mt-3">Limited sources: treat this brief with care.</Callout>}
        {claims.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Nothing here yet. What we find about this company shows up here, each line with its source.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-sm leading-relaxed">
            {claims.map((c) => <li key={c.id} className="py-2.5 first:pt-0 last:pb-0">{c.text} <Source url={c.source_url} date={c.observed_at} /></li>)}
          </ul>
        )}
      </Card>
      <Card>
        <CardTitle>Your assignment</CardTitle>
        {!assignment && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{assignmentPlaceholder(shown)}</p>}
        {assignment && (
          <div className="mt-4 space-y-5">
            {body?.review?.mixed_quality && (
              <Callout tone="needs" title="Mixed quality: this brief did not pass our review twice. Check these points before you use it.">
                <ul className="list-disc space-y-1 pl-5">{body.review.unresolved.map((r) => <li key={r}>{reviewPoint(r)}</li>)}</ul>
              </Callout>
            )}
            <div className="rounded-xl border border-border bg-background px-5 py-6 sm:px-8 sm:py-8">
              <BriefBody markdown={body?.markdown ?? ""} inPage />
            </div>
            {!!body?.review?.notes.length && (
              <div className="text-sm">
                <h3 className="font-medium">Worth checking before you send (optional)</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed text-muted-foreground">{body.review.notes.map((r) => <li key={r}>{reviewPoint(r)}</li>)}</ul>
              </div>
            )}
            {pdf ? (
              <ButtonLink href={pdf} variant="outline" size="sm" external>
                <Download aria-hidden />
                Download PDF
              </ButtonLink>
            ) : (
              <p role="status" className="text-sm text-running-foreground">Running: updating the PDF.</p>
            )}
            {body?.note && (
              <div>
                <h3 className="text-sm font-medium">Note to send with the brief</h3>
                <p className="copy mt-2 rounded-lg border border-border bg-muted/50 p-4">{body.note}</p>
              </div>
            )}
            {body?.loom === "optional_user_recorded" && (
              <p className="text-sm leading-relaxed text-muted-foreground">Optional: record a Loom of 2 minutes or less that walks through the gap next to the company&apos;s page. You record it; we do not.</p>
            )}
            {g3 && body && <AssignmentEditor id={assignment.id} layout={body.layout} slots={body.slots} note={body.note} headings={body.headings} limits={body.limits} />}
          </div>
        )}
      </Card>
      {assignment && body && (
        <Card>
          <CardTitle sub="Hiring managers will test this page. Check you can answer each point.">Defend it</CardTitle>
          <div className="mt-4"><Checklist items={defendItChecklist(body)} /></div>
        </Card>
      )}
      {g3 && assignment && (
        <Card className="border-needs-border">
          <ProblemDecision gateId={g3.id} problems={problems} selected={uc.selectedProblemId} version={assignment.version} />
        </Card>
      )}
    </main>
  );
}
