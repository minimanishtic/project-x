// SPEC 18 metrics and events (BUILD_PLAN 3.9). Events are written where things happen; metrics are computed here.
import { PRICE_USD_MONTHLY } from "@app/core";
import type { Db } from "@app/integrations/db";

export async function track(db: Db, userId: string, name: string, props: Record<string, unknown> = {}): Promise<void> {
  await db.from("events").insert({ user_id: userId, name, props_json: props as never });
}

export const APPLICATION_STATUSES = ["applied", "interviewing", "offer", "not_pursuing", "rejected"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Application status per role (BUILD_PLAN 3.10). Interview outcomes feed the north-star learning per engine version. */
export async function setApplicationStatus(db: Db, userId: string, input: { userCompanyId: string; roleId: string; status: string }) {
  if (!APPLICATION_STATUSES.includes(input.status as ApplicationStatus)) return { status: 400 as const, body: { error: "Unknown status." } };
  const { data: uc } = await db.from("user_companies").select("id, company_id, campaigns!inner(user_id, engine_version_id)").eq("id", input.userCompanyId).maybeSingle();
  const camp = uc?.campaigns as unknown as { user_id: string; engine_version_id: string | null } | undefined;
  if (!uc || camp?.user_id !== userId) return { status: 404 as const, body: { error: "Not found." } };
  const { data: role } = await db.from("roles").select("id").eq("id", input.roleId).eq("company_id", uc.company_id).maybeSingle();
  if (!role) return { status: 404 as const, body: { error: "Role not found." } };
  await db.from("applications").upsert(
    { user_id: userId, user_company_id: input.userCompanyId, role_id: input.roleId, status: input.status as ApplicationStatus, status_changed_at: new Date().toISOString() },
    { onConflict: "user_id,role_id" },
  );
  await track(db, userId, "application.status", { status: input.status, roleId: input.roleId, engineVersionId: camp.engine_version_id });
  return { status: 200 as const, body: { ok: true as const } };
}

/** Business and product metrics (SPEC 18) for the admin metrics page. */
export async function computeMetrics(db: Db, now = new Date()) {
  const [profiles, campaigns, gates, sends, subs, ledger, cancels, applications, edits, criticRuns] = await Promise.all([
    db.from("profiles").select("user_id, created_at"),
    db.from("campaigns").select("id, user_id, created_at"),
    db.from("gates").select("kind, created_at, decided_at, status, campaign_id"),
    db.from("outreach_messages").select("kind, status, sent_at, reply_type, contact_id, followup_confirmed_at, created_at, user_companies!inner(campaigns!inner(user_id, created_at))"),
    db.from("subscriptions").select("user_id, status"),
    db.from("usage_ledger").select("user_id, cost_usd, is_fixture, created_at"),
    db.from("events").select("props_json").eq("name", "billing.cancel_reason"),
    db.from("applications").select("status"),
    db.from("draft_edits").select("entity"),
    db.from("agent_runs").select("agent, critic_score").in("agent", ["A8", "A12"]),
  ]);
  const ms = (a: string, b: string) => Date.parse(b) - Date.parse(a);
  const decided = (gates.data ?? []).filter((g) => g.decided_at);
  const byKind: Record<string, number[]> = {};
  for (const g of decided) (byKind[g.kind] ??= []).push(ms(g.created_at, g.decided_at!) / 60_000);
  const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]! : null);

  // Activation: onboarding done and Gate 2 approved within 48 hours of sign-up (SPEC 18).
  const signup = new Map((profiles.data ?? []).map((p) => [p.user_id, p.created_at]));
  const campaignUser = new Map((campaigns.data ?? []).map((c) => [c.id, c.user_id]));
  const firstG2 = new Map<string, string>();
  for (const g of decided) {
    if (g.kind !== "g2") continue;
    const u = campaignUser.get(g.campaign_id);
    if (u && (!firstG2.has(u) || g.decided_at! < firstG2.get(u)!)) firstG2.set(u, g.decided_at!);
  }
  const activated = [...firstG2.entries()].filter(([u, t]) => signup.has(u) && ms(signup.get(u)!, t) <= 48 * 3_600_000);
  const initials = (sends.data ?? []).filter((m) => m.kind === "initial" && m.status === "sent");
  const firstSend = new Map<string, string>();
  for (const m of initials) {
    const u = (m.user_companies as unknown as { campaigns: { user_id: string } }).campaigns.user_id;
    if (!firstSend.has(u) || m.sent_at! < firstSend.get(u)!) firstSend.set(u, m.sent_at!);
  }
  const live = (ledger.data ?? []).filter((r) => !r.is_fixture);
  const month = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const activeSubs = (subs.data ?? []).filter((s) => ["active", "trialing"].includes(s.status));
  const costPerUser = activeSubs.map((s) => live.filter((r) => r.user_id === s.user_id && r.created_at >= month).reduce((a, r) => a + Number(r.cost_usd), 0));
  const replies = initials.filter((m) => m.reply_type).length;
  const reasons: Record<string, number> = {};
  for (const c of cancels.data ?? []) {
    const r = (c.props_json as { reason?: string }).reason ?? "unknown";
    reasons[r] = (reasons[r] ?? 0) + 1;
  }
  const critic = criticRuns.data ?? [];
  return {
    users: signup.size,
    activationRate: signup.size ? activated.length / signup.size : 0,
    medianHoursToFirstSend: median([...firstSend.entries()].map(([u, t]) => ms(signup.get(u) ?? t, t) / 3_600_000)),
    medianMinutesPerGate: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, median(v)])),
    sends: initials.length,
    replyRate: initials.length ? replies / initials.length : 0,
    interviews: (applications.data ?? []).filter((a) => ["interviewing", "offer"].includes(a.status)).length,
    edits: (edits.data ?? []).length,
    criticMedianScore: median(critic.map((c) => Number(c.critic_score)).filter((x) => !Number.isNaN(x) && x > 0)),
    activeSubscriptions: activeSubs.length,
    grossMarginPerUserUsd: costPerUser.length ? PRICE_USD_MONTHLY - costPerUser.reduce((a, b) => a + b, 0) / costPerUser.length : null,
    cancellationReasons: reasons,
  };
}
