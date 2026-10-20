"use server";

import { revalidatePath } from "next/cache";
import { serverEnv } from "@app/core/env";
import { adminDecideGate, adminEditMessage, adminRelease, setSendPause } from "@/lib/admin";
import { adminActivateSubscription, adminDeactivateManual } from "@/lib/billing";
import { adminDb } from "@/lib/admin-db";
import { requireAdmin } from "@/lib/auth";
import { runner } from "@/lib/runner";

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
  const { data: open } = await db.from("campaigns").select("id").eq("user_id", userId).neq("state", "closed").maybeSingle();
  if (open) return { ok: false, message: "This user already has an open cycle." };
  const { data: c } = await db.from("campaigns").insert({ user_id: userId, state: "draft", budget_usd: env.CAMPAIGN_BUDGET_USD }).select("id").single();
  if (!c) return { ok: false, message: "Could not create the cycle." };
  try {
    const runId = await runner.startCampaign(c.id, userId);
    await db.from("campaigns").update({ run_id: runId }).eq("id", c.id);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not start the workflow." };
  }
  await db.from("audit_log").insert({ actor_id: admin.id, subject_user_id: userId, action: "campaign.started_by_admin", entity: "campaigns", entity_id: c.id });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Cycle started." };
}

export async function retryCompanyAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const ucId = String(form.get("userCompanyId"));
  const db = adminDb();
  const { data: uc } = await db.from("user_companies").select("status, campaigns!inner(user_id)").eq("id", ucId).single();
  if (!uc || uc.status !== "failed") return { ok: false, message: "Only failed companies can be retried." };
  const userId = (uc.campaigns as unknown as { user_id: string }).user_id;
  await db.from("user_companies").update({ status: "researching" }).eq("id", ucId);
  try {
    await runner.startPipeline(ucId, userId, `pipeline:${ucId}:retry:${Date.now()}`);
  } catch (e) {
    await db.from("user_companies").update({ status: "failed" }).eq("id", ucId);
    return { ok: false, message: e instanceof Error ? e.message : "Retry failed." };
  }
  await db.from("audit_log").insert({ actor_id: admin.id, subject_user_id: userId, action: "pipeline.retried_by_admin", entity: "user_companies", entity_id: ucId });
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

/** Manual activation for concierge users (no charge, D122): access for 30 days, renewable. */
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
