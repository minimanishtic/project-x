import { notFound } from "next/navigation";
import { adminDb, signedUrl } from "@/lib/admin-db";
import { ASSIGNMENT_LAYOUTS, AssignmentBody } from "@app/schemas";
import { editAssignmentAction, editMessageAction, releaseAction, retryCompanyAction } from "../../actions";
import { ActionForm } from "../../action-form";
import { requireAdmin } from "@/lib/auth";
import { must } from "@app/integrations/db";

export const dynamic = "force-dynamic";

interface Claim { id: string; section: string; text: string; source_url: string; observed_at: string }
interface Fit { criteria: { id: string; score: number; weight: number; judge: string; reason: string }[]; fit_score: number; band: string; escalated: boolean }

export default async function AdminCompany({ params }: { params: Promise<{ ucId: string }> }) {
  // Page-level guard too: a layout check alone can be skipped on client navigation.
  await requireAdmin();
  const { ucId } = await params;
  const db = adminDb();
  const uc = must(await db
    .from("user_companies")
    .select("id, status, stop_reason, fit_breakdown_json, why_you, selected_problem_id, campaign_id, companies!inner(id, name, domain, brief_json, brief_refreshed_at), campaigns!inner(user_id)")
    .eq("id", ucId)
    .maybeSingle(), "user_companies read");
  if (!uc) notFound();
  const co = uc.companies as unknown as { id: string; name: string; domain: string; brief_json: { claims?: Claim[]; verdict?: string; limited_sources?: boolean } | null };
  const userId = (uc.campaigns as unknown as { user_id: string }).user_id;
  const [{ data: fits }, { data: assignments }, { data: msgs }, { data: roles }, { data: signals }] = await Promise.all([
    db.from("user_problem_fits").select("id, matching_win_id, problem_statements!inner(id, statement, evidence_json)").eq("user_company_id", ucId),
    db.from("assignments").select("id, version, status, file_path, released_to_user, body_json").eq("user_company_id", ucId).order("version", { ascending: false }),
    db.from("outreach_messages").select("id, kind, channel, status, subject, body, released_to_user, contacts!inner(name, title, email, linkedin_url)").eq("user_company_id", ucId).order("kind"),
    db.from("roles").select("id, title, url, source, tailored_cvs(id, status, pdf_path, docx_path, user_id)").eq("company_id", co.id),
    db.from("company_signals").select("type, source_url, observed_at, value_json").eq("company_id", co.id).order("observed_at", { ascending: false }),
  ]);
  const fit = uc.fit_breakdown_json as unknown as Fit | null;
  const assignmentLinks = await Promise.all((assignments ?? []).map((a) => signedUrl(a.file_path)));
  // C5: the newest version, while held, can be edited before release.
  const heldDraft = assignments?.[0]?.status === "admin_review" && !assignments[0].released_to_user ? assignments[0] : null;
  const heldBody = heldDraft ? AssignmentBody.safeParse(heldDraft.body_json) : null;
  return (
    <main className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">{co.name} <span className="text-base text-neutral-500">{co.domain}</span></h1>
        <p className="text-sm text-neutral-700">Status: {uc.status}{uc.stop_reason ? ` (${uc.stop_reason.replaceAll("_", " ")})` : ""} | Verdict: {co.brief_json?.verdict ?? "no brief"}{co.brief_json?.limited_sources ? " (limited sources)" : ""}</p>
        <div className="mt-3 flex gap-6">
          <ActionForm action={releaseAction} submit="Release drafts to the user" hidden={{ userCompanyId: ucId }} />
          {["failed", "stopped"].includes(uc.status) && <ActionForm action={retryCompanyAction} submit="Retry this company" hidden={{ userCompanyId: ucId }} />}
        </div>
      </div>
      {fit && (
        <section>
          <h2 className="font-semibold">Fit {fit.fit_score} ({fit.band}{fit.escalated ? ", escalated" : ""})</h2>
          <ul className="text-sm">{fit.criteria.map((c) => <li key={c.id}>{c.id}: {c.score} x {c.weight} ({c.judge}) {c.reason}</li>)}</ul>
          <p className="mt-1 text-sm">Why you: {uc.why_you}</p>
        </section>
      )}
      <section>
        <h2 className="font-semibold">Signals</h2>
        <ul className="text-sm">{(signals ?? []).map((s, i) => <li key={i}>{s.type}, {s.observed_at.slice(0, 10)}: <a className="underline" href={s.source_url}>{s.source_url}</a></li>)}</ul>
      </section>
      <section>
        <h2 className="font-semibold">Brief (cited claims)</h2>
        <ul className="text-sm">{(co.brief_json?.claims ?? []).map((c) => <li key={c.id}>[{c.id}] {c.section}: {c.text} (<a className="underline" href={c.source_url}>source</a>, {c.observed_at})</li>)}</ul>
      </section>
      <section>
        <h2 className="font-semibold">Problems</h2>
        <ul className="text-sm">
          {(fits ?? []).map((f) => {
            const ps = f.problem_statements as unknown as { id: string; statement: string };
            return <li key={f.id}>{ps.statement} <span className="text-neutral-500">(problem {ps.id}, win {f.matching_win_id}){ps.id === uc.selected_problem_id ? " selected" : ""}</span></li>;
          })}
        </ul>
      </section>
      <section>
        <h2 className="font-semibold">Assignments</h2>
        <ul className="text-sm">
          {(assignments ?? []).map((a, i) => (
            <li key={a.id}>v{a.version} {a.status}{a.released_to_user ? "" : " (held for QA)"} {assignmentLinks[i] && <a className="underline" href={assignmentLinks[i]!}>PDF</a>}</li>
          ))}
        </ul>
        {heldDraft && heldBody?.success && (
          <div className="mt-3 rounded border border-neutral-200 p-3">
            <p className="text-sm font-medium">Edit v{heldDraft.version} before release ({heldBody.data.word_count} words)</p>
            <ActionForm action={editAssignmentAction} submit="Save new version" hidden={{ assignmentId: heldDraft.id }}>
              {ASSIGNMENT_LAYOUTS[heldBody.data.layout].sections.filter((sec) => sec.key in heldBody.data.slots).map((sec) => (
                <label key={sec.key} className="block text-sm">
                  <span className="text-neutral-600">{sec.label}</span>
                  {heldBody.data.headings?.[sec.key] !== undefined && (
                    <input name={`heading:${sec.key}`} defaultValue={heldBody.data.headings[sec.key]} className="mt-1 w-full rounded border border-neutral-300 p-1 text-sm font-medium" />
                  )}
                  <textarea name={`slot:${sec.key}`} rows={sec.rows} defaultValue={heldBody.data.slots[sec.key] ?? ""} className="mt-1 w-full rounded border border-neutral-300 p-2 text-sm" />
                </label>
              ))}
              {heldBody.data.layout === "kb_brief" && (
                <label className="block text-sm">
                  <span className="text-neutral-600">Note</span>
                  <textarea name="note" rows={3} defaultValue={heldBody.data.note ?? ""} className="mt-1 w-full rounded border border-neutral-300 p-2 text-sm" />
                </label>
              )}
            </ActionForm>
          </div>
        )}
      </section>
      <section>
        <h2 className="font-semibold">Roles and tailored CVs</h2>
        <ul className="text-sm">
          {(roles ?? []).map((r) => (
            <li key={r.id}>{r.title} ({r.source}) <a className="underline" href={r.url}>posting</a> | role id {r.id} | CVs: {(r.tailored_cvs as unknown as { status: string; user_id: string }[]).filter((t) => t.user_id === userId).map((t) => t.status).join(", ") || "none"}</li>
          ))}
        </ul>
      </section>
      <section className="space-y-4">
        <h2 className="font-semibold">Outreach drafts</h2>
        {(msgs ?? []).map((m) => {
          const ct = m.contacts as unknown as { name: string; title: string; email: string | null; linkedin_url: string | null };
          return (
            <div key={m.id} className="rounded border border-neutral-200 p-3">
              <p className="text-sm">{m.kind}{m.channel === "linkedin" ? " (LinkedIn)" : ""} to {ct.name}, {ct.title} ({ct.email ?? ct.linkedin_url ?? "no address"}) | {m.status}{m.released_to_user ? "" : " (held for QA)"} | id {m.id}</p>
              <ActionForm action={editMessageAction} submit="Save edit" hidden={{ messageId: m.id }}>
                <input name="subject" defaultValue={m.subject ?? ""} className="w-full rounded border border-neutral-300 p-1 text-sm" />
                <textarea name="body" rows={6} defaultValue={m.body} className="w-full rounded border border-neutral-300 p-2 text-sm" />
              </ActionForm>
            </div>
          );
        })}
      </section>
    </main>
  );
}
