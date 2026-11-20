// Audit W2: starting a cycle checked, inserted and then started the run with no error handling and no unique index.
// A failed start left a "draft" row (the dashboard showed "Running" forever and every retry got "already active"),
// and two requests at once started two runs.
import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { SYNTHETIC_CV } from "../../../trigger/test/synthetic";
import { adminCloseCampaign } from "../lib/admin";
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
