// SPEC 17 alerts (BUILD_PLAN 5.3 exit: every alert fired once in test). Uses a clock in 2031 so rows from other
// suites fall outside every window; only rows this file writes at that time count.
import type pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createOpsAlerter, type OpsAlert } from "@app/integrations/ops";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { runMonitor, THRESHOLDS } from "../src/monitor";
import { recordRunFailure } from "../src/workflow";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let user: string, campaign: string;
const NOW = new Date("2031-03-03T13:05:00Z");
const at = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();

/** Real alerter with a fake n8n webhook, so payload shape and redaction are exercised too. */
function alerts() {
  const got: (OpsAlert & { env: string })[] = [];
  const ops = createOpsAlerter({ webhookUrl: "https://n8n.example.test/webhook/alerts", appEnv: "test", fetchImpl: (async (_u: string, init: RequestInit) => { got.push(JSON.parse(String(init.body))); return new Response("ok"); }) as never });
  return { got, ops };
}

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  user = await createUser(pgc, "monitor");
  campaign = (await pgc.query(`insert into campaigns (user_id, state, budget_usd) values ($1,'active',30) returning id`, [user])).rows[0].id;
});
beforeEach(async () => {
  await pgc.query(`update app_settings set value_json='{}' where key='monitor_state'`);
});
afterAll(async () => {
  await pgc.query(`delete from audit_log where subject_user_id=$1 or (action like 'stage.%' and created_at > '2031-01-01')`, [user]);
  await pgc.query(`delete from agent_runs where created_at > '2031-01-01'`);
  await pgc.query(`delete from events where created_at > '2031-01-01'`);
  await pgc.query(`delete from auth.users where id=$1`, [user]);
  await pgc.query(`update app_settings set value_json='{}' where key='monitor_state'`);
  await pgc.end();
});

describe("SPEC 17 monitor", () => {
  it("is quiet when nothing is wrong", async () => {
    const a = alerts();
    const r = await runMonitor({ db, ops: a.ops, now: () => NOW, queueDepth: async () => 3 });
    expect(r.checked).toEqual(["failed_step_rate", "cost_over_budget", "queue_depth", "gate_resume_latency", "critic_fail_rate", "gmail_revoked_daily"]);
    expect(r.fired.filter((k) => !k.startsWith("cost_over_budget:"))).toEqual([]);
  });

  it("fires failed_step_rate over 2% in an hour", async () => {
    for (let i = 0; i < 40; i++) await pgc.query(`insert into agent_runs (user_id, campaign_id, agent, prompt_version, input_hash, created_at) values ($1,$2,'A5','v1','h',$3)`, [user, campaign, at(30)]);
    await pgc.query(`insert into audit_log (subject_user_id, action, entity, created_at) values ($1,'stage.failed','user_companies',$2), ($1,'stage.failed','user_companies',$2)`, [user, at(20)]);
    const a = alerts();
    expect((await runMonitor({ db, ops: a.ops, now: () => NOW })).fired).toContain("failed_step_rate");
    expect(a.got.find((x) => x.kind === "failed_step_rate")).toMatchObject({ level: "critical", env: "test", title: "2 of 42 steps failed in the last hour (4.8%)" });
  });

  it("fires cost_over_budget for a campaign over 100%", async () => {
    await pgc.query(`insert into usage_ledger (user_id, campaign_id, step, vendor, cost_usd, is_fixture) values ($1,$2,'s','anthropic',31,false), ($1,$2,'s','anthropic',500,true)`, [user, campaign]);
    const a = alerts();
    expect((await runMonitor({ db, ops: a.ops, now: () => NOW })).fired).toContain(`cost_over_budget:${campaign}`);
    expect(a.got.find((x) => x.kind === "cost_over_budget")?.title).toMatch(/\$31\.00 of \$30\.00/);
  });

  it("fires queue_depth only after 15 minutes over 500", async () => {
    const a = alerts();
    expect((await runMonitor({ db, ops: a.ops, now: () => NOW, queueDepth: async () => 600 })).fired).not.toContain("queue_depth");
    const later = new Date(NOW.getTime() + THRESHOLDS.queueSustainMinutes * 60_000);
    expect((await runMonitor({ db, ops: a.ops, now: () => later, queueDepth: async () => 650 })).fired).toContain("queue_depth");
  });

  it("fires gate_resume_latency for a decision not picked up in 10 minutes", async () => {
    await pgc.query(`insert into gates (campaign_id, kind, token_id, status, decided_at) values ($1,'g2',$2,'decided',$3)`, [campaign, `tok-mon-${user}`, at(12)]);
    const a = alerts();
    expect((await runMonitor({ db, ops: a.ops, now: () => NOW })).fired).toContain("gate_resume_latency");
    await pgc.query(`update gates set resumed_at=$2 where token_id=$1`, [`tok-mon-${user}`, at(11)]);
    await pgc.query(`update app_settings set value_json='{}' where key='monitor_state'`);
    expect((await runMonitor({ db, ops: alerts().ops, now: () => NOW })).fired).not.toContain("gate_resume_latency");
  });

  it("fires critic_fail_rate per agent over 15% in a day", async () => {
    for (let i = 0; i < 10; i++) await pgc.query(`insert into agent_runs (user_id, agent, prompt_version, input_hash, critic_passed_first, created_at) values ($1,'A8','v1','h',$2,$3)`, [user, i >= 8, at(120)]);
    await pgc.query(`insert into audit_log (subject_user_id, action, entity, after_json, created_at) values ($1,'stage.needs_human','user_companies','{"agent":"A12","reasons":["critic failed twice: x"]}',$2)`, [user, at(90)]);
    const a = alerts();
    const r = await runMonitor({ db, ops: a.ops, now: () => NOW });
    expect(r.fired).toContain("critic_fail_rate:A8");
    expect(r.fired).not.toContain("critic_fail_rate:A12"); // 1 run is under the minimum sample
    expect(a.got.find((x) => x.kind === "critic_fail_rate")?.title).toBe("A8: critic rejected 8 of 10 first drafts today (80%)");
  });

  it("sends the daily Gmail 401 summary at 13:00 UTC", async () => {
    await pgc.query(`insert into events (user_id, name, created_at) values ($1,'gmail.revoked',$2)`, [user, at(60)]);
    const a = alerts();
    expect((await runMonitor({ db, ops: a.ops, now: () => NOW })).fired).toContain("gmail_revoked_daily:2031-03-03");
    expect(a.got.find((x) => x.kind === "gmail_revoked_daily")).toMatchObject({ level: "info", title: "1 Gmail mailbox(es) lost access in the last 24 hours" });
  });

  it("does not repeat an alert within 6 hours", async () => {
    const a = alerts();
    const first = await runMonitor({ db, ops: a.ops, now: () => NOW });
    const again = await runMonitor({ db, ops: a.ops, now: () => new Date(NOW.getTime() + 60 * 60_000) });
    expect(first.fired.length).toBeGreaterThan(0);
    expect(again.fired.filter((k) => first.fired.includes(k))).toEqual([]);
  });

  it("a run that fails after all retries marks the company failed, audits it and alerts", async () => {
    const co = (await pgc.query(`insert into companies (domain, name) values ($1,'Fail Co') returning id`, [`fail-${user}.test`])).rows[0].id;
    const uc = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'researching') returning id`, [campaign, co])).rows[0].id;
    const a = alerts();
    await recordRunFailure(db, a.ops, { userCompanyId: uc, error: new Error("Apify actor timed out") });
    expect((await pgc.query(`select status from user_companies where id=$1`, [uc])).rows[0].status).toBe("failed");
    expect((await pgc.query(`select subject_user_id, after_json from audit_log where action='stage.failed' and entity_id=$1`, [uc])).rows[0]).toMatchObject({ subject_user_id: user, after_json: { error: "Apify actor timed out" } });
    expect(a.got[0]).toMatchObject({ kind: "run_failed", level: "warning" });
    await pgc.query(`delete from user_companies where id=$1`, [uc]);
    await pgc.query(`delete from companies where id=$1`, [co]);
  });

  // Audit P5: a campaign-level failure set no state, so the user saw "shortlisting" forever.
  it("marks the campaign failed when its own run fails after retries, and remembers where it was", async () => {
    await pgc.query(`update campaigns set state='shortlisting', resume_state=null where id=$1`, [campaign]);
    const a = alerts();
    await recordRunFailure(db, a.ops, { campaignId: campaign, error: new Error("shortlist: upstream timed out") });
    expect((await pgc.query(`select state, resume_state from campaigns where id=$1`, [campaign])).rows[0]).toEqual({ state: "failed", resume_state: "shortlisting" });
    expect(a.got[0]).toMatchObject({ kind: "run_failed", level: "warning" });
    // A second failure report does not lose where it was.
    await recordRunFailure(db, a.ops, { campaignId: campaign, error: new Error("again") });
    expect((await pgc.query(`select state, resume_state from campaigns where id=$1`, [campaign])).rows[0]).toEqual({ state: "failed", resume_state: "shortlisting" });
    await pgc.query(`update campaigns set state='active', resume_state=null where id=$1`, [campaign]);
  });

  it("leaves the campaign's state alone when one company's run fails", async () => {
    const co = (await pgc.query(`insert into companies (name, domain) values ('P5 Co', $1) returning id`, [`p5-${Date.now()}.test`])).rows[0].id;
    const uc = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'researching') returning id`, [campaign, co])).rows[0].id;
    await recordRunFailure(db, alerts().ops, { userCompanyId: uc, error: new Error("x") });
    expect((await pgc.query(`select state from campaigns where id=$1`, [campaign])).rows[0].state).toBe("active");
    await pgc.query(`delete from user_companies where id=$1`, [uc]);
    await pgc.query(`delete from companies where id=$1`, [co]);
  });
});
