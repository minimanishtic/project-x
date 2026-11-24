// Audit W2: starting a cycle checked, inserted and then started the run with no error handling and no unique index.
// A failed start left a "draft" row (the dashboard showed "Running" forever and every retry got "already active"),
// and two requests at once started two runs.
import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { SYNTHETIC_CV } from "../../../trigger/test/synthetic";
import { adminCloseCampaign, adminResumeCampaign } from "../lib/admin";
import { startCycle } from "../lib/campaign-start";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let userId: string;
const campaigns = async () => (await pgc.query(`select id, state, run_id from campaigns where user_id=$1 order by created_at`, [userId])).rows;

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  userId = await createUser(pgc, "cyclestart");
  await pgc.query(`update profiles set cv_json=$2 where user_id=$1`, [userId, SYNTHETIC_CV]);
  await pgc.query(`insert into subscriptions (user_id, provider, status, provider_status, current_period_end) values ($1,'razorpay','active','active', now() + interval '30 days')`, [userId]);
});
beforeEach(async () => {
  await pgc.query(`delete from campaigns where user_id=$1`, [userId]);
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id=$1`, [userId]);
  await pgc.end();
});

describe("starting a cycle (audit W2)", () => {
  it("creates one campaign and stores the run that works on it", async () => {
    const start = vi.fn(async () => "run_1");
    const r = await startCycle(db, userId, { start, budgetUsd: 30 });
    expect(r).toMatchObject({ status: 201, body: { runId: "run_1" } });
    expect(await campaigns()).toEqual([{ id: (r.body as { campaignId: string }).campaignId, state: "draft", run_id: "run_1" }]);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("does not start while a newly uploaded CV is still being read (FB4)", async () => {
    // The preferences step is open while the CV is read in the background, so "Start" can be reached before the
    // reading is done. A search started now would run on the old CV and have it replaced under it.
    const before = (await pgc.query(`select cv_status from profiles where user_id=$1`, [userId])).rows[0].cv_status;
    await pgc.query(`update profiles set cv_status='parsing' where user_id=$1`, [userId]);
    try {
      const start = vi.fn(async () => "run_1");
      expect(await startCycle(db, userId, { start, budgetUsd: 30 })).toEqual({ status: 409, body: { error: "We are still reading your CV. Start when it is done." } });
      expect(start).not.toHaveBeenCalled();
      expect(await campaigns()).toEqual([]);
    } finally {
      await pgc.query(`update profiles set cv_status=$2 where user_id=$1`, [userId, before]);
    }
  });

  it("refuses a second cycle while one is open", async () => {
    await startCycle(db, userId, { start: async () => "run_1", budgetUsd: 30 });
    const start = vi.fn(async () => "run_2");
    expect(await startCycle(db, userId, { start, budgetUsd: 30 })).toMatchObject({ status: 409, body: { error: "You already have an active cycle." } });
    expect(start).not.toHaveBeenCalled();
    expect(await campaigns()).toHaveLength(1);
  });

  it("starts one cycle when two requests arrive at once", async () => {
    const start = vi.fn(async () => { await new Promise((r) => setTimeout(r, 50)); return "run_x"; });
    const results = await Promise.all([startCycle(db, userId, { start, budgetUsd: 30 }), startCycle(db, userId, { start, budgetUsd: 30 })]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(start).toHaveBeenCalledTimes(1);
    expect(await campaigns()).toHaveLength(1);
  });

  it("the database itself allows only one open cycle per user", async () => {
    await pgc.query(`insert into campaigns (user_id, state) values ($1,'closed'), ($1,'closed'), ($1,'active')`, [userId]);
    await expect(pgc.query(`insert into campaigns (user_id, state) values ($1,'draft')`, [userId])).rejects.toThrow(/campaigns_one_open_per_user/);
  });

  it("when the run cannot be started, leaves no campaign behind and the next try works", async () => {
    const logged: unknown[] = [];
    const failed = await startCycle(db, userId, { start: async () => { throw new Error("worker unreachable"); }, budgetUsd: 30, log: (e) => logged.push(e) });
    expect(failed).toEqual({ status: 503, body: { error: "We could not start your search. Try again in a minute." } });
    expect(await campaigns()).toEqual([]);
    expect(logged).toHaveLength(1);
    expect((await startCycle(db, userId, { start: async () => "run_2", budgetUsd: 30 })).status).toBe(201);
  });

  it("picks up a cycle that was created but never started, instead of answering 'already active' forever", async () => {
    const stuck = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'draft') returning id`, [userId])).rows[0].id;
    const start = vi.fn(async () => "run_3");
    expect(await startCycle(db, userId, { start, budgetUsd: 30 })).toEqual({ status: 201, body: { campaignId: stuck, runId: "run_3" } });
    expect(start).toHaveBeenCalledWith(stuck, userId);
    expect(await campaigns()).toEqual([{ id: stuck, state: "draft", run_id: "run_3" }]);
  });

  // Audit P5: a failed cycle had no way out: the user could not start again and nobody could close it.
  it("tells the user a failed cycle is with our team, and lets an admin close it so a new one can start", async () => {
    const failed = (await pgc.query(`insert into campaigns (user_id, state, resume_state, run_id) values ($1,'failed','shortlisting','run_old') returning id`, [userId])).rows[0].id;
    expect(await startCycle(db, userId, { start: vi.fn(), budgetUsd: 30 })).toEqual({ status: 409, body: { error: "Your last search stopped because of a problem on our side. Our team has been alerted and will get you going again.", campaignId: failed } });
    const admin = await createUser(pgc, "cycleadmin");
    expect(await adminCloseCampaign(db, admin, failed)).toEqual({ ok: true });
    expect((await pgc.query(`select state from campaigns where id=$1`, [failed])).rows[0].state).toBe("closed");
    expect((await pgc.query(`select actor_id, before_json, after_json from audit_log where action='campaign.closed_by_admin' and entity_id=$1`, [failed])).rows[0]).toMatchObject({ actor_id: admin, before_json: { state: "failed" }, after_json: { state: "closed" } });
    expect((await startCycle(db, userId, { start: async () => "run_new", budgetUsd: 30 })).status).toBe(201);
    // Closing twice, or closing a cycle that is running normally, is refused.
    expect(await adminCloseCampaign(db, admin, failed)).toEqual({ ok: false, message: "This cycle is already closed." });
    const running = (await pgc.query(`select id from campaigns where user_id=$1 and state <> 'closed'`, [userId])).rows[0].id;
    await pgc.query(`update campaigns set state='active' where id=$1`, [running]);
    expect(await adminCloseCampaign(db, admin, running)).toEqual({ ok: false, message: "Only a failed or paused cycle can be closed here." });
    await pgc.query(`delete from audit_log where actor_id=$1`, [admin]);
    await pgc.query(`delete from auth.users where id=$1`, [admin]);
  });

  it("needs a parsed CV and a subscription", async () => {
    const other = await createUser(pgc, "cyclenocv");
    expect(await startCycle(db, other, { start: vi.fn(), budgetUsd: 30 })).toMatchObject({ status: 409, body: { error: "Upload your CV first." } });
    await pgc.query(`update profiles set cv_json=$2 where user_id=$1`, [other, SYNTHETIC_CV]);
    expect(await startCycle(db, other, { start: vi.fn(), budgetUsd: 30 })).toMatchObject({ status: 402 });
    await pgc.query(`delete from auth.users where id=$1`, [other]);
  });
});

// Audit P5, built on the H5 checkpoints: a cycle that failed or was paused can be started again where it stopped.
// The runs start from the top and skip what is saved, so nothing is paid for or written twice.
describe("an admin resumes a failed or paused cycle (audit P5)", () => {
  let admin: string;
  const NOW = new Date("2031-07-01T10:00:00Z");
  const starters = () => ({ startCampaign: vi.fn(async () => "run_resumed"), startPipeline: vi.fn(async () => "run_company") });
  beforeAll(async () => {
    admin = await createUser(pgc, "resumeadmin");
  });
  afterAll(async () => {
    await pgc.query(`delete from audit_log where actor_id=$1`, [admin]);
    await pgc.query(`delete from companies where domain like 'resume-%.test'`);
    await pgc.query(`delete from auth.users where id=$1`, [admin]);
  });

  it("a cycle that failed before the shortlist was approved: its campaign run is started again", async () => {
    const id = (await pgc.query(`insert into campaigns (user_id, state, resume_state, run_id) values ($1,'failed','shortlisting','run_dead') returning id`, [userId])).rows[0].id;
    const s = starters();
    expect(await adminResumeCampaign(db, admin, id, s, NOW)).toEqual({ ok: true, started: "campaign", companies: 0 });
    expect(s.startCampaign).toHaveBeenCalledWith(id, userId, `campaign:${id}:resume:${NOW.getTime()}`);
    expect(s.startPipeline).not.toHaveBeenCalled();
    const row = (await pgc.query(`select state, paused_reason, resume_state, run_id, run_started_at from campaigns where id=$1`, [id])).rows[0];
    expect(row).toMatchObject({ state: "shortlisting", paused_reason: null, resume_state: null, run_id: "run_resumed" });
    expect(new Date(row.run_started_at).toISOString()).toBe(NOW.toISOString());
    expect((await pgc.query(`select before_json, after_json from audit_log where action='campaign.resumed_by_admin' and entity_id=$1`, [id])).rows[0]).toMatchObject({ before_json: { state: "failed" }, after_json: { state: "shortlisting", started: "campaign" } });
    // A second click finds the cycle running and does nothing.
    expect(await adminResumeCampaign(db, admin, id, s, NOW)).toEqual({ ok: false, message: "Only a failed or paused cycle can be resumed." });
    expect(s.startCampaign).toHaveBeenCalledTimes(1);
  });

  it("a cycle paused after the shortlist was approved: only the companies whose work was cut off are started again", async () => {
    const id = (await pgc.query(`insert into campaigns (user_id, state, paused_reason, resume_state) values ($1,'paused','cost_cap','active') returning id`, [userId])).rows[0].id;
    await pgc.query(`insert into gates (campaign_id, kind, token_id, status, decision_json) values ($1,'g2',$2,'decided','{"kind":"g2","companies":[]}')`, [id, `tok_resume_${id}`]);
    const add = async (status: string) => {
      const co = (await pgc.query(`insert into companies (name, domain) values ('Resume Co', $1) returning id`, [`resume-${status}-${id.slice(0, 8)}.test`])).rows[0].id;
      return (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,$3) returning id`, [id, co, status])).rows[0].id as string;
    };
    const [drafting, researching] = [await add("drafting"), await add("researching")];
    for (const st of ["await_g3", "tracking", "rejected", "stopped", "failed"]) await add(st);
    const s = starters();
    expect(await adminResumeCampaign(db, admin, id, s, NOW)).toEqual({ ok: true, started: "companies", companies: 2 });
    expect(s.startCampaign).not.toHaveBeenCalled();
    expect(s.startPipeline.mock.calls.map((c) => c.slice(0, 2)).sort()).toEqual([[drafting, userId], [researching, userId]].sort());
    expect(s.startPipeline.mock.calls.every((c) => c[2] === `pipeline:${c[0]}:resume:${NOW.getTime()}`)).toBe(true);
    expect((await pgc.query(`select state, paused_reason, resume_state from campaigns where id=$1`, [id])).rows[0]).toEqual({ state: "active", paused_reason: null, resume_state: null });
  });

  it("leaves alone a cycle that is running, closed, or waiting for the user's payment", async () => {
    const s = starters();
    for (const [state, reason, message] of [
      ["active", null, "Only a failed or paused cycle can be resumed."],
      ["closed", null, "Only a failed or paused cycle can be resumed."],
      ["paused", "no_subscription", "This cycle is waiting for the user's subscription and resumes by itself when they pay."],
      ["paused", "user_pause", "The user paused this cycle; it is theirs to resume."],
    ] as const) {
      await pgc.query(`delete from campaigns where user_id=$1`, [userId]);
      const id = (await pgc.query(`insert into campaigns (user_id, state, paused_reason) values ($1,$2,$3) returning id`, [userId, state, reason])).rows[0].id;
      expect(await adminResumeCampaign(db, admin, id, s, NOW)).toEqual({ ok: false, message });
    }
    expect(s.startCampaign).not.toHaveBeenCalled();
    expect(s.startPipeline).not.toHaveBeenCalled();
  });

  it("puts the cycle back as it was when the run cannot be started", async () => {
    const id = (await pgc.query(`insert into campaigns (user_id, state, resume_state) values ($1,'failed','shortlisting') returning id`, [userId])).rows[0].id;
    const s = { startCampaign: vi.fn(async () => { throw new Error("worker unreachable"); }), startPipeline: vi.fn() };
    expect(await adminResumeCampaign(db, admin, id, s, NOW)).toEqual({ ok: false, message: "The run could not be started: worker unreachable" });
    expect((await pgc.query(`select state, resume_state from campaigns where id=$1`, [id])).rows[0]).toEqual({ state: "failed", resume_state: "shortlisting" });
  });
});
