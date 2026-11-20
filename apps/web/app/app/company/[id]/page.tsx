import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/client";
import { Card, PageTitle, Source, StageTracker, StatusPill } from "@/components/ui";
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
    <main className="space-y-4">
      {["researching"].includes(uc.status) && <AutoRefresh />}
      <PageTitle title={uc.company.name} sub={uc.company.domain} />
      <StageTracker status={uc.status} />
      <div className="flex flex-wrap gap-3 text-sm">
        <StatusPill status={shown} />
        <Link className="underline" href={`/app/company/${id}/roles`}>Roles and CV</Link>
        <Link className="underline" href={`/app/company/${id}/outreach`}>Messages</Link>
      </div>
      <Card>
        <h2 className="font-semibold">What we found</h2>
        {uc.company.brief?.limited_sources && <p className="text-xs text-amber-800">Limited sources: treat this brief with care.</p>}
        <ul className="mt-2 space-y-1 text-sm">
          {claims.map((c) => <li key={c.id}>{c.text} <Source url={c.source_url} date={c.observed_at} /></li>)}
        </ul>
      </Card>
      <Card>
        <h2 className="font-semibold">Your assignment</h2>
        {!assignment && <p className="mt-2 text-sm text-neutral-700">{assignmentPlaceholder(shown)}</p>}
        {assignment && (
          <div className="mt-2 space-y-3">
            {body?.review?.mixed_quality && (
              <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
                <p className="font-medium">Mixed quality: this brief did not pass our review twice. Check these points before you use it.</p>
                <ul className="mt-1 list-disc pl-5">{body.review.unresolved.map((r) => <li key={r}>{reviewPoint(r)}</li>)}</ul>
              </div>
            )}
            <pre className="whitespace-pre-wrap rounded bg-neutral-50 p-3 text-sm">{body?.markdown}</pre>
            {!!body?.review?.notes.length && (
              <div className="text-sm">
                <h3 className="font-medium">Worth checking before you send (optional)</h3>
                <ul className="mt-1 list-disc pl-5 text-neutral-700">{body.review.notes.map((r) => <li key={r}>{reviewPoint(r)}</li>)}</ul>
              </div>
            )}
            {pdf ? <a className="text-sm underline" href={pdf}>Download PDF</a> : <p className="text-sm text-blue-800">Running: updating the PDF.</p>}
            {body?.note && (
              <div>
                <h3 className="text-sm font-medium">Note to send with the brief</h3>
                <pre className="mt-1 whitespace-pre-wrap rounded bg-neutral-50 p-3 text-sm">{body.note}</pre>
              </div>
            )}
            {body?.loom === "optional_user_recorded" && (
              <p className="text-sm text-neutral-700">Optional: record a Loom of 2 minutes or less that walks through the gap next to the company&apos;s page. You record it; we do not.</p>
            )}
            {g3 && body && <AssignmentEditor id={assignment.id} layout={body.layout} slots={body.slots} note={body.note} headings={body.headings} limits={body.limits} />}
          </div>
        )}
      </Card>
      {assignment && body && (
        <Card>
          <h2 className="font-semibold">Defend it</h2>
          <p className="mt-1 text-sm text-neutral-700">Hiring managers will test this page. Check you can answer each point.</p>
          <div className="mt-2"><Checklist items={defendItChecklist(body)} /></div>
        </Card>
      )}
      {g3 && assignment && (
        <Card>
          <ProblemDecision gateId={g3.id} problems={problems} selected={uc.selectedProblemId} version={assignment.version} />
        </Card>
      )}
    </main>
  );
}
