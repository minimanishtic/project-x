import { notFound } from "next/navigation";
import { sameNumbers } from "@app/core";
import type { CanonicalCv, TailoredCv } from "@app/schemas";
import { Card, PageTitle } from "@/components/ui";
import { adminDb, signedUrl } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { ownedCompany, rolesWithCvs, waitingGates } from "@/lib/data";
import { ApplicationStatus, RolesDecision } from "../../../gate-actions";
import { found, must } from "@app/integrations/db";

export const dynamic = "force-dynamic";

export default async function RolesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/app/company/${id}/roles`);
  const db = adminDb();
  const uc = await ownedCompany(db, user.id, id);
  if (!uc) notFound();
  const [roles, gates] = await Promise.all([rolesWithCvs(db, user.id, uc.company.id), waitingGates(db, uc.campaignId)]);
  const g4 = gates.find((g) => g.kind === "g4" && g.user_company_id === id);
  const prof = found(await db.from("profiles").select("cv_json").eq("user_id", user.id).single(), "profiles read");
  const source = prof?.cv_json as CanonicalCv | null;
  const bulletById = new Map((source?.roles ?? []).flatMap((r) => r.bullets.map((b) => [b.id, b.text] as const)));
  const cvIds = roles.map((r) => r.cvs[0]?.id).filter(Boolean) as string[];
  const { data: cvRows } = cvIds.length ? await db.from("tailored_cvs").select("id, cv_json").in("id", cvIds) : { data: [] };
  const tailoredById = new Map((cvRows ?? []).map((c) => [c.id, c.cv_json as unknown as TailoredCv]));
  const apps = must(await db.from("applications").select("role_id, status").eq("user_id", user.id), "applications read");
  const appStatus = new Map((apps ?? []).map((a) => [a.role_id, a.status]));
  const links = await Promise.all(roles.map(async (r) => ({ pdf: await signedUrl(r.cvs[0]?.pdf_path ?? null), docx: await signedUrl(r.cvs[0]?.docx_path ?? null) })));
  return (
    <main className="space-y-4">
      <PageTitle title={`Roles at ${uc.company.name}`} sub="Each CV is tailored from your own CV. We never add employers, titles, dates or numbers." />
      {roles.length === 0 && <Card><p className="text-sm text-neutral-700">No matching open roles yet, or CVs are being reviewed by our team.</p></Card>}
      {roles.map((r, i) => (
        <Card key={r.id}>
          <h2 className="font-semibold">{r.title}</h2>
          <p className="text-sm text-neutral-600">{r.location ?? "Location not stated"} <a className="underline" href={r.url} target="_blank" rel="noreferrer">Job posting</a></p>
          <div className="mt-1"><ApplicationStatus userCompanyId={id} roleId={r.id} current={appStatus.get(r.id) ?? null} /></div>
          <p className="mt-2 flex gap-3 text-sm">
            {links[i]!.pdf && <a className="underline" href={links[i]!.pdf!}>CV (PDF)</a>}
            {links[i]!.docx && <a className="underline" href={links[i]!.docx!}>CV (Word)</a>}
          </p>
          {(() => {
            const t = r.cvs[0] ? tailoredById.get(r.cvs[0].id) : undefined;
            if (!t) return null;
            return (
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-neutral-700">What changed from your CV</summary>
                <ul className="mt-2 space-y-2">
                  {t.roles.flatMap((role) =>
                    role.bullets.map((b, j) => {
                      const src = bulletById.get(b.source_bullet_ids[0] ?? "") ?? "";
                      const same = src === b.text;
                      return (
                        <li key={`${role.source_role_id}-${j}`} className="rounded border border-neutral-100 p-2">
                          {!same && <p className="text-neutral-500 line-through">{src}</p>}
                          <p>{b.text}</p>
                          <p className="text-xs text-green-800">{same ? "Unchanged" : sameNumbers(src, b.text) ? "Fact-locked: same numbers as your CV" : "Check: numbers differ"}</p>
                        </li>
                      );
                    }),
                  )}
                </ul>
              </details>
            );
          })()}
        </Card>
      ))}
      {g4 && <Card><RolesDecision gateId={g4.id} roles={roles.map((r) => ({ id: r.id, title: r.title }))} /></Card>}
    </main>
  );
}
