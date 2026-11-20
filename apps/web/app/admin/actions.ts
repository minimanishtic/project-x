"use server";

import { revalidatePath } from "next/cache";
import { serverEnv } from "@app/core/env";
import { adminCloseCampaign, adminDecideGate, adminEditMessage, adminRelease, adminResumeCampaign, setSendPause } from "@/lib/admin";
import { adminActivateSubscription, adminDeactivateManual } from "@/lib/billing";
import { adminDb } from "@/lib/admin-db";
import { editAssignment, type Slots } from "@/lib/edits";
import { setReview } from "@/lib/engine-review";
import { adminReleaseEngine } from "@/lib/engines-admin";
import { requireAdmin } from "@/lib/auth";
import { runner } from "@/lib/runner";
import { found, must, soft } from "@app/integrations/db";

export interface ActionResult {
  ok: boolean;
  message: string;
}

export async function decideGateAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  let decision: unknown;
  try {
    decision = JSON.parse(String(form.get("decision") ?? ""));
  } catch {
    return { ok: false, message: "Decision is not valid JSON." };
  }
  const r = await adminDecideGate({ db: adminDb(), completeToken: runner.completeToken() }, admin.id, String(form.get("gateId")), decision);
  revalidatePath("/admin", "layout");
  return r.status === 200 ? { ok: true, message: "Decided. The workflow resumes." } : { ok: false, message: "error" in r.body ? r.body.error : "Failed." };
}

export async function editMessageAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    await adminEditMessage(adminDb(), admin.id, String(form.get("messageId")), { subject: String(form.get("subject") ?? ""), body: String(form.get("body") ?? "") });
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Failed." };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Saved." };
}

/** C5: edit a brief held for review. Fields: slot:<key>, heading:<key>, note. The new version stays held. */
export async function editAssignmentAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const db = adminDb();
  const assignmentId = String(form.get("assignmentId"));
  const a = must(await db.from("assignments").select("user_companies!inner(campaigns!inner(user_id))").eq("id", assignmentId).maybeSingle(), "assignments read");
  if (!a) return { ok: false, message: "Assignment not found." };
  const owner = (a.user_companies as unknown as { campaigns: { user_id: string } }).campaigns.user_id;
  const pick = (prefix: string): Slots => Object.fromEntries([...form.keys()].filter((k) => k.startsWith(prefix)).map((k) => [k.slice(prefix.length), String(form.get(k))]));
  const note = form.get("note");
  const r = await editAssignment(db, owner, assignmentId, pick("slot:"), typeof note === "string" ? note : undefined, pick("heading:"), { adminId: admin.id });
  if (r.status !== 200) return { ok: false, message: r.body.error };
  try {
    if (r.body.id) await runner.renderAssignment(r.body.id);
  } catch (e) {
    return { ok: false, message: `Saved, but the PDF could not be re-rendered: ${(e as Error).message}` };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Saved as a new version. Still held until you release." };
}

/** C2: release the bundled version of an engine so production can pin it (V9: the founder's yes). */
export async function releaseEngineAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const r = await adminReleaseEngine(adminDb(), admin.id, String(form.get("function")), String(form.get("confirm") ?? ""));
  if ("error" in r) return { ok: false, message: r.error };
  revalidatePath("/admin/engines");
  return { ok: true, message: `Released ${String(form.get("function"))} ${r.semver}. New cycles in production now use it.` };
}

/** D149: the founder's verdict on one DRAFT engine item. */
export async function reviewItemAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const status = String(form.get("status") ?? "");
  const r = await setReview(adminDb(), admin.id, String(form.get("function")), String(form.get("key")), status, String(form.get("note") ?? ""));
  if ("error" in r) return { ok: false, message: r.error };
  revalidatePath("/admin/engines/review");
  return { ok: true, message: status === "approved" ? "Approved." : status === "needs_change" ? "Marked as needing a change." : "Reopened." };
}

export async function releaseAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const c = await adminRelease(adminDb(), admin.id, String(form.get("userCompanyId")));
  revalidatePath("/admin", "layout");
  const released = `Released ${c.assignments} assignment(s), ${c.cvs} CV(s), ${c.messages} email(s).`;
  try {
    for (const gateId of c.readyGateIds) await runner.draftsReady(gateId);
  } catch (e) {
    return { ok: false, message: `${released} The "ready" email to the user could not be started: ${(e as Error).message}` };
  }
  return { ok: true, message: `${released}${c.readyGateIds.length ? " The user has been emailed." : ""}` };
}

export async function startCampaignAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const userId = String(form.get("userId"));
  const db = adminDb();
  const env = serverEnv();
  const open = must(await db.from("campaigns").select("id").eq("user_id", userId).neq("state", "closed").maybeSingle(), "campaigns read");
  if (open) return { ok: false, message: "This user already has an open cycle." };
  const c = must(await db.from("campaigns").insert({ user_id: userId, state: "draft", budget_usd: env.CAMPAIGN_BUDGET_USD }).select("id").single(), "campaigns insert");
  if (!c) return { ok: false, message: "Could not create the cycle." };
  try {
    const runId = await runner.startCampaign(c.id, userId);
    must(await db.from("campaigns").update({ run_id: runId }).eq("id", c.id), "campaigns update");
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not start the workflow." };
  }
  must(await db.from("audit_log").insert({ actor_id: admin.id, subject_user_id: userId, action: "campaign.started_by_admin", entity: "campaigns", entity_id: c.id }), "audit_log insert");
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Cycle started." };
}

export async function retryCompanyAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const ucId = String(form.get("userCompanyId"));
  const db = adminDb();
  const uc = found(await db.from("user_companies").select("status, campaigns!inner(user_id)").eq("id", ucId).single(), "user_companies read");
  if (!uc || !["failed", "stopped"].includes(uc.status)) return { ok: false, message: "Only failed or stopped companies can be retried." };
  const from = uc.status;
  const userId = (uc.campaigns as unknown as { user_id: string }).user_id;
  // Audit P7: the status change is the claim. Of two clicks only one finds the company still failed and starts a run.
  const claim = await db.from("user_companies").update({ status: "researching", stop_reason: null }).eq("id", ucId).eq("status", from).select("id");
  if (claim.error) return { ok: false, message: "Retry failed." };
  if (!claim.data?.length) return { ok: false, message: "This company is already being retried." };
  try {
    await runner.startPipeline(ucId, userId, `pipeline:${ucId}:retry:${Date.now()}`);
  } catch (e) {
    soft(await db.from("user_companies").update({ status: "failed" }).eq("id", ucId), "user_companies update");
    return { ok: false, message: e instanceof Error ? e.message : "Retry failed." };
  }
  must(await db.from("audit_log").insert({ actor_id: admin.id, subject_user_id: userId, action: "pipeline.retried_by_admin", entity: "user_companies", entity_id: ucId }), "audit_log insert");
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Retry started." };
}

export async function sendPauseAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const paused = form.get("paused") === "true";
  await setSendPause(adminDb(), admin.id, paused);
  revalidatePath("/admin", "layout");
  return { ok: true, message: paused ? "All sending is paused." : "Sending resumed." };
}

/** Starts a failed or paused cycle again where it stopped (audit P5; safe since the H5 checkpoints). */
export async function resumeCampaignAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const r = await adminResumeCampaign(adminDb(), admin.id, String(form.get("campaignId")), {
    startCampaign: (campaignId, userId, key) => runner.startCampaign(campaignId, userId, key),
    startPipeline: (userCompanyId, userId, key) => runner.startPipeline(userCompanyId, userId, key),
  });
  revalidatePath("/admin", "layout");
  if (!r.ok) return { ok: false, message: r.message };
  return { ok: true, message: r.started === "campaign" ? "Cycle resumed: its run was started again." : `Cycle resumed: ${r.companies} company run(s) started again. A cycle over its budget pauses again.` };
}

/** Way out of a failed or paused cycle (audit P5): close it, so the user can start a new one. */
export async function closeCampaignAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const r = await adminCloseCampaign(adminDb(), admin.id, String(form.get("campaignId")));
  revalidatePath("/admin", "layout");
  return r.ok ? { ok: true, message: "Cycle closed. The user can start a new one." } : { ok: false, message: r.message };
}

/** Manual activation for any user (no charge, D122, D146): access for 30 days, renewable. */
export async function activateSubscriptionAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const r = await adminActivateSubscription({ db: adminDb(), completeToken: runner.completeToken() }, admin.id, String(form.get("userId")));
  revalidatePath("/admin", "layout");
  return "ok" in r ? { ok: true, message: `Active until ${r.until.slice(0, 10)}.` } : { ok: false, message: r.error };
}

export async function deactivateSubscriptionAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const r = await adminDeactivateManual(adminDb(), admin.id, String(form.get("userId")));
  revalidatePath("/admin", "layout");
  return "ok" in r ? { ok: true, message: "Manual access ended." } : { ok: false, message: r.error };
}
