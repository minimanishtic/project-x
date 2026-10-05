// Concierge QA queue (SPEC 4.3, BUILD_PLAN 2.2): everything held for review before the user sees it.
import Link from "next/link";
import { adminDb } from "@/lib/admin-db";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function QaQueue() {
  // Page-level guard too: a layout check alone can be skipped on client navigation.
  await requireAdmin();
  const db = adminDb();
  const [a, m, c] = await Promise.all([
    db.from("assignments").select("user_company_id, created_at").eq("status", "admin_review"),
    db.from("outreach_messages").select("user_company_id, created_at").eq("status", "admin_review"),
    db.from("tailored_cvs").select("user_id, role_id, created_at, roles!inner(company_id)").eq("status", "admin_review"),
  ]);
  const byUc = new Map<string, { assignments: number; emails: number; oldest: string }>();
  const add = (uc: string, k: "assignments" | "emails", at: string) => {
    const v = byUc.get(uc) ?? { assignments: 0, emails: 0, oldest: at };
    v[k]++;
    if (at < v.oldest) v.oldest = at;
    byUc.set(uc, v);
  };
  for (const r of a.data ?? []) add(r.user_company_id, "assignments", r.created_at);
  for (const r of m.data ?? []) add(r.user_company_id, "emails", r.created_at);
  const rows = [...byUc.entries()].sort((x, y) => x[1].oldest.localeCompare(y[1].oldest));
  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-semibold">QA queue</h1>
      <p className="text-sm text-neutral-700">Held drafts, oldest first. Open a company to edit, then release. CVs waiting: {c.data?.length ?? 0}.</p>
      <table className="w-full text-sm">
        <thead className="text-left text-neutral-600"><tr><th>Company</th><th>Assignments</th><th>Emails</th><th>Waiting since</th></tr></thead>
        <tbody>
          {rows.map(([uc, v]) => (
            <tr key={uc} className="border-t border-neutral-100">
              <td><Link className="underline" href={`/admin/companies/${uc}`}>{uc.slice(0, 8)}</Link></td>
              <td>{v.assignments}</td>
              <td>{v.emails}</td>
              <td>{new Date(v.oldest).toLocaleString()}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={4} className="py-3 text-neutral-500">Nothing waiting.</td></tr>}
        </tbody>
      </table>
    </main>
  );
}
