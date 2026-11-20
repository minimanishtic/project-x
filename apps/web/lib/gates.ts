// Gate decision service (SPEC 8: POST /api/gates/:gateId/decision). Server-side only.
import { hasActiveSubscription } from "@app/integrations/billing/events";
import type { Db } from "@app/integrations/db";
import type { CompleteToken } from "@app/integrations/trigger";
import { GateDecision } from "@app/schemas";
import { found, must, soft } from "@app/integrations/db";

export type DecideResult =
  | { status: 200; body: { ok: true } }
  | { status: 400 | 402 | 404 | 409 | 502; body: { error: string } };

export async function decideGate(
  /** report: called with an error this function turns into an answer for the user (audit O8). */
  deps: { db: Db; completeToken: CompleteToken; report?: (e: unknown) => void },
  userId: string,
  gateId: string,
  rawBody: unknown,
  /** Set when an admin decides on the user's behalf (Phase 1 admin console); recorded as the audit actor. */
  actorId: string = userId,
): Promise<DecideResult> {
  const parsed = GateDecision.safeParse(rawBody);
  if (!parsed.success) return { status: 400, body: { error: "Invalid decision." } };
  const decision = parsed.data;

  const { data: gate, error } = await deps.db
    .from("gates")
    .select("id, kind, status, token_id, campaign_id, user_company_id, campaigns!inner(user_id)")
    .eq("id", gateId)
    .maybeSingle();
  if (error) throw new Error(`gate lookup failed: ${error.message}`);
  // Not found and not owned look the same to the caller.
  if (!gate || (gate.campaigns as unknown as { user_id: string }).user_id !== userId) {
    return { status: 404, body: { error: "Gate not found." } };
  }
  if (gate.kind !== decision.kind) return { status: 400, body: { error: "Decision does not match this gate." } };
  if (gate.status !== "waiting") return { status: 409, body: { error: "This step was already decided." } };

  const scopeError = await checkScope(deps.db, gate.campaign_id, gate.user_company_id, decision);
  if (scopeError) return { status: 400, body: { error: scopeError } };
  // D145: gates never time out, so an ended subscription is what stops new work. Gate 1 (confirm profile) comes before
  // payment; an admin deciding on the user's behalf is not blocked.
  if (decision.kind !== "g1" && actorId === userId && !(await hasActiveSubscription(deps.db, userId))) {
    return { status: 402, body: { error: "Your subscription has ended. Restart it to continue; your drafts are kept." } };
  }

  // Claim the gate first so a double submit cannot complete it twice.
  const { data: claimed, error: claimErr } = await deps.db
    .from("gates")
    .update({ status: "decided", decision_json: decision as never, decided_at: new Date().toISOString() })
    .eq("id", gateId)
    .eq("status", "waiting")
    .select("id");
  if (claimErr) throw new Error(`gate claim failed: ${claimErr.message}`);
  if (!claimed?.length) return { status: 409, body: { error: "This step was already decided." } };

  try {
    await deps.completeToken(gate.token_id, decision);
  } catch (e) {
    deps.report?.(e);
    soft(await deps.db.from("gates").update({ status: "waiting", decision_json: null, decided_at: null }).eq("id", gateId), "gates update");
    return { status: 502, body: { error: `Could not resume the workflow: ${e instanceof Error ? e.message : "unknown error"}` } };
  }

  const g2 = found(await deps.db.from("gates").select("created_at").eq("id", gateId).single(), "gates read");
  soft(await deps.db.from("events").insert({
    user_id: userId,
    name: "gate.decided",
    props_json: {
      kind: decision.kind,
      byAdmin: actorId !== userId,
      minutesToDecide: g2 ? Math.round((Date.now() - Date.parse(g2.created_at)) / 60_000) : null,
      ...(decision.kind === "g2" ? { rejected: decision.companies.filter((c) => !c.approve).map((c) => c.reason ?? "other") } : {}),
      ...(decision.kind === "g3" ? { problemStatementId: decision.problemStatementId, approve: decision.approve } : {}),
    } as never,
  }), "events insert");
  must(await deps.db.from("audit_log").insert({
    actor_id: actorId,
    subject_user_id: userId,
    action: actorId === userId ? "gate.decided" : "gate.decided_by_admin",
    entity: "gates",
    entity_id: gateId,
    after_json: decision as never,
  }), "audit_log insert");
  return { status: 200, body: { ok: true } };
}

/** Every id in the decision must belong to this gate's campaign or company. */
async function checkScope(db: Db, campaignId: string, userCompanyId: string | null, d: GateDecision): Promise<string | null> {
  if (d.kind === "g2") {
    const ids = d.companies.map((c) => c.userCompanyId);
    const data = must(await db.from("user_companies").select("id").eq("campaign_id", campaignId).in("id", ids), "user_companies read");
    if ((data?.length ?? 0) !== new Set(ids).size) return "Unknown company in decision.";
  }
  if (d.kind === "g5" && userCompanyId) {
    const ids = d.messages.map((m) => m.messageId);
    const data = must(await db.from("outreach_messages").select("id").eq("user_company_id", userCompanyId).in("id", ids), "outreach_messages read");
    if ((data?.length ?? 0) !== new Set(ids).size) return "Unknown message in decision.";
  }
  if (d.kind === "g3" && userCompanyId) {
    const data = must(await db
      .from("user_problem_fits")
      .select("id")
      .eq("user_company_id", userCompanyId)
      .eq("problem_statement_id", d.problemStatementId), "user_problem_fits read");
    if (!data?.length) return "Unknown problem statement in decision.";
  }
  return null;
}
