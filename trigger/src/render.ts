// Re-renders an assignment PDF after a user edit (worker side; the web app never renders documents).
import { renderAssignmentPdf } from "@app/docs";
import type { Db } from "@app/integrations/db";
import { AssignmentBody } from "@app/schemas";
import { found, must } from "@app/integrations/db";

export async function renderAssignment(db: Db, upload: (path: string, bytes: Uint8Array, type: string) => Promise<void>, assignmentId: string): Promise<string> {
  const { data: a, error } = await db
    .from("assignments")
    .select("id, version, body_json, user_company_id, user_companies!inner(campaigns!inner(user_id), companies!inner(name))")
    .eq("id", assignmentId)
    .single();
  if (error || !a) throw new Error(`assignment ${assignmentId} not found`);
  const uc = a.user_companies as unknown as { campaigns: { user_id: string }; companies: { name: string } };
  const p = found(await db.from("profiles").select("cv_json").eq("user_id", uc.campaigns.user_id).single(), "profiles read");
  const name = (p?.cv_json as { name?: string } | null)?.name ?? "Candidate";
  // Idempotency key render:{doc_id}:{version} is the storage path.
  const path = `${uc.campaigns.user_id}/assignments/${a.user_company_id}/v${a.version}.pdf`;
  await upload(path, await renderAssignmentPdf(AssignmentBody.parse(a.body_json), { candidateName: name, companyName: uc.companies.name }), "application/pdf");
  must(await db.from("assignments").update({ file_path: path }).eq("id", assignmentId), "assignments update");
  return path;
}
