// SPEC 17 monitor (BUILD_PLAN 5.3): computes each signal from the database every 15 minutes and sends ops alerts
// (app -> n8n -> Slack). Thresholds are the SPEC [DEFAULT] values. Each alert key fires at most once per 6 hours.
import type { Db } from "@app/integrations/db";
import type { OpsAlert, OpsAlerter } from "@app/integrations/ops";
import { must } from "@app/integrations/db";

export const THRESHOLDS = {
  failedStepRate: 0.02, // over 2% in 1 hour
  failedStepMinCount: 2, // ignore a single failure at very low volume
  costOverBudget: 1.0, // any user over 100%
  queueDepth: 500, // claude-realtime over 500 for 15 min
  queueSustainMinutes: 15,
  gateResumeMinutes: 10,
  criticFailRate: 0.15, // per agent, over 15% in a day
  criticMinRuns: 10,
  refireHours: 6,
  dailySummaryHourUtc: 13,
} as const;

export interface MonitorDeps {
  db: Db;
  ops: OpsAlerter;
  now: () => Date;
  /** Runs waiting on the claude-realtime pools (Trigger.dev queues API); null when unavailable (local, no key). */
  queueDepth?: () => Promise<number | null>;
}

interface MonitorState {
  lastFired?: Record<string, string>;
  queueOverSince?: string | null;
}

export async function runMonitor(deps: MonitorDeps): Promise<{ fired: string[]; checked: string[] }> {
  const now = deps.now();
  const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
  const st = must(await deps.db.from("app_settings").select("value_json").eq("key", "monitor_state").maybeSingle(), "app_settings read");
  const state: MonitorState = (st?.value_json as MonitorState | null) ?? {};
  state.lastFired ??= {};
  const fired: string[] = [];
  const checked: string[] = [];

  const fire = async (key: string, alert: OpsAlert) => {
    const last = state.lastFired![key];
    if (last && now.getTime() - Date.parse(last) < THRESHOLDS.refireHours * 3_600_000) return;
    await deps.ops.send(alert);
    state.lastFired![key] = now.toISOString();
    fired.push(key);
  };

  // 1. failed_step rate over 2% in the last hour.
  checked.push("failed_step_rate");
  const [{ count: failed }, { count: steps }] = await Promise.all([
    deps.db.from("audit_log").select("id", { count: "exact", head: true }).in("action", ["stage.failed", "stage.needs_human"]).gte("created_at", ago(60)),
    deps.db.from("agent_runs").select("id", { count: "exact", head: true }).gte("created_at", ago(60)),
  ]);
  const f = failed ?? 0;
  const total = (steps ?? 0) + f;
  if (f >= THRESHOLDS.failedStepMinCount && total > 0 && f / total > THRESHOLDS.failedStepRate) {
    await fire("failed_step_rate", { level: "critical", kind: "failed_step_rate", title: `${f} of ${total} steps failed in the last hour (${((f / total) * 100).toFixed(1)}%)`, details: { failed: f, total } });
  }

  // 2. Any user over 100% of the cycle budget (the workflow pauses the campaign; this catches anything it missed).
  checked.push("cost_over_budget");
  const spend = must(await deps.db.rpc("ops_campaign_spend"), "ops_campaign_spend rpc");
  for (const c of spend ?? []) {
    if (Number(c.spent_usd) > Number(c.budget_usd) * THRESHOLDS.costOverBudget) {
      await fire(`cost_over_budget:${c.campaign_id}`, { level: "warning", kind: "cost_over_budget", title: `Campaign over budget: $${Number(c.spent_usd).toFixed(2)} of $${Number(c.budget_usd).toFixed(2)} (state ${c.state})`, details: { campaignId: c.campaign_id, paused: c.state === "paused" } });
    }
  }

  // 3. claude-realtime queue depth over 500 for 15 minutes.
  const depth = deps.queueDepth ? await deps.queueDepth().catch(() => null) : null;
  if (depth !== null) {
    checked.push("queue_depth");
    if (depth > THRESHOLDS.queueDepth) {
      state.queueOverSince ??= now.toISOString();
      if (now.getTime() - Date.parse(state.queueOverSince) >= THRESHOLDS.queueSustainMinutes * 60_000) {
        await fire("queue_depth", { level: "critical", kind: "queue_depth", title: `claude-realtime queue at ${depth} for ${THRESHOLDS.queueSustainMinutes}+ minutes`, details: { depth, since: state.queueOverSince } });
      }
    } else {
      state.queueOverSince = null;
    }
  }

  // 4. Gate resume latency over 10 minutes: decided but the workflow has not picked it up.
  checked.push("gate_resume_latency");
  const stuck = must(await deps.db.from("gates").select("id, kind, campaign_id, decided_at").eq("status", "decided").is("resumed_at", null).lte("decided_at", ago(THRESHOLDS.gateResumeMinutes)).gte("decided_at", ago(24 * 60)).limit(20), "gates read");
  if (stuck?.length) {
    await fire("gate_resume_latency", { level: "critical", kind: "gate_resume_latency", title: `${stuck.length} gate decision(s) not resumed after ${THRESHOLDS.gateResumeMinutes} minutes`, details: { gates: stuck.map((g) => ({ id: g.id, kind: g.kind, campaignId: g.campaign_id, decidedAt: g.decided_at })) } });
  }

  // 5. Critic fail rate per agent over 15% in a day (first verdict; second failures are needs_human audits).
  checked.push("critic_fail_rate");
  const runs = must(await deps.db.from("agent_runs").select("agent, critic_passed_first").not("critic_passed_first", "is", null).gte("created_at", ago(24 * 60)), "agent_runs read");
  const twice = must(await deps.db.from("audit_log").select("after_json").eq("action", "stage.needs_human").gte("created_at", ago(24 * 60)), "audit_log read");
  const per = new Map<string, { total: number; fails: number }>();
  for (const r of runs ?? []) {
    const p = per.get(r.agent) ?? { total: 0, fails: 0 };
    p.total++;
    if (!r.critic_passed_first) p.fails++;
    per.set(r.agent, p);
  }
  for (const t of twice ?? []) {
    const a = t.after_json as { agent?: string; reasons?: string[] } | null;
    if (!a?.agent || !a.reasons?.some((x) => x.startsWith("critic failed twice"))) continue;
    const p = per.get(a.agent) ?? { total: 0, fails: 0 };
    p.total++;
    p.fails++;
    per.set(a.agent, p);
  }
  for (const [agent, p] of per) {
    if (p.total >= THRESHOLDS.criticMinRuns && p.fails / p.total > THRESHOLDS.criticFailRate) {
      await fire(`critic_fail_rate:${agent}`, { level: "warning", kind: "critic_fail_rate", title: `${agent}: critic rejected ${p.fails} of ${p.total} first drafts today (${((p.fails / p.total) * 100).toFixed(0)}%)`, details: { agent, ...p } });
    }
  }

  // 6. Gmail 401: the user is emailed at once by the dispatcher; admin gets one daily summary.
  if (now.getUTCHours() === THRESHOLDS.dailySummaryHourUtc) {
    checked.push("gmail_revoked_daily");
    const { count: revoked, error: revokedError } = await deps.db.from("events").select("id", { count: "exact", head: true }).eq("name", "gmail.revoked").gte("created_at", ago(24 * 60));
    if (revokedError) throw new Error(`events count: ${revokedError.message}`);
    if ((revoked ?? 0) > 0) {
      await fire(`gmail_revoked_daily:${now.toISOString().slice(0, 10)}`, { level: "info", kind: "gmail_revoked_daily", title: `${revoked} Gmail mailbox(es) lost access in the last 24 hours`, details: { revoked } });
    }
  }

  // Apollo credits under 20%: the adapter alerts on terminal credit errors; a credits read needs the Apollo key and
  // a documented endpoint (not verified). NEEDS-KEY: APOLLO_API_KEY
  must(await deps.db.from("app_settings").upsert({ key: "monitor_state", value_json: state as never, updated_at: now.toISOString() }), "app_settings upsert");
  return { fired, checked };
}
