import { notFound } from "next/navigation";
import { sameNumbers } from "@app/core";
import type { CanonicalCv, TailoredCv } from "@app/schemas";
import { Download } from "lucide-react";
import { ButtonLink, Card, Empty, PageTitle } from "@/components/blocks";
import { CompanyNav } from "@/components/company-nav";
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
    <main className="space-y-5">
      <PageTitle title={`Roles at ${uc.company.name}`} sub="Each CV is tailored from your own CV. We never add employers, titles, dates or numbers." back={{ href: "/app", label: "Dashboard" }} />
      <CompanyNav id={id} active="roles" />
      {roles.length === 0 && <Empty>No matching open roles yet, or CVs are being reviewed by our team.</Empty>}
      {roles.map((r, i) => (
        <Card key={r.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight">{r.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{r.location ?? "Location not stated"} <a className="link" href={r.url} target="_blank" rel="noreferrer">Job posting</a></p>
            </div>
            <ApplicationStatus userCompanyId={id} roleId={r.id} current={appStatus.get(r.id) ?? null} />
          </div>
          {(links[i]!.pdf || links[i]!.docx) && (
            <p className="mt-4 flex flex-wrap gap-2 text-sm">
              {links[i]!.pdf && <ButtonLink href={links[i]!.pdf!} variant="outline" size="sm" external><Download aria-hidden />CV (PDF)</ButtonLink>}
              {links[i]!.docx && <ButtonLink href={links[i]!.docx!} variant="outline" size="sm" external><Download aria-hidden />CV (Word)</ButtonLink>}
            </p>
          )}
          {(() => {
            const t = r.cvs[0] ? tailoredById.get(r.cvs[0].id) : undefined;
            if (!t) return null;
            return (
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">What changed from your CV</summary>
                <ul className="mt-3 space-y-2">
                  {t.roles.flatMap((role) =>
                    role.bullets.map((b, j) => {
                      const src = bulletById.get(b.source_bullet_ids[0] ?? "") ?? "";
                      const same = src === b.text;
                      const safe = same || sameNumbers(src, b.text);
                      return (
                        <li key={`${role.source_role_id}-${j}`} className="rounded-lg border border-border p-3 leading-relaxed">
                          {!same && <p className="text-muted-foreground line-through">{src}</p>}
                          <p>{b.text}</p>
                          <p className={`mt-1 text-xs font-medium ${safe ? "text-done-foreground" : "text-needs-foreground"}`}>{same ? "Unchanged" : sameNumbers(src, b.text) ? "Fact-locked: same numbers as your CV" : "Check: numbers differ"}</p>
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
      {g4 && <Card className="border-needs-border"><RolesDecision gateId={g4.id} roles={roles.map((r) => ({ id: r.id, title: r.title }))} /></Card>}
    </main>
  );
}
