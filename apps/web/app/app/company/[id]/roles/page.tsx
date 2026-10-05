import { notFound } from "next/navigation";
import { Card, PageTitle } from "@/components/ui";
import { adminDb, signedUrl } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { ownedCompany, rolesWithCvs, waitingGates } from "@/lib/data";
import { RolesDecision } from "../../../gate-actions";

export const dynamic = "force-dynamic";

export default async function RolesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/app/company/${id}/roles`);
  const db = adminDb();
  const uc = await ownedCompany(db, user.id, id);
  if (!uc) notFound();
  const [roles, gates] = await Promise.all([rolesWithCvs(db, user.id, uc.company.id), waitingGates(db, uc.campaignId)]);
  const g4 = gates.find((g) => g.kind === "g4" && g.user_company_id === id);
  const links = await Promise.all(roles.map(async (r) => ({ pdf: await signedUrl(r.cvs[0]?.pdf_path ?? null), docx: await signedUrl(r.cvs[0]?.docx_path ?? null) })));
  return (
    <main className="space-y-4">
      <PageTitle title={`Roles at ${uc.company.name}`} sub="Each CV is tailored from your own CV. We never add employers, titles, dates or numbers." />
      {roles.length === 0 && <Card><p className="text-sm text-neutral-700">No matching open roles yet, or CVs are being reviewed by our team.</p></Card>}
      {roles.map((r, i) => (
        <Card key={r.id}>
          <h2 className="font-semibold">{r.title}</h2>
          <p className="text-sm text-neutral-600">{r.location ?? "Location not stated"} <a className="underline" href={r.url} target="_blank" rel="noreferrer">Job posting</a></p>
          <p className="mt-2 flex gap-3 text-sm">
            {links[i]!.pdf && <a className="underline" href={links[i]!.pdf!}>CV (PDF)</a>}
            {links[i]!.docx && <a className="underline" href={links[i]!.docx!}>CV (Word)</a>}
          </p>
        </Card>
      ))}
      {g4 && <Card><RolesDecision gateId={g4.id} roles={roles.map((r) => ({ id: r.id, title: r.title }))} /></Card>}
    </main>
  );
}
